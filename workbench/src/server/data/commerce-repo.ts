// ABOUTME: 订单、交易流水、退款申请、会员状态与商业偏好的数据访问；支付履约在单事务内完成。
import type { DatabaseSync } from 'node:sqlite';
import { PROFILE_ID } from '../../contracts/simcity.ts';
import type {
  CommerceSettingsDto,
  MembershipDto,
  OrderDto,
  OrderStatus,
  OrderType,
  PaymentTransactionDto,
  RefundRequestDto,
  WalletDto,
} from '../../contracts/monetization.ts';
import { DEFAULT_CURRENCY, MOCK_PAYMENT_CHANNEL } from '../../contracts/monetization.ts';
import { MOCK_PAYMENT_NOTICE } from '../services/payment-mock.ts';

interface OrderRow {
  id: string;
  profile_id: string;
  order_type: string;
  subject_id: string;
  title_snapshot: string;
  amount_minor: number;
  currency: string;
  status: string;
  channel: string;
  idempotency_key: string;
  price_snapshot_json: string;
  fulfilled: number;
  fail_reason: string;
  paid_at: string;
  created_at: string;
  updated_at: string;
}

interface TxnRow {
  id: string;
  order_id: string;
  profile_id: string;
  direction: string;
  channel: string;
  status: string;
  amount_minor: number;
  currency: string;
  external_ref: string;
  request_json: string;
  created_at: string;
}

interface RefundRow {
  id: string;
  order_id: string;
  profile_id: string;
  reason: string;
  status: string;
  review_note: string;
  reviewed_at: string;
  created_at: string;
}

function mapTxn(row: TxnRow): PaymentTransactionDto {
  return {
    id: row.id,
    orderId: row.order_id,
    direction: row.direction as PaymentTransactionDto['direction'],
    channel: row.channel,
    status: row.status as PaymentTransactionDto['status'],
    amountMinor: row.amount_minor,
    currency: row.currency,
    externalRef: row.external_ref,
    createdAt: row.created_at,
  };
}

function mapRefund(row: RefundRow | undefined): RefundRequestDto | null {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    reason: row.reason,
    status: row.status as RefundRequestDto['status'],
    reviewNote: row.review_note,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  };
}

function mapOrder(row: OrderRow, txns: TxnRow[], refund: RefundRow | undefined): OrderDto {
  return {
    id: row.id,
    orderType: row.order_type as OrderType,
    subjectId: row.subject_id,
    titleSnapshot: row.title_snapshot,
    amountMinor: row.amount_minor,
    currency: row.currency,
    status: row.status as OrderStatus,
    channel: row.channel,
    fulfilled: row.fulfilled === 1,
    failReason: row.fail_reason,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    transactions: txns.map(mapTxn),
    refundRequest: mapRefund(refund),
  };
}

export function findOrderByIdempotencyKey(db: DatabaseSync, key: string): OrderDto | null {
  const row = db.prepare('SELECT * FROM commerce_orders WHERE idempotency_key = ?').get(key) as unknown as OrderRow | undefined;
  if (!row) return null;
  return hydrateOrder(db, row);
}

export function getOrder(db: DatabaseSync, orderId: string): OrderDto | null {
  const row = db.prepare('SELECT * FROM commerce_orders WHERE id = ? AND profile_id = ?').get(orderId, PROFILE_ID) as unknown as OrderRow | undefined;
  if (!row) return null;
  return hydrateOrder(db, row);
}

function hydrateOrder(db: DatabaseSync, row: OrderRow): OrderDto {
  const txns = db.prepare(
    'SELECT * FROM payment_transactions WHERE order_id = ? ORDER BY created_at, id',
  ).all(row.id) as unknown as TxnRow[];
  const refund = db.prepare(
    'SELECT * FROM refund_requests WHERE order_id = ? ORDER BY created_at DESC LIMIT 1',
  ).get(row.id) as unknown as RefundRow | undefined;
  return mapOrder(row, txns, refund);
}

export function listOrders(db: DatabaseSync, statusFilter?: string): OrderDto[] {
  const rows = statusFilter
    ? (db.prepare(
        'SELECT * FROM commerce_orders WHERE profile_id = ? AND status = ? ORDER BY created_at DESC, id DESC',
      ).all(PROFILE_ID, statusFilter) as unknown as OrderRow[])
    : (db.prepare(
        'SELECT * FROM commerce_orders WHERE profile_id = ? ORDER BY created_at DESC, id DESC',
      ).all(PROFILE_ID) as unknown as OrderRow[]);
  return rows.map((row) => hydrateOrder(db, row));
}

