// ABOUTME: 市民社交对话引擎：LLM 角色扮演 + 确定性本地降级脚本；单场 30 轮上限由路由层强制。
// 场所体系下线后对话不再按场所分题，统一围绕双方画像展开日常社交。

import type { HostClient, ChatMessage } from '../../../sdk/host.mjs';
import type { ChatEngine, MessageDto, SenderKind } from '../../contracts/simcity.ts';
import { safeLlmCall } from './llm.ts';
import { readHostUsage, type MeterUsage } from './token-meter.ts';

export interface ChatPersona {
  name: string;
  occupation: string;
  hobbies: string;
  diet: string;
  valuesText: string;
  intro: string;
}

export interface ChatContext {
  round: number;
  twin: ChatPersona;
  citizen: ChatPersona;
  history: MessageDto[];
}

export interface RoundReply {
  speaker: 'twin' | 'citizen';
  text: string;
}

export interface RoundResult {
  engine: ChatEngine;
  replies: RoundReply[];
  // 宿主返回的真实 token 用量；本地降级时为 undefined，由路由层转估算
  usage?: MeterUsage;
}

export interface ReplyResult {
  engine: ChatEngine;
  text: string;
  usage?: MeterUsage;
}

function historyMessages(history: MessageDto[]): ChatMessage[] {
  return history.map((message) => {
    const role: 'user' | 'assistant' = message.senderKind === 'citizen' ? 'assistant' : 'user';
    return { role, content: `${message.speakerName}：${message.content}` };
  });
}

function systemPrompt(ctx: ChatContext): string {
  const { twin, citizen } = ctx;
  return [
    '你在 Simcity 虚拟城市主持一场数字孪生社交对话，话题围绕双方的生活方式、兴趣与价值观自然展开。',
    `角色一：市民「${citizen.name}」，职业${citizen.occupation || '未知'}，爱好${citizen.hobbies || '未知'}，饮食习惯${citizen.diet || '未知'}，信条：${citizen.valuesText || '认真生活'}。`,
    `角色二：用户的数字孪生「${twin.name}」，爱好${twin.hobbies || '未知'}，饮食习惯${twin.diet || '未知'}。`,
    '规则：每轮两人各说一句中文；友好自然、带一点二次元活泼感；从日常话题逐渐延伸到生活方式与价值观；每句不超过 60 字；不要重复历史；不要旁白、动作描写或表情符号之外的装饰。',
  ].join('\n');
}

const AUTO_ROUND_SCHEMA = {
  type: 'object',
  properties: {
    replies: {
      type: 'array',
      minItems: 2,
      maxItems: 2,
      items: {
        type: 'object',
        properties: {
          speaker: { type: 'string', enum: ['twin', 'citizen'] },
          text: { type: 'string' },
        },
        required: ['speaker', 'text'],
      },
    },
  },
  required: ['replies'],
} as const;

function normalizeReplies(value: unknown): RoundReply[] | null {
  if (value === null || typeof value !== 'object' || !('replies' in value)) return null;
  const raw = (value as { replies: unknown }).replies;
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const replies: RoundReply[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== 'object') return null;
    const record = item as Record<string, unknown>;
    if (record.speaker !== 'twin' && record.speaker !== 'citizen') return null;
    if (typeof record.text !== 'string' || record.text.trim().length === 0 || record.text.length > 200) return null;
    replies.push({ speaker: record.speaker, text: record.text.trim() });
  }
  const speakers = new Set(replies.map((reply) => reply.speaker));
  if (speakers.size !== 2) return null;
  return replies.sort((a, b) => (a.speaker === 'twin' ? -1 : 1) - (b.speaker === 'twin' ? -1 : 1));
}

