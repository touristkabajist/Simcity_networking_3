// ABOUTME: 浏览器侧展示格式化：金额、枚举中文标签与售卖资格文案；纯函数，不依赖 Node/Host SDK。

import type {
  AssetCategory,
  AssetRarity,
  AssetSlot,
  OrderStatus,
  OrderType,
  TokenMeterSource,
  TokenUsageFeature,
} from '../contracts/monetization';

// 人民币分 -> 展示字符串，与服务端 commerce-rules.formatMoney 保持同一口径
export function formatMoney(amountMinor: number, currency: string): string {
  if (!Number.isFinite(amountMinor) || amountMinor < 0) return '¥0.00';
  const symbol = currency === 'CNY' ? '¥' : `${currency} `;
  return `${symbol}${(amountMinor / 100).toFixed(2)}`;
}

const RARITY_LABELS: Record<AssetRarity, string> = {
  common: '普通',
  rare: '稀有',
  epic: '史诗',
  limited: '限定',
};

const CATEGORY_LABELS: Record<AssetCategory, string> = {
  agent: 'Agent 形象',
  scene: '场景资产',
  social_fx: '社交特效',
};

const SLOT_LABELS: Record<AssetSlot, string> = {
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

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: '待支付',
  paid: '已支付',
  failed: '支付失败',
  cancelled: '已取消',
  refunded: '已退款',
  partially_refunded: '部分退款',
};

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  asset_purchase: '数字资产',
  vip_purchase: '会员开通',
};

export function rarityLabel(rarity: AssetRarity): string {
  return RARITY_LABELS[rarity];
}

export function categoryLabel(category: AssetCategory): string {
  return CATEGORY_LABELS[category];
}

export function slotLabel(slot: AssetSlot): string {
  return SLOT_LABELS[slot];
}

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS_LABELS[status];
}

export function orderTypeLabel(type: OrderType): string {
  return ORDER_TYPE_LABELS[type];
}

export function availabilityReasonLabel(reason: 'off_sale' | 'not_started' | 'window_closed'): string {
  if (reason === 'not_started') return '未开售';
  if (reason === 'window_closed') return '售卖已结束';
  return '已停售';
}

export function shortDate(iso: string): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

const TOKEN_FEATURE_LABELS: Record<TokenUsageFeature, string> = {
  chat_a2a: 'Agent 对 Agent',
  chat_r2a: '真人对 Agent',
  chat_r2r: '真人对真人',
  portrait: '入驻画像',
};

const METER_SOURCE_LABELS: Record<TokenMeterSource, string> = {
  host: '宿主计量',
  estimated: '本地估算',
};

export function tokenFeatureLabel(feature: TokenUsageFeature): string {
  return TOKEN_FEATURE_LABELS[feature] ?? feature;
}

export function meterSourceLabel(source: TokenMeterSource): string {
  return METER_SOURCE_LABELS[source] ?? source;
}

export function formatTokenCount(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString('zh-CN') : '0';
}

// 年月日筛选的人类可读描述，用于删除确认弹窗
export function tokenFilterText(filter: { year: number | null; month: number | null; day: number | null }): string {
  if (filter.year === null) return '全部日期';
  const yearText = `${filter.year} 年`;
  if (filter.month === null) return yearText;
  const monthText = `${yearText}${String(filter.month).padStart(2, '0')} 月`;
  if (filter.day === null) return monthText;
  return `${monthText}${String(filter.day).padStart(2, '0')} 日`;
}