export interface NewOrderInput {
  id: string;
  orderType: OrderType;
  subjectId: string;
  titleSnapshot: string;
  amountMinor: number;
  currency: string;
  idempotencyKey: string;
  priceSnapshotJson: string;
  now: string;
}

export function insertOrder(db: DatabaseSync, input: NewOrderInput): OrderDto {
  db.prepare(
    `INSERT INTO commerce_orders
       (id, profile_id, order_type, subject_id, title_snapshot, amount_minor, currency,
        status, channel, idempotency_key, price_snapshot_json, fulfilled, fail_reason,
        paid_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, '', '', ?, ?)`,
  ).run(
    input.id,
    PROFILE_ID,
    input.orderType,
    input.subjectId,
    input.titleSnapshot,
    input.amountMinor,
    input.currency,
    MOCK_PAYMENT_CHANNEL,
    input.idempotencyKey,
    input.priceSnapshotJson,
    input.now,
    input.now,
  );
  const row = db.prepare('SELECT * FROM commerce_orders WHERE id = ?').get(input.id) as unknown as OrderRow;
  return hydrateOrder(db, row);
}

export interface SettleInput {
  orderId: string;
  txnId: string;
  succeeded: boolean;
  externalRef: string;
  failReason: string;
  requestJson: string;
  now: string;
  // 成功时的履约动作（库存或会员），在同一事务内执行
  fulfill?: (db: DatabaseSync) => void;
}

