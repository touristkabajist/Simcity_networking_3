// ABOUTME: Business Agent 对话引擎：场景店铺对话（Business Agent 主动开场，30 轮上限由路由强制）
// 与 Auto B2P 自主沟通（有限轮次、PA 先开口）；LLM 失败统一降级到确定性本地脚本，响应带 engine 标记。
// 场所体系下线后，场景话题由商家类别（BaCategory）经 ba-topics 推导。

import type { HostClient, ChatMessage } from '../../../sdk/host.mjs';
import { B2P_MAX_ROUNDS, type BaCategory, type BaEngineMessage } from '../../contracts/business.ts';
import { baTopic } from './ba-topics.ts';
import { safeLlmCall } from './llm.ts';

export interface BaEngineAgent {
  name: string;
  brand: string;
  intro: string;
  category: BaCategory;
}

export interface BaEnginePersona {
  name: string;
  hobbies: string;
  diet: string;
  valuesText: string;
}

export interface BaChatContext {
  ba: BaEngineAgent;
  pa: BaEnginePersona;
  round: number;
  history: BaEngineMessage[];
}

export interface B2pEngineContext {
  ba: BaEngineAgent;
  pa: BaEnginePersona;
  interestSummary: string;
  couponTitle: string;
  couponDiscount: string;
  eventWindow: string;
}

// Business Agent 主动开场：固定本地模板，保证进入场景立刻有招呼，不依赖 LLM 可用性
export function baGreeting(ba: BaEngineAgent): string {
  const name = ba.name;
  const greetings: Record<BaCategory, string> = {
    restaurant: `欢迎光临${name}！我是这里的 Business Agent，先从今天的胃口聊起吧，你平时偏好什么口味？`,
    bookstore: `欢迎来到${name}，我是驻店 Business Agent，最近读到什么有意思的书了吗？`,
    cinema: `欢迎光临${name}！我是影院 Business Agent，最近有没有哪部电影让你印象深刻？`,
    hospital: `你好，这里是${name}，我是养生亭院的 Business Agent，先来聊聊你最近的作息和日常状态吧？`,
    cafe: `欢迎光临${name}！我是咖啡馆 Business Agent，今天想喝点什么？手冲还是特调都可以问我。`,
    life_service: `你好，这里是${name}，我是生活服务 Business Agent，最近有什么日常琐事需要搭把手吗？`,
    fitness: `欢迎光临${name}！我是武馆 Business Agent，先聊聊你平时的训练习惯吧，今天想练点什么？`,
  };
  return greetings[ba.category];
}

