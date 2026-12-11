// ABOUTME: Business Agent 与 Auto B2P Trade 离线测试：契约守卫、匹配评分、本地引擎降级、地图落点与在场模式；不访问数据库。
// 去场所化后商家按六类 BaCategory 组织，地图落点统一收敛在唯一商业街区矩形内。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HostClient } from '../sdk/host.mjs';
import {
  B2P_MAX_ROUNDS,
  BA_CATEGORIES,
  BA_MAX_ROUNDS,
  isBaBehaviorConfig,
  isBaBookingDto,
  isBaConversationDto,
  isBaHumanMessage,
  isBaSceneStart,
  isBaStatsDto,
  isBaStatusUpdate,
  isBaUpsertRequest,
  isB2pActionRequest,
  isB2pOpportunityDto,
  isBookingCreateRequest,
  isBusinessAgentDto,
  isShopPresenceDto,
  isShopVisitorDto,
  type BaCategory,
  type BaUpsertRequestDto,
} from '../src/contracts/business.ts';
import { baMapPosition, baPresenceModeAt, BA_PRESENCE_BUCKET_MS } from '../src/contracts/business-sim.ts';
import { COMMERCIAL_DISTRICT } from '../src/contracts/city-sim.ts';
import { CATEGORY_KEYWORDS, rankBaMatches, scoreBa, type BaInterestContext, type BaMatchSubject } from '../src/server/services/b2p-matching.ts';
import { baGreeting, baSceneAutoRound, baSceneHumanReply, b2pDialogue, localB2pDialogue } from '../src/server/services/ba-engine.ts';
import { baCategoryLabel, baPresenceLabel, baPresenceTone, opportunityStatusLabel, priceRangeLabel, shopPresenceStateLabel } from '../src/ui/business-format.ts';

const NOW = '2026-12-10T08:00:00.000Z';

function validUpsert(overrides: Partial<BaUpsertRequestDto> = {}): BaUpsertRequestDto {
  return {
    name: '方块灶餐厅',
    brand: '红石餐饮',
    category: 'restaurant',
    logoColor: '#e84a39',
    logoPattern: 'roof',
    location: 'Simcity 青石巷 12 号',
    intro: '主打川湘小炒的像素风餐厅。',
    photoCards: [{ color: '#c9604b', pattern: 'roof', caption: '门头' }],
    priceMin: 3200,
    priceMax: 12800,
    businessHours: '10:30–22:00',
    promotion: '午餐第二份半价',
    targetCustomers: ['美食探店', '无辣不欢'],
    contact: '0571-8888-0101',
    bookingMethods: ['电话预约', '在线预约'],
    behavior: {
      autoIntro: true,
      answerQuestions: true,
      recommendProducts: true,
      publishEvents: true,
      offerCoupons: true,
      acceptBookings: true,
      trackStats: true,
    },
    catalog: [{ kind: 'product', name: '红石麻辣香锅', description: '招牌', priceMinor: 6800, tags: ['辣味'] }],
    coupons: [{
      kind: 'event',
      title: '周末辣味品鉴会',
      description: '主厨带品',
      discountText: '票价 ¥88',
      eventStartAt: '2026-12-19T11:00',
      eventEndAt: '2026-12-19T13:30',
      capacity: 20,
    }],
    ...overrides,
  };
}

// 六类商家各一个匹配主体，覆盖去场所化后的完整 BaCategory 枚举
function subjects(): BaMatchSubject[] {
  return BA_CATEGORIES.map((category) => ({
    baId: `ba-${category}`,
    name: `商家-${category}`,
    brand: '品牌',
    category,
    intro: '介绍',
    targetCustomers: category === 'restaurant' ? ['美食探店', '无辣不欢'] : category === 'bookstore' ? ['读小说', '咖啡冲煮'] : [],
    catalogTexts: category === 'restaurant' ? ['红石麻辣香锅'] : category === 'bookstore' ? ['文学沙龙年卡'] : [],
    couponTitles: category === 'bookstore' ? ['咖啡与文学主题沙龙'] : [],
  }));
}