// 结算事务：流水写入 + 订单状态迁移 + 权益发放要么全部成功要么全部回滚
export function settleOrderPayment(db: DatabaseSync, input: SettleInput): OrderDto {
  db.exec('BEGIN');
  try {
    const order = db.prepare(
      'SELECT * FROM commerce_orders WHERE id = ? AND profile_id = ?',
    ).get(input.orderId, PROFILE_ID) as unknown as OrderRow | undefined;
    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.status !== 'pending' && order.status !== 'failed') {
      throw new Error('ORDER_NOT_PAYABLE');
    }

    db.prepare(
      `INSERT INTO payment_transactions
         (id, order_id, profile_id, direction, channel, status, amount_minor, currency,
          external_ref, request_json, created_at)
       VALUES (?, ?, ?, 'pay', ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.txnId,
      input.orderId,
      PROFILE_ID,
      MOCK_PAYMENT_CHANNEL,
      input.succeeded ? 'succeeded' : 'failed',
      order.amount_minor,
      order.currency,
      input.externalRef,
      input.requestJson,
      input.now,
    );

    if (input.succeeded) {
      db.prepare(
        `UPDATE commerce_orders
            SET status = 'paid', fulfilled = 1, fail_reason = '', paid_at = ?, updated_at = ?
          WHERE id = ?`,
      ).run(input.now, input.now, input.orderId);
      if (input.fulfill) input.fulfill(db);
    } else {
      db.prepare(
        "UPDATE commerce_orders SET status = 'failed', fail_reason = ?, updated_at = ? WHERE id = ?",
      ).run(input.failReason, input.now, input.orderId);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  const row = db.prepare('SELECT * FROM commerce_orders WHERE id = ?').get(input.orderId) as unknown as OrderRow;
  return hydrateOrder(db, row);
}

export function cancelOrder(db: DatabaseSync, orderId: string, txnId: string, now: string): OrderDto {
  db.exec('BEGIN');
  try {
    const order = db.prepare(
      'SELECT * FROM commerce_orders WHERE id = ? AND profile_id = ?',
    ).get(orderId, PROFILE_ID) as unknown as OrderRow | undefined;
    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.status !== 'pending') throw new Error('ORDER_NOT_CANCELLABLE');

    db.prepare(
      `INSERT INTO payment_transactions
         (id, order_id, profile_id, direction, channel, status, amount_minor, currency,
          external_ref, request_json, created_at)
       VALUES (?, ?, ?, 'pay', ?, 'cancelled', ?, ?, '', '{}', ?)`,
    ).run(txnId, orderId, PROFILE_ID, MOCK_PAYMENT_CHANNEL, order.amount_minor, order.currency, now);
    db.prepare(
      "UPDATE commerce_orders SET status = 'cancelled', updated_at = ? WHERE id = ?",
    ).run(now, orderId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  const row = db.prepare('SELECT * FROM commerce_orders WHERE id = ?').get(orderId) as unknown as OrderRow;
  return hydrateOrder(db, row);
}

export function hasOpenRefundRequest(db: DatabaseSync, orderId: string): boolean {
  const row = db.prepare(
    "SELECT id FROM refund_requests WHERE order_id = ? AND status = 'requested' LIMIT 1",
  ).get(orderId);
  return Boolean(row);
}

export function insertRefundRequest(
  db: DatabaseSync,
  input: { id: string; orderId: string; reason: string; now: string },
): RefundRequestDto {
  db.prepare(
    `INSERT INTO refund_requests (id, order_id, profile_id, reason, status, review_note, reviewed_at, created_at)
     VALUES (?, ?, ?, ?, 'requested', '', '', ?)`,
  ).run(input.id, input.orderId, PROFILE_ID, input.reason, input.now);
  const row = db.prepare('SELECT * FROM refund_requests WHERE id = ?').get(input.id) as unknown as RefundRow;
  return mapRefund(row)!;
}

// 会员状态：无记录即免费用户
export function getMembership(db: DatabaseSync): MembershipDto {
  const row = db.prepare('SELECT * FROM vip_memberships WHERE profile_id = ?').get(PROFILE_ID) as unknown as
    | { tier: string; status: string; source_order_id: string; activated_at: string; expires_at: string | null }
    | undefined;
  if (!row) {
    return { tier: 'free', status: 'active', sourceOrderId: '', activatedAt: '', expiresAt: null, isVip: false };
  }
  const isVip = row.tier === 'lifetime' && row.status === 'active';
  return {
    tier: isVip ? 'lifetime' : 'free',
    status: row.status as MembershipDto['status'],
    sourceOrderId: row.source_order_id,
    activatedAt: row.activated_at,
    expiresAt: row.expires_at,
    isVip,
  };
}

export function activateLifetimeMembership(db: DatabaseSync, orderId: string, now: string): void {
  db.prepare(
    `INSERT INTO vip_memberships (profile_id, tier, status, source_order_id, activated_at, expires_at, created_at, updated_at)
     VALUES (?, 'lifetime', 'active', ?, ?, NULL, ?, ?)
     ON CONFLICT (profile_id) DO UPDATE SET
       tier = 'lifetime', status = 'active', source_order_id = excluded.source_order_id,
       activated_at = excluded.activated_at, expires_at = NULL, updated_at = excluded.updated_at`,
  ).run(PROFILE_ID, orderId, now, now, now);
}

export function getCommerceSettings(db: DatabaseSync, now: string): CommerceSettingsDto {
  const row = db.prepare('SELECT * FROM commerce_settings WHERE profile_id = ?').get(PROFILE_ID) as unknown as
    | { personalized_recommendations: number; updated_at: string }
    | undefined;
  if (!row) {
    db.prepare(
      'INSERT INTO commerce_settings (profile_id, personalized_recommendations, created_at, updated_at) VALUES (?, 1, ?, ?)',
    ).run(PROFILE_ID, now, now);
    return { personalizedRecommendations: true, updatedAt: now };
  }
  return {
    personalizedRecommendations: row.personalized_recommendations === 1,
    updatedAt: row.updated_at,
  };
}

export function saveCommerceSettings(
  db: DatabaseSync,
  settings: CommerceSettingsDto,
  now: string,
): CommerceSettingsDto {
  db.prepare(
    `INSERT INTO commerce_settings (profile_id, personalized_recommendations, created_at, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (profile_id) DO UPDATE SET
       personalized_recommendations = excluded.personalized_recommendations,
       updated_at = excluded.updated_at`,
  ).run(PROFILE_ID, settings.personalizedRecommendations ? 1 : 0, now, now);
  return { personalizedRecommendations: settings.personalizedRecommendations, updatedAt: now };
}

export function buildWallet(db: DatabaseSync, now: string): WalletDto {
  const membership = getMembership(db);
  const settings = getCommerceSettings(db, now);
  const orders = listOrders(db);
  const inventory = db.prepare(
    'SELECT COUNT(*) AS total, SUM(equipped) AS equipped FROM user_inventory WHERE profile_id = ?',
  ).get(PROFILE_ID) as unknown as { total: number; equipped: number | null };
  const paidRow = db.prepare(
    "SELECT COALESCE(SUM(amount_minor), 0) AS paid_total FROM commerce_orders WHERE profile_id = ? AND status = 'paid'",
  ).get(PROFILE_ID) as unknown as { paid_total: number };
  return {
    membership,
    settings,
    paymentChannel: {
      channel: MOCK_PAYMENT_CHANNEL,
      integrationState: 'mock',
      label: '模拟支付通道（Mock）',
      notice: MOCK_PAYMENT_NOTICE,
      waffoApiBase: 'https://api.waffo.ai',
      waffoWebhookEvent: 'order.completed',
    },
    inventoryCount: inventory.total,
    equippedCount: inventory.equipped ?? 0,
    orderCount: orders.length,
    paidAmountMinor: paidRow.paid_total,
    currency: DEFAULT_CURRENCY,
    orders,
  };
}
