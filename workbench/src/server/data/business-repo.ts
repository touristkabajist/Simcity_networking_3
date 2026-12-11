// ABOUTME: Business Agent 模块唯一 SQLite 访问层：商家档案/目录/券、Business Agent 对话、B2P 商机、预约、收藏与互动统计。
// 行结构（snake_case）在此映射为契约 DTO（camelCase），SQLite 输出统一经 as unknown as 双重断言收窄。

import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { PROFILE_ID } from '../../contracts/simcity.ts';
import {
  B2P_MAX_ROUNDS,
  BA_MAX_ROUNDS,
  DEFAULT_BEHAVIOR,
  type BaBehaviorConfig,
  type BaBookingDto,
  type BaCatalogItemDto,
  type BaConversationDto,
  type BaCouponDto,
  type BaEngineMessage,
  type BaMessageDto,
  type BaOwnerType,
  type BaPhotoCardDto,
  type BaStatsDto,
  type BaUpsertRequestDto,
  type B2pOpportunityDto,
  type B2pOpportunityStatus,
  type BusinessAgentDetailDto,
  type BusinessAgentDto,
} from '../../contracts/business.ts';
import { baPresenceModeAt } from '../../contracts/business-sim.ts';

interface AgentRow {
  id: string;
  owner_type: string;
  name: string;
  brand: string;
  logo_color: string;
  logo_pattern: string;
  category: string;
  location: string;
  intro: string;
  photo_cards_json: string;
  price_min: number;
  price_max: number;
  currency: string;
  business_hours: string;
  promotion: string;
  target_customers_json: string;
  contact: string;
  booking_methods_json: string;
  behavior_json: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface CatalogRow {
  id: string;
  ba_id: string;
  kind: string;
  name: string;
  description: string;
  price_minor: number;
  currency: string;
  tags_json: string;
  sort_order: number;
  created_at: string;
}

interface CouponRow {
  id: string;
  ba_id: string;
  kind: string;
  title: string;
  description: string;
  discount_text: string;
  event_start_at: string;
  event_end_at: string;
  capacity: number | null;
  status: string;
  sort_order: number;
  created_at: string;
}

interface BaConversationRow {
  id: string;
  kind: string;
  mode: string;
  ba_id: string;
  profile_id: string;
  rounds: number;
  max_rounds: number;
  status: string;
  engine: string;
  topic: string;
  created_at: string;
  updated_at: string;
}

interface BaMessageRow {
  id: string;
  conversation_id: string;
  sender_kind: string;
  speaker_name: string;
  content: string;
  round: number;
  created_at: string;
}

interface OpportunityRow {
  id: string;
  profile_id: string;
  ba_id: string;
  conversation_id: string;
  coupon_id: string;
  title: string;
  summary: string;
  match_score: number;
  reasons_json: string;
  status: string;
  invite_citizen_id: string;
  invite_created_at: string;
  created_at: string;
  updated_at: string;
}

interface BookingRow {
  id: string;
  ba_id: string;
  profile_id: string;
  coupon_id: string;
  subject: string;
  contact_note: string;
  status: string;
  created_at: string;
  updated_at: string;
}

function parseJsonArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function parsePhotoCards(raw: string): BaPhotoCardDto[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object')
      .map((item) => ({
        color: typeof item.color === 'string' ? item.color : '#f2c14e',
        pattern: typeof item.pattern === 'string' ? item.pattern : 'badge',
        caption: typeof item.caption === 'string' ? item.caption : '',
      }));
  } catch {
    return [];
  }
}

function parseBehavior(raw: string): BaBehaviorConfig {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      return {
        autoIntro: record.autoIntro === true,
        answerQuestions: record.answerQuestions === true,
        recommendProducts: record.recommendProducts === true,
        publishEvents: record.publishEvents === true,
        offerCoupons: record.offerCoupons === true,
        acceptBookings: record.acceptBookings === true,
        trackStats: record.trackStats === true,
      };
    }
  } catch {
    // 损坏 JSON 回退默认全开
  }
  return { ...DEFAULT_BEHAVIOR };
}