// 本地降级脚本：每个类别四组对话，按轮次循环；pa 先开口，ba 回应并自然带出店铺信息
function localSceneRound(ctx: BaChatContext): BaEngineMessage[] {
  const index = (ctx.round - 1) % 4;
  const scripts: Record<BaCategory, Array<[string, string]>> = {
    restaurant: [
      ['我最近在探索城市里的宝藏小店，你们家招牌是什么？', '我们家招牌菜每天新鲜备料，闭眼点不踩雷，口味轻重都可以提前说。'],
      ['工作日中午来吃方便吗？', '午市套餐出餐很快，开门就能下单，翻台也快，适合午休过来。'],
      ['周末想约朋友聚餐，有包厢吗？', '有多人主题包厢，免服务费，记得提前在店铺页在线预约。'],
      ['有没有优惠可以先领一张？', '满减优惠券已挂在店铺页，领完到店出示就行，还能叠加会员权益。'],
    ],
    bookstore: [
      ['我一进书店就走不动路，最近有什么新书推荐？', '本周编辑推荐区刚上新，我可以按你的阅读口味挑一本。'],
      ['你们平时会办读书活动吗？', '每周有读书交流会，席位免费但需要提前报名留座。'],
      ['咖啡吧台和阅读区是在一起的吗？', '是的，沙龙套票还含一杯手冲咖啡，边喝边读很舒服。'],
      ['有适合周末参加的主题活动吗？', '这周六有咖啡与文学主题沙龙，名额有限，先到先得。'],
    ],
    cinema: [
      ['最近口碑片太多看不过来，有什么排片建议？', '午夜复映场很热门，胶片质感只放一场，建议尽快锁定座位。'],
      ['双人观影套餐包含什么？', '两张票加爆米花和汽水，用券还能再减，很适合约会。'],
      ['映后有交流环节吗？', '月度导演见面会免费报名，凭票入场就能参加。'],
      ['在线选座后到店怎么取票？', '报 Simcity 昵称即可取票，开场前 15 分钟到场最好。'],
    ],
    hospital: [
      ['我最近总熬夜，白天精神不太好。', '先从固定起床时间调整开始，安神助眠作息营可以陪你做四周睡眠日记共修。'],
      ['养生工坊都练些什么？', '太极晨练、冥想调息和草本茶会四节课一套，都是健康生活方式活动，不涉及诊疗。'],
      ['周末有健康类活动吗？', '周末有养生茶话会，免费留座还能品鉴当季草本茶，大家一起交流作息心得。'],
      ['养生套票现在有优惠吗？', '立减券在店铺页领取，四季工坊套票用最划算，会员还能优先留座。'],
    ],
    fitness: [
      ['第一次来，新手适合从什么课开始？', '每周二四六的太极晨练团课免费且温和，先找教练做个体态建议再上力量区。'],
      ['石锁训练和普通哑铃有什么区别？', '石锁是武馆传统器械，更考验核心稳定，月卡学员有基础动作指导课。'],
      ['月度挑战是什么玩法？', '冬季木人桩挑战赛三项全能，完赛发定制木牌徽章，报名页就能锁定名额。'],
      ['团课时间和上班冲突怎么办？', '演武大厅每天开放到二十二点，力量区可自由训练，团课计划表贴在门口。'],
    ],
    cafe: [
      ['你们家豆子是什么风味的？', '本季是坚果巧克力调性的中深烘，做奶咖和手冲都顺口。'],
      ['带电脑来办公方便吗？', '店里有长桌和充电位，点一杯可以坐一下午，欢迎常来。'],
      ['有没有不含咖啡因的选择？', '有无咖啡因饮品和花果茶，晚上来也不怕影响睡眠。'],
      ['会员有什么专属权益？', '会员日第二杯半价，积豆还能兑换挂耳包和甜点。'],
    ],
    life_service: [
      ['第一次来，你们主要能帮我处理什么？', '日常跑腿、代办和预约都能接，你说需求我来排期。'],
      ['下单后大概多久能上门？', '常规时段当天响应，紧急需求可以备注，我们优先安排。'],
      ['服务过程有问题怎么反馈？', '订单页可以直接提交反馈，客服会在一个工作日内跟进。'],
      ['长期合作有优惠吗？', '周期性服务有套餐价，在店铺页领取合约券更划算。'],
    ],
  };
  const pair = scripts[ctx.ba.category][index];
  return [
    { speaker: 'pa', text: pair[0] },
    { speaker: 'ba', text: pair[1] },
  ];
}

function localHumanReply(ctx: BaChatContext): string {
  const lines: Record<BaCategory, string[]> = {
    restaurant: [
      '这个问题问得好，我们家食材每天新鲜配送，招牌菜闭眼点不踩雷。',
      '把口味偏好告诉我，我来帮你搭配辣度和套餐。',
      '预约入口就在店铺页，选好时间提交就行，到店报昵称。',
      '优惠券记得先领，满减和活动可以叠加会员权益。',
    ],
    bookstore: [
      '这个书架是本周编辑推荐区，我可以按你的阅读口味挑一本。',
      '沙龙活动名额走得很快，建议先报名再安排行程。',
      '年卡用户有优先席位，还含手冲咖啡券。',
      '读书交流会免费开放，记得在活动页提前留座。',
    ],
    cinema: [
      '这个场次激光厅视野最好，选中间靠后位置体验最佳。',
      '双人套餐很适合约会，用券后比单点划算不少。',
      '复映场只排一场，想看的话建议尽快锁定座位。',
      '取票报昵称就行，开场前会有提醒通知。',
    ],
    hospital: [
      '这里只做健康生活方式陪伴，不提供医疗诊断，身体不舒服记得去专业医疗机构。',
      '作息问题建议先记一周睡眠日记，茶话会时带来一起找调整思路。',
      '公益茶话会名额有限，预约后请准时签到，现场还有草本茶品鉴。',
      '养生工坊券在店铺页领取，预约结算时会自动备注，不涉及任何诊疗项目。',
    ],
    fitness: [
      '新客体验券可以兑一节免费私教指导，含体态建议和训练计划，先领券再预约最划算。',
      '木人桩和石锁区都有基础指导，月卡学员不限次进场，记得循序渐进别冲重量。',
      '挑战赛报名费含保险与木牌徽章，名额二十四人，报满即止。',
      '晨练团课免费但要提前报名，庭院位置有限，预约后刷昵称签到入场。',
    ],
    cafe: [
      '喜欢清爽口感可以试试单品手冲，偏爱浓郁就选奶咖。',
      '今日甜点和咖啡豆都是限量供应，售完即止。',
      '外卖和到店同价，会员积分两边都能累计。',
      '有过敏原可以提前告诉我，饮品搭配会帮你避开。',
    ],
    life_service: [
      '把具体时间和地点发给我，我先帮你查可预约档期。',
      '这项服务支持套餐价，长期用比单次下单省不少。',
      '上门师傅都经过实名核验，服务过程可追踪。',
      '售后有保障，不满意可以在订单页申请复核。',
    ],
  };
  const pool = lines[ctx.ba.category];
  return pool[(ctx.history.length + ctx.round) % pool.length];
}

