// ABOUTME: Mock 支付网关：本地模拟下单结算，不发起任何网络请求、不产生真实扣款；
// 真实 Waffo Pancake 接入时替换为适配层（REST 签名调用 + order.completed Webhook 履约）。
import { randomUUID } from 'node:crypto';
import { MOCK_PAYMENT_CHANNEL } from '../../contracts/monetization.ts';

// 所有 Mock 渠道响应必须携带的用户可见声明，前端据此渲染醒目标识
export const MOCK_PAYMENT_NOTICE = '模拟支付通道：不会产生真实扣款，仅用于演示完整交易闭环';

export interface MockSettleRequest {
  orderId: string;
  amountMinor: number;
  currency: string;
  simulate: 'success' | 'failure';
}

export interface MockSettleResult {
  channel: typeof MOCK_PAYMENT_CHANNEL;
  status: 'succeeded' | 'failed';
  externalRef: string;
  notice: string;
  failReason: string;
}

// 生成模拟交易凭据，前缀明确标识 mock，避免与未来真实 PAY_xxx 混淆
export function createMockPaymentRef(): string {
  return `mock-pay-${randomUUID()}`;
}

export function createOrderId(): string {
  return `ord-${Date.now()}-${randomUUID().slice(0, 8)}`;
}

export function createRefundRequestId(): string {
  return `ref-${randomUUID()}`;
}

export function createTransactionId(): string {
  return `txn-${randomUUID()}`;
}

export function createInventoryId(): string {
  return `inv-${randomUUID()}`;
}

export function createIdempotencyKey(): string {
  return `idem-${randomUUID()}`;
}

// 本地结算：根据测试指令决定成功/失败，失败原因固定且可审计
export function settleMockPayment(request: MockSettleRequest): MockSettleResult {
  const base: { channel: typeof MOCK_PAYMENT_CHANNEL; externalRef: string; notice: string } = {
    channel: MOCK_PAYMENT_CHANNEL,
    externalRef: createMockPaymentRef(),
    notice: MOCK_PAYMENT_NOTICE,
  };
  if (request.simulate === 'failure') {
    return {
      ...base,
      status: 'failed',
      failReason: 'Mock 通道模拟扣款失败（测试用，不产生真实交易）',
    };
  }
  return {
    ...base,
    status: 'succeeded',
    failReason: '',
  };
}

// 真实通道接入备忘（基于 2026-12 官方文档的核实结论与待复核项，接入前须以最新文档重新核对）：
// 已核实：商户控制台与 Pancake CLI、API/SDK/托管收银台三类接入路径、RSA-SHA256 签名头
//   （X-Merchant-Id / X-Timestamp / X-Signature）、Webhook 事件 order.completed、测试卡 4576750000000110。
// 待复核（官方 llms 文档超长被截断，未完整验证，禁止假设接口已存在）：收银台会话具体路径、
//   Webhook 签名头名称与验签流程、退款接口、结算币种与幂等键约定；生产前须完成 KYB 审核，
//   并在服务端配置 WAFFO_MERCHANT_ID 与 RSA 私钥，私钥永远不进浏览器。
// 当前工程未安装 @waffo/pancake-ts，运行时不发起任何外部请求，所有交易仅在本地 Mock 通道闭环。
