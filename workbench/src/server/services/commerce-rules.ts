// ABOUTME: 商业化纯规则函数：金额格式化、售卖窗口、购买资格与订单状态机；不访问数据库，便于单测。
import type {
  AssetRarity,
  AssetSlot,
  OrderStatus,
  ShopAssetDto,
} from '../../contracts/monetization.ts';
import { ORDER_STATUSES } from '../../contracts/monetization.ts';

// 人民币分 -> 展示字符串，例如 19800 -> "¥198.00"
export function formatMoney(amountMinor: number, currency: string): string {
  if (!Number.isFinite(amountMinor) || amountMinor < 0) return `¥0.00`;
  const symbol = currency === 'CNY' ? '¥' : `${currency} `;
  return `${symbol}${(amountMinor / 100).toFixed(2)}`;
}

export function isOnSale(asset: Pick<ShopAssetDto, 'status'>): boolean {
  return asset.status === 'on_sale';
}

// 限时售卖窗口判断：空窗口表示常驻；窗口外不可下单但仍可展示
export function isWithinSaleWindow(
  asset: Pick<ShopAssetDto, 'availableFrom' | 'availableTo'>,
  nowIso: string,
): boolean {
  if (asset.availableFrom && nowIso < asset.availableFrom) return false;
  if (asset.availableTo && nowIso > asset.availableTo) return false;
  return true;
}

export type AssetAvailability =
  | { available: true }
  | { available: false; reason: 'off_sale' | 'not_started' | 'window_closed' };

export function assetAvailability(
  asset: Pick<ShopAssetDto, 'status' | 'availableFrom' | 'availableTo'>,
  nowIso: string,
): AssetAvailability {
  if (!isOnSale(asset)) return { available: false, reason: 'off_sale' };
  if (asset.availableFrom && nowIso < asset.availableFrom) return { available: false, reason: 'not_started' };
  if (asset.availableTo && nowIso > asset.availableTo) return { available: false, reason: 'window_closed' };
  return { available: true };
}

export interface OwnedAssetSummary {
  assetId: string;
  expiresAt: string | null;
}

// 重复购买拦截：永久商品已持有即拦截；限时商品仅在未过期时拦截，过期后允许续费
export function canPurchaseAsset(
  asset: Pick<ShopAssetDto, 'id' | 'durationDays'>,
  owned: OwnedAssetSummary[],
  nowIso: string,
): { allowed: boolean; reason: 'already_owned' | 'expired_renewal' | null } {
  const existing = owned.find((item) => item.assetId === asset.id);
  if (!existing) return { allowed: true, reason: null };
  if (existing.expiresAt === null) return { allowed: false, reason: 'already_owned' };
  if (existing.expiresAt > nowIso) return { allowed: false, reason: 'already_owned' };
  return { allowed: true, reason: 'expired_renewal' };
}

// 限时商品到期时间：duration_days 为空表示永久（null）
export function computeExpiresAt(acquiredAtIso: string, durationDays: number | null): string | null {
  if (durationDays === null || durationDays <= 0) return null;
  const acquired = new Date(acquiredAtIso).getTime();
  return new Date(acquired + durationDays * 24 * 60 * 60 * 1000).toISOString();
}

export function isInventoryItemActive(expiresAt: string | null, nowIso: string): boolean {
  return expiresAt === null || expiresAt > nowIso;
}

// 订单状态机：只允许显式登记的迁移，拒绝任何未授权跳变
const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['paid', 'failed', 'cancelled'],
  failed: ['paid', 'cancelled'],
  paid: ['refunded', 'partially_refunded'],
  cancelled: [],
  refunded: [],
  partially_refunded: ['refunded'],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  if (!ORDER_STATUSES.includes(from) || !ORDER_STATUSES.includes(to)) return false;
  return ORDER_TRANSITIONS[from].includes(to);
}

export function isPayableOrder(status: OrderStatus): boolean {
  return status === 'pending' || status === 'failed';
}

export function isTerminalOrder(status: OrderStatus): boolean {
  return status === 'cancelled' || status === 'refunded';
}

// 模拟支付结果：仅用于 Mock 通道，UI 必须显式标注"模拟支付"
export type MockSettleOutcome = 'succeeded' | 'failed';

export function mockFailReason(): string {
  return 'Mock 通道模拟扣款失败（测试用，不产生真实交易）';
}

export function rarityLabel(rarity: AssetRarity): string {
  const labels: Record<AssetRarity, string> = {
    common: '普通',
    rare: '稀有',
    epic: '史诗',
    limited: '限定',
  };
  return labels[rarity];
}

export function categoryLabel(category: ShopAssetDto['category']): string {
  const labels: Record<ShopAssetDto['category'], string> = {
    agent: 'Agent 形象',
    scene: '场景资产',
    social_fx: '社交特效',
  };
  return labels[category];
}

export function slotLabel(slot: AssetSlot): string {
  const labels: Record<AssetSlot, string> = {
    outfit: '服装',
    hair: '发型',
    accessory: '配饰',
    emote: '动作表情',
    house_exterior: '住宅外观',
    wallpaper: '壁纸',
    furniture: '家具',
    garden: '庭院',
    chat_bubble: '聊天气泡',
    entrance_fx: '入场动画',
    city_badge: '身份标识',
    namecard: '名片',
  };
  return labels[slot];
}

export function orderStatusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    pending: '待支付',
    paid: '已支付',
    failed: '支付失败',
    cancelled: '已取消',
    refunded: '已退款',
    partially_refunded: '部分退款',
  };
  return labels[status];
}
