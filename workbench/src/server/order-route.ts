// ABOUTME: 统一订单路由：下单（幂等）、Mock 支付结算（事务内履约）、取消与退款申请。
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import {
  DEFAULT_CURRENCY,
  VIP_LIFETIME_PLAN_ID,
  isCheckoutRequest,
  isPayMockRequest,
  isRefundReasonRequest,
} from '../contracts/monetization.ts';
import { getProfileDto } from './data/profile-repo.ts';
import { getShopAsset, listOwnedSummaries, upsertInventoryItem } from './data/shop-repo.ts';
import {
  activateLifetimeMembership,
  cancelOrder,
  findOrderByIdempotencyKey,
  getMembership,
  getOrder,
  hasOpenRefundRequest,
  insertOrder,
  insertRefundRequest,
  listOrders,
  settleOrderPayment,
} from './data/commerce-repo.ts';
import { getLifetimeVipPlan, LIFETIME_VIP_PRICE_MINOR } from './services/vip-plans.ts';
import {
  assetAvailability,
  canPurchaseAsset,
  computeExpiresAt,
  isPayableOrder,
} from './services/commerce-rules.ts';
import {
  createIdempotencyKey,
  createInventoryId,
  createMockPaymentRef,
  createOrderId,
  createRefundRequestId,
  createTransactionId,
  settleMockPayment,
} from './services/payment-mock.ts';
import { fail, nowIso } from './route-helpers.ts';

type Envelope = Record<string, unknown> | Record<string, unknown>[] | ReturnType<typeof fail>;

