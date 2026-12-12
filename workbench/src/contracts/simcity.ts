// ABOUTME: Simcity 跨端数据契约与运行时校验；浏览器与服务端共用，不依赖 Node 或 Host SDK。

export const MAX_ROUNDS = 30;
export const DEFAULT_MODEL_ID = 'doubao-seed-evolving';
export const CONSENT_VERSION = 'simcity-consent-v1';
export const PROFILE_ID = 'me';
// 市民社交对话的统一话题键：场所体系下线后对话不再按场所分题，conversations.topic 落此常量
export const SOCIAL_TOPIC = '日常社交';

export const PROFILE_STATUSES = ['online', 'auto', 'offline'] as const;
export type ProfileStatus = (typeof PROFILE_STATUSES)[number];

export const ACTION_MODES = ['agent', 'human'] as const;
export type ActionMode = (typeof ACTION_MODES)[number];

// 对话通道：a2a=孪生体对孪生体（默认），r2a=真人对对方孪生体，r2r=真人对真人
export const CHANNEL_MODES = ['a2a', 'r2a', 'r2r'] as const;
export type ChannelMode = (typeof CHANNEL_MODES)[number];

export const PRIVACY_KEYS = ['basic', 'hobbies', 'ideal', 'values'] as const;
export type PrivacyKey = (typeof PRIVACY_KEYS)[number];

export type ConversationMode = 'auto' | 'human';
export type ConversationStatus = 'active' | 'completed';
export type SenderKind = 'user' | 'twin' | 'citizen';
export type ChatEngine = 'llm' | 'local';

