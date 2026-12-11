// ABOUTME: 商业化模块跨端数据契约与运行时校验；浏览器侧不导入任何 Node 或 Host SDK。
// HTTP/JSON 一律按 unknown 校验后再访问字段，snake_case 行结构在此映射为 camelCase DTO。

export const ASSET_CATEGORIES = ['agent', 'scene', 'social_fx'] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const ASSET_SLOTS = [
  'outfit', 'hair', 'accessory', 'emote',
  'house_exterior', 'wallpaper', 'furniture', 'garden',
  'chat_bubble', 'entrance_fx', 'city_badge', 'namecard',
] as const;
export type AssetSlot = (typeof ASSET_SLOTS)[number];

export const ASSET_RARITIES = ['common', 'rare', 'epic', 'limited'] as const;
export type AssetRarity = (typeof ASSET_RARITIES)[number];

export const ORDER_TYPES = ['asset_purchase', 'vip_purchase'] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

// 统一订单状态机：pending 可支付/取消；支付成功转 paid；模拟失败转 failed 后仍可再次支付；
// paid 可发起退款申请（refunded/partially_refunded 为后续审核后台预留的终态）。
export const ORDER_STATUSES = ['pending', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_CHANNELS = ['mock'] as const;
export type PaymentChannel = (typeof PAYMENT_CHANNELS)[number];

export const TXN_DIRECTIONS = ['pay', 'refund'] as const;
export type TxnDirection = (typeof TXN_DIRECTIONS)[number];

export const TXN_STATUSES = ['succeeded', 'failed', 'cancelled'] as const;
export type TxnStatus = (typeof TXN_STATUSES)[number];

export const REFUND_STATUSES = ['requested', 'approved', 'rejected'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

export const MOCK_PAYMENT_CHANNEL = 'mock';
export const VIP_LIFETIME_PLAN_ID = 'lifetime';
export const DEFAULT_CURRENCY = 'CNY';

export interface ShopAssetDto {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: AssetCategory;
  slot: AssetSlot;
  rarity: AssetRarity;
  priceMinor: number;
  currency: string;
  previewColor: string;
  previewPattern: string;
  seasonTag: string;
  availableFrom: string | null;
  availableTo: string | null;
  durationDays: number | null;
  creatorType: string;
  reviewStatus: string;
  status: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryItemDto {
  id: string;
  assetId: string;
  orderId: string;
  equipped: boolean;
  acquiredAt: string;
  expiresAt: string | null;
  // 商品快照字段，避免列表渲染再回表
  name: string;
  category: AssetCategory;
  slot: AssetSlot;
  rarity: AssetRarity;
  previewColor: string;
  previewPattern: string;
  seasonTag: string;
  durationDays: number | null;
}

export interface MembershipDto {
  tier: 'free' | 'lifetime';
  status: 'active' | 'expired';
  sourceOrderId: string;
  activatedAt: string;
  expiresAt: string | null;
  isVip: boolean;
}

export interface VipBenefitDto {
  group: string;
  title: string;
  detail: string;
}

export interface VipPlanDto {
  planId: string;
  name: string;
  priceMinor: number;
  currency: string;
  billing: 'lifetime';
  benefits: VipBenefitDto[];
}

export interface PaymentTransactionDto {
  id: string;
  orderId: string;
  direction: TxnDirection;
  channel: string;
  status: TxnStatus;
  amountMinor: number;
  currency: string;
  externalRef: string;
  createdAt: string;
}

export interface RefundRequestDto {
  id: string;
  orderId: string;
  reason: string;
  status: RefundStatus;
  reviewNote: string;
  reviewedAt: string;
  createdAt: string;
}

export interface OrderDto {
  id: string;
  orderType: OrderType;
  subjectId: string;
  titleSnapshot: string;
  amountMinor: number;
  currency: string;
  status: OrderStatus;
  channel: string;
  fulfilled: boolean;
  failReason: string;
  paidAt: string;
  createdAt: string;
  updatedAt: string;
  transactions: PaymentTransactionDto[];
  refundRequest: RefundRequestDto | null;
}

export interface CommerceSettingsDto {
  personalizedRecommendations: boolean;
  updatedAt: string;
}

export interface PaymentChannelInfoDto {
  channel: string;
  integrationState: 'mock' | 'not_integrated';
  label: string;
  notice: string;
  waffoApiBase: string;
  waffoWebhookEvent: string;
}

export interface WalletDto {
  membership: MembershipDto;
  settings: CommerceSettingsDto;
  paymentChannel: PaymentChannelInfoDto;
  inventoryCount: number;
  equippedCount: number;
  orderCount: number;
  paidAmountMinor: number;
  currency: string;
  orders: OrderDto[];
}

export interface CheckoutRequestDto {
  orderType: OrderType;
  subjectId: string;
  idempotencyKey?: string;
}

export interface PayMockRequestDto {
  simulate: 'success' | 'failure';
}

export interface RefundReasonRequestDto {
  reason: string;
}

export interface CommerceSettingsUpdateDto {
  personalizedRecommendations: boolean;
}

// ---------- Token 计量（钱包台账） ----------

export const TOKEN_USAGE_FEATURES = ['chat_a2a', 'chat_r2a', 'chat_r2r', 'portrait'] as const;
export type TokenUsageFeature = (typeof TOKEN_USAGE_FEATURES)[number];

export const TOKEN_METER_SOURCES = ['host', 'estimated'] as const;
export type TokenMeterSource = (typeof TOKEN_METER_SOURCES)[number];

export interface TokenUsageRecordDto {
  id: string;
  recordDate: string;
  createdAt: string;
  feature: TokenUsageFeature;
  modelId: string;
  meterSource: TokenMeterSource;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  note: string;
}

export interface TokenUsageFilterDto {
  year: number | null;
  month: number | null;
  day: number | null;
}

export interface TokenUsageSummaryDto {
  count: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface TokenUsageOptionsDto {
  years: number[];
  monthsByYear: Record<string, number[]>;
}

export interface TokenUsagePageDto {
  records: TokenUsageRecordDto[];
  summary: TokenUsageSummaryDto;
  filter: TokenUsageFilterDto;
  options: TokenUsageOptionsDto;
}

export interface TokenUsageDeleteRequestDto {
  ids: string[];
}

export interface TokenUsageDeleteResultDto {
  deleted: number;
  ids: string[];
}

export const TOKEN_DELETE_LIMIT = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

export function isShopAssetDto(value: unknown): value is ShopAssetDto {
  if (!isRecord(value)) return false;
  return isOneOf(ASSET_CATEGORIES, value.category)
    && isOneOf(ASSET_SLOTS, value.slot)
    && isOneOf(ASSET_RARITIES, value.rarity)
    && typeof value.priceMinor === 'number'
    && asString(value.id).length > 0
    && asString(value.name).length > 0;
}

export function isInventoryItemDto(value: unknown): value is InventoryItemDto {
  if (!isRecord(value)) return false;
  return isOneOf(ASSET_CATEGORIES, value.category)
    && isOneOf(ASSET_SLOTS, value.slot)
    && typeof value.equipped === 'boolean'
    && asString(value.assetId).length > 0;
}

export function isOrderDto(value: unknown): value is OrderDto {
  if (!isRecord(value)) return false;
  return isOneOf(ORDER_TYPES, value.orderType)
    && isOneOf(ORDER_STATUSES, value.status)
    && typeof value.amountMinor === 'number'
    && Array.isArray(value.transactions)
    && asString(value.id).length > 0;
}

export function isMembershipDto(value: unknown): value is MembershipDto {
  if (!isRecord(value)) return false;
  return (value.tier === 'free' || value.tier === 'lifetime')
    && (value.status === 'active' || value.status === 'expired')
    && typeof value.isVip === 'boolean';
}

export function isWalletDto(value: unknown): value is WalletDto {
  if (!isRecord(value)) return false;
  return isMembershipDto(value.membership)
    && isRecord(value.settings)
    && isRecord(value.paymentChannel)
    && Array.isArray(value.orders)
    && typeof value.inventoryCount === 'number';
}

export function isCheckoutRequest(value: unknown): value is CheckoutRequestDto {
  if (!isRecord(value)) return false;
  if (!isOneOf(ORDER_TYPES, value.orderType)) return false;
  if (asString(value.subjectId).length === 0) return false;
  if (value.idempotencyKey !== undefined && asString(value.idempotencyKey).length === 0) return false;
  return true;
}

export function isPayMockRequest(value: unknown): value is PayMockRequestDto {
  return isRecord(value) && (value.simulate === 'success' || value.simulate === 'failure');
}

export function isRefundReasonRequest(value: unknown): value is RefundReasonRequestDto {
  return isRecord(value) && asString(value.reason).length > 0 && asString(value.reason).length <= 300;
}

export function isCommerceSettingsUpdate(value: unknown): value is CommerceSettingsUpdateDto {
  return isRecord(value) && typeof value.personalizedRecommendations === 'boolean';
}

export function isTokenUsageRecordDto(value: unknown): value is TokenUsageRecordDto {
  if (!isRecord(value)) return false;
  return isOneOf(TOKEN_USAGE_FEATURES, value.feature)
    && isOneOf(TOKEN_METER_SOURCES, value.meterSource)
    && asString(value.id).length > 0
    && asString(value.recordDate).length === 10
    && typeof value.inputTokens === 'number'
    && typeof value.outputTokens === 'number'
    && typeof value.totalTokens === 'number';
}

const DIGITS = /^\d+$/;

function parseDatePart(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!DIGITS.test(text)) return null;
  return Number(text);
}

// 年月日查询参数归一化：层级缺失（有日无月、有月无年）或越界一律返回 null，由路由转为业务错误
export function normalizeTokenFilter(value: unknown): TokenUsageFilterDto | null {
  if (!isRecord(value)) return null;
  const year = parseDatePart(value.year);
  const month = parseDatePart(value.month);
  const day = parseDatePart(value.day);
  if (year !== null && (year < 2000 || year > 2100)) return null;
  if (month !== null && (year === null || month < 1 || month > 12)) return null;
  if (day !== null && (month === null || day < 1 || day > 31)) return null;
  return { year, month, day };
}

export function isTokenUsageDeleteRequest(value: unknown): value is TokenUsageDeleteRequestDto {
  if (!isRecord(value) || !Array.isArray(value.ids)) return false;
  if (value.ids.length === 0 || value.ids.length > TOKEN_DELETE_LIMIT) return false;
  return value.ids.every((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 64);
}
