// ABOUTME: Business Agent 与 Auto B2P Trade 路由：商家入驻/编辑、场景对话（Business Agent 主动开场、30 轮上限）、
// 领券/收藏/预约、B2P 授权匹配与五步转化、经营统计。所有写操作仅记录本地业务行，Agent 不得自动下单或支付。
// 场所体系下线后，场景话题由商家类别经 ba-topics 推导。

import type { DatabaseSync } from 'node:sqlite';
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import type { ProfileDto } from '../contracts/simcity.ts';
import {
  B2P_MAX_ROUNDS,
  DEFAULT_BEHAVIOR,
  isBaBehaviorConfig,
  isBaHumanMessage,
  isBaSceneStart,
  isBaStatusUpdate,
  isBaUpsertRequest,
  isB2pActionRequest,
  isBookingCreateRequest,
  type BaEngineMessage,
  type BaUpsertRequestDto,
} from '../contracts/business.ts';
import { getProfileDto } from './data/profile-repo.ts';
import { getCitizenDetail, listCitizenSummaries } from './data/citizen-repo.ts';
import { getCommerceSettings } from './data/commerce-repo.ts';
import { ownerOnlineAt } from '../contracts/city-sim.ts';
import { shopVisitorsAt } from '../contracts/presence-sim.ts';
import {
  appendBaRound,
  blockedAgentIds,
  buildStats,
  claimCoupon,
  createAgent,
  createBooking,
  createOpportunity,
  createSceneConversation,
  favoriteAgent,
  getAgentDetail,
  getAgentRow,
  getBaConversation,
  getBooking,
  getBookingRow,
  getCouponRow,
  getOpportunity,
  insertB2pConversation,
  listAgents,
  listBaConversations,
  listBookings,
  listOpportunities,
  logInteraction,
  setAgentStatus,
  setBookingStatus,
  setOpportunityInvite,
  unfavoriteAgent,
  updateAgent,
  updateOpportunityStatus,
} from './data/business-repo.ts';
import { rankBaMatches, type BaInterestContext, type BaMatchSubject } from './services/b2p-matching.ts';
import {
  baGreeting,
  baSceneAutoRound,
  baSceneHumanReply,
  b2pDialogue,
  type BaEngineAgent,
  type BaEnginePersona,
} from './services/ba-engine.ts';
import { resolveChatModel } from './services/llm.ts';
import { baTopic } from './services/ba-topics.ts';
import { fail, nowIso, twinPersona } from './route-helpers.ts';

type Envelope = Record<string, unknown> | Record<string, unknown>[] | ReturnType<typeof fail>;

function requireProfile(database: DatabaseSync): ProfileDto | ReturnType<typeof fail> {
  const profile = getProfileDto(database);
  if (!profile) return fail('PROFILE_MISSING', '尚未完成入驻');
  return profile;
}

function asEnginePersona(profile: ProfileDto): BaEnginePersona {
  const twin = twinPersona(profile);
  return { name: twin.name, hobbies: twin.hobbies, diet: twin.diet, valuesText: twin.valuesText };
}

function asEngineAgent(agent: NonNullable<ReturnType<typeof getAgentDetail>>): BaEngineAgent {
  return {
    name: agent.name,
    brand: agent.brand,
    intro: agent.intro,
    category: agent.category,
  };
}

