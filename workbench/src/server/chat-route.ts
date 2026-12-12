// ABOUTME: 对话路由：市民维度三模式聊天（a2a/r2a/r2r）、历史线程、自动托管推进与真人发言；服务端强制 30 轮上限与在线门禁。
// 场所体系下线后对话不再按场所分题，统一以 SOCIAL_TOPIC 落库，token 计量台账保持不变。

import type { DatabaseSync } from 'node:sqlite';
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import {
  isChannelStart,
  isHumanMessage,
  MAX_ROUNDS,
  SOCIAL_TOPIC,
  type ApiErrorEnvelope,
  type ChannelMode,
  type ChannelModeOptionDto,
  type CitizenChatThreadDto,
  type ConversationDto,
  type ConversationMode,
  type ProfileDto,
} from '../contracts/simcity.ts';
import { getProfileDto } from './data/profile-repo.ts';
import {
  getCitizenDetail,
  listCitizenSummaries,
} from './data/citizen-repo.ts';
import {
  appendRound,
  createConversation,
  getConversationDto,
  listConversations,
  listConversationsByCitizen,
  type AppendMessage,
} from './data/chat-repo.ts';
import { citizenPersona, fail, nowIso, twinPersona } from './route-helpers.ts';
import {
  autoRound,
  citizenReply,
  realPersonReply,
  senderName,
  type ChatContext,
} from './services/chat-engine.ts';
import { ownerOnlineAt } from '../contracts/city-sim.ts';
import type { TokenMeterSource, TokenUsageFeature } from '../contracts/monetization.ts';
import { insertTokenUsage } from './data/token-repo.ts';
import {
  estimateUsage,
  TOKEN_FEATURE_NOTE_LABELS,
  type MeterUsage,
} from './services/token-meter.ts';
import { resolveChatModel } from './services/llm.ts';
import { syncProfileAutoTags } from './services/tag-sync.ts';

type Envelope = ConversationDto | ReturnType<typeof fail>;

// 对话通道 -> Token 台账场景枚举
const CHANNEL_METER_FEATURE: Record<ChannelMode, TokenUsageFeature> = {
  a2a: 'chat_a2a',
  r2a: 'chat_r2a',
  r2r: 'chat_r2r',
};

// 每轮对话落一条 Token 台账：宿主 usage 优先，缺失时按本轮消息文本确定性估算
function recordChatMeter(
  database: DatabaseSync,
  args: {
    channelMode: ChannelMode;
    round: number;
    modelId: string;
    usage: MeterUsage | undefined;
    messages: AppendMessage[];
    citizenName: string;
    now: string;
  },
): void {
  const feature = CHANNEL_METER_FEATURE[args.channelMode];
  const meterSource: TokenMeterSource = args.usage ? 'host' : 'estimated';
  const usage = args.usage ?? estimateUsage(
    args.messages.filter((message) => message.senderKind !== 'citizen').map((message) => message.content),
    args.messages.filter((message) => message.senderKind === 'citizen').map((message) => message.content),
  );
  insertTokenUsage(database, {
    feature,
    modelId: args.modelId,
    meterSource,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
    note: `与${args.citizenName}的${TOKEN_FEATURE_NOTE_LABELS[feature]}·第${args.round}轮`,
  }, args.now);
}

type RequiredContext =
  | { profile: ProfileDto; error: null }
  | { profile: null; error: ApiErrorEnvelope };

function requireContext(database: DatabaseSync): RequiredContext {
  const profile = getProfileDto(database);
  if (!profile) return { profile: null, error: fail('PROFILE_MISSING', '尚未完成入驻') };
  return { profile, error: null };
}

// 三模式门禁：a2a 永远可用；r2a 需要本人在线；r2r 需要双方本人都在线
function resolveModeOptions(profile: ProfileDto, citizenOwnerOnline: boolean): ChannelModeOptionDto[] {
  const selfOnline = profile.status === 'online';
  return [
    { mode: 'a2a', enabled: true, reason: null },
    {
      mode: 'r2a',
      enabled: selfOnline,
      reason: selfOnline ? null : '你当前不是在线状态，切换为「在线」后才能以真人身份发言',
    },
    {
      mode: 'r2r',
      enabled: selfOnline && citizenOwnerOnline,
      reason: !selfOnline
        ? '你当前不在线，无法发起真人对真人对话'
        : citizenOwnerOnline
          ? null
          : '对方本人当前不在线，仅可与对方孪生体对话',
    },
  ];
}

function citizenOwnerOnline(database: DatabaseSync, citizenId: string): boolean {
  const allIds = listCitizenSummaries(database).map((item) => item.id);
  return ownerOnlineAt(citizenId, allIds, Date.now());
}