function newId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

// ===== 商家档案 =====

function countWhere(db: DatabaseSync, table: string, column: string, value: string): number {
  const row = db.prepare(`SELECT COUNT(*) AS total FROM ${table} WHERE ${column} = ?`).get(value) as { total: number };
  return row.total;
}

function listFavoriteIds(db: DatabaseSync): Set<string> {
  const rows = db.prepare('SELECT ba_id FROM ba_favorites WHERE profile_id = ?').all(PROFILE_ID) as Array<{ ba_id: string }>;
  return new Set(rows.map((row) => row.ba_id));
}

// 在场模式轮换只作用于种子商家：取一次全部种子 ID 供同批次 DTO 映射复用，避免 N+1 查询
function listSeedAgentIds(db: DatabaseSync): string[] {
  const rows = db.prepare("SELECT id FROM business_agents WHERE owner_type = 'seed' ORDER BY id").all() as Array<{ id: string }>;
  return rows.map((row) => row.id);
}

function mapAgentSummary(
  db: DatabaseSync,
  row: AgentRow,
  favorites: Set<string>,
  seedIds: readonly string[],
): BusinessAgentDto {
  return {
    id: row.id,
    ownerType: row.owner_type as BaOwnerType,
    name: row.name,
    brand: row.brand,
    logoColor: row.logo_color,
    logoPattern: row.logo_pattern,
    category: row.category as BusinessAgentDto['category'],
    location: row.location,
    intro: row.intro,
    priceMin: row.price_min,
    priceMax: row.price_max,
    currency: row.currency,
    businessHours: row.business_hours,
    promotion: row.promotion,
    status: row.status as BusinessAgentDto['status'],
    presenceMode: baPresenceModeAt(row.id, row.owner_type as BaOwnerType, seedIds, Date.now()),
    behavior: parseBehavior(row.behavior_json),
    isFavorited: favorites.has(row.id),
    catalogCount: countWhere(db, 'ba_catalog_items', 'ba_id', row.id),
    couponCount: countWhere(db, 'ba_coupons', 'ba_id', row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listAgents(db: DatabaseSync): BusinessAgentDto[] {
  const rows = db.prepare('SELECT * FROM business_agents ORDER BY id').all() as unknown as AgentRow[];
  const favorites = listFavoriteIds(db);
  const seedIds = listSeedAgentIds(db);
  return rows.map((row) => mapAgentSummary(db, row, favorites, seedIds));
}

export function getAgentRow(db: DatabaseSync, baId: string): AgentRow | undefined {
  return db.prepare('SELECT * FROM business_agents WHERE id = ?').get(baId) as AgentRow | undefined;
}

function mapCoupon(db: DatabaseSync, row: CouponRow): BaCouponDto {
  const claimedRow = db.prepare(
    'SELECT id FROM ba_coupon_claims WHERE coupon_id = ? AND profile_id = ? LIMIT 1',
  ).get(row.id, PROFILE_ID);
  const claimedCount = countWhere(db, 'ba_coupon_claims', 'coupon_id', row.id);
  return {
    id: row.id,
    baId: row.ba_id,
    kind: row.kind as BaCouponDto['kind'],
    title: row.title,
    description: row.description,
    discountText: row.discount_text,
    eventStartAt: row.event_start_at,
    eventEndAt: row.event_end_at,
    capacity: row.capacity,
    status: row.status as BaCouponDto['status'],
    sortOrder: row.sort_order,
    claimed: Boolean(claimedRow),
    claimedCount,
  };
}

function listCoupons(db: DatabaseSync, baId: string): BaCouponDto[] {
  const rows = db.prepare('SELECT * FROM ba_coupons WHERE ba_id = ? ORDER BY sort_order, id').all(baId) as unknown as CouponRow[];
  return rows.map((row) => mapCoupon(db, row));
}

function listCatalog(db: DatabaseSync, baId: string): BaCatalogItemDto[] {
  const rows = db.prepare('SELECT * FROM ba_catalog_items WHERE ba_id = ? ORDER BY sort_order, id').all(baId) as unknown as CatalogRow[];
  return rows.map((row) => ({
    id: row.id,
    baId: row.ba_id,
    kind: row.kind as BaCatalogItemDto['kind'],
    name: row.name,
    description: row.description,
    priceMinor: row.price_minor,
    currency: row.currency,
    tags: parseJsonArray(row.tags_json),
    sortOrder: row.sort_order,
  }));
}

export function getAgentDetail(db: DatabaseSync, baId: string): BusinessAgentDetailDto | null {
  const row = getAgentRow(db, baId);
  if (!row) return null;
  const summary = mapAgentSummary(db, row, listFavoriteIds(db), listSeedAgentIds(db));
  return {
    ...summary,
    photoCards: parsePhotoCards(row.photo_cards_json),
    targetCustomers: parseJsonArray(row.target_customers_json),
    contact: row.contact,
    bookingMethods: parseJsonArray(row.booking_methods_json),
    catalog: listCatalog(db, baId),
    coupons: listCoupons(db, baId),
  };
}

function replaceChildRows(db: DatabaseSync, baId: string, input: BaUpsertRequestDto, now: string): void {
  // 目录无入站外键，整组替换
  db.prepare('DELETE FROM ba_catalog_items WHERE ba_id = ?').run(baId);
  input.catalog.forEach((item, index) => {
    db.prepare(
      `INSERT INTO ba_catalog_items (id, ba_id, kind, name, description, price_minor, currency, tags_json, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'CNY', ?, ?, ?)`,
    ).run(newId('bac'), baId, item.kind, item.name, item.description, item.priceMinor, JSON.stringify(item.tags), index + 1, now);
  });

  // 已领取的券保留为历史凭证，仅替换未被领取的券，避免破坏领券记录
  db.prepare('DELETE FROM ba_coupons WHERE ba_id = ? AND id NOT IN (SELECT coupon_id FROM ba_coupon_claims)').run(baId);
  input.coupons.forEach((coupon, index) => {
    db.prepare(
      `INSERT INTO ba_coupons (id, ba_id, kind, title, description, discount_text, event_start_at, event_end_at, capacity, status, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    ).run(
      newId('bcp'), baId, coupon.kind, coupon.title, coupon.description, coupon.discountText,
      coupon.eventStartAt, coupon.eventEndAt, coupon.capacity, index + 1, now,
    );
  });
}

export function createAgent(db: DatabaseSync, input: BaUpsertRequestDto, now: string): BusinessAgentDetailDto {
  const id = newId('ba');
  db.prepare(
    `INSERT INTO business_agents
      (id, owner_type, name, brand, logo_color, logo_pattern, category, location, intro,
       photo_cards_json, price_min, price_max, currency, business_hours, promotion,
       target_customers_json, contact, booking_methods_json, behavior_json, status, created_at, updated_at)
     VALUES (?, 'merchant', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CNY', ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
  ).run(
    id,
    input.name,
    input.brand,
    input.logoColor,
    input.logoPattern,
    input.category,
    input.location,
    input.intro,
    JSON.stringify(input.photoCards),
    input.priceMin,
    input.priceMax,
    input.businessHours,
    input.promotion,
    JSON.stringify(input.targetCustomers),
    input.contact,
    JSON.stringify(input.bookingMethods),
    JSON.stringify(input.behavior),
    now,
    now,
  );
  replaceChildRows(db, id, input, now);
  return getAgentDetail(db, id)!;
}

export function updateAgent(db: DatabaseSync, baId: string, input: BaUpsertRequestDto, now: string): BusinessAgentDetailDto | null {
  const row = getAgentRow(db, baId);
  if (!row) return null;
  db.prepare(
    `UPDATE business_agents SET
      name = ?, brand = ?, logo_color = ?, logo_pattern = ?, category = ?, location = ?, intro = ?,
      photo_cards_json = ?, price_min = ?, price_max = ?, business_hours = ?, promotion = ?,
      target_customers_json = ?, contact = ?, booking_methods_json = ?, behavior_json = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    input.name,
    input.brand,
    input.logoColor,
    input.logoPattern,
    input.category,
    input.location,
    input.intro,
    JSON.stringify(input.photoCards),
    input.priceMin,
    input.priceMax,
    input.businessHours,
    input.promotion,
    JSON.stringify(input.targetCustomers),
    input.contact,
    JSON.stringify(input.bookingMethods),
    JSON.stringify(input.behavior),
    now,
    baId,
  );
  replaceChildRows(db, baId, input, now);
  return getAgentDetail(db, baId);
}

export function setAgentStatus(db: DatabaseSync, baId: string, status: 'active' | 'paused', now: string): void {
  db.prepare('UPDATE business_agents SET status = ?, updated_at = ? WHERE id = ?').run(status, now, baId);
}

// ===== 收藏 =====

export function favoriteAgent(db: DatabaseSync, baId: string, now: string): void {
  db.prepare(
    'INSERT OR IGNORE INTO ba_favorites (ba_id, profile_id, created_at) VALUES (?, ?, ?)',
  ).run(baId, PROFILE_ID, now);
}

export function unfavoriteAgent(db: DatabaseSync, baId: string): void {
  db.prepare('DELETE FROM ba_favorites WHERE ba_id = ? AND profile_id = ?').run(baId, PROFILE_ID);
}

// ===== 优惠券领取 =====

export type ClaimResult =
  | { ok: true; coupon: BaCouponDto }
  | { ok: false; reason: 'not_found' | 'inactive' | 'exhausted' | 'already_claimed' };

export function claimCoupon(db: DatabaseSync, couponId: string, now: string): ClaimResult {
  const coupon = db.prepare('SELECT * FROM ba_coupons WHERE id = ?').get(couponId) as CouponRow | undefined;
  if (!coupon) return { ok: false, reason: 'not_found' };
  if (coupon.status !== 'active') return { ok: false, reason: 'inactive' };
  const claimed = db.prepare(
    'SELECT id FROM ba_coupon_claims WHERE coupon_id = ? AND profile_id = ? LIMIT 1',
  ).get(couponId, PROFILE_ID);
  if (claimed) return { ok: false, reason: 'already_claimed' };
  if (coupon.capacity !== null) {
    const count = countWhere(db, 'ba_coupon_claims', 'coupon_id', couponId);
    if (count >= coupon.capacity) return { ok: false, reason: 'exhausted' };
  }
  db.prepare(
    'INSERT INTO ba_coupon_claims (id, coupon_id, ba_id, profile_id, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(newId('bcl'), couponId, coupon.ba_id, PROFILE_ID, now);
  return { ok: true, coupon: mapCoupon(db, coupon) };
}

export function getCouponRow(db: DatabaseSync, couponId: string): CouponRow | undefined {
  return db.prepare('SELECT * FROM ba_coupons WHERE id = ?').get(couponId) as CouponRow | undefined;
}

// ===== Business Agent 对话 =====

interface AppendMessage {
  senderKind: BaEngineMessage['speaker'];
  speakerName: string;
  content: string;
}

export function createSceneConversation(db: DatabaseSync, baId: string, topic: string, mode: 'auto' | 'human', now: string): string {
  const id = newId('bconv');
  db.prepare(
    `INSERT INTO ba_conversations (id, kind, mode, ba_id, profile_id, rounds, max_rounds, status, engine, topic, created_at, updated_at)
     VALUES (?, 'scene', ?, ?, ?, 0, ?, 'active', 'local', ?, ?, ?)`,
  ).run(id, mode, baId, PROFILE_ID, BA_MAX_ROUNDS, topic, now, now);
  return id;
}

export function appendBaRound(
  db: DatabaseSync,
  conversationId: string,
  round: number,
  engine: 'llm' | 'local',
  messages: AppendMessage[],
  now: string,
): void {
  const insert = db.prepare(
    'INSERT INTO ba_messages (id, conversation_id, sender_kind, speaker_name, content, round, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  for (const message of messages) {
    insert.run(newId('bmsg'), conversationId, message.senderKind, message.speakerName, message.content, round, now);
  }
  const row = db.prepare('SELECT max_rounds FROM ba_conversations WHERE id = ?').get(conversationId) as { max_rounds: number };
  const completed = round >= row.max_rounds;
  db.prepare(
    'UPDATE ba_conversations SET rounds = ?, engine = ?, status = ?, updated_at = ? WHERE id = ?',
  ).run(round, engine, completed ? 'completed' : 'active', now, conversationId);
}

// B2P 自主沟通一次性落库：消息全部生成后写入，轮次即消息数，开场即完成待真人确认
export function insertB2pConversation(
  db: DatabaseSync,
  baId: string,
  topic: string,
  engine: 'llm' | 'local',
  messages: AppendMessage[],
  now: string,
): string {
  const id = newId('bconv');
  db.prepare(
    `INSERT INTO ba_conversations (id, kind, mode, ba_id, profile_id, rounds, max_rounds, status, engine, topic, created_at, updated_at)
     VALUES (?, 'b2p', 'auto', ?, ?, ?, ?, 'completed', ?, ?, ?, ?)`,
  ).run(id, baId, PROFILE_ID, messages.length, B2P_MAX_ROUNDS, engine, topic, now, now);
  const insert = db.prepare(
    'INSERT INTO ba_messages (id, conversation_id, sender_kind, speaker_name, content, round, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  messages.forEach((message, index) => {
    insert.run(newId('bmsg'), id, message.senderKind, message.speakerName, message.content, index + 1, now);
  });
  return id;
}

function mapMessage(row: BaMessageRow): BaMessageDto {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderKind: row.sender_kind as BaMessageDto['senderKind'],
    speakerName: row.speaker_name,
    content: row.content,
    round: row.round,
    createdAt: row.created_at,
  };
}

function hydrateConversation(db: DatabaseSync, row: BaConversationRow): BaConversationDto {
  const messages = (db.prepare(
    'SELECT * FROM ba_messages WHERE conversation_id = ? ORDER BY round, created_at',
  ).all(row.id) as unknown as BaMessageRow[]).map(mapMessage);
  const agent = db.prepare('SELECT name FROM business_agents WHERE id = ?').get(row.ba_id) as { name: string } | undefined;
  return {
    id: row.id,
    kind: row.kind as BaConversationDto['kind'],
    mode: row.mode === 'human' ? 'human' : 'auto',
    baId: row.ba_id,
    baName: agent?.name ?? '未知商家',
    profileId: row.profile_id,
    rounds: row.rounds,
    maxRounds: row.max_rounds,
    status: row.status === 'completed' ? 'completed' : 'active',
    engine: row.engine === 'llm' ? 'llm' : 'local',
    topic: row.topic,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages,
  };
}

export function getBaConversation(db: DatabaseSync, conversationId: string): BaConversationDto | null {
  const row = db.prepare('SELECT * FROM ba_conversations WHERE id = ? AND profile_id = ?')
    .get(conversationId, PROFILE_ID) as BaConversationRow | undefined;
  return row ? hydrateConversation(db, row) : null;
}

export function listBaConversations(db: DatabaseSync): BaConversationDto[] {
  const rows = db.prepare('SELECT * FROM ba_conversations WHERE profile_id = ? ORDER BY updated_at DESC')
    .all(PROFILE_ID) as unknown as BaConversationRow[];
  return rows.map((row) => hydrateConversation(db, row));
}

// ===== B2P 商机 =====

export interface NewOpportunityInput {
  baId: string;
  conversationId: string;
  couponId: string;
  title: string;
  summary: string;
  matchScore: number;
  reasons: string[];
  now: string;
}

export function createOpportunity(db: DatabaseSync, input: NewOpportunityInput): B2pOpportunityDto {
  const id = newId('bop');
  db.prepare(
    `INSERT INTO b2p_opportunities
      (id, profile_id, ba_id, conversation_id, coupon_id, title, summary, match_score, reasons_json,
       status, invite_citizen_id, invite_created_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?)`,
  ).run(
    id, PROFILE_ID, input.baId, input.conversationId, input.couponId, input.title, input.summary,
    input.matchScore, JSON.stringify(input.reasons), input.now, input.now,
  );
  return getOpportunity(db, id)!;
}

function mapOpportunity(db: DatabaseSync, row: OpportunityRow): B2pOpportunityDto {
  const agent = getAgentRow(db, row.ba_id);
  const coupon = row.coupon_id ? getCouponRow(db, row.coupon_id) : undefined;
  return {
    id: row.id,
    baId: row.ba_id,
    baName: agent?.name ?? '未知商家',
    brand: agent?.brand ?? '',
    logoColor: agent?.logo_color ?? '#f2c14e',
    logoPattern: agent?.logo_pattern ?? 'badge',
    conversationId: row.conversation_id,
    couponId: row.coupon_id,
    couponTitle: coupon?.title ?? '',
    title: row.title,
    summary: row.summary,
    matchScore: row.match_score,
    reasons: parseJsonArray(row.reasons_json),
    status: row.status as B2pOpportunityStatus,
    inviteCitizenId: row.invite_citizen_id,
    inviteCreatedAt: row.invite_created_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getOpportunity(db: DatabaseSync, opportunityId: string): B2pOpportunityDto | null {
  const row = db.prepare('SELECT * FROM b2p_opportunities WHERE id = ? AND profile_id = ?')
    .get(opportunityId, PROFILE_ID) as OpportunityRow | undefined;
  return row ? mapOpportunity(db, row) : null;
}

export function listOpportunities(db: DatabaseSync): B2pOpportunityDto[] {
  const rows = db.prepare('SELECT * FROM b2p_opportunities WHERE profile_id = ? ORDER BY created_at DESC, id DESC')
    .all(PROFILE_ID) as unknown as OpportunityRow[];
  return rows.map((row) => mapOpportunity(db, row));
}

export function updateOpportunityStatus(db: DatabaseSync, opportunityId: string, status: B2pOpportunityStatus, now: string): void {
  db.prepare('UPDATE b2p_opportunities SET status = ?, updated_at = ? WHERE id = ?').run(status, now, opportunityId);
}

export function setOpportunityInvite(db: DatabaseSync, opportunityId: string, citizenId: string, now: string): void {
  db.prepare(
    'UPDATE b2p_opportunities SET invite_citizen_id = ?, invite_created_at = ?, updated_at = ? WHERE id = ?',
  ).run(citizenId, now, now, opportunityId);
}

export function blockedAgentIds(db: DatabaseSync): string[] {
  const rows = db.prepare(
    "SELECT DISTINCT ba_id FROM b2p_opportunities WHERE profile_id = ? AND status = 'blocked'",
  ).all(PROFILE_ID) as Array<{ ba_id: string }>;
  return rows.map((row) => row.ba_id);
}

// ===== 预约与活动报名（不生成订单、不触发支付）=====

export interface NewBookingInput {
  baId: string;
  couponId: string;
  subject: string;
  contactNote: string;
  now: string;
}

export function createBooking(db: DatabaseSync, input: NewBookingInput): BaBookingDto {
  const id = newId('bbk');
  db.prepare(
    `INSERT INTO ba_bookings (id, ba_id, profile_id, coupon_id, subject, contact_note, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'requested', ?, ?)`,
  ).run(id, input.baId, PROFILE_ID, input.couponId, input.subject, input.contactNote, input.now, input.now);
  return getBooking(db, id)!;
}

export function getBooking(db: DatabaseSync, bookingId: string): BaBookingDto | null {
  const row = db.prepare('SELECT * FROM ba_bookings WHERE id = ? AND profile_id = ?')
    .get(bookingId, PROFILE_ID) as BookingRow | undefined;
  if (!row) return null;
  const agent = db.prepare('SELECT name FROM business_agents WHERE id = ?').get(row.ba_id) as { name: string } | undefined;
  return {
    id: row.id,
    baId: row.ba_id,
    baName: agent?.name ?? '未知商家',
    couponId: row.coupon_id,
    subject: row.subject,
    contactNote: row.contact_note,
    status: row.status as BaBookingDto['status'],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getBookingRow(db: DatabaseSync, bookingId: string): BookingRow | undefined {
  return db.prepare('SELECT * FROM ba_bookings WHERE id = ? AND profile_id = ?')
    .get(bookingId, PROFILE_ID) as BookingRow | undefined;
}

export function listBookings(db: DatabaseSync): BaBookingDto[] {
  const rows = db.prepare('SELECT * FROM ba_bookings WHERE profile_id = ? ORDER BY created_at DESC, id DESC')
    .all(PROFILE_ID) as unknown as BookingRow[];
  return rows.map((row) => {
    const agent = db.prepare('SELECT name FROM business_agents WHERE id = ?').get(row.ba_id) as { name: string } | undefined;
    return {
      id: row.id,
      baId: row.ba_id,
      baName: agent?.name ?? '未知商家',
      couponId: row.coupon_id,
      subject: row.subject,
      contactNote: row.contact_note,
      status: row.status as BaBookingDto['status'],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

export function setBookingStatus(db: DatabaseSync, bookingId: string, status: BaBookingDto['status'], now: string): void {
  db.prepare('UPDATE ba_bookings SET status = ?, updated_at = ? WHERE id = ?').run(status, now, bookingId);
}

// ===== 互动事件与经营统计 =====

export function logInteraction(db: DatabaseSync, baId: string, eventType: string, refId: string, now: string): void {
  db.prepare(
    'INSERT INTO ba_interactions (id, ba_id, profile_id, event_type, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(newId('bai'), baId, PROFILE_ID, eventType, refId, now);
}

function eventCount(db: DatabaseSync, baId: string, eventType: string): number {
  const row = db.prepare(
    'SELECT COUNT(*) AS total FROM ba_interactions WHERE ba_id = ? AND event_type = ?',
  ).get(baId, eventType) as { total: number };
  return row.total;
}

export function buildStats(db: DatabaseSync): BaStatsDto[] {
  const agents = db.prepare('SELECT id FROM business_agents ORDER BY id').all() as Array<{ id: string }>;
  return agents.map(({ id: baId }) => {
    const interactionCount = countWhere(db, 'ba_interactions', 'ba_id', baId);
    const conversationCount = (db.prepare(
      "SELECT COUNT(*) AS total FROM ba_conversations WHERE ba_id = ? AND kind = 'scene'",
    ).get(baId) as { total: number }).total;
    const b2pCount = (db.prepare(
      "SELECT COUNT(*) AS total FROM ba_conversations WHERE ba_id = ? AND kind = 'b2p'",
    ).get(baId) as { total: number }).total;
    const favoriteCount = (db.prepare(
      'SELECT COUNT(*) AS total FROM ba_favorites WHERE ba_id = ?',
    ).get(baId) as { total: number }).total;
    const couponClaimCount = countWhere(db, 'ba_coupon_claims', 'ba_id', baId);
    const bookingCount = countWhere(db, 'ba_bookings', 'ba_id', baId);
    const blockedCount = (db.prepare(
      "SELECT COUNT(*) AS total FROM b2p_opportunities WHERE ba_id = ? AND status = 'blocked'",
    ).get(baId) as { total: number }).total;
    const conversions = favoriteCount + couponClaimCount + bookingCount;
    return {
      baId,
      interactionCount,
      conversationCount,
      b2pCount,
      viewCount: eventCount(db, baId, 'agent_view'),
      favoriteCount,
      couponClaimCount,
      bookingCount,
      blockedCount,
      conversionRate: interactionCount === 0 ? 0 : Math.round((conversions / interactionCount) * 100),
    };
  });
}
