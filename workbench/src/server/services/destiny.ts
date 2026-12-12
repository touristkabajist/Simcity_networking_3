// ABOUTME: 隐式命理匹配引擎（纯函数、确定性、可离线单测）：四柱八字合婚、简化紫微命宫、命理画像三 facet。
// 诚实性约定：本模块为演示级简化模型——节气采用公历固定近似日（±1 天误差）、紫微为命宫主星简化排盘而非完整斗数，
// 所有文案与分数仅用于内部匹配参考；用户自我介绍中的明确说明优先于命理推演，且永不覆盖用户提供的信息。

import type { DestinyFacetDto, DestinyFacetKey } from '../../contracts/simcity.ts';
import { chineseZodiac, parseBirthDate, westernZodiac } from './astrology.ts';

const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ELEMENTS = ['木', '火', '土', '金', '水'] as const;
type Element = (typeof ELEMENTS)[number];

const STEM_ELEMENTS: Element[] = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
// 地支五行：子水 丑土 寅木 卯木 辰土 巳火 午火 未土 申金 酉金 戌土 亥水
const BRANCH_ELEMENTS: Element[] = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];

const HARMONIES: Array<[number, number]> = [
  [0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7],
];
const CLASHES: Array<[number, number]> = [
  [0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11],
];

// 常见城市东经经度表：真太阳时 = 钟表时 + (经度 - 120) × 4 分钟；未知城市不校正
const CITY_LONGITUDES: Array<[string, number]> = [
  ['北京', 116.4], ['上海', 121.5], ['广州', 113.3], ['深圳', 114.1], ['杭州', 120.2],
  ['成都', 104.1], ['西安', 108.9], ['武汉', 114.3], ['南京', 118.8], ['重庆', 106.5],
  ['天津', 117.2], ['苏州', 120.6], ['昆明', 102.7], ['长沙', 113.0], ['郑州', 113.6],
  ['青岛', 120.4], ['厦门', 118.1], ['沈阳', 123.4], ['哈尔滨', 126.5], ['香港', 114.2],
];

// 近似节气（节）边界：每项为公历 [月, 日] 与该节起的月支 index（子=0 … 亥=11）
const SOLAR_TERMS: Array<[number, number, number]> = [
  [1, 6, 1], [2, 4, 2], [3, 6, 3], [4, 5, 4], [5, 6, 5], [6, 6, 6],
  [7, 7, 7], [8, 8, 8], [9, 8, 9], [10, 8, 10], [11, 7, 11], [12, 7, 0],
];

// 日柱推算锚点：1949-10-01 为甲子日（六十甲子序 0），以 UTC 日差取模保证确定性
const DAY_ANCHOR = Date.UTC(1949, 9, 1);
const LICHUN_MONTH = 2;
const LICHUN_DAY = 4;

export interface Pillar {
  stem: string;
  branch: string;
  element: Element;
}

export interface FourPillars {
  year: Pillar;
  month: Pillar;
  day: Pillar;
  hour: Pillar | null;
  // 真太阳时校正后的分钟数（0-1439），未提供时刻为 null
  solarMinute: number | null;
  // 实际应用的经度校正分钟数（未知城市为 0）
  solarOffsetMinutes: number;
}

export interface DestinyInput {
  birthDate: string;
  birthTime: string;
  birthPlace: string;
}

// 用户主动资料中与命理画像三领域对应的自述原文；非空字段视为明确说明
export interface DestinySelfInfo {
  familyBlob: string;
  innerBlob: string;
  hobbyBlob: string;
}

function mod(value: number, base: number): number {
  return ((value % base) + base) % base;
}