function interest(partial: Partial<BaInterestContext>): BaInterestContext {
  return { tagNames: [], hobbies: '', diet: '', valuesText: '', portrait: '', ...partial };
}

// 离线 Host：所有 LLM 调用失败，强制走本地降级引擎
const offlineHost = {
  llm: {
    generateObject: async () => Promise.reject(new Error('offline')),
    generateText: async () => Promise.reject(new Error('offline')),
  },
} as unknown as HostClient;

const engineAgent = (category: BaCategory) => ({
  name: `测试商家-${category}`,
  brand: '测试品牌',
  intro: '测试介绍',
  category,
});

const enginePersona = { name: '麦小块的孪生体', hobbies: '游泳、编程', diet: '无辣不欢', valuesText: '真诚' };

test('轮次上限：场景对话 30 轮、B2P 自主沟通 8 条消息', () => {
  assert.equal(BA_MAX_ROUNDS, 30);
  assert.equal(B2P_MAX_ROUNDS, 8);
});

test('入驻请求守卫接受完整 payload，拒绝缺失必填与枚举越界', () => {
  assert.equal(isBaUpsertRequest(validUpsert()), true);
  assert.equal(isBaUpsertRequest(validUpsert({ name: '   ' })), false);
  assert.equal(isBaUpsertRequest(validUpsert({ name: 'x'.repeat(61) })), false);
  assert.equal(isBaUpsertRequest(validUpsert({ category: 'magic' as never })), false);
  assert.equal(isBaUpsertRequest(validUpsert({ logoPattern: 'magic' as never })), false);
  assert.equal(isBaUpsertRequest(validUpsert({ priceMin: 100, priceMax: 50 })), false);
  assert.equal(isBaUpsertRequest(validUpsert({ priceMin: -1 })), false);
  const badBehavior = { ...validUpsert().behavior, autoIntro: 'yes' };
  assert.equal(isBaUpsertRequest(validUpsert({ behavior: badBehavior as never })), false);
  assert.equal(isBaUpsertRequest(null), false);
  assert.equal(isBaUpsertRequest({ ...validUpsert(), catalog: [{ kind: 'magic', name: 'x', priceMinor: 10 }] }), false);
});

test('对话、商机动作与预约请求守卫', () => {
  assert.equal(isBaSceneStart({ mode: 'auto' }), true);
  assert.equal(isBaSceneStart({ mode: 'r2r' }), false);
  assert.equal(isBaHumanMessage({ content: '你好' }), true);
  assert.equal(isBaHumanMessage({ content: '   ' }), false);
  assert.equal(isB2pActionRequest({ action: 'view' }), true);
  assert.equal(isB2pActionRequest({ action: 'invite' }), false);
  assert.equal(isB2pActionRequest({ action: 'invite', citizenId: 'c1' }), true);
  assert.equal(isB2pActionRequest({ action: 'fly' }), false);
  assert.equal(isBookingCreateRequest({ subject: '周末品鉴会两人席位', contactNote: '', couponId: '' }), true);
  assert.equal(isBookingCreateRequest({ subject: ' ' }), false);
  assert.equal(isBaStatusUpdate({ status: 'paused' }), true);
  assert.equal(isBaStatusUpdate({ status: 'deleted' }), false);
});