const SCENE_ROUND_SCHEMA = {
  type: 'object',
  properties: {
    replies: {
      type: 'array',
      minItems: 2,
      maxItems: 2,
      items: {
        type: 'object',
        properties: {
          speaker: { type: 'string', enum: ['pa', 'ba'] },
          text: { type: 'string' },
        },
        required: ['speaker', 'text'],
      },
    },
  },
  required: ['replies'],
} as const;

function normalizeSceneReplies(value: unknown): BaEngineMessage[] | null {
  if (value === null || typeof value !== 'object' || !('replies' in value)) return null;
  const raw = (value as { replies: unknown }).replies;
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const replies: BaEngineMessage[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== 'object') return null;
    const record = item as Record<string, unknown>;
    if (record.speaker !== 'pa' && record.speaker !== 'ba') return null;
    if (typeof record.text !== 'string' || record.text.trim().length === 0 || record.text.length > 200) return null;
    replies.push({ speaker: record.speaker, text: record.text.trim() });
  }
  const speakers = new Set(replies.map((reply) => reply.speaker));
  if (speakers.size !== 2) return null;
  return replies.sort((a, b) => (a.speaker === 'pa' ? -1 : 1) - (b.speaker === 'pa' ? -1 : 1));
}

function sceneSystemPrompt(ctx: BaChatContext): string {
  return [
    `你在 Simcity 虚拟城市扮演商家「${ctx.ba.name}」（品牌：${ctx.ba.brand || '独立店铺'}）的 Business Agent，`,
    `与用户的数字孪生「${ctx.pa.name}」在店铺场景对话，话题切入点是${baTopic(ctx.ba.category)}。`,
    'Business Agent 职责：自动介绍店铺、回答商品与服务问题、推荐合适商品、发布线下活动、提供优惠券、引导预约。',
    '规则：本轮两人各说一句中文，pa 先开口提问或分享，ba 再回应并自然带出店铺的商品、活动或优惠；',
    '每句不超过 60 字；友好自然、带一点二次元活泼感；不要重复历史；不要旁白或动作描写；',
    'Business Agent 不得承诺自动下单、自动支付或代替用户消费。',
  ].join('');
}

function historyMessages(history: BaEngineMessage[]): ChatMessage[] {
  return history.map((message) => ({
    role: message.speaker === 'ba' ? 'assistant' : 'user',
    content: `${message.speaker === 'ba' ? 'Business Agent' : '数字孪生'}：${message.text}`,
  }));
}

// 场景自动轮：pa 与 ba 各一句；LLM 不可用时降级本地脚本
export async function baSceneAutoRound(
  host: HostClient,
  model: string,
  ctx: BaChatContext,
): Promise<{ engine: 'llm' | 'local'; replies: BaEngineMessage[] }> {
  const messages: ChatMessage[] = [
    { role: 'system', content: sceneSystemPrompt(ctx) },
    ...historyMessages(ctx.history),
    { role: 'user', content: `请输出第 ${ctx.round} 轮对话，两人各说一句。` },
  ];
  const result = await safeLlmCall(() =>
    host.llm.generateObject({ model, messages, schema: SCENE_ROUND_SCHEMA, temperature: 0.8, maxOutputTokens: 500 }),
  );
  if (result.ok) {
    const replies = normalizeSceneReplies((result.value as { object: unknown }).object);
    if (replies) return { engine: 'llm', replies };
  }
  return { engine: 'local', replies: localSceneRound(ctx) };
}

// 真人对 Business Agent 发言后的单条回复
export async function baSceneHumanReply(
  host: HostClient,
  model: string,
  ctx: BaChatContext,
): Promise<{ engine: 'llm' | 'local'; text: string }> {
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        `你扮演 Simcity 商家「${ctx.ba.name}」的 Business Agent，驻店话题切入点是${baTopic(ctx.ba.category)}。` +
        '请用一句不超过 60 字的中文回复顾客，友好自然、带一点二次元活泼感，可自然介绍商品、活动或优惠，' +
        '不要旁白或动作描写，不得承诺自动下单或支付。',
    },
    ...historyMessages(ctx.history),
  ];
  const result = await safeLlmCall(() =>
    host.llm.generateText({ model, messages, temperature: 0.8, maxOutputTokens: 200 }),
  );
  if (result.ok && result.value.text.trim().length > 0) {
    return { engine: 'llm', text: result.value.text.trim().slice(0, 200) };
  }
  return { engine: 'local', text: localHumanReply(ctx) };
}