// 入驻/编辑请求归一化：守卫通过后补齐默认值，子列表逐项收敛为完整输入
function normalizeUpsert(body: unknown): BaUpsertRequestDto | null {
  if (!isBaUpsertRequest(body)) return null;
  return {
    name: body.name.trim(),
    brand: body.brand ?? '',
    category: body.category,
    logoColor: body.logoColor || '#f2c14e',
    logoPattern: body.logoPattern || 'badge',
    location: body.location ?? '',
    intro: body.intro ?? '',
    photoCards: Array.isArray(body.photoCards) ? body.photoCards : [],
    priceMin: body.priceMin,
    priceMax: body.priceMax,
    businessHours: body.businessHours ?? '',
    promotion: body.promotion ?? '',
    targetCustomers: Array.isArray(body.targetCustomers) ? body.targetCustomers : [],
    contact: body.contact ?? '',
    bookingMethods: Array.isArray(body.bookingMethods) ? body.bookingMethods : [],
    behavior: isBaBehaviorConfig(body.behavior) ? body.behavior : { ...DEFAULT_BEHAVIOR },
    catalog: Array.isArray(body.catalog)
      ? body.catalog.map((item) => ({
          kind: item.kind,
          name: item.name.trim(),
          description: item.description ?? '',
          priceMinor: item.priceMinor,
          tags: Array.isArray(item.tags) ? item.tags : [],
        }))
      : [],
    coupons: Array.isArray(body.coupons)
      ? body.coupons.map((coupon) => ({
          kind: coupon.kind,
          title: coupon.title.trim(),
          description: coupon.description ?? '',
          discountText: coupon.discountText ?? '',
          eventStartAt: coupon.eventStartAt ?? '',
          eventEndAt: coupon.eventEndAt ?? '',
          capacity: coupon.capacity === undefined ? null : coupon.capacity,
        }))
      : [],
  };
}