export function registerChatRoute(app: WorkbenchServer): void {
  // 市民聊天线程：公开在线状态 + 三模式可用性 + 与该 PA 的全部历史对话
  app.route('GET', '/api/citizens/:citizenId/chat', ({ database, params }): CitizenChatThreadDto | ReturnType<typeof fail> => {
    const context = requireContext(database);
    if (!context.profile) return context.error;
    const citizen = getCitizenDetail(database, params.citizenId);
    if (!citizen) return fail('CITIZEN_NOT_FOUND', '没有找到这位市民');
    const ownerOnline = citizenOwnerOnline(database, citizen.id);
    const summary = listCitizenSummaries(database).find((item) => item.id === citizen.id);
    if (!summary) return fail('CITIZEN_NOT_FOUND', '没有找到这位市民');
    return {
      citizen: { ...summary, ownerOnline },
      selfOnline: context.profile.status === 'online',
      modes: resolveModeOptions(context.profile, ownerOnline),
      conversations: listConversationsByCitizen(database, citizen.id),
    };
  });

  // 市民维度发起对话：按通道模式应用在线门禁，r2r 不预置开场白，等待真人第一句
  app.route('POST', '/api/citizens/:citizenId/conversations', async ({ database, host, params, body }): Promise<Envelope> => {
    const context = requireContext(database);
    if (!context.profile) return context.error;
    const profile = context.profile;
    if (!isChannelStart(body)) return fail('CHANNEL_MODE_INVALID', '对话通道参数不合法');
    const channelMode: ChannelMode = body.channelMode;
    const citizen = getCitizenDetail(database, params.citizenId);
    if (!citizen) return fail('CITIZEN_NOT_FOUND', '没有找到这位市民');

    const ownerOnline = citizenOwnerOnline(database, citizen.id);
    const option = resolveModeOptions(profile, ownerOnline).find((item) => item.mode === channelMode);
    if (!option || !option.enabled) {
      const code = channelMode === 'r2a' ? 'R2A_SELF_OFFLINE' : 'R2R_NOT_AVAILABLE';
      return fail(code, option?.reason ?? '当前条件不满足，无法发起该对话');
    }

    const now = nowIso();
    const mode: ConversationMode = channelMode === 'a2a' ? 'auto' : 'human';
    const conversationId = createConversation(database, mode, channelMode, citizen.id, SOCIAL_TOPIC, now);
    const resolved = await resolveChatModel(host, profile.modelId);
    const base = { twin: twinPersona(profile), citizen: citizenPersona(citizen) };

    if (channelMode === 'a2a') {
      const result = await autoRound(host, resolved.model, { ...base, round: 1, history: [] } satisfies ChatContext);
      const messages: AppendMessage[] = result.replies.map((reply) => ({
        senderKind: reply.speaker === 'twin' ? 'twin' : 'citizen',
        senderId: reply.speaker === 'twin' ? profile.id : citizen.id,
        speakerName: senderName(reply.speaker === 'twin' ? 'twin' : 'citizen', profile.name || '我', citizen.name),
        content: reply.text,
      }));
      appendRound(database, conversationId, 1, result.engine, messages, now);
      recordChatMeter(database, {
        channelMode, round: 1, modelId: resolved.model, usage: result.usage,
        messages, citizenName: citizen.name, now,
      });
    } else if (channelMode === 'r2a') {
      // 真人对 Agent：对方孪生体先打招呼，随后由用户逐句发言
      const reply = await citizenReply(host, resolved.model, { ...base, round: 1, history: [] } satisfies ChatContext);
      const opening: AppendMessage[] = [{
        senderKind: 'citizen',
        senderId: citizen.id,
        speakerName: citizen.name,
        content: reply.text,
      }];
      appendRound(database, conversationId, 1, reply.engine, opening, now);
      recordChatMeter(database, {
        channelMode, round: 1, modelId: resolved.model, usage: reply.usage,
        messages: opening, citizenName: citizen.name, now,
      });
    }
    // r2r 不写入伪造开场白：线程创建后等待用户发出第一句真人消息
    return getConversationDto(database, conversationId) ?? fail('CONVERSATION_PERSIST_FAILED', '对话保存失败，请重试');
  });

  app.route('GET', '/api/conversations', ({ database }): { conversations: ConversationDto[] } | ReturnType<typeof fail> => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    return { conversations: listConversations(database) };
  });

  app.route('GET', '/api/conversations/:conversationId', ({ database, params }): Envelope => {
    const conversation = getConversationDto(database, params.conversationId);
    return conversation ?? fail('CONVERSATION_NOT_FOUND', '没有找到这场对话');
  });

  app.route('POST', '/api/conversations/:conversationId/round', async ({ database, host, params }): Promise<Envelope> => {
    const context = requireContext(database);
    if (!context.profile) return context.error;
    const profile = context.profile;
    const conversation = getConversationDto(database, params.conversationId);
    if (!conversation) return fail('CONVERSATION_NOT_FOUND', '没有找到这场对话');
    if (conversation.mode !== 'auto') return fail('CONVERSATION_MODE_MISMATCH', '真人通道不能自动推进轮次');
    if (conversation.status === 'completed' || conversation.rounds >= MAX_ROUNDS) {
      return fail('CONVERSATION_ROUND_LIMIT', `单场对话不超过 ${MAX_ROUNDS} 轮，本场已结束`);
    }
    const citizen = getCitizenDetail(database, conversation.citizenId);
    if (!citizen) return fail('CITIZEN_NOT_FOUND', '对话市民不存在');
    const round = conversation.rounds + 1;
    const resolved = await resolveChatModel(host, profile.modelId);
    const result = await autoRound(host, resolved.model, {
      twin: twinPersona(profile),
      citizen: citizenPersona(citizen),
      round,
      history: conversation.messages,
    } satisfies ChatContext);
    const now = nowIso();
    appendRound(database, conversation.id, round, result.engine, result.replies.map((reply) => ({
      senderKind: reply.speaker === 'twin' ? 'twin' : 'citizen',
      senderId: reply.speaker === 'twin' ? profile.id : citizen.id,
      speakerName: senderName(reply.speaker === 'twin' ? 'twin' : 'citizen', profile.name || '我', citizen.name),
      content: reply.text,
    })), now);
    recordChatMeter(database, {
      channelMode: conversation.channelMode,
      round,
      modelId: resolved.model,
      usage: result.usage,
      messages: result.replies.map((reply) => ({
        senderKind: reply.speaker === 'twin' ? 'twin' : 'citizen',
        senderId: reply.speaker === 'twin' ? profile.id : citizen.id,
        speakerName: senderName(reply.speaker === 'twin' ? 'twin' : 'citizen', profile.name || '我', citizen.name),
        content: reply.text,
      })),
      citizenName: citizen.name,
      now,
    });
    return getConversationDto(database, conversation.id) ?? fail('CONVERSATION_PERSIST_FAILED', '对话保存失败，请重试');
  });

  app.route('POST', '/api/conversations/:conversationId/messages', async ({ database, host, params, body }): Promise<Envelope> => {
    const context = requireContext(database);
    if (!context.profile) return context.error;
    const profile = context.profile;
    if (!isHumanMessage(body)) return fail('MESSAGE_INVALID', '消息内容不能为空');
    const conversation = getConversationDto(database, params.conversationId);
    if (!conversation) return fail('CONVERSATION_NOT_FOUND', '没有找到这场对话');
    if (conversation.mode !== 'human') return fail('CONVERSATION_MODE_MISMATCH', 'Agent 托管通道由孪生体自动发言');
    if (conversation.status === 'completed' || conversation.rounds >= MAX_ROUNDS) {
      return fail('CONVERSATION_ROUND_LIMIT', `单场对话不超过 ${MAX_ROUNDS} 轮，本场已结束`);
    }
    const citizen = getCitizenDetail(database, conversation.citizenId);
    if (!citizen) return fail('CITIZEN_NOT_FOUND', '对话市民不存在');
    const round = conversation.rounds + 1;
    const chatContext = {
      twin: twinPersona(profile),
      citizen: citizenPersona(citizen),
      round,
      history: conversation.messages,
    } satisfies ChatContext;
    const now = nowIso();
    // r2r 为本地模拟引擎，不需要宿主模型；其余通道只解析一次模型并复用于计量记录
    const resolvedModel = conversation.channelMode === 'r2r'
      ? ''
      : (await resolveChatModel(host, profile.modelId)).model;

    // r2r：种子市民无真实用户，回复固定走本地模拟真人引擎并显式标记 local
    const reply = conversation.channelMode === 'r2r'
      ? realPersonReply(chatContext)
      : await citizenReply(host, resolvedModel, chatContext);
    const roundMessages: AppendMessage[] = [
      {
        senderKind: 'user',
        senderId: profile.id,
        speakerName: profile.name || '我',
        content: body.content.trim().slice(0, 500),
      },
      {
        senderKind: 'citizen',
        senderId: citizen.id,
        speakerName: citizen.name,
        content: reply.text,
      },
    ];
    appendRound(database, conversation.id, round, reply.engine, roundMessages, now);
    recordChatMeter(database, {
      channelMode: conversation.channelMode,
      round,
      modelId: resolvedModel,
      usage: reply.usage,
      messages: roundMessages,
      citizenName: citizen.name,
      now,
    });
    // 真人发言反哺自动标签：仅 user 消息进入聊天来源语料，下一轮匹配即生效
    syncProfileAutoTags(database, now);
    return getConversationDto(database, conversation.id) ?? fail('CONVERSATION_PERSIST_FAILED', '对话保存失败，请重试');
  });
}
