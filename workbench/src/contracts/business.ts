// ABOUTME: Business Agent 与 Auto B2P Trade 跨端数据契约与运行时校验；浏览器侧不导入任何 Node 或 Host SDK。
// HTTP/JSON 一律按 unknown 校验后再访问字段，snake_case 行结构在仓储层映射为 camelCase DTO。

import { MAX_ROUNDS } from './simcity.ts';

// 场景对话单场不超过 30 轮（与市民对话同一上限）；Auto B2P 自主沟通限定 8 条消息的有限轮次
export const BA_MAX_ROUNDS = MAX_ROUNDS;
export const B2P_MAX_ROUNDS = 8;

export const BA_OWNER_TYPES = ['seed', 'merchant'] as const;
export type BaOwnerType = (typeof BA_OWNER_TYPES)[number];

// 0.10.0 起新增 fitness（武道健身工坊）：枚举追加在末尾，历史行不存该值，向后兼容
export const BA_CATEGORIES = ['restaurant', 'bookstore', 'cinema', 'hospital', 'cafe', 'life_service', 'fitness'] as const;
export type BaCategory = (typeof BA_CATEGORIES)[number];

// 与 AssetPreview 图案枚举保持一致，像素 Logo/照片不依赖外部图片资源
export const BA_LOGO_PATTERNS = ['blocks', 'stripes', 'star', 'bubble', 'roof', 'badge'] as const;
export type BaLogoPattern = (typeof BA_LOGO_PATTERNS)[number];

// 商家可自主配置的 7 项 Business Agent 行为开关
export const BA_BEHAVIOR_KEYS = [
  'autoIntro',
  'answerQuestions',
  'recommendProducts',
  'publishEvents',
  'offerCoupons',
  'acceptBookings',
  'trackStats',
] as const;
export type BaBehaviorKey = (typeof BA_BEHAVIOR_KEYS)[number];

export interface BaBehaviorConfig {
  autoIntro: boolean;          // 自动介绍店铺
  answerQuestions: boolean;    // 回答商品与服务相关问题
  recommendProducts: boolean;  // 推荐适合客户的商品
  publishEvents: boolean;      // 发布线下活动
  offerCoupons: boolean;       // 提供优惠券
  acceptBookings: boolean;     // 接收预约和活动报名
  trackStats: boolean;         // 统计客户互动与转化
}

export const DEFAULT_BEHAVIOR: BaBehaviorConfig = {
  autoIntro: true,
  answerQuestions: true,
  recommendProducts: true,
  publishEvents: true,
  offerCoupons: true,
  acceptBookings: true,
  trackStats: true,
};

export const BA_CATALOG_KINDS = ['product', 'service'] as const;
export type BaCatalogKind = (typeof BA_CATALOG_KINDS)[number];

export const BA_COUPON_KINDS = ['coupon', 'event'] as const;
export type BaCouponKind = (typeof BA_COUPON_KINDS)[number];

export const BA_COUPON_STATUSES = ['active', 'paused', 'ended'] as const;
export type BaCouponStatus = (typeof BA_COUPON_STATUSES)[number];

export const BA_AGENT_STATUSES = ['active', 'paused'] as const;
export type BaAgentStatus = (typeof BA_AGENT_STATUSES)[number];

// 内置 Business Agent 的在场模式（演示态派生字段，不写库，由 business-sim 按时间桶确定性推导）：
// auto=Business Agent 自动托管；offline=商家离线，对话/预约/B2P 匹配暂不可用；human=真人店主在线，走真人对话通道
export const BA_PRESENCE_MODES = ['auto', 'offline', 'human'] as const;
export type BaPresenceMode = (typeof BA_PRESENCE_MODES)[number];

export const BA_CONVERSATION_KINDS = ['scene', 'b2p'] as const;
export type BaConversationKind = (typeof BA_CONVERSATION_KINDS)[number];

export const BA_MESSAGE_SENDERS = ['ba', 'pa', 'user'] as const;
export type BaMessageSender = (typeof BA_MESSAGE_SENDERS)[number];

// 引擎层统一消息形状：对话持久化行（BaMessageDto）在路由层映射为本结构后传给对话引擎
export interface BaEngineMessage {
  speaker: BaMessageSender;
  text: string;
}

export const B2P_OPPORTUNITY_STATUSES = [
  'pending', 'viewed', 'favorited', 'coupon_claimed', 'booked', 'ignored', 'blocked',
] as const;
export type B2pOpportunityStatus = (typeof B2P_OPPORTUNITY_STATUSES)[number];

// Step 4 用户确认动作：查看详情、收藏商家、领取优惠券、预约活动、邀请匹配对象、忽略、屏蔽
export const B2P_ACTIONS = ['view', 'favorite', 'claim_coupon', 'book', 'invite', 'ignore', 'block'] as const;
export type B2pAction = (typeof B2P_ACTIONS)[number];

