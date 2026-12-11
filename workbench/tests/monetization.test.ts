// ABOUTME: 商业化模块测试：跨端契约守卫、订单状态机、售卖资格、Mock 支付与 VIP 方案；不访问数据库。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_CURRENCY,
  MOCK_PAYMENT_CHANNEL,
  ORDER_STATUSES,
  VIP_LIFETIME_PLAN_ID,
  isCheckoutRequest,
  isCommerceSettingsUpdate,
  isMembershipDto,
  isOrderDto,
  isPayMockRequest,
  isRefundReasonRequest,
  isShopAssetDto,
  isWalletDto,
  type OrderDto,
  type ShopAssetDto,
} from '../src/contracts/monetization.ts';
import {
  assetAvailability,
  canPurchaseAsset,
  canTransitionOrder,
  categoryLabel,
  computeExpiresAt,
  formatMoney,
  isInventoryItemActive,
  isPayableOrder,
  isTerminalOrder,
  orderStatusLabel,
  rarityLabel,
  slotLabel,
} from '../src/server/services/commerce-rules.ts';
import {
  MOCK_PAYMENT_NOTICE,
  createIdempotencyKey,
  createOrderId,
  createTransactionId,
  settleMockPayment,
} from '../src/server/services/payment-mock.ts';
import { LIFETIME_VIP_PRICE_MINOR, benefitsByGroup, getLifetimeVipPlan } from '../src/server/services/vip-plans.ts';

const NOW = '2026-12-10T08:00:00.000Z';