test('DTO 守卫校验枚举、模式与数值字段', () => {
  assert.equal(isBaBehaviorConfig({
    autoIntro: true, answerQuestions: true, recommendProducts: false, publishEvents: true,
    offerCoupons: true, acceptBookings: true, trackStats: true,
  }), true);
  assert.equal(isBaBehaviorConfig({ autoIntro: true }), false);

  const agent = {
    id: 'ba-001', ownerType: 'seed', name: '方块灶餐厅', brand: '红石', logoColor: '#e84a39', logoPattern: 'roof',
    category: 'restaurant', location: '', intro: '', priceMin: 0, priceMax: 100, currency: 'CNY',
    businessHours: '', promotion: '', status: 'active', presenceMode: 'auto', behavior: {
      autoIntro: true, answerQuestions: true, recommendProducts: true, publishEvents: true,
      offerCoupons: true, acceptBookings: true, trackStats: true,
    },
    isFavorited: false, catalogCount: 1, couponCount: 1, createdAt: NOW, updatedAt: NOW,
  };
  assert.equal(isBusinessAgentDto(agent), true);
  assert.equal(isBusinessAgentDto({ ...agent, ownerType: 'ghost' }), false);

  const conversation = {
    id: 'bconv-1', kind: 'scene', mode: 'auto', baId: 'ba-001', baName: '方块灶餐厅', profileId: 'me',
    rounds: 1, maxRounds: 30, status: 'active', engine: 'local', topic: '饮食',
    createdAt: NOW, updatedAt: NOW, messages: [],
  };
  assert.equal(isBaConversationDto(conversation), true);
  assert.equal(isBaConversationDto({ ...conversation, mode: 'telepathy' }), false);
  assert.equal(isBaConversationDto({ ...conversation, kind: 'b2p', mode: 'auto', status: 'completed' }), true);

  const opportunity = {
    id: 'bop-1', baId: 'ba-001', baName: '方块灶餐厅', brand: '红石', logoColor: '#000', logoPattern: 'badge',
    conversationId: 'bconv-1', couponId: '', couponTitle: '', title: '推荐',
    summary: '摘要', matchScore: 80, reasons: ['原因'], status: 'pending',
    inviteCitizenId: '', inviteCreatedAt: '', createdAt: NOW, updatedAt: NOW,
  };
  assert.equal(isB2pOpportunityDto(opportunity), true);
  assert.equal(isB2pOpportunityDto({ ...opportunity, status: 'dreaming' }), false);

  const booking = {
    id: 'bbk-1', baId: 'ba-001', baName: '方块灶餐厅', couponId: '', subject: '预约',
    contactNote: '', status: 'requested', createdAt: NOW, updatedAt: NOW,
  };
  assert.equal(isBaBookingDto(booking), true);
  assert.equal(isBaStatsDto({
    baId: 'ba-001', interactionCount: 1, conversationCount: 1, b2pCount: 0, viewCount: 1,
    favoriteCount: 0, couponClaimCount: 0, bookingCount: 0, blockedCount: 0, conversionRate: 0,
  }), true);
});

test('商铺在场实况守卫：访客枚举与信封结构逐项校验', () => {
  const visitor = {
    citizenId: 'c1', name: '林晚晴', avatarColor: '#6fbf5a', occupation: '书店店员',
    intro: '爱阅读', state: 'seated', ownerOnline: true,
  };
  assert.equal(isShopVisitorDto(visitor), true);
  assert.equal(isShopVisitorDto({ ...visitor, state: 'roaming' }), false);
  assert.equal(isShopVisitorDto({ ...visitor, ownerOnline: 'yes' }), false);
  assert.equal(isShopVisitorDto(null), false);
  const presence = {
    baId: 'ba-001',
    serverTime: NOW,
    visitors: [visitor, { ...visitor, citizenId: 'c2', name: '陈默', state: 'talking' }],
  };
  assert.equal(isShopPresenceDto(presence), true);
  assert.equal(isShopPresenceDto({ ...presence, visitors: [{ ...visitor, state: 'ghost' }] }), false);
  assert.equal(isShopPresenceDto({ baId: '', serverTime: NOW, visitors: [] }), false);
  assert.equal(isShopPresenceDto(null), false);
});