export function registerBusinessRoute(app: WorkbenchServer): void {
  // ===== 商家目录与详情 =====
  app.route('GET', '/api/business/agents', ({ database }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    return { agents: listAgents(database) };
  });

  app.route('GET', '/api/business/agents/:baId', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const agent = getAgentDetail(database, params.baId);
    if (!agent) return fail('BA_NOT_FOUND', '没有找到这家商家');
    return { agent };
  });

  // 商铺在场实况：店内 PA 列表由 presence-sim 按时间桶确定性推导（游走/入座/对话三态），不写库、无定时器
  app.route('GET', '/api/business/agents/:baId/presence', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!getAgentRow(database, params.baId)) return fail('BA_NOT_FOUND', '没有找到这家商家');
    // 访客只会被分配给营业中的店铺，暂停/下架店铺不参与在场推导
    const activeBaIds = listAgents(database)
      .filter((agent) => agent.status === 'active')
      .map((agent) => agent.id);
    const citizens = listCitizenSummaries(database);
    const allCitizenIds = citizens.map((citizen) => citizen.id);
    const now = Date.now();
    const visitors = shopVisitorsAt(params.baId, allCitizenIds, activeBaIds, now)
      .map((visitor) => {
        const citizen = citizens.find((item) => item.id === visitor.citizenId);
        if (!citizen) return null;
        return {
          citizenId: citizen.id,
          name: citizen.name,
          avatarColor: citizen.avatarColor,
          occupation: citizen.occupation,
          intro: citizen.intro,
          state: visitor.state,
          ownerOnline: ownerOnlineAt(citizen.id, allCitizenIds, now),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
    return { presence: { baId: params.baId, serverTime: new Date(now).toISOString(), visitors } };
  });

  // 商家创建数字化商业实体（入驻入口）
  app.route('POST', '/api/business/agents', ({ database, body }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const input = normalizeUpsert(body);
    if (!input) return fail('BA_REQUEST_INVALID', '商家资料不合法，请检查必填项与长度限制');
    const agent = createAgent(database, input, nowIso());
    return { agent };
  });

  // 编辑：仅用户自建商家可改，种子 Business Agent 只读
  app.route('PUT', '/api/business/agents/:baId', ({ database, params, body }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const existing = getAgentRow(database, params.baId);
    if (!existing) return fail('BA_NOT_FOUND', '没有找到这家商家');
    if (existing.owner_type !== 'merchant') return fail('BA_NOT_EDITABLE', '平台种子商家不可编辑');
    const input = normalizeUpsert(body);
    if (!input) return fail('BA_REQUEST_INVALID', '商家资料不合法，请检查必填项与长度限制');
    const agent = updateAgent(database, params.baId, input, nowIso());
    if (!agent) return fail('BA_NOT_FOUND', '没有找到这家商家');
    return { agent };
  });

  app.route('POST', '/api/business/agents/:baId/pause', ({ database, params, body }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const existing = getAgentRow(database, params.baId);
    if (!existing) return fail('BA_NOT_FOUND', '没有找到这家商家');
    if (existing.owner_type !== 'merchant') return fail('BA_NOT_EDITABLE', '平台种子商家不可暂停');
    if (!isBaStatusUpdate(body) || body.status !== 'paused') return fail('BA_REQUEST_INVALID', '状态参数不合法');
    setAgentStatus(database, params.baId, 'paused', nowIso());
    return { agent: getAgentDetail(database, params.baId) };
  });

  app.route('POST', '/api/business/agents/:baId/resume', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const existing = getAgentRow(database, params.baId);
    if (!existing) return fail('BA_NOT_FOUND', '没有找到这家商家');
    if (existing.owner_type !== 'merchant') return fail('BA_NOT_EDITABLE', '平台种子商家不可操作');
    setAgentStatus(database, params.baId, 'active', nowIso());
    return { agent: getAgentDetail(database, params.baId) };
  });

  // 详情浏览事件：经营台「客户互动」统计来源
  app.route('POST', '/api/business/agents/:baId/view', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!getAgentRow(database, params.baId)) return fail('BA_NOT_FOUND', '没有找到这家商家');
    logInteraction(database, params.baId, 'agent_view', '', nowIso());
    return { ok: true };
  });

  app.route('POST', '/api/business/agents/:baId/favorite', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!getAgentRow(database, params.baId)) return fail('BA_NOT_FOUND', '没有找到这家商家');
    const now = nowIso();
    favoriteAgent(database, params.baId, now);
    logInteraction(database, params.baId, 'favorite', '', now);
    return { baId: params.baId, isFavorited: true };
  });

  app.route('POST', '/api/business/agents/:baId/unfavorite', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!getAgentRow(database, params.baId)) return fail('BA_NOT_FOUND', '没有找到这家商家');
    unfavoriteAgent(database, params.baId);
    logInteraction(database, params.baId, 'unfavorite', '', nowIso());
    return { baId: params.baId, isFavorited: false };
  });

  // ===== 场景对话：进入场景 Business Agent 主动开场，单场不超过 30 轮 =====
  app.route('POST', '/api/business/agents/:baId/conversations', async ({ database, host, params, body }): Promise<Envelope> => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!isBaSceneStart(body)) return fail('BA_REQUEST_INVALID', '对话模式参数不合法');
    const agent = getAgentDetail(database, params.baId);
    if (!agent) return fail('BA_NOT_FOUND', '没有找到这家商家');
    if (agent.status === 'paused') return fail('BA_PAUSED', '商家已暂停营业，暂时无法对话');
    // 在场模式门禁（演示态时间桶轮换，服务端强制）：离线拒绝对话；真人在线只走真人通道，自动托管只走托管通道
    if (agent.presenceMode === 'offline') return fail('BA_OFFLINE', '商家当前离线，暂时无法对话，请稍后再试');
    if (agent.presenceMode === 'human' && body.mode === 'auto') {
      return fail('BA_PRESENCE_MODE_MISMATCH', '店主当前真人在线，请选择真人对话模式');
    }
    if (agent.presenceMode === 'auto' && body.mode === 'human') {
      return fail('BA_PRESENCE_MODE_MISMATCH', '商家当前由 Business Agent 自动托管，请选择托管对话模式');
    }

    const now = nowIso();
    const topic = baTopic(agent.category);
    const conversationId = createSceneConversation(database, agent.id, topic, body.mode, now);
    // Business Agent 主动发起对话：开场白固定本地生成，保证进入场景立刻有响应
    const greeting = baGreeting(asEngineAgent(agent));
    appendBaRound(database, conversationId, 1, 'local', [
      { senderKind: 'ba', speakerName: agent.name, content: greeting },
    ], now);
    logInteraction(database, agent.id, 'scene_start', conversationId, now);
    const conversation = getBaConversation(database, conversationId);
    return conversation ? { conversation } : fail('BA_CONVERSATION_PERSIST_FAILED', '对话保存失败，请重试');
  });

  app.route('POST', '/api/business/conversations/:conversationId/round', async ({ database, host, params }): Promise<Envelope> => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const conversation = getBaConversation(database, params.conversationId);
    if (!conversation) return fail('BA_CONVERSATION_NOT_FOUND', '没有找到这场对话');
    if (conversation.kind !== 'scene') return fail('BA_CONVERSATION_KIND_MISMATCH', 'B2P 沟通记录不能手动推进');
    if (conversation.mode !== 'auto') return fail('BA_CONVERSATION_MODE_MISMATCH', '真人对话不能自动推进轮次');
    if (conversation.status === 'completed' || conversation.rounds >= conversation.maxRounds) {
      return fail('BA_ROUND_LIMIT', `单场对话不超过 ${conversation.maxRounds} 轮，本场已结束`);
    }
    const agent = getAgentDetail(database, conversation.baId);
    if (!agent) return fail('BA_NOT_FOUND', '商家不存在或已下架');
    const round = conversation.rounds + 1;
    const resolved = await resolveChatModel(host, profile.modelId);
    const result = await baSceneAutoRound(host, resolved.model, {
      ba: asEngineAgent(agent),
      pa: asEnginePersona(profile),
      round,
      history: conversation.messages.map((message) => ({ speaker: message.senderKind, text: message.content })),
    });
    const paName = `${profile.name || '我'}的孪生体`;
    const messages: BaEngineMessage[] = result.replies;
    const now = nowIso();
    appendBaRound(database, conversation.id, round, result.engine, messages.map((message) => ({
      senderKind: message.speaker,
      speakerName: message.speaker === 'pa' ? paName : agent.name,
      content: message.text,
    })), now);
    const saved = getBaConversation(database, conversation.id);
    return saved ? { conversation: saved } : fail('BA_CONVERSATION_PERSIST_FAILED', '对话保存失败，请重试');
  });

  app.route('POST', '/api/business/conversations/:conversationId/messages', async ({ database, host, params, body }): Promise<Envelope> => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!isBaHumanMessage(body)) return fail('BA_MESSAGE_INVALID', '消息内容不能为空');
    const conversation = getBaConversation(database, params.conversationId);
    if (!conversation) return fail('BA_CONVERSATION_NOT_FOUND', '没有找到这场对话');
    if (conversation.kind !== 'scene') return fail('BA_CONVERSATION_KIND_MISMATCH', 'B2P 沟通记录不能手动发言');
    if (conversation.mode !== 'human') return fail('BA_CONVERSATION_MODE_MISMATCH', '托管通道由孪生体自动发言');
    if (conversation.status === 'completed' || conversation.rounds >= conversation.maxRounds) {
      return fail('BA_ROUND_LIMIT', `单场对话不超过 ${conversation.maxRounds} 轮，本场已结束`);
    }
    const agent = getAgentDetail(database, conversation.baId);
    if (!agent) return fail('BA_NOT_FOUND', '商家不存在或已下架');
    const round = conversation.rounds + 1;
    const resolved = await resolveChatModel(host, profile.modelId);
    const reply = await baSceneHumanReply(host, resolved.model, {
      ba: asEngineAgent(agent),
      pa: asEnginePersona(profile),
      round,
      history: conversation.messages.map((message) => ({ speaker: message.senderKind, text: message.content })),
    });
    const now = nowIso();
    appendBaRound(database, conversation.id, round, reply.engine, [
      { senderKind: 'user', speakerName: profile.name || '我', content: body.content.trim().slice(0, 500) },
      { senderKind: 'ba', speakerName: agent.name, content: reply.text },
    ], now);
    const saved = getBaConversation(database, conversation.id);
    return saved ? { conversation: saved } : fail('BA_CONVERSATION_PERSIST_FAILED', '对话保存失败，请重试');
  });

  app.route('GET', '/api/business/conversations', ({ database }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    return { conversations: listBaConversations(database) };
  });

  app.route('GET', '/api/business/conversations/:conversationId', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const conversation = getBaConversation(database, params.conversationId);
    if (!conversation) return fail('BA_CONVERSATION_NOT_FOUND', '没有找到这场对话');
    return { conversation };
  });

  // ===== 优惠券领取 =====
  app.route('POST', '/api/business/coupons/:couponId/claim', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const now = nowIso();
    const result = claimCoupon(database, params.couponId, now);
    if (!result.ok) {
      const codeMap = {
        not_found: ['BA_COUPON_NOT_FOUND', '优惠券不存在或已移除'],
        inactive: ['BA_COUPON_INACTIVE', '优惠券已暂停或结束'],
        exhausted: ['BA_COUPON_EXHAUSTED', '优惠券名额已领完'],
        already_claimed: ['BA_COUPON_ALREADY_CLAIMED', '你已经领取过这张券'],
      } as const;
      const [code, message] = codeMap[result.reason];
      return fail(code, message);
    }
    logInteraction(database, result.coupon.baId, 'coupon_claim', result.coupon.id, now);
    return { coupon: result.coupon };
  });

  // ===== 预约与活动报名：仅登记预约关系，不生成订单、不触发支付 =====
  app.route('POST', '/api/business/agents/:baId/bookings', ({ database, params, body }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const agent = getAgentDetail(database, params.baId);
    if (!agent) return fail('BA_NOT_FOUND', '没有找到这家商家');
    if (agent.status === 'paused') return fail('BA_PAUSED', '商家已暂停营业，暂时无法预约');
    if (agent.presenceMode === 'offline') return fail('BA_OFFLINE', '商家当前离线，暂时无法预约，请稍后再试');
    if (!isBookingCreateRequest(body)) return fail('BA_BOOKING_INVALID', '预约事项不能为空（1-100 字）');
    let couponId = body.couponId ?? '';
    if (couponId) {
      const coupon = getCouponRow(database, couponId);
      if (!coupon || coupon.ba_id !== agent.id) return fail('BA_COUPON_NOT_FOUND', '优惠券不属于该商家');
    }
    const now = nowIso();
    const booking = createBooking(database, {
      baId: agent.id,
      couponId,
      subject: body.subject.trim(),
      contactNote: (body.contactNote ?? '').trim(),
      now,
    });
    logInteraction(database, agent.id, 'booking_create', booking.id, now);
    return { booking };
  });

  app.route('GET', '/api/business/bookings', ({ database }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    return { bookings: listBookings(database) };
  });

  app.route('POST', '/api/business/bookings/:bookingId/confirm', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const booking = getBookingRow(database, params.bookingId);
    if (!booking) return fail('BA_BOOKING_NOT_FOUND', '预约记录不存在');
    if (booking.status !== 'requested') return fail('BA_BOOKING_NOT_ACTIONABLE', '仅待确认预约可以确认');
    setBookingStatus(database, booking.id, 'confirmed', nowIso());
    return { booking: getBooking(database, booking.id) };
  });

  app.route('POST', '/api/business/bookings/:bookingId/cancel', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const booking = getBookingRow(database, params.bookingId);
    if (!booking) return fail('BA_BOOKING_NOT_FOUND', '预约记录不存在');
    if (booking.status === 'cancelled') return fail('BA_BOOKING_NOT_ACTIONABLE', '预约已取消，不能重复操作');
    setBookingStatus(database, booking.id, 'cancelled', nowIso());
    return { booking: getBooking(database, booking.id) };
  });

  // ===== 经营统计 =====
  app.route('GET', '/api/business/stats', ({ database }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    return { stats: buildStats(database) };
  });

  // ===== Auto B2P Trade：授权门禁 -> 画像分析 -> 商家匹配 -> 自主沟通 -> 真人确认 =====
  app.route('GET', '/api/business/b2p/status', ({ database }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const settings = getCommerceSettings(database, nowIso());
    return { authorized: settings.personalizedRecommendations };
  });

  app.route('POST', '/api/business/b2p/run', async ({ database, host }): Promise<Envelope> => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;

    // Step 0 授权门禁：个性化推荐开关即用户对 Agent 商业沟通的授权，关闭时不得自主匹配
    const settings = getCommerceSettings(database, nowIso());
    if (!settings.personalizedRecommendations) {
      return fail('B2P_NOT_AUTHORIZED', '尚未开启个性化商业推荐，Personal Agent 不能自主对接 Business Agent');
    }

    const blocked = new Set(blockedAgentIds(database));
    // 离线商家不进入本轮自主匹配：在场模式由 business-sim 按时间桶推导，过滤条件与暂停/屏蔽并列
    const agents = listAgents(database)
      .filter((agent) => agent.status === 'active' && agent.presenceMode !== 'offline' && !blocked.has(agent.id))
      .map((agent) => getAgentDetail(database, agent.id))
      .filter((agent): agent is NonNullable<typeof agent> => agent !== null);
    if (agents.length === 0) return fail('B2P_NO_MATCH', '当前没有可匹配的商家，可能全部离线或已被屏蔽');

    // Step 1 用户画像分析 + Step 2 商家需求匹配（纯函数评分，确定性可复现）
    const context: BaInterestContext = {
      tagNames: profile.tags.map((tag) => tag.name),
      hobbies: profile.hobbies,
      diet: profile.diet,
      valuesText: profile.valuesText,
      portrait: profile.portrait,
    };
    const subjects: BaMatchSubject[] = agents.map((agent) => ({
      baId: agent.id,
      name: agent.name,
      brand: agent.brand,
      category: agent.category,
      intro: agent.intro,
      targetCustomers: agent.targetCustomers,
      catalogTexts: agent.catalog.map((item) => item.name),
      couponTitles: agent.coupons.map((coupon) => coupon.title),
    }));
    const ranked = rankBaMatches(subjects, context);
    const top = ranked[0];
    const agent = agents.find((item) => item.id === top.baId)!;

    // Step 3 Agent 自主沟通：优先活动券，其次普通优惠券，都没有则做门店推荐
    const coupon = agent.coupons.find((item) => item.kind === 'event' && item.status === 'active')
      ?? agent.coupons.find((item) => item.status === 'active')
      ?? null;
    const interestSummary = [...new Set(context.tagNames)].slice(0, 5).join('、') || context.hobbies || '城市生活与线下活动';
    const resolved = await resolveChatModel(host, profile.modelId);
    const dialogue = await b2pDialogue(host, resolved.model, {
      ba: asEngineAgent(agent),
      pa: asEnginePersona(profile),
      interestSummary: interestSummary.slice(0, 120),
      couponTitle: coupon?.title ?? '',
      couponDiscount: coupon?.discountText ?? '',
      eventWindow: coupon ? [coupon.eventStartAt, coupon.eventEndAt].filter(Boolean).join(' 至 ') : '',
    });

    const now = nowIso();
    const paName = `${profile.name || '我'}的孪生体`;
    const conversationId = insertB2pConversation(database, agent.id, baTopic(agent.category), dialogue.engine,
      dialogue.messages.map((message) => ({
        senderKind: message.speaker,
        speakerName: message.speaker === 'pa' ? paName : agent.name,
        content: message.text,
      })), now);

    // Step 4 生成待真人确认的商机推荐；Agent 到此止步，任何交易动作都等待用户本人决策
    const opportunity = createOpportunity(database, {
      baId: agent.id,
      conversationId,
      couponId: coupon?.id ?? '',
      title: coupon?.title ?? `${agent.name} 到店推荐`,
      summary: `${top.reasons.join('；')}。${agent.intro.slice(0, 80)}`,
      matchScore: top.score,
      reasons: top.reasons,
      now,
    });
    logInteraction(database, agent.id, 'b2p_run', conversationId, now);

    return {
      conversation: getBaConversation(database, conversationId),
      opportunity,
      matchScore: top.score,
      reasons: top.reasons,
      maxRounds: B2P_MAX_ROUNDS,
    };
  });

  app.route('GET', '/api/business/b2p/opportunities', ({ database }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    return { opportunities: listOpportunities(database) };
  });

  app.route('GET', '/api/business/b2p/conversations/:conversationId', ({ database, params }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    const conversation = getBaConversation(database, params.conversationId);
    if (!conversation || conversation.kind !== 'b2p') return fail('BA_CONVERSATION_NOT_FOUND', '没有找到这场 B2P 沟通');
    return { conversation };
  });

  // Step 4 用户确认动作：查看/收藏/领券/预约/邀请/忽略/屏蔽；禁止任何自动下单与支付
  app.route('POST', '/api/business/b2p/opportunities/:opportunityId/action', ({ database, params, body }): Envelope => {
    const profile = requireProfile(database);
    if ('error' in profile) return profile;
    if (!isB2pActionRequest(body)) return fail('B2P_ACTION_INVALID', '推荐动作参数不合法');
    const opportunity = getOpportunity(database, params.opportunityId);
    if (!opportunity) return fail('B2P_OPPORTUNITY_NOT_FOUND', '没有找到这条推荐');
    if ((opportunity.status === 'ignored' || opportunity.status === 'blocked') && body.action !== 'block') {
      return fail('B2P_OPPORTUNITY_LOCKED', '该推荐已结束处理，如需恢复请重新发起匹配');
    }
    const now = nowIso();
    const agentId = opportunity.baId;

    switch (body.action) {
      case 'view':
        if (opportunity.status === 'pending') updateOpportunityStatus(database, opportunity.id, 'viewed', now);
        return { opportunity: getOpportunity(database, opportunity.id) };
      case 'favorite':
        favoriteAgent(database, agentId, now);
        updateOpportunityStatus(database, opportunity.id, 'favorited', now);
        logInteraction(database, agentId, 'favorite', opportunity.id, now);
        return { opportunity: getOpportunity(database, opportunity.id) };
      case 'claim_coupon': {
        if (!opportunity.couponId) return fail('B2P_NO_COUPON', '这条推荐没有可领取的优惠券');
        const claim = claimCoupon(database, opportunity.couponId, now);
        if (!claim.ok) {
          const codeMap = {
            not_found: ['BA_COUPON_NOT_FOUND', '优惠券不存在或已移除'],
            inactive: ['BA_COUPON_INACTIVE', '优惠券已暂停或结束'],
            exhausted: ['BA_COUPON_EXHAUSTED', '优惠券名额已领完'],
            already_claimed: ['BA_COUPON_ALREADY_CLAIMED', '你已经领取过这张券'],
          } as const;
          const [code, message] = codeMap[claim.reason];
          return fail(code, message);
        }
        updateOpportunityStatus(database, opportunity.id, 'coupon_claimed', now);
        logInteraction(database, agentId, 'coupon_claim', claim.coupon.id, now);
        return { opportunity: getOpportunity(database, opportunity.id), coupon: claim.coupon };
      }
      case 'book': {
        const subject = (body.subject ?? '').trim() || opportunity.couponTitle || `${opportunity.baName} 到店预约`;
        const booking = createBooking(database, {
          baId: agentId,
          couponId: opportunity.couponId,
          subject,
          contactNote: (body.contactNote ?? '').trim(),
          now,
        });
        updateOpportunityStatus(database, opportunity.id, 'booked', now);
        logInteraction(database, agentId, 'booking_create', booking.id, now);
        return { opportunity: getOpportunity(database, opportunity.id), booking };
      }
      case 'invite': {
        const citizen = getCitizenDetail(database, body.citizenId ?? '');
        if (!citizen) return fail('B2P_INVITE_TARGET_INVALID', '邀请对象不存在，请从缘分匹配中选择');
        setOpportunityInvite(database, opportunity.id, citizen.id, now);
        logInteraction(database, agentId, 'invite', citizen.id, now);
        return {
          opportunity: getOpportunity(database, opportunity.id),
          simulated: true,
          notice: '本地模拟邀请：已记录共同参加意向，不代表真实消息送达',
        };
      }
      case 'ignore':
        updateOpportunityStatus(database, opportunity.id, 'ignored', now);
        logInteraction(database, agentId, 'ignore', opportunity.id, now);
        return { opportunity: getOpportunity(database, opportunity.id) };
      case 'block':
        updateOpportunityStatus(database, opportunity.id, 'blocked', now);
        logInteraction(database, agentId, 'block', opportunity.id, now);
        return { opportunity: getOpportunity(database, opportunity.id) };
      default:
        return fail('B2P_ACTION_INVALID', '推荐动作参数不合法');
    }
  });
}