function validAsset(overrides: Partial<ShopAssetDto> = {}): ShopAssetDto {
  return {
    id: 'a001',
    sku: 'SKU-AGENT-OUTFIT-01',
    name: '草方块卫衣',
    description: '测试商品',
    category: 'agent',
    slot: 'outfit',
    rarity: 'common',
    priceMinor: 600,
    currency: 'CNY',
    previewColor: '#6abe30',
    previewPattern: 'blocks',
    seasonTag: '',
    availableFrom: null,
    availableTo: null,
    durationDays: null,
    creatorType: 'platform',
    reviewStatus: 'approved',
    status: 'on_sale',
    sortOrder: 1,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function validOrder(overrides: Partial<OrderDto> = {}): OrderDto {
  return {
    id: 'ord-test-1',
    orderType: 'asset_purchase',
    subjectId: 'a001',
    titleSnapshot: '草方块卫衣',
    amountMinor: 600,
    currency: 'CNY',
    status: 'pending',
    channel: MOCK_PAYMENT_CHANNEL,
    fulfilled: false,
    failReason: '',
    paidAt: '',
    createdAt: NOW,
    updatedAt: NOW,
    transactions: [],
    refundRequest: null,
    ...overrides,
  };
}

test('订单状态枚举覆盖需求约定的六种状态', () => {
  for (const status of ['pending', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'] as const) {
    assert.ok(ORDER_STATUSES.includes(status), `缺少状态 ${status}`);
  }
});

test('结算请求只接受契约内订单类型与非空主体', () => {
  assert.equal(isCheckoutRequest({ orderType: 'asset_purchase', subjectId: 'a001' }), true);
  assert.equal(isCheckoutRequest({ orderType: 'vip_purchase', subjectId: VIP_LIFETIME_PLAN_ID, idempotencyKey: 'idem-1' }), true);
  assert.equal(isCheckoutRequest({ orderType: 'ad_order', subjectId: 'x' }), false);
  assert.equal(isCheckoutRequest({ orderType: 'asset_purchase', subjectId: '   ' }), false);
  assert.equal(isCheckoutRequest({ orderType: 'asset_purchase', subjectId: 'a001', idempotencyKey: '  ' }), false);
  assert.equal(isCheckoutRequest(null), false);
});

test('Mock 支付、退款原因与商业偏好守卫拒绝非法输入', () => {
  assert.equal(isPayMockRequest({ simulate: 'success' }), true);
  assert.equal(isPayMockRequest({ simulate: 'failure' }), true);
  assert.equal(isPayMockRequest({ simulate: 'pending' }), false);
  assert.equal(isRefundReasonRequest({ reason: '商品未到账' }), true);
  assert.equal(isRefundReasonRequest({ reason: '' }), false);
  assert.equal(isRefundReasonRequest({ reason: 'x'.repeat(300) }), true);
  assert.equal(isRefundReasonRequest({ reason: 'x'.repeat(301) }), false);
  assert.equal(isCommerceSettingsUpdate({ personalizedRecommendations: true }), true);
  assert.equal(isCommerceSettingsUpdate({ personalizedRecommendations: 'yes' }), false);
});

test('商品与订单 DTO 守卫校验枚举与必填结构', () => {
  assert.equal(isShopAssetDto(validAsset()), true);
  assert.equal(isShopAssetDto(validAsset({ category: 'magic' })), false);
  assert.equal(isShopAssetDto(validAsset({ priceMinor: '600' })), false);
  assert.equal(isOrderDto(validOrder()), true);
  assert.equal(isOrderDto(validOrder({ status: 'dreaming' })), false);
  assert.equal(isOrderDto(validOrder({ transactions: null })), false);
  assert.equal(isMembershipDto({ tier: 'free', status: 'active', sourceOrderId: '', activatedAt: '', expiresAt: null, isVip: false }), true);
  assert.equal(isMembershipDto({ tier: 'lifetime', status: 'active', isVip: 'yes' }), false);
  const wallet = {
    membership: { tier: 'free', status: 'active', sourceOrderId: '', activatedAt: '', expiresAt: null, isVip: false },
    settings: { personalizedRecommendations: true, updatedAt: NOW },
    paymentChannel: { channel: 'mock', integrationState: 'mock', label: '模拟支付通道（Mock）', notice: 'n', waffoApiBase: 'https://api.waffo.ai', waffoWebhookEvent: 'order.completed' },
    inventoryCount: 0,
    equippedCount: 0,
    orderCount: 0,
    paidAmountMinor: 0,
    currency: DEFAULT_CURRENCY,
    orders: [],
  };
  assert.equal(isWalletDto(wallet), true);
  assert.equal(isWalletDto({ ...wallet, inventoryCount: '0' }), false);
});

test('金额按人民币分格式化，异常输入回退零值', () => {
  assert.equal(formatMoney(600, 'CNY'), '¥6.00');
  assert.equal(formatMoney(19800, 'CNY'), '¥198.00');
  assert.equal(formatMoney(-1, 'CNY'), '¥0.00');
  assert.equal(formatMoney(Number.NaN, 'CNY'), '¥0.00');
  assert.ok(formatMoney(100, 'USD').startsWith('USD '));
});

test('售卖资格区分停售、未开售与窗口关闭', () => {
  assert.deepEqual(assetAvailability(validAsset(), NOW), { available: true });
  assert.equal(assetAvailability(validAsset({ status: 'off_sale' }), NOW).available, false);
  const notStarted = assetAvailability(validAsset({ availableFrom: '2027-01-01T00:00:00.000Z' }), NOW);
  assert.deepEqual(notStarted, { available: false, reason: 'not_started' });
  const closed = assetAvailability(validAsset({ availableTo: '2026-11-01T00:00:00.000Z' }), NOW);
  assert.deepEqual(closed, { available: false, reason: 'window_closed' });
});

test('重复购买拦截：永久商品拒单，限时商品过期后允许续费', () => {
  const asset = validAsset();
  assert.equal(canPurchaseAsset(asset, [], NOW).allowed, true);
  const permanent = canPurchaseAsset(asset, [{ assetId: 'a001', expiresAt: null }], NOW);
  assert.equal(permanent.allowed, false);
  assert.equal(permanent.reason, 'already_owned');
  const activeLimited = canPurchaseAsset(
    validAsset({ durationDays: 30 }),
    [{ assetId: 'a001', expiresAt: '2026-12-20T08:00:00.000Z' }],
    NOW,
  );
  assert.equal(activeLimited.allowed, false);
  const renewal = canPurchaseAsset(
    validAsset({ durationDays: 30 }),
    [{ assetId: 'a001', expiresAt: '2026-12-01T08:00:00.000Z' }],
    NOW,
  );
  assert.equal(renewal.allowed, true);
  assert.equal(renewal.reason, 'expired_renewal');
});

test('限时商品有效期按天数计算，永久商品返回 null', () => {
  assert.equal(computeExpiresAt(NOW, null), null);
  assert.equal(computeExpiresAt(NOW, 0), null);
  const expiresAt = computeExpiresAt(NOW, 30);
  assert.ok(expiresAt);
  const delta = new Date(expiresAt).getTime() - new Date(NOW).getTime();
  assert.equal(Math.round(delta / (24 * 60 * 60 * 1000)), 30);
  assert.equal(isInventoryItemActive(null, NOW), true);
  assert.equal(isInventoryItemActive('2026-12-20T08:00:00.000Z', NOW), true);
  assert.equal(isInventoryItemActive('2026-12-01T08:00:00.000Z', NOW), false);
});

test('订单状态机只允许登记过的迁移', () => {
  assert.equal(canTransitionOrder('pending', 'paid'), true);
  assert.equal(canTransitionOrder('pending', 'cancelled'), true);
  assert.equal(canTransitionOrder('failed', 'paid'), true);
  assert.equal(canTransitionOrder('paid', 'refunded'), true);
  assert.equal(canTransitionOrder('paid', 'pending'), false);
  assert.equal(canTransitionOrder('cancelled', 'paid'), false);
  assert.equal(canTransitionOrder('refunded', 'paid'), false);
  assert.equal(isPayableOrder('pending'), true);
  assert.equal(isPayableOrder('failed'), true);
  assert.equal(isPayableOrder('paid'), false);
  assert.equal(isTerminalOrder('cancelled'), true);
  assert.equal(isTerminalOrder('pending'), false);
});

test('枚举标签全部映射为中文文案', () => {
  assert.equal(rarityLabel('limited'), '限定');
  assert.equal(categoryLabel('social_fx'), '社交特效');
  assert.equal(slotLabel('chat_bubble'), '聊天气泡');
  assert.equal(orderStatusLabel('partially_refunded'), '部分退款');
});

test('Mock 结算不产生真实扣款且结果可审计', () => {
  const success = settleMockPayment({ orderId: 'ord-1', amountMinor: 600, currency: 'CNY', simulate: 'success' });
  assert.equal(success.channel, MOCK_PAYMENT_CHANNEL);
  assert.equal(success.status, 'succeeded');
  assert.equal(success.failReason, '');
  assert.ok(success.externalRef.startsWith('mock-pay-'));
  assert.ok(success.notice.includes('模拟'));
  const failure = settleMockPayment({ orderId: 'ord-1', amountMinor: 600, currency: 'CNY', simulate: 'failure' });
  assert.equal(failure.status, 'failed');
  assert.ok(failure.failReason.length > 0);
  assert.ok(MOCK_PAYMENT_NOTICE.includes('不会产生真实扣款'));
});

test('订单、幂等键与交易流水 ID 唯一且前缀可辨识', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 50; i++) {
    ids.add(createOrderId());
    ids.add(createIdempotencyKey());
    ids.add(createTransactionId());
  }
  assert.equal(ids.size, 150);
  assert.ok(createOrderId().startsWith('ord-'));
  assert.ok(createIdempotencyKey().startsWith('idem-'));
  assert.ok(createTransactionId().startsWith('txn-'));
});

test('终身会员方案为一次性付费且包含资源管理边界声明', () => {
  const plan = getLifetimeVipPlan();
  assert.equal(plan.planId, VIP_LIFETIME_PLAN_ID);
  assert.equal(plan.billing, 'lifetime');
  assert.equal(plan.currency, DEFAULT_CURRENCY);
  assert.equal(plan.priceMinor, LIFETIME_VIP_PRICE_MINOR);
  assert.ok(plan.priceMinor > 0);
  assert.ok(plan.benefits.length >= 8);
  assert.ok(plan.benefits.some((benefit) => benefit.title.includes('资源管理边界')));
  const groups = benefitsByGroup(plan.benefits).map((group) => group.group);
  for (const name of ['定向匹配', '社交增强', '线下活动', '身份权益']) {
    assert.ok(groups.includes(name), `缺少权益分组 ${name}`);
  }
});
