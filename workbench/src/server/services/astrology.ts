// ABOUTME: 确定性星盘/八字基础算法：西方星座元素、生肖年柱五行与六合六冲；完整四柱留待迭代。

export interface WesternSign {
  sign: string;
  element: string;
}

export interface ChineseZodiac {
  animal: string;
  stem: string;
  element: string;
}

// 每项为该星座的起始日期；年初（1/1-1/19）回退到上一年 12/22 开始的摩羯座
const WESTERN_BOUNDARIES: Array<[number, number, string, string]> = [
  [1, 20, '水瓶座', '风'], [2, 19, '双鱼座', '水'], [3, 21, '白羊座', '火'], [4, 20, '金牛座', '土'],
  [5, 21, '双子座', '风'], [6, 22, '巨蟹座', '水'], [7, 23, '狮子座', '火'], [8, 23, '处女座', '土'],
  [9, 23, '天秤座', '风'], [10, 24, '天蝎座', '水'], [11, 23, '射手座', '火'], [12, 22, '摩羯座', '土'],
];

const YEAR_FALLBACK_SIGN: WesternSign = { sign: '摩羯座', element: '土' };

const ANIMALS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const STEM_ELEMENTS = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];

const SIX_HARMONIES: Array<[string, string]> = [
  ['鼠', '牛'], ['虎', '猪'], ['兔', '狗'], ['龙', '鸡'], ['蛇', '猴'], ['马', '羊'],
];
const SIX_CLASHES: Array<[string, string]> = [
  ['鼠', '马'], ['牛', '羊'], ['虎', '猴'], ['兔', '鸡'], ['龙', '狗'], ['蛇', '猪'],
];

export function parseBirthDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

export function westernZodiac(value: string): WesternSign | null {
  const date = parseBirthDate(value);
  if (!date) return null;
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  let current: WesternSign = YEAR_FALLBACK_SIGN;
  for (const boundary of WESTERN_BOUNDARIES) {
    if (month > boundary[0] || (month === boundary[0] && day >= boundary[1])) {
      current = { sign: boundary[2], element: boundary[3] };
    }
  }
  return current;
}

export function chineseZodiac(value: string): ChineseZodiac | null {
  const date = parseBirthDate(value);
  if (!date) return null;
  const year = date.getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  const index = ((year - 4) % 12 + 12) % 12;
  const stemIndex = ((year - 4) % 10 + 10) % 10;
  return { animal: ANIMALS[index], stem: STEMS[stemIndex], element: STEM_ELEMENTS[stemIndex] };
}

function hasPair(pairs: Array<[string, string]>, a: string, b: string): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

// 年柱简化版八字契合度（0-100）：基准 50，六合 +35，六冲 -30，年柱五行相同 +10
export function baziScore(dateA: string, dateB: string): number | null {
  const a = chineseZodiac(dateA);
  const b = chineseZodiac(dateB);
  if (!a || !b) return null;
  let score = 50;
  if (hasPair(SIX_HARMONIES, a.animal, b.animal)) score += 35;
  if (hasPair(SIX_CLASHES, a.animal, b.animal)) score -= 30;
  if (a.element === b.element) score += 10;
  return Math.max(0, Math.min(100, score));
}

export function baziReason(dateA: string, dateB: string): string | null {
  const a = chineseZodiac(dateA);
  const b = chineseZodiac(dateB);
  if (!a || !b) return null;
  if (hasPair(SIX_HARMONIES, a.animal, b.animal)) return `生肖${a.animal}与${b.animal}六合，年柱相生`;
  if (hasPair(SIX_CLASHES, a.animal, b.animal)) return `生肖${a.animal}与${b.animal}六冲，需要更多磨合`;
  if (a.element === b.element) return `年柱同为${a.element}行，气质相近`;
  return `生肖${a.animal}配${b.animal}，年柱五行${a.element}与${b.element}互补`;
}

// 西方星座元素契合度（0-100）：基准 60，同元素 +30，火风/土水相融 +20，火水/风土相冲 -15
export function astrologyScore(dateA: string, dateB: string): number | null {
  const a = westernZodiac(dateA);
  const b = westernZodiac(dateB);
  if (!a || !b) return null;
  let score = 60;
  if (a.element === b.element) score += 30;
  else if (
    (a.element === '火' && b.element === '风') || (a.element === '风' && b.element === '火') ||
    (a.element === '土' && b.element === '水') || (a.element === '水' && b.element === '土')
  ) {
    score += 20;
  } else if (
    (a.element === '火' && b.element === '水') || (a.element === '水' && b.element === '火') ||
    (a.element === '风' && b.element === '土') || (a.element === '土' && b.element === '风')
  ) {
    score -= 15;
  }
  return Math.max(0, Math.min(100, score));
}

export function astrologyReason(dateA: string, dateB: string): string | null {
  const a = westernZodiac(dateA);
  const b = westernZodiac(dateB);
  if (!a || !b) return null;
  if (a.element === b.element) return `${a.sign}与${b.sign}同属${a.element}象，节奏同频`;
  return `${a.sign}（${a.element}象）与${b.sign}（${b.element}象）元素互补`;
}
