// ABOUTME: Business Agent 模块浏览器侧展示格式化：枚举中文标签与价格区间；纯函数，不依赖 Node/Host SDK。

import type {
  BaBehaviorKey,
  BaBookingStatus,
  BaCategory,
  BaCouponKind,
  BaPresenceMode,
  B2pOpportunityStatus,
  ShopPresenceState,
} from '../contracts/business';
import { formatMoney } from './commerce-format.ts';

// 地理位置展示净化：剥离已下线的「XX 街区」楼栋后缀（全/半角括号），保留街道地址本身；
// 种子数据中的街区后缀随场所概念下线而失效，用户自建文本不受影响
const DISTRICT_SUFFIX_PATTERN = /[（(][^（）()]*街区[^（）()]*[）)]/g;

export function locationDisplay(location: string): string {
  return location.replace(DISTRICT_SUFFIX_PATTERN, '').replace(/\s{2,}/g, ' ').trim();
}

// 0.10.0：hospital 机器标识保留（历史数据兼容），展示层改为康养休闲，金苹果健康站不再表达医疗诊断；
// 新增 fitness 武道健身类别（红石铁馆健身工坊）
const CATEGORY_LABELS: Record<BaCategory, string> = {
  restaurant: '餐饮美食',
  bookstore: '书店阅读',
  cinema: '影视娱乐',
  hospital: '康养休闲',
  cafe: '咖啡休闲',
  life_service: '生活服务',
  fitness: '武道健身',
};

const COUPON_KIND_LABELS: Record<BaCouponKind, string> = {
  coupon: '优惠券',
  event: '线下活动',
};

const OPPORTUNITY_STATUS_LABELS: Record<B2pOpportunityStatus, string> = {
  pending: '待确认',
  viewed: '已查看',
  favorited: '已收藏',
  coupon_claimed: '已领券',
  booked: '已预约',
  ignored: '已忽略',
  blocked: '已屏蔽',
};

const BOOKING_STATUS_LABELS: Record<BaBookingStatus, string> = {
  requested: '待确认',
  confirmed: '已确认',
  cancelled: '已取消',
};

const BEHAVIOR_LABELS: Record<BaBehaviorKey, string> = {
  autoIntro: '自动介绍店铺',
  answerQuestions: '回答商品与服务问题',
  recommendProducts: '推荐适合客户的商品',
  publishEvents: '发布线下活动',
  offerCoupons: '提供优惠券',
  acceptBookings: '接收预约和活动报名',
  trackStats: '统计客户互动与转化',
};

// 内置 Business Agent 在场模式：自动托管（金）/ 真人在线（草绿）/ 离线（石头灰），与地图状态点同语义
const PRESENCE_LABELS: Record<BaPresenceMode, string> = {
  auto: '自动托管',
  offline: '离线',
  human: '真人在线',
};

export function baPresenceLabel(mode: BaPresenceMode): string {
  return PRESENCE_LABELS[mode] ?? mode;
}

export function baPresenceTone(mode: BaPresenceMode): 'grass' | 'gold' | 'stone' {
  if (mode === 'human') return 'grass';
  if (mode === 'offline') return 'stone';
  return 'gold';
}

// 店内 PA 状态中文文案：seated=入座停留，talking=正与 Business Agent 对话
const SHOP_PRESENCE_STATE_LABELS: Record<ShopPresenceState, string> = {
  seated: '落座中',
  talking: '与 Business Agent 对话中',
};

export function shopPresenceStateLabel(state: ShopPresenceState): string {
  return SHOP_PRESENCE_STATE_LABELS[state] ?? state;
}

export function baCategoryLabel(category: BaCategory): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function couponKindLabel(kind: BaCouponKind): string {
  return COUPON_KIND_LABELS[kind] ?? kind;
}

export function opportunityStatusLabel(status: B2pOpportunityStatus): string {
  return OPPORTUNITY_STATUS_LABELS[status] ?? status;
}

export function bookingStatusLabel(status: BaBookingStatus): string {
  return BOOKING_STATUS_LABELS[status] ?? status;
}

export function behaviorLabel(key: BaBehaviorKey): string {
  return BEHAVIOR_LABELS[key] ?? key;
}

// 价格区间：0 元下限表示免费起步，上下限相等时只展示单一价格
export function priceRangeLabel(min: number, max: number, currency: string): string {
  if (min <= 0 && max <= 0) return '到店咨询';
  if (min === max) return formatMoney(min, currency);
  if (min <= 0) return `${formatMoney(0, currency)} 起 · 最高 ${formatMoney(max, currency)}`;
  return `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`;
}