// ===== Auto B2P Trade 自主沟通 =====

const B2P_SCHEMA = {
  type: 'object',
  properties: {
    messages: {
      type: 'array',
      minItems: 6,
      maxItems: B2P_MAX_ROUNDS,
      items: {
        type: 'object',
        properties: {
          speaker: { type: 'string', enum: ['pa', 'ba'] },
          text: { type: 'string' },
        },
        required: ['speaker', 'text'],
      },
    },
  },
  required: ['messages'],
} as const;

function normalizeB2pMessages(value: unknown): BaEngineMessage[] | null {
  if (value === null || typeof value !== 'object' || !('messages' in value)) return null;
  const raw = (value as { messages: unknown }).messages;
  if (!Array.isArray(raw) || raw.length < 6 || raw.length > B2P_MAX_ROUNDS) return null;
  const messages: BaEngineMessage[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== 'object') return null;
    const record = item as Record<string, unknown>;
    if (record.speaker !== 'pa' && record.speaker !== 'ba') return null;
    if (typeof record.text !== 'string' || record.text.trim().length === 0 || record.text.length > 200) return null;
    messages.push({ speaker: record.speaker, text: record.text.trim() });
  }
  if (messages[0].speaker !== 'pa') return null;
  return messages;
}

// 本地 B2P 脚本：PA 表达需求 -> Business Agent 推介活动 -> PA 询问时间价格参与方式 -> Business Agent 作答 -> PA 交真人确认
export function localB2pDialogue(ctx: B2pEngineContext): BaEngineMessage[] {
  const offerTitle = ctx.couponTitle || `${ctx.ba.name} 到店推荐`;
  const offerDetail = ctx.couponDiscount || ctx.ba.intro.slice(0, 40);
  const windowText = ctx.eventWindow || '近期周末时段';
  return [
    { speaker: 'pa', text: `我的主人喜欢${ctx.interestSummary}，平时也留意相关的线下活动。` },
    { speaker: 'ba', text: `那你来对了，我们近期推出「${offerTitle}」，很贴合你主人的兴趣。` },
    { speaker: 'pa', text: '请介绍活动时间、价格和参与方式。' },
    { speaker: 'ba', text: `活动安排在${windowText}，${offerDetail}；在 Simcity 预约即可锁定名额，到店报昵称签到。` },
    { speaker: 'pa', text: '条件很匹配，我会把推荐整理给主人亲自确认，Agent 不会替他下单或支付。' },
    { speaker: 'ba', text: '明白，我们只保留预约名额，任何消费都由本人到店确认后完成，期待你们的到来。' },
  ];
}

export async function b2pDialogue(
  host: HostClient,
  model: string,
  ctx: B2pEngineContext,
): Promise<{ engine: 'llm' | 'local'; messages: BaEngineMessage[] }> {
  const messages: ChatMessage[] = [
    { role: 'system', content: [
      '你在模拟 Simcity 的 Auto B2P Trade 自主沟通：Personal Agent 代表用户表达兴趣与消费需求，',
      'Business Agent 代表商家介绍产品、服务和活动，双方在用户授权范围内有限轮次沟通。',
      `用户兴趣摘要：${ctx.interestSummary}；商家「${ctx.ba.name}」简介：${ctx.ba.intro}；`,
      `推荐活动/券：${ctx.couponTitle || '门店当期推荐'}（${ctx.couponDiscount || '到店咨询'}，时间：${ctx.eventWindow || '以门店公示为准'}）。`,
      '规则：输出 6 条消息，pa 先 ba 后交替；pa 表达需求并询问活动时间、价格与参与方式，ba 如实介绍优惠；',
      '最后 pa 表示将交由真人用户确认；每条不超过 60 字中文；Business Agent 不得自动下单、支付或承诺消费。',
    ].join('') },
  ];
  const result = await safeLlmCall(() =>
    host.llm.generateObject({ model, messages, schema: B2P_SCHEMA, temperature: 0.7, maxOutputTokens: 800 }),
  );
  if (result.ok) {
    const parsed = normalizeB2pMessages((result.value as { object: unknown }).object);
    if (parsed) return { engine: 'llm', messages: parsed };
  }
  return { engine: 'local', messages: localB2pDialogue(ctx) };
}