test('B2P 匹配：五类兴趣分别命中对应类别商家且结果确定性可复现', () => {
  const cases: Array<{ ctx: BaInterestContext; expectedCategory: BaCategory }> = [
    { ctx: interest({ tagNames: ['美食探店', '咖啡冲煮'], diet: '无辣不欢', hobbies: '烘焙' }), expectedCategory: 'restaurant' },
    { ctx: interest({ tagNames: ['读小说', '读哲学书'], hobbies: '阅读写作、咖啡冲煮' }), expectedCategory: 'bookstore' },
    { ctx: interest({ tagNames: ['视频剪辑'], hobbies: '电影、摄影' }), expectedCategory: 'cinema' },
    // 0.10.0：运动健身信号改由 fitness（武道健身工坊）承接
    { ctx: interest({ tagNames: ['跑步', '瑜伽'], hobbies: '健身撸铁' }), expectedCategory: 'fitness' },
    // 健康站重新定位为康养休闲：养生/冥想/作息信号仍命中 hospital 机器类别
    { ctx: interest({ tagNames: ['养生'], hobbies: '冥想、睡眠作息调理' }), expectedCategory: 'hospital' },
  ];
  for (const { ctx, expectedCategory } of cases) {
    const ranked = rankBaMatches(subjects(), ctx);
    assert.equal(ranked[0].baId, `ba-${expectedCategory}`);
    assert.ok(ranked[0].score > 0);
    // 确定性：相同输入两次排序完全一致
    assert.deepEqual(ranked, rankBaMatches(subjects(), ctx));
  }
});

test('B2P 匹配：无兴趣重合时给 0 分兜底推荐，屏蔽过滤由调用方生效', () => {
  const ctx = interest({ tagNames: ['张量网络'], hobbies: '量子场论', portrait: '抽象代数' });
  const ranked = rankBaMatches(subjects(), ctx);
  assert.equal(ranked[0].score, 0);
  assert.ok(ranked[0].reasons.some((reason) => reason.includes('兜底')));
  // 调用方过滤屏蔽商家后，结果中不再出现该商家
  const filtered = subjects().filter((subject) => subject.baId !== 'ba-restaurant');
  assert.ok(rankBaMatches(filtered, ctx).every((result) => result.baId !== 'ba-restaurant'));
});

test('B2P 评分：关键词与标签命中分别贡献分数与可读理由', () => {
  const subject = subjects().find((item) => item.baId === 'ba-restaurant')!;
  const hit = scoreBa(subject, interest({ tagNames: ['美食探店'], diet: '爱吃辣' }));
  assert.ok(hit.matchedKeywords.includes('辣') || hit.matchedKeywords.includes('美食'));
  assert.ok(hit.reasons.join('').includes('兴趣关键词'));
  const tagHit = scoreBa(subject, interest({ tagNames: ['无辣不欢'] }));
  assert.ok(tagHit.reasons.join('').includes('标签'));
  // 分数始终收敛在 0-100
  for (const category of BA_CATEGORIES) {
    const score = scoreBa(subjects().find((item) => item.category === category)!, interest({
      tagNames: CATEGORY_KEYWORDS[category].slice(0, 6),
      hobbies: CATEGORY_KEYWORDS[category].join('、'),
    }));
    assert.ok(score.score >= 0 && score.score <= 100);
  }
});

test('Business Agent 地图落点：固定在商业街区矩形内、确定性且不随时间移动', () => {
  for (const category of BA_CATEGORIES) {
    const baId = `ba-${category}`;
    const point = baMapPosition(baId);
    assert.ok(point.x >= COMMERCIAL_DISTRICT.x && point.x <= COMMERCIAL_DISTRICT.x + COMMERCIAL_DISTRICT.width, `${baId} x 越界`);
    assert.ok(point.y >= COMMERCIAL_DISTRICT.y && point.y <= COMMERCIAL_DISTRICT.y + COMMERCIAL_DISTRICT.height, `${baId} y 越界`);
    assert.deepEqual(point, baMapPosition(baId));
  }
});

test('Business Agent 主动开场：六个类别的问候都包含商家名称', () => {
  for (const category of BA_CATEGORIES) {
    const greeting = baGreeting(engineAgent(category));
    assert.ok(greeting.includes(`测试商家-${category}`));
    assert.ok(greeting.length > 10);
  }
});