// 商业街区：地图上唯一的街区矩形，Business Agent 店铺在其中按网格固定落位
export interface CommercialDistrictDto {
  name: string;
  // 全部为地图容器内的百分比坐标（0-100），浏览器与服务端共用同一套布局常量
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapCitizenDto extends CitizenSummaryDto {
  // 实时模拟位置（百分比坐标）与对方本人在线状态
  x: number;
  y: number;
  ownerOnline: boolean;
}

// 玩家本人在地图快照中的最小输入：身份、昵称与社交状态（位置由 city-sim 推导）
export interface MapSelfSummary {
  id: string;
  name: string;
  status: ProfileStatus;
}

export interface MapSelfDto extends MapSelfSummary {
  // 实时模拟位置（百分比坐标），与市民标记共用同一套百分比坐标系
  x: number;
  y: number;
}

export interface CityMapDto {
  serverTime: string;
  tickMs: number;
  commercialDistrict: CommercialDistrictDto;
  citizens: MapCitizenDto[];
  // 玩家本人位置标记；未入驻（无 profile）时为 null，前端不渲染
  self: MapSelfDto | null;
}

// 市民公开资料：在详情契约上附加对方本人在线状态

export type CitizenPublicDto = CitizenDetailDto & { ownerOnline: boolean };

export interface ChannelModeOptionDto {
  mode: ChannelMode;
  enabled: boolean;
  // 不可发起时的门禁原因（可发起为 null）
  reason: string | null;
}

export interface CitizenChatThreadDto {
  citizen: CitizenSummaryDto & { ownerOnline: boolean };
  selfOnline: boolean;
  modes: ChannelModeOptionDto[];
  conversations: ConversationDto[];
}

export interface TagDto {
  id: string;
  category: string;
  groupName: string;
  name: string;
}

// 标签精细来源：manual=手工添加，profile=自我介绍等主动资料提取，chat=真人聊天历史提取
export type TagOrigin = 'manual' | 'profile' | 'chat';

export interface ProfileTagDto extends TagDto {
  // 兼容语义：自动标签（含资料/聊天两个来源）与手工标签
  source: 'auto' | 'manual';
  origin: TagOrigin;
  isPublic: boolean;
}

export interface ProfileDto {
  id: string;
  name: string;
  occupation: string;
  hobbies: string;
  diet: string;
  birthDate: string;
  bioSex: string;
  psychoSex: string;
  orientation: string;
  valuesText: string;
  worldview: string;
  lifeView: string;
  whoAnswer: string;
  idealPartner: string;
  idealAnswer: string;
  portrait: string;
  // 出生时刻（HH:MM 24 小时制，空串为未填写）与出生地点（城市名，用于真太阳时近似校正）
  birthTime: string;
  birthPlace: string;
  privacy: Record<PrivacyKey, boolean>;
  status: ProfileStatus;
  actionMode: ActionMode;
  modelId: string;
  consent: boolean;
  consentedAt: string;
  createdAt: string;
  updatedAt: string;
  tags: ProfileTagDto[];
}

export interface CitizenSummaryDto {
  id: string;
  name: string;
  avatarColor: string;
  status: string;
  occupation: string;
  intro: string;
}

export interface CitizenDetailDto extends CitizenSummaryDto {
  hobbies: string;
  diet: string;
  birthDate: string;
  bioSex: string;
  orientation: string;
  valuesText: string;
  idealPartner: string;
  persona: Record<string, unknown>;
  tags: TagDto[];
  birthTime: string;
  birthPlace: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  senderKind: SenderKind;
  senderId: string;
  speakerName: string;
  content: string;
  round: number;
  createdAt: string;
}

export interface ConversationDto {
  id: string;
  mode: ConversationMode;
  channelMode: ChannelMode;
  citizenId: string;
  citizenName: string;
  profileId: string;
  rounds: number;
  maxRounds: number;
  status: ConversationStatus;
  engine: ChatEngine;
  topic: string;
  createdAt: string;
  updatedAt: string;
  messages: MessageDto[];
}

// 定向匹配的四维精细筛选条件（全部可选，多条件 AND 组合，空条件为全量排序）
export interface MatchFilterDto {
  // 兴趣标签 id 列表，市民命中任一即通过该条件
  tags: string[];
  interest: string;
  reading: string;
  diet: string;
  values: string;
}

export type MatchDimensionKey = 'interest' | 'reading' | 'diet' | 'values';

export interface MatchDimensionDto {
  key: MatchDimensionKey;
  label: string;
  score: number;
  note: string;
}

export type DestinyFacetKey = 'family' | 'innerChild' | 'hobby';

// 命理画像单项：自我介绍明确说明优先（source='self'），命理推演仅作内部参考且不覆盖用户信息
export interface DestinyFacetDto {
  key: DestinyFacetKey;
  label: string;
  selfText: string | null;
  destinyText: string;
  source: 'self' | 'destiny';
}

export interface DestinyReportDto {
  baziScore: number | null;
  baziReason: string | null;
  astrologyScore: number | null;
  astrologyReason: string | null;
  // 简化紫微契合：需要出生时刻，任一方缺失时刻为 null
  ziweiScore: number | null;
  ziweiReason: string | null;
  // 命理轨道合成分（按可用项重分配权重），生日缺失为 null
  destinyScore: number | null;
  myFacets: DestinyFacetDto[];
  theirFacets: DestinyFacetDto[];
}

export interface MatchScoreDto {
  citizenId: string;
  citizenName: string;
  avatarColor: string;
  total: number;
  // 显式定向匹配轨道（权重 70%）：加权标签 + 兴趣/阅读/饮食/价值观四维
  priorityScore: number;
  // 隐式命理匹配轨道（权重 30%）：八字 + 星盘 + 简化紫微；生日缺失为 null 且权重并入定向轨道
  destinyScore: number | null;
  dimensions: MatchDimensionDto[];
  destiny: DestinyReportDto;
  // 兼容字段：历史三维分数、共享标签与理由保留
  tagScore: number;
  baziScore: number | null;
  astrologyScore: number | null;
  sharedTags: string[];
  reasons: string[];
}

export interface MyTagOriginDto {
  id: string;
  name: string;
  groupName: string;
  origin: TagOrigin;
}

export interface MatchResponseDto {
  matches: MatchScoreDto[];
  generatedAt: string;
  filters: MatchFilterDto;
  myTagOrigins: MyTagOriginDto[];
  // 从市民饮食资料派生的可选筛选项（去重、保持出现顺序）
  availableDiets: string[];
}

export interface ModelOptionDto {
  id: string;
  source: string;
}

export interface ModelsDto {
  available: boolean;
  defaultModel: string;
  preferredModel: string;
  models: ModelOptionDto[];
}

export interface BootDto {
  app: { name: string; version: string };
  onboarding: { onboarded: boolean; consented: boolean };
  profile: ProfileDto | null;
  citizens: CitizenSummaryDto[];
  models: ModelsDto;
  tags: TagDto[];
}

export interface OnboardingWhoDto {
  name?: string;
  occupation?: string;
  hobbies?: string;
  diet?: string;
  birthDate?: string;
  bioSex?: string;
  psychoSex?: string;
  orientation?: string;
  values?: string;
  worldview?: string;
  lifeView?: string;
  birthTime?: string;
  birthPlace?: string;
  raw?: string;
}

export interface OnboardingSubmission {
  who: OnboardingWhoDto;
  ideal: string;
  consent: boolean;
}

export interface ProfileUpdateDto {
  name?: string;
  occupation?: string;
  hobbies?: string;
  diet?: string;
  birthDate?: string;
  bioSex?: string;
  psychoSex?: string;
  orientation?: string;
  valuesText?: string;
  worldview?: string;
  lifeView?: string;
  idealPartner?: string;
  birthTime?: string;
  birthPlace?: string;
}

export interface PrivacyUpdateDto {
  privacy: Partial<Record<PrivacyKey, boolean>>;
}

export interface StatusUpdateDto {
  status: ProfileStatus;
}

export interface ActionModeUpdateDto {
  actionMode: ActionMode;
}

export interface ModelUpdateDto {
  modelId: string;
}

export interface ChannelStartDto {
  channelMode: ChannelMode;
}

export interface HumanMessageDto {
  content: string;
}

export interface ApiErrorEnvelope {
  error: { code: string; message?: string };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

export function isOnboardingSubmission(value: unknown): value is OnboardingSubmission {
  if (!isRecord(value) || !isRecord(value.who)) return false;
  if (typeof value.ideal !== 'string' || !value.ideal.trim()) return false;
  return asBoolean(value.consent) === true || value.consent === true;
}

export function isProfileUpdate(value: unknown): value is ProfileUpdateDto {
  if (!isRecord(value)) return false;
  const allowed: (keyof ProfileUpdateDto)[] = [
    'name', 'occupation', 'hobbies', 'diet', 'birthDate', 'birthTime', 'birthPlace', 'bioSex', 'psychoSex',
    'orientation', 'valuesText', 'worldview', 'lifeView', 'idealPartner',
  ];
  return Object.keys(value).every((key) => allowed.includes(key as keyof ProfileUpdateDto)) &&
    Object.values(value).every((field) => typeof field === 'string');
}

export function isPrivacyUpdate(value: unknown): value is PrivacyUpdateDto {
  if (!isRecord(value) || !isRecord(value.privacy)) return false;
  return Object.entries(value.privacy).every(
    ([key, flag]) => (PRIVACY_KEYS as readonly string[]).includes(key) && typeof flag === 'boolean',
  );
}

export function isStatusUpdate(value: unknown): value is StatusUpdateDto {
  return isRecord(value) && isOneOf(PROFILE_STATUSES, value.status);
}

export function isActionModeUpdate(value: unknown): value is ActionModeUpdateDto {
  return isRecord(value) && isOneOf(ACTION_MODES, value.actionMode);
}

export function isModelUpdate(value: unknown): value is ModelUpdateDto {
  return isRecord(value) && typeof value.modelId === 'string' && value.modelId.trim().length > 0;
}

export function isChannelStart(value: unknown): value is ChannelStartDto {
  return isRecord(value) && isOneOf(CHANNEL_MODES, value.channelMode);
}

export function isHumanMessage(value: unknown): value is HumanMessageDto {
  return isRecord(value) && typeof value.content === 'string' && value.content.trim().length > 0;
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  return isRecord(value) && isRecord(value.error) && typeof value.error.code === 'string';
}

function isTagDto(value: unknown): value is TagDto {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.category === 'string' && typeof value.groupName === 'string';
}

function isCommercialDistrictDto(value: unknown): value is CommercialDistrictDto {
  return isRecord(value) && typeof value.name === 'string' && value.name.trim().length > 0
    && ['x', 'y', 'width', 'height'].every((key) => typeof value[key] === 'number');
}

function isMapCitizenDto(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.x === 'number' &&
    typeof value.y === 'number' && typeof value.ownerOnline === 'boolean';
}

function isMapSelfDto(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    isOneOf(PROFILE_STATUSES, value.status) &&
    typeof value.x === 'number' && typeof value.y === 'number';
}

// 实时地图响应与封面外的轮询接口共用同一结构校验
export function isCityMapDto(value: unknown): value is CityMapDto {
  if (!isRecord(value) || typeof value.serverTime !== 'string' || typeof value.tickMs !== 'number') return false;
  if (!isCommercialDistrictDto(value.commercialDistrict)) return false;
  if (!Array.isArray(value.citizens) || !value.citizens.every(isMapCitizenDto)) return false;
  // self 为必填字段：允许 null（未入驻），非 null 时必须通过本人标记守卫
  return value.self === null || isMapSelfDto(value.self);
}

function isProfileDto(value: unknown): value is ProfileDto {
  if (!isRecord(value) || value.id !== PROFILE_ID) return false;
  return isOneOf(PROFILE_STATUSES, value.status) && isOneOf(ACTION_MODES, value.actionMode) &&
    Array.isArray(value.tags) && value.tags.every((tag) => isRecord(tag) && isTagDto(tag));
}

// 封面演示数据与真实接口共用同一结构校验
export function isBootDto(value: unknown): value is BootDto {
  if (!isRecord(value) || !isRecord(value.app) || !isRecord(value.onboarding)) return false;
  if (typeof value.app.name !== 'string' || typeof value.app.version !== 'string') return false;
  if (typeof value.onboarding.onboarded !== 'boolean' || typeof value.onboarding.consented !== 'boolean') return false;
  if (value.profile !== null && !isProfileDto(value.profile)) return false;
  if (!Array.isArray(value.citizens)) return false;
  if (!Array.isArray(value.tags) || !value.tags.every((tag) => isRecord(tag) && isTagDto(tag))) return false;
  return isRecord(value.models) && typeof value.models.available === 'boolean';
}

export function normalizeOnboardingWho(value: Record<string, unknown>): OnboardingWhoDto {
  return {
    name: asString(value.name),
    occupation: asString(value.occupation),
    hobbies: asString(value.hobbies),
    diet: asString(value.diet),
    birthDate: asString(value.birthDate),
    bioSex: asString(value.bioSex),
    psychoSex: asString(value.psychoSex),
    orientation: asString(value.orientation),
    values: asString(value.values),
    worldview: asString(value.worldview),
    lifeView: asString(value.lifeView),
    birthTime: asString(value.birthTime),
    birthPlace: asString(value.birthPlace),
    raw: asString(value.raw),
  };
}