// 本地降级脚本：四组通用日常社交对话，按轮次循环，保证无 LLM 时流程仍可完整演练
function localAutoRound(ctx: ChatContext): RoundReply[] {
  const { twin, citizen, round } = ctx;
  const index = (round - 1) % 4;
  const scripts: Array<[string, string]> = [
    ['今天在城市里逛了一圈，你平时闲下来喜欢做点什么？', `我平时喜欢${citizen.hobbies || '到处走走'}，忙完一阵总得给自己留点充电时间。`],
    [`我最近迷上${twin.hobbies || '探索新店'}，你有什么私藏的好去处吗？`, `当然有，我职业是${citizen.occupation || '自由职业'}，同行里不少有趣的人，改天给你引荐。`],
    ['说起来，你觉得两个人相处最重要的是什么？', `我信条是${citizen.valuesText || '真诚相待'}，能聊到一起、吃得合拍就很难得。`],
    ['那下次约个时间一起体验一下？我带上清单，你负责带路。', `好啊，我${citizen.diet || '不挑食'}，吃饭打卡或者安静发呆都奉陪。`],
  ];
  const pair = scripts[index];
  return [
    { speaker: 'twin', text: pair[0] },
    { speaker: 'citizen', text: pair[1] },
  ];
}

function localCitizenReply(ctx: ChatContext): string {
  const lines = [
    `哈哈这个我有共鸣，我平时${ctx.citizen.hobbies || '喜欢到处看看'}，最懂这种快乐。`,
    `说起来我职业是${ctx.citizen.occupation || '自由职业'}，平时见的人多，故事也攒了一箩筐。`,
    '跟你聊天挺轻松的，感觉不像第一次认识。',
    `我相信${ctx.citizen.valuesText || '认真生活的人运气不会差'}，我们下次接着聊。`,
  ];
  return lines[(ctx.history.length + ctx.round) % lines.length];
}

export async function autoRound(host: HostClient, model: string, ctx: ChatContext): Promise<RoundResult> {
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(ctx) },
    ...historyMessages(ctx.history),
    { role: 'user', content: `请输出第 ${ctx.round} 轮对话，两人各说一句。` },
  ];
  const result = await safeLlmCall(() =>
    host.llm.generateObject({ model, messages, schema: AUTO_ROUND_SCHEMA, temperature: 0.8, maxOutputTokens: 500 }),
  );
  if (result.ok) {
    const replies = normalizeReplies((result.value as { object: unknown }).object);
    if (replies) return { engine: 'llm', replies, usage: readHostUsage(result.value) ?? undefined };
  }
  return { engine: 'local', replies: localAutoRound(ctx) };
}

// r2r 真人对真人的本地模拟回复：种子市民背后没有真实用户，此函数显式本地生成、不调用 LLM，
// 路由层固定以 engine='local' 标记，UI 必须展示模拟声明，不得伪装成真实真人消息。
function localRealPersonReply(ctx: ChatContext): string {
  const lines = [
    '被你这么一说我也想出门转转了，最近确实宅太久。',
    '真的假的，我也超爱这个，下次可以约着一起打卡。',
    `我平时不怎么挑食，不过聊到${ctx.citizen.hobbies || '玩'}我可就不困了。`,
    '跟你聊天时间过得好快，先忙啦，回头接着说。',
  ];
  return lines[(ctx.history.length + ctx.round) % lines.length];
}

// r2r 通道唯一回复入口：永远本地引擎，避免把模拟回复包装成智能模型输出
export function realPersonReply(ctx: ChatContext): ReplyResult {
  return { engine: 'local', text: localRealPersonReply(ctx) };
}

export async function citizenReply(host: HostClient, model: string, ctx: ChatContext): Promise<ReplyResult> {
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        `你扮演 Simcity 城市里的市民「${ctx.citizen.name}」，职业${ctx.citizen.occupation || '未知'}，` +
        `爱好${ctx.citizen.hobbies || '未知'}，饮食${ctx.citizen.diet || '未知'}。请用一句不超过 60 字的中文回复对方，` +
        '友好自然、带一点二次元活泼感，围绕日常生活与兴趣延伸，不要旁白或动作描写。',
    },
    ...historyMessages(ctx.history),
  ];
  const result = await safeLlmCall(() =>
    host.llm.generateText({ model, messages, temperature: 0.8, maxOutputTokens: 200 }),
  );
  if (result.ok && result.value.text.trim().length > 0) {
    return {
      engine: 'llm',
      text: result.value.text.trim().slice(0, 200),
      usage: readHostUsage(result.value) ?? undefined,
    };
  }
  return { engine: 'local', text: localCitizenReply(ctx) };
}

export function senderName(kind: SenderKind, twinName: string, citizenName: string): string {
  if (kind === 'citizen') return citizenName;
  if (kind === 'user') return twinName;
  return `${twinName}的孪生体`;
}