test('LLM 不可用时场景对话降级本地引擎：托管轮次 pa/ba 各一句，真人回复非空', async () => {
  for (const category of BA_CATEGORIES) {
    const auto = await baSceneAutoRound(offlineHost, 'doubao-seed-evolving', {
      ba: engineAgent(category), pa: enginePersona, round: 2, history: [],
    });
    assert.equal(auto.engine, 'local');
    assert.equal(auto.replies.length, 2);
    assert.equal(auto.replies[0].speaker, 'pa');
    assert.equal(auto.replies[1].speaker, 'ba');
    assert.ok(auto.replies.every((reply) => reply.text.length > 0));

    const human = await baSceneHumanReply(offlineHost, 'doubao-seed-evolving', {
      ba: engineAgent(category), pa: enginePersona, round: 2, history: [],
    });
    assert.equal(human.engine, 'local');
    assert.ok(human.text.length > 0);
  }
});

test('本地 B2P 对话：PA 先开口、6 条消息、包含活动标题且不承诺自动下单', async () => {
  const withCoupon = localB2pDialogue({
    ba: engineAgent('bookstore'),
    pa: enginePersona,
    interestSummary: '读小说、咖啡冲煮',
    couponTitle: '咖啡与文学主题沙龙',
    couponDiscount: '套票 ¥68',
    eventWindow: '2026-12-20 14:00 至 16:00',
  });
  assert.equal(withCoupon.length, 6);
  assert.equal(withCoupon[0].speaker, 'pa');
  assert.ok(withCoupon.some((message) => message.text.includes('咖啡与文学主题沙龙')));
  assert.ok(withCoupon.some((message) => message.text.includes('不会替他下单') || message.text.includes('确认')));

  const noCoupon = localB2pDialogue({
    ba: engineAgent('hospital'),
    pa: enginePersona,
    interestSummary: '跑步、瑜伽',
    couponTitle: '',
    couponDiscount: '',
    eventWindow: '',
  });
  assert.equal(noCoupon.length, 6);
  assert.equal(noCoupon[0].speaker, 'pa');

  const routed = await b2pDialogue(offlineHost, 'doubao-seed-evolving', {
    ba: engineAgent('restaurant'),
    pa: enginePersona,
    interestSummary: '美食探店',
    couponTitle: '满减券',
    couponDiscount: '满 100 减 20',
    eventWindow: '周末',
  });
  assert.equal(routed.engine, 'local');
  assert.equal(routed.messages.length, 6);
});

test('浏览器侧文案：枚举中文标签、店内状态与价格区间格式化', () => {
  assert.equal(baCategoryLabel('restaurant'), '餐饮美食');
  // 0.10.0：hospital 机器标识保留，展示层改为康养休闲（去医疗诊断化），新增 fitness 武道健身
  assert.equal(baCategoryLabel('hospital'), '康养休闲');
  assert.equal(baCategoryLabel('fitness'), '武道健身');
  assert.equal(opportunityStatusLabel('booked'), '已预约');
  assert.equal(priceRangeLabel(0, 0, 'CNY'), '到店咨询');
  assert.equal(priceRangeLabel(3200, 12800, 'CNY'), '¥32.00 – ¥128.00');
  assert.equal(priceRangeLabel(6800, 6800, 'CNY'), '¥68.00');
  assert.equal(shopPresenceStateLabel('seated'), '落座中');
  assert.equal(shopPresenceStateLabel('talking'), '与 Business Agent 对话中');
});

// 内置 Business Agent 在场模式轮换：与 city-sim 同一确定性时间桶哲学，表现为随机切换但可复现
// 0.10.0 起种子商家扩为 5 家（新增 ba-005 红石铁馆健身工坊）
const SEED_BA_IDS = ['ba-001', 'ba-002', 'ba-003', 'ba-004', 'ba-005'];
const bucketTime = (bucket: number, offsetMs = 1000): number => bucket * BA_PRESENCE_BUCKET_MS + offsetMs;