function hasPair(pairs: Array<[number, number]>, a: number, b: number): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function parseBirthTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{2}):(\d{2})$/.exec((value ?? '').trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function longitudeOf(place: string): number | null {
  const hit = CITY_LONGITUDES.find(([city]) => place.includes(city));
  return hit ? hit[1] : null;
}

// 时辰地支 index（子=0 … 亥=11）：23:00-00:59 为子时，每两时辰递进一支
export function hourBranchIndex(solarMinute: number): number {
  const hour = Math.floor(solarMinute / 60);
  return mod(Math.floor((hour + 1) / 2), 12);
}

// 四柱推算；生日非法返回 null，时刻缺失时 hour 柱为 null（其余三柱照常）
export function fourPillars(input: DestinyInput): FourPillars | null {
  const date = parseBirthDate(input.birthDate);
  if (!date) return null;
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();

  // 年柱以立春（近似 2/4）换年
  const pillarYear = (month === 1 || (month === LICHUN_MONTH && day < LICHUN_DAY)) ? year - 1 : year;
  const yearGz = mod(pillarYear - 4, 60);
  const yearStem = mod(yearGz, 10);
  const yearBranch = mod(yearGz, 12);

  // 月柱：取最近一个已过节气的月支，1/6 之前回退到上年大雪子月
  let monthBranch = 0;
  for (const [termMonth, termDay, branch] of SOLAR_TERMS) {
    if (month > termMonth || (month === termMonth && day >= termDay)) monthBranch = branch;
  }
  // 五虎遁：甲己之年丙作首，乙庚戊寅，丙辛庚寅，丁壬壬寅，戊癸甲寅
  const yinStem = [2, 4, 6, 8, 0][yearStem % 5];
  const monthStem = mod(yinStem + (monthBranch - 2), 10);

  // 日柱：锚点日差取模
  const dayIndex = mod(Math.round((Date.UTC(year, month - 1, day) - DAY_ANCHOR) / 86400000), 60);
  const dayStem = mod(dayIndex, 10);
  const dayBranch = mod(dayIndex, 12);

  let hour: Pillar | null = null;
  let solarMinute: number | null = null;
  let solarOffsetMinutes = 0;
  const time = parseBirthTime(input.birthTime);
  if (time) {
    const longitude = longitudeOf(input.birthPlace);
    solarOffsetMinutes = longitude === null ? 0 : Math.round((longitude - 120) * 4);
    solarMinute = mod(time.hour * 60 + time.minute + solarOffsetMinutes, 1440);
    const hourBranch = hourBranchIndex(solarMinute);
    // 五鼠遁：甲己还加甲，乙庚丙作初，丙辛从戊起，丁壬庚子居，戊癸壬子头
    const ziStem = [0, 2, 4, 6, 8][dayStem % 5];
    const hourStem = mod(ziStem + hourBranch, 10);
    hour = { stem: STEMS[hourStem], branch: BRANCHES[hourBranch], element: STEM_ELEMENTS[hourStem] };
  }

  return {
    year: { stem: STEMS[yearStem], branch: BRANCHES[yearBranch], element: STEM_ELEMENTS[yearStem] },
    month: { stem: STEMS[monthStem], branch: BRANCHES[monthBranch], element: STEM_ELEMENTS[monthStem] },
    day: { stem: STEMS[dayStem], branch: BRANCHES[dayBranch], element: STEM_ELEMENTS[dayStem] },
    hour,
    solarMinute,
    solarOffsetMinutes,
  };
}

function elementVector(pillars: FourPillars): Record<Element, number> {
  const vector: Record<Element, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const chars: Pillar[] = [pillars.year, pillars.month, pillars.day, ...(pillars.hour ? [pillars.hour] : [])];
  for (const pillar of chars) {
    vector[pillar.element] += 1;
    vector[BRANCH_ELEMENTS[BRANCHES.indexOf(pillar.branch)]] += 1;
  }
  return vector;
}

function cosineSimilarity(a: Record<Element, number>, b: Record<Element, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const element of ELEMENTS) {
    dot += a[element] * b[element];
    normA += a[element] * a[element];
    normB += b[element] * b[element];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface BaziFourResult {
  score: number;
  reason: string;
}

// 四柱合婚（0-100）：年支/日支六合六冲 + 五行分布余弦相似度；任一方四柱缺失返回 null
export function baziFourScore(pillarsA: FourPillars | null, pillarsB: FourPillars | null): BaziFourResult | null {
  if (!pillarsA || !pillarsB) return null;
  const yearBranchA = BRANCHES.indexOf(pillarsA.year.branch);
  const yearBranchB = BRANCHES.indexOf(pillarsB.year.branch);
  const dayBranchA = BRANCHES.indexOf(pillarsA.day.branch);
  const dayBranchB = BRANCHES.indexOf(pillarsB.day.branch);

  let score = 50;
  const clauses: string[] = [];
  if (hasPair(HARMONIES, yearBranchA, yearBranchB)) {
    score += 25;
    clauses.push(`年支${pillarsA.year.branch}与${pillarsB.year.branch}六合，家庭观念合拍`);
  }
  if (hasPair(CLASHES, yearBranchA, yearBranchB)) {
    score -= 20;
    clauses.push(`年支${pillarsA.year.branch}与${pillarsB.year.branch}六冲，成长背景差异较大`);
  }
  if (hasPair(HARMONIES, dayBranchA, dayBranchB)) {
    score += 20;
    clauses.push(`日支${pillarsA.day.branch}与${pillarsB.day.branch}六合，相处默契`);
  }
  if (hasPair(CLASHES, dayBranchA, dayBranchB)) {
    score -= 15;
    clauses.push(`日支${pillarsA.day.branch}与${pillarsB.day.branch}六冲，需要磨合边界`);
  }
  const similarity = cosineSimilarity(elementVector(pillarsA), elementVector(pillarsB));
  score += Math.round(similarity * 20);
  clauses.push(`四柱五行分布相似度 ${Math.round(similarity * 100)}%`);
  return { score: Math.max(0, Math.min(100, score)), reason: clauses.join('；') };
}

// ===== 简化紫微斗数（演示级） =====

const ZIWEI_STARS = ['紫微', '天机', '太阳', '武曲', '天同', '廉贞', '天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'];
const STAR_ELEMENTS: Element[] = ['土', '木', '火', '金', '水', '火', '土', '水', '木', '水', '水', '土', '金', '水'];
// 五行生克：生成环与克制环
const GENERATES: Record<Element, Element> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const CONTROLS: Record<Element, Element> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

export interface ZiweiPalace {
  palaceBranch: string;
  palaceIndex: number;
  star: string | null; // null 为空宫（借对宫主星）
  starElement: Element | null;
  bureau: number;
}

export function ziweiPalace(input: DestinyInput): ZiweiPalace | null {
  const pillars = fourPillars(input);
  const date = parseBirthDate(input.birthDate);
  if (!pillars || !date || pillars.solarMinute === null) return null;
  const month = date.getUTCMonth() + 1;
  const hourBranch = hourBranchIndex(pillars.solarMinute);
  // 命宫安法：寅宫起正月顺数生月，再逆数生时
  const palaceIndex = mod(2 + (month - 1) - hourBranch, 12);
  // 五行局按年干近似（甲己水二、丙辛木三、丁壬金四、戊癸土五、乙庚金六）
  const yearStem = STEMS.indexOf(pillars.year.stem);
  const bureau = [2, 6, 3, 4, 5][yearStem % 5];
  const starIndex = mod(palaceIndex * 2 + bureau, 16);
  const star = starIndex < ZIWEI_STARS.length ? ZIWEI_STARS[starIndex] : null;
  return {
    palaceBranch: BRANCHES[palaceIndex],
    palaceIndex,
    star,
    starElement: star === null ? null : STAR_ELEMENTS[starIndex],
    bureau,
  };
}

export interface ZiweiResult {
  score: number;
  reason: string;
}

export function ziweiScore(a: ZiweiPalace | null, b: ZiweiPalace | null): ZiweiResult | null {
  if (!a || !b) return null;
  const diff = mod(a.palaceIndex - b.palaceIndex, 12);
  if (a.star && b.star && a.star === b.star) {
    return { score: 88, reason: `命宫同主${a.star}，精神节奏高度同频` };
  }
  if (!a.star && !b.star) {
    return { score: 55, reason: '双方命宫均为空宫，借对宫主星行事，性格留白度相近' };
  }
  if (!a.star || !b.star) {
    return { score: 50, reason: '一方命宫空宫、一方主星坐守，关系偏向互补型带动' };
  }
  if (diff === 4 || diff === 8) {
    return { score: 78, reason: `命宫三合（${a.palaceBranch}↔${b.palaceBranch}），志趣天然呼应` };
  }
  if (diff === 6) {
    return { score: 72, reason: `命宫对宫（${a.palaceBranch}↔${b.palaceBranch}），特质互补吸引` };
  }
  const ea = a.starElement as Element;
  const eb = b.starElement as Element;
  if (ea === eb) {
    return { score: 68, reason: `主星同属${ea}气，底层驱动力相近` };
  }
  if (GENERATES[ea] === eb || GENERATES[eb] === ea) {
    return { score: 64, reason: `主星五行相生（${ea}↔${eb}），能量互相滋养` };
  }
  if (CONTROLS[ea] === eb || CONTROLS[eb] === ea) {
    return { score: 42, reason: `主星五行相克（${ea}↔${eb}），需要更多包容与让步` };
  }
  return { score: 55, reason: `命宫${a.palaceBranch}与${b.palaceBranch}中性组合，靠后天经营` };
}

// ===== 命理画像：原生家庭 / 内在小孩 / 个人爱好 =====

const FAMILY_BY_ELEMENT: Record<Element, string> = {
  木: '年月木气生发，成长氛围偏向鼓励与自由，家庭重视教育与志趣培养。',
  火: '年月火气明亮，家庭氛围热情外向，长辈习惯用鼓励和期待推动你向前。',
  土: '年月土气敦厚，家庭强调规矩与责任，成长环境稳定而期待踏实稳重。',
  金: '年月金气肃敛，家教偏重原则与分寸，情感表达克制而讲求信用。',
  水: '年月水气灵动，家庭包容多元选择，长辈更愿意倾听而非替你决定。',
};

const INNER_STRONG: Record<Element, string> = {
  木: '内在小孩像向阳生长的树，自信舒展，需要空间而不是管束。',
  火: '内在小孩像不熄的篝火，热情直率，渴望被认可与照亮舞台。',
  土: '内在小孩像稳固的山坡，踏实可靠，在熟悉节奏里最有安全感。',
  金: '内在小孩像打磨中的剑，好胜自律，凭实力确认自己的价值。',
  水: '内在小孩像流动的溪涧，灵动敏感，情绪需要出口与倾听。',
};

const INNER_WEAK: Record<Element, string> = {
  木: '内在小孩像盆里的小苗，敏感多思，渴望被看见和温柔确认。',
  火: '内在小孩像风中的烛火，外放背后容易耗竭，需要稳定的回应。',
  土: '内在小孩像细雨后的泥路，谨慎慢热，确定感比惊喜更重要。',
  金: '内在小孩像藏鞘的刃，外冷内热，信任建立慢但一旦认定就长久。',
  水: '内在小孩像深潭的水，内敛善感，独处回血但害怕被忽略。',
};

const HOBBY_BY_ELEMENT: Record<Element, string> = {
  木: '命理倾向的爱好：阅读写作、园艺手作等安静创造类活动。',
  火: '命理倾向的爱好：表演、运动、摄影等需要热情表达的活动。',
  土: '命理倾向的爱好：收藏、烘焙、陶艺等慢节奏手感活动。',
  金: '命理倾向的爱好：健身、机械数码、结构化竞技类活动。',
  水: '命理倾向的爱好：音乐、旅行、观影等流动感强的感性活动。',
};

const FACET_LABELS: Record<DestinyFacetKey, string> = {
  family: '原生家庭',
  innerChild: '内在小孩',
  hobby: '个人爱好',
};

const SELF_KEYWORDS: Record<Exclude<DestinyFacetKey, 'hobby'>, string[]> = {
  family: ['家庭', '父母', '爸爸', '妈妈', '家里', '成长', '家境'],
  innerChild: ['内心', '小时候', '童年', '安全感', '情绪', '内向', '外向'],
};

function pickSelfSentence(blob: string, keywords: string[]): string | null {
  const haystack = (blob ?? '').trim();
  if (!haystack) return null;
  const segments = haystack.split(/[，。；！？、,!?;\n]/).map((item) => item.trim()).filter(Boolean);
  const hit = segments.find((segment) => keywords.some((keyword) => segment.includes(keyword)));
  return hit ? hit.slice(0, 60) : null;
}

// 生成命理画像并合并自述：自我介绍命中明确说明时 source='self'，命理推演永远降级为参考且不覆盖用户信息
export function destinyFacets(pillars: FourPillars | null, palace: ZiweiPalace | null, self: DestinySelfInfo): DestinyFacetDto[] {
  const fallbackElement: Element = '木';
  const yearElement = pillars?.year.element ?? fallbackElement;
  const dayElement = pillars?.day.element ?? fallbackElement;

  const familyDestiny = pillars
    ? FAMILY_BY_ELEMENT[yearElement] + (pillars.month.element === yearElement ? '月柱同气，家庭期待与个人天性高度一致。' : '')
    : FAMILY_BY_ELEMENT[fallbackElement];

  // 日主强弱：月支五行与日主比和或相生为强，否则为弱
  let strong = true;
  if (pillars) {
    const monthElement = BRANCH_ELEMENTS[BRANCHES.indexOf(pillars.month.branch)];
    strong = monthElement === dayElement || GENERATES[monthElement] === dayElement;
  }
  const innerDestiny = (strong ? INNER_STRONG : INNER_WEAK)[dayElement];
  const hobbyElement = palace?.starElement ?? dayElement;
  const hobbyDestiny = HOBBY_BY_ELEMENT[hobbyElement];

  const familySelf = pickSelfSentence(self.familyBlob, SELF_KEYWORDS.family);
  const innerSelf = pickSelfSentence(self.innerBlob, SELF_KEYWORDS.innerChild);
  const hobbySelf = self.hobbyBlob.trim() ? self.hobbyBlob.trim().slice(0, 60) : null;

  return [
    {
      key: 'family',
      label: FACET_LABELS.family,
      selfText: familySelf,
      destinyText: familyDestiny,
      source: familySelf ? 'self' : 'destiny',
    },
    {
      key: 'innerChild',
      label: FACET_LABELS.innerChild,
      selfText: innerSelf,
      destinyText: innerDestiny,
      source: innerSelf ? 'self' : 'destiny',
    },
    {
      key: 'hobby',
      label: FACET_LABELS.hobby,
      selfText: hobbySelf,
      destinyText: hobbyDestiny,
      source: hobbySelf ? 'self' : 'destiny',
    },
  ];
}

// 便捷入口：从生日三要素一次性得到四柱与紫微（时刻缺失时紫微为 null）
export function resolveDestiny(input: DestinyInput): { pillars: FourPillars | null; palace: ZiweiPalace | null } {
  const pillars = fourPillars(input);
  return { pillars, palace: ziweiPalace(input) };
}