export const BA_BOOKING_STATUSES = ['requested', 'confirmed', 'cancelled'] as const;
export type BaBookingStatus = (typeof BA_BOOKING_STATUSES)[number];

export const BA_INTERACTION_EVENTS = [
  'scene_start', 'b2p_run', 'agent_view', 'favorite', 'unfavorite',
  'coupon_claim', 'booking_create', 'invite', 'ignore', 'block',
] as const;
export type BaInteractionEvent = (typeof BA_INTERACTION_EVENTS)[number];

// ===== DTO =====

export interface BaPhotoCardDto {
  color: string;
  pattern: string;
  caption: string;
}

export interface BaCatalogItemDto {
  id: string;
  baId: string;
  kind: BaCatalogKind;
  name: string;
  description: string;
  priceMinor: number;
  currency: string;
  tags: string[];
  sortOrder: number;
}

export interface BaCouponDto {
  id: string;
  baId: string;
  kind: BaCouponKind;
  title: string;
  description: string;
  discountText: string;
  eventStartAt: string;
  eventEndAt: string;
  // NULL 表示不限名额
  capacity: number | null;
  status: BaCouponStatus;
  sortOrder: number;
  claimed: boolean;
  claimedCount: number;
}

export interface BusinessAgentDto {
  id: string;
  ownerType: BaOwnerType;
  name: string;
  brand: string;
  logoColor: string;
  logoPattern: string;
  category: BaCategory;
  location: string;
  intro: string;
  priceMin: number;
  priceMax: number;
  currency: string;
  businessHours: string;
  promotion: string;
  status: BaAgentStatus;
  // 演示态派生字段：不写库，由 business-sim 按时间桶确定性推导（见 BA_PRESENCE_MODES 注释）
  presenceMode: BaPresenceMode;
  behavior: BaBehaviorConfig;
  isFavorited: boolean;
  catalogCount: number;
  couponCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessAgentDetailDto extends BusinessAgentDto {
  photoCards: BaPhotoCardDto[];
  targetCustomers: string[];
  contact: string;
  bookingMethods: string[];
  catalog: BaCatalogItemDto[];
  coupons: BaCouponDto[];
}

export interface BaMessageDto {
  id: string;
  conversationId: string;
  senderKind: BaMessageSender;
  speakerName: string;
  content: string;
  round: number;
  createdAt: string;
}

export interface BaConversationDto {
  id: string;
  kind: BaConversationKind;
  // auto=Agent 托管推进；human=真人逐句发言；b2p 自主沟通固定 auto
  mode: 'auto' | 'human';
  baId: string;
  baName: string;
  profileId: string;
  rounds: number;
  maxRounds: number;
  status: 'active' | 'completed';
  engine: 'llm' | 'local';
  topic: string;
  createdAt: string;
  updatedAt: string;
  messages: BaMessageDto[];
}

export interface B2pOpportunityDto {
  id: string;
  baId: string;
  baName: string;
  brand: string;
  logoColor: string;
  logoPattern: string;
  conversationId: string;
  couponId: string;
  couponTitle: string;
  title: string;
  summary: string;
  matchScore: number;
  reasons: string[];
  status: B2pOpportunityStatus;
  inviteCitizenId: string;
  inviteCreatedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface BaBookingDto {
  id: string;
  baId: string;
  baName: string;
  couponId: string;
  subject: string;
  contactNote: string;
  status: BaBookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BaStatsDto {
  baId: string;
  interactionCount: number;
  conversationCount: number;
  b2pCount: number;
  viewCount: number;
  favoriteCount: number;
  couponClaimCount: number;
  bookingCount: number;
  blockedCount: number;
  conversionRate: number;
}

export interface B2pRunResultDto {
  conversation: BaConversationDto;
  opportunity: B2pOpportunityDto;
  matchScore: number;
  reasons: string[];
}

// ===== 商铺在场实况（去场所化：PA 自由游走，按时间桶推导进店/入座/对话三态）=====

export const SHOP_PRESENCE_STATES = ['seated', 'talking'] as const;
export type ShopPresenceState = (typeof SHOP_PRESENCE_STATES)[number];

// 店内访客：市民公开摘要 + 店内状态（seated=入座 / talking=与 Business Agent 对话）+ 对方本人在线状态
export interface ShopVisitorDto {
  citizenId: string;
  name: string;
  avatarColor: string;
  occupation: string;
  intro: string;
  state: ShopPresenceState;
  ownerOnline: boolean;
}

export interface ShopPresenceDto {
  baId: string;
  serverTime: string;
  visitors: ShopVisitorDto[];
}

// ===== 请求体契约 =====

export interface BaCatalogItemInput {
  kind: BaCatalogKind;
  name: string;
  description: string;
  priceMinor: number;
  tags: string[];
}

export interface BaCouponInput {
  kind: BaCouponKind;
  title: string;
  description: string;
  discountText: string;
  eventStartAt: string;
  eventEndAt: string;
  capacity: number | null;
}

export interface BaPhotoCardInput {
  color: string;
  pattern: BaLogoPattern;
  caption: string;
}

export interface BaUpsertRequestDto {
  name: string;
  brand: string;
  category: BaCategory;
  logoColor: string;
  logoPattern: BaLogoPattern;
  location: string;
  intro: string;
  photoCards: BaPhotoCardInput[];
  priceMin: number;
  priceMax: number;
  businessHours: string;
  promotion: string;
  targetCustomers: string[];
  contact: string;
  bookingMethods: string[];
  behavior: BaBehaviorConfig;
  catalog: BaCatalogItemInput[];
  coupons: BaCouponInput[];
}

export interface BaSceneStartDto {
  mode: 'auto' | 'human';
}

export interface BaHumanMessageDto {
  content: string;
}

export interface B2pActionRequestDto {
  action: B2pAction;
  citizenId?: string;
  subject?: string;
  contactNote?: string;
}

export interface BookingCreateRequestDto {
  subject: string;
  contactNote: string;
  couponId: string;
}

export interface BaStatusUpdateDto {
  status: BaAgentStatus;
}

// ===== 运行时守卫 =====

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function isNonNegativeInt(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0;
}

function boundedString(value: unknown, max: number): boolean {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}

function optionalText(value: unknown, max: number): boolean {
  return value === undefined || (typeof value === 'string' && value.length <= max);
}

function stringList(value: unknown, maxItems: number, maxItemLength: number): value is string[] {
  return Array.isArray(value)
    && value.length <= maxItems
    && value.every((item) => typeof item === 'string' && item.trim().length > 0 && item.trim().length <= maxItemLength);
}

export function isBaBehaviorConfig(value: unknown): value is BaBehaviorConfig {
  if (!isRecord(value)) return false;
  return BA_BEHAVIOR_KEYS.every((key) => typeof value[key] === 'boolean');
}

function isPhotoCardInput(value: unknown): value is BaPhotoCardInput {
  if (!isRecord(value)) return false;
  return boundedString(value.color, 16)
    && isOneOf(BA_LOGO_PATTERNS, value.pattern)
    && boundedString(value.caption, 40);
}

function isCatalogItemInput(value: unknown): value is BaCatalogItemInput {
  if (!isRecord(value)) return false;
  return isOneOf(BA_CATALOG_KINDS, value.kind)
    && boundedString(value.name, 60)
    && optionalText(value.description, 200)
    && isNonNegativeInt(value.priceMinor)
    && (value.tags === undefined || stringList(value.tags, 8, 20));
}

function isCouponInput(value: unknown): value is BaCouponInput {
  if (!isRecord(value)) return false;
  if (!isOneOf(BA_COUPON_KINDS, value.kind) || !boundedString(value.title, 60)) return false;
  if (!optionalText(value.description, 200) || !optionalText(value.discountText, 60)) return false;
  if (!optionalText(value.eventStartAt, 40) || !optionalText(value.eventEndAt, 40)) return false;
  if (value.capacity !== null && value.capacity !== undefined && !isNonNegativeInt(value.capacity)) return false;
  return true;
}

// 商家入驻/编辑请求：名称与类别为必填，其余字段有长度与枚举边界
export function isBaUpsertRequest(value: unknown): value is BaUpsertRequestDto {
  if (!isRecord(value)) return false;
  if (!boundedString(value.name, 60)) return false;
  if (!isOneOf(BA_CATEGORIES, value.category)) return false;
  if (!optionalText(value.brand, 60) || !optionalText(value.location, 120) || !optionalText(value.intro, 600)) return false;
  if (!optionalText(value.businessHours, 80) || !optionalText(value.promotion, 300) || !optionalText(value.contact, 120)) return false;
  if (value.logoColor !== undefined && !boundedString(value.logoColor, 16)) return false;
  if (value.logoPattern !== undefined && !isOneOf(BA_LOGO_PATTERNS, value.logoPattern)) return false;
  if (!isNonNegativeInt(value.priceMin) || !isNonNegativeInt(value.priceMax)) return false;
  if (typeof value.priceMin === 'number' && typeof value.priceMax === 'number'
    && value.priceMax > 0 && value.priceMin > value.priceMax) return false;
  if (value.photoCards !== undefined && (!Array.isArray(value.photoCards) || value.photoCards.length > 6 || !value.photoCards.every(isPhotoCardInput))) return false;
  if (value.targetCustomers !== undefined && !stringList(value.targetCustomers, 12, 30)) return false;
  if (value.bookingMethods !== undefined && !stringList(value.bookingMethods, 8, 30)) return false;
  if (value.behavior !== undefined && !isBaBehaviorConfig(value.behavior)) return false;
  if (value.catalog !== undefined && (!Array.isArray(value.catalog) || value.catalog.length > 20 || !value.catalog.every(isCatalogItemInput))) return false;
  if (value.coupons !== undefined && (!Array.isArray(value.coupons) || value.coupons.length > 10 || !value.coupons.every(isCouponInput))) return false;
  return true;
}

export function isBaSceneStart(value: unknown): value is BaSceneStartDto {
  return isRecord(value) && (value.mode === 'auto' || value.mode === 'human');
}

export function isBaHumanMessage(value: unknown): value is BaHumanMessageDto {
  return isRecord(value) && boundedString(value.content, 500);
}

export function isB2pActionRequest(value: unknown): value is B2pActionRequestDto {
  if (!isRecord(value) || !isOneOf(B2P_ACTIONS, value.action)) return false;
  if (!optionalText(value.citizenId, 64) || !optionalText(value.subject, 100) || !optionalText(value.contactNote, 300)) return false;
  // 邀请动作必须携带有效市民 ID
  if (value.action === 'invite' && asString(value.citizenId).length === 0) return false;
  return true;
}

export function isBookingCreateRequest(value: unknown): value is BookingCreateRequestDto {
  if (!isRecord(value) || !boundedString(value.subject, 100)) return false;
  return optionalText(value.contactNote, 300) && optionalText(value.couponId, 64);
}

export function isBaStatusUpdate(value: unknown): value is BaStatusUpdateDto {
  return isRecord(value) && isOneOf(BA_AGENT_STATUSES, value.status);
}

// ===== DTO 守卫（测试与封面契约复用）=====

export function isBusinessAgentDto(value: unknown): value is BusinessAgentDto {
  if (!isRecord(value)) return false;
  return isOneOf(BA_OWNER_TYPES, value.ownerType)
    && isOneOf(BA_CATEGORIES, value.category)
    && isOneOf(BA_AGENT_STATUSES, value.status)
    && isOneOf(BA_PRESENCE_MODES, value.presenceMode)
    && isBaBehaviorConfig(value.behavior)
    && typeof value.isFavorited === 'boolean'
    && typeof value.priceMin === 'number'
    && typeof value.priceMax === 'number'
    && boundedString(value.name, 60);
}

export function isBaConversationDto(value: unknown): value is BaConversationDto {
  if (!isRecord(value)) return false;
  return isOneOf(BA_CONVERSATION_KINDS, value.kind)
    && (value.mode === 'auto' || value.mode === 'human')
    && (value.status === 'active' || value.status === 'completed')
    && (value.engine === 'llm' || value.engine === 'local')
    && typeof value.rounds === 'number'
    && typeof value.maxRounds === 'number'
    && Array.isArray(value.messages)
    && asString(value.id).length > 0;
}

export function isB2pOpportunityDto(value: unknown): value is B2pOpportunityDto {
  if (!isRecord(value)) return false;
  return isOneOf(B2P_OPPORTUNITY_STATUSES, value.status)
    && typeof value.matchScore === 'number'
    && Array.isArray(value.reasons)
    && asString(value.id).length > 0;
}

export function isBaBookingDto(value: unknown): value is BaBookingDto {
  if (!isRecord(value)) return false;
  return isOneOf(BA_BOOKING_STATUSES, value.status)
    && boundedString(value.subject, 100)
    && asString(value.id).length > 0;
}

export function isBaStatsDto(value: unknown): value is BaStatsDto {
  if (!isRecord(value)) return false;
  return ['interactionCount', 'conversationCount', 'b2pCount', 'viewCount', 'favoriteCount',
    'couponClaimCount', 'bookingCount', 'blockedCount', 'conversionRate']
    .every((key) => typeof value[key] === 'number');
}

// 商铺在场实况守卫：baId/时间戳为字符串，visitors 必须是数组且逐项满足枚举与字段类型
export function isShopVisitorDto(value: unknown): value is ShopVisitorDto {
  if (!isRecord(value)) return false;
  return isOneOf(SHOP_PRESENCE_STATES, value.state)
    && boundedString(value.citizenId, 64)
    && boundedString(value.name, 60)
    && typeof value.avatarColor === 'string'
    && typeof value.occupation === 'string'
    && typeof value.intro === 'string'
    && typeof value.ownerOnline === 'boolean';
}

export function isShopPresenceDto(value: unknown): value is ShopPresenceDto {
  if (!isRecord(value)) return false;
  return boundedString(value.baId, 64)
    && typeof value.serverTime === 'string' && value.serverTime.trim().length > 0
    && Array.isArray(value.visitors) && value.visitors.every(isShopVisitorDto);
}