export function registerOrderRoute(app: WorkbenchServer): void {
  // 统一结算入口：数字资产购买与 VIP 开通共用，订单类型为后续商业模块预留枚举
  app.route('POST', '/api/checkout', ({ database, body }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isCheckoutRequest(body)) return fail('CHECKOUT_INVALID', '结算请求不合法');

    const idempotencyKey = body.idempotencyKey?.trim() || createIdempotencyKey();
    // 幂等重放：同一业务键直接返回既有订单，杜绝重复下单/重复扣款
    const existing = findOrderByIdempotencyKey(database, idempotencyKey);
    if (existing) return { order: existing, replayed: true };

    const now = nowIso();
    let subjectId = '';
    let title = '';
    let amountMinor = 0;
    let currency = DEFAULT_CURRENCY;
    let priceSnapshot: Record<string, unknown> = {};

    if (body.orderType === 'asset_purchase') {
      const asset = getShopAsset(database, body.subjectId);
      if (!asset) return fail('SHOP_ASSET_NOT_FOUND', '商品不存在或已下架');
      const availability = assetAvailability(asset, now);
      if (!availability.available) {
        return fail('ASSET_NOT_AVAILABLE', availability.reason === 'not_started' ? '商品尚未开售' : '商品已停售或不在售卖窗口');
      }
      const ownership = canPurchaseAsset(asset, listOwnedSummaries(database), now);
      if (!ownership.allowed) return fail('ASSET_ALREADY_OWNED', '已拥有该永久资产，无需重复购买');
      subjectId = asset.id;
      title = asset.name;
      amountMinor = asset.priceMinor;
      currency = asset.currency;
      priceSnapshot = { assetId: asset.id, sku: asset.sku, slot: asset.slot, rarity: asset.rarity };
    } else {
      const plan = getLifetimeVipPlan();
      if (body.subjectId !== VIP_LIFETIME_PLAN_ID) return fail('VIP_PLAN_NOT_FOUND', '会员方案不存在');
      if (getMembership(database).isVip) return fail('VIP_ALREADY_ACTIVE', '终身会员已开通，无需重复购买');
      subjectId = plan.planId;
      title = plan.name;
      amountMinor = LIFETIME_VIP_PRICE_MINOR;
      currency = plan.currency;
      priceSnapshot = { planId: plan.planId, billing: plan.billing };
    }

    const order = insertOrder(database, {
      id: createOrderId(),
      orderType: body.orderType,
      subjectId,
      titleSnapshot: title,
      amountMinor,
      currency,
      idempotencyKey,
      priceSnapshotJson: JSON.stringify(priceSnapshot),
      now,
    });
    return { order, replayed: false };
  });

  app.route('GET', '/api/orders', ({ database, url }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const status = url.searchParams.get('status') ?? undefined;
    return { orders: listOrders(database, status || undefined) };
  });

  app.route('GET', '/api/orders/:orderId', ({ database, params }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const order = getOrder(database, params.orderId);
    if (!order) return fail('ORDER_NOT_FOUND', '订单不存在');
    return { order };
  });

  // Mock 支付：显式模拟成功/失败；成功时在同一数据库事务内发放权益
  app.route('POST', '/api/orders/:orderId/pay', ({ database, params, body }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isPayMockRequest(body)) return fail('PAY_REQUEST_INVALID', '支付请求不合法');
    const order = getOrder(database, params.orderId);
    if (!order) return fail('ORDER_NOT_FOUND', '订单不存在');
    if (!isPayableOrder(order.status)) return fail('ORDER_NOT_PAYABLE', '当前订单状态不可支付');

    const now = nowIso();
    const mockResult = settleMockPayment({
      orderId: order.id,
      amountMinor: order.amountMinor,
      currency: order.currency,
      simulate: body.simulate,
    });

    const settled = settleOrderPayment(database, {
      orderId: order.id,
      txnId: createTransactionId(),
      succeeded: mockResult.status === 'succeeded',
      externalRef: mockResult.externalRef,
      failReason: mockResult.failReason,
      requestJson: JSON.stringify({ channel: 'mock', simulate: body.simulate }),
      now,
      fulfill: mockResult.status === 'succeeded'
        ? (db) => {
            if (order.orderType === 'asset_purchase') {
              const asset = getShopAsset(db, order.subjectId);
              if (!asset) throw new Error('SHOP_ASSET_NOT_FOUND');
              upsertInventoryItem(db, {
                id: createInventoryId(),
                assetId: asset.id,
                orderId: order.id,
                expiresAt: computeExpiresAt(now, asset.durationDays),
                now,
              });
            } else {
              activateLifetimeMembership(db, order.id, now);
            }
          }
        : undefined,
    });
    return { order: settled, mock: { notice: mockResult.notice, externalRef: mockResult.externalRef } };
  });

  app.route('POST', '/api/orders/:orderId/cancel', ({ database, params }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const order = getOrder(database, params.orderId);
    if (!order) return fail('ORDER_NOT_FOUND', '订单不存在');
    try {
      const cancelled = cancelOrder(database, order.id, createTransactionId(), nowIso());
      return { order: cancelled };
    } catch (error) {
      if (error instanceof Error && error.message === 'ORDER_NOT_CANCELLABLE') {
        return fail('ORDER_NOT_CANCELLABLE', '仅待支付订单可以取消');
      }
      throw error;
    }
  });

  // 退款申请：模拟通道不自动退款，审核后台在后续阶段交付
  app.route('POST', '/api/orders/:orderId/refund-request', ({ database, params, body }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isRefundReasonRequest(body)) return fail('REFUND_REQUEST_INVALID', '请填写退款原因（1-300 字）');
    const order = getOrder(database, params.orderId);
    if (!order) return fail('ORDER_NOT_FOUND', '订单不存在');
    if (order.status !== 'paid') return fail('REFUND_ONLY_PAID_ORDER', '仅已支付订单可以申请退款');
    if (hasOpenRefundRequest(database, order.id)) return fail('REFUND_REQUEST_OPEN', '该订单已有待处理的退款申请');

    const refund = insertRefundRequest(database, {
      id: createRefundRequestId(),
      orderId: order.id,
      reason: body.reason.trim(),
      now: nowIso(),
    });
    return { refund };
  });
}