test('在场模式守卫：合法枚举通过，缺失或越界值拒绝', () => {
  const valid = {
    id: 'ba-001', ownerType: 'seed', name: '方块灶餐厅', brand: '', logoColor: '#e84a39', logoPattern: 'roof',
    category: 'restaurant', location: '', intro: '', priceMin: 0, priceMax: 100, currency: 'CNY',
    businessHours: '', promotion: '', status: 'active', presenceMode: 'offline', behavior: {
      autoIntro: true, answerQuestions: true, recommendProducts: true, publishEvents: true,
      offerCoupons: true, acceptBookings: true, trackStats: true,
    },
    isFavorited: false, catalogCount: 0, couponCount: 0, createdAt: NOW, updatedAt: NOW,
  };
  assert.equal(isBusinessAgentDto(valid), true);
  assert.equal(isBusinessAgentDto({ ...valid, presenceMode: 'ghost' }), false);
  const { presenceMode: _omitted, ...withoutPresence } = valid;
  assert.equal(isBusinessAgentDto(withoutPresence), false);
});

test('在场模式：自建商家恒定自动托管，不参与演示轮换', () => {
  for (let bucket = 0; bucket < 12; bucket += 1) {
    assert.equal(baPresenceModeAt('ba-merchant-1', 'merchant', SEED_BA_IDS, bucketTime(bucket)), 'auto');
  }
  // 未知种子 ID 兜底自动托管，不抛异常
  assert.equal(baPresenceModeAt('ba-unknown', 'seed', SEED_BA_IDS, bucketTime(3)), 'auto');
});

test('在场模式：时间桶内稳定、同输入确定性复现', () => {
  const at = bucketTime(7);
  for (const id of SEED_BA_IDS) {
    const mode = baPresenceModeAt(id, 'seed', SEED_BA_IDS, at);
    // 同一时间桶内任意时刻结果一致，UI 轮询不会闪烁
    assert.equal(baPresenceModeAt(id, 'seed', SEED_BA_IDS, at + 30_000), mode);
    // 相同输入重复调用完全一致，服务重启结果不变
    assert.equal(baPresenceModeAt(id, 'seed', SEED_BA_IDS, at), mode);
  }
});

test('在场模式：每个时间桶三模式同屏分布为 1 真人 / 1 离线 / 3 自动托管', () => {
  for (let bucket = 0; bucket < 12; bucket += 1) {
    const modes = SEED_BA_IDS.map((id) => baPresenceModeAt(id, 'seed', SEED_BA_IDS, bucketTime(bucket)));
    const count = (target: string): number => modes.filter((mode) => mode === target).length;
    assert.equal(count('human'), 1, `桶 ${bucket} 真人在线数量异常`);
    assert.equal(count('offline'), 1, `桶 ${bucket} 离线数量异常`);
    assert.equal(count('auto'), 3, `桶 ${bucket} 自动托管数量异常`);
  }
});

test('在场模式：跨桶随机轮换，每个内置商家都会轮遍三种模式', () => {
  for (const id of SEED_BA_IDS) {
    const seen = new Set<string>();
    for (let bucket = 0; bucket < 36; bucket += 1) {
      seen.add(baPresenceModeAt(id, 'seed', SEED_BA_IDS, bucketTime(bucket)));
    }
    assert.deepEqual([...seen].sort(), ['auto', 'human', 'offline'], `${id} 未在 36 个时间桶内轮遍三种模式`);
  }
});

test('在场模式：中文标签与色调映射齐备', () => {
  assert.equal(baPresenceLabel('auto'), '自动托管');
  assert.equal(baPresenceLabel('offline'), '离线');
  assert.equal(baPresenceLabel('human'), '真人在线');
  assert.equal(baPresenceTone('human'), 'grass');
  assert.equal(baPresenceTone('auto'), 'gold');
  assert.equal(baPresenceTone('offline'), 'stone');
});

