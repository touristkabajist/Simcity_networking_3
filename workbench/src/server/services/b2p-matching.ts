// ABOUTME: Auto B2P Trade 匹配纯规则：基于用户授权的兴趣标签/画像文本与商家画像做关键词重合评分。
// 不访问数据库、不调用宿主能力，便于离线单测；输入由路由层从 profile 与 business_agents 组装。
// 场所体系下线后，关键词表改按商家类别（BaCategory）组织，与 ba-topics 的话题语义域对齐。

import type { BaCategory } from '../../contracts/business.ts';

export interface BaMatchSubject {
  baId: string;
  name: string;
  brand: string;
  category: BaCategory;
  intro: string;
  targetCustomers: string[];
  catalogTexts: string[];
  couponTitles: string[];
}

export interface BaInterestContext {
  // 用户授权用于商业匹配的兴趣信号：自动/手工标签名 + 画像文本字段
  tagNames: string[];
  hobbies: string;
  diet: string;
  valuesText: string;
  portrait: string;
}

export interface BaMatchResult {
  baId: string;
  score: number;
  reasons: string[];
  matchedKeywords: string[];
}

// 类别话题关键词表：七类商家各自的兴趣语义域，覆盖原四大场所话题并补齐咖啡、生活服务与武道健身；
// hospital 机器标识保留但语义转向养生调理（0.10.0 起金苹果健康站不再表达医疗诊断）
export const CATEGORY_KEYWORDS: Record<BaCategory, string[]> = {
  restaurant: ['美食', '吃', '烘焙', '甜品', '咖啡', '辣', '探店', '烹饪', '茶', '酒', '午餐', '晚餐', '零食', '家常菜'],
  bookstore: ['书', '阅读', '小说', '写作', '哲学', '历史', '读书', '文学', '诗', '日记'],
  cinema: ['电影', '影像', '摄影', '音乐', '镜头', '影片', '配乐', '放映', '剧本', '剪辑'],
  hospital: ['健康', '作息', '养生', '睡眠', '压力', '冥想', '太极', '草本', '舒展', '饮食', '调息', '茶话'],
  cafe: ['咖啡', '手冲', '奶咖', '咖啡馆', '下午茶', '豆子', '特调', '甜点', '安静', '办公'],
  life_service: ['生活', '家务', '跑腿', '代办', '预约', '上门', '维修', '保洁', '便利', '日常'],
  fitness: ['健身', '撸铁', '跑步', '瑜伽', '游泳', '攀岩', '拳击', '飞盘', '登山', '篮球', '羽毛球', '训练', '武道', '木人桩', '自律', '运动'],
};

const KEYWORD_POINT = 12;
const KEYWORD_CAP = 48;
const TAG_POINT = 8;
const TAG_CAP = 24;
const CATALOG_POINT = 6;
const CATALOG_CAP = 18;
const CATEGORY_BONUS = 20;

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

// 单商家评分：关键词命中 + 标签与商家客群/目录/活动文案重合 + 类别亲和加成，截断到 0-100
export function scoreBa(subject: BaMatchSubject, context: BaInterestContext): BaMatchResult {
  const interestText = unique([
    ...context.tagNames,
    context.hobbies,
    context.diet,
    context.valuesText,
    context.portrait,
  ]).join(' ');

  const matchedKeywords: string[] = [];
  let keywordScore = 0;
  for (const keyword of CATEGORY_KEYWORDS[subject.category] ?? []) {
    if (interestText.includes(keyword)) {
      matchedKeywords.push(keyword);
      keywordScore += KEYWORD_POINT;
    }
  }
  keywordScore = Math.min(keywordScore, KEYWORD_CAP);

  const subjectText = [
    subject.intro,
    subject.brand,
    ...subject.targetCustomers,
    ...subject.catalogTexts,
    ...subject.couponTitles,
  ].join(' ');

  const matchedTags: string[] = [];
  let tagScore = 0;
  for (const tag of unique(context.tagNames)) {
    if (subjectText.includes(tag)) {
      matchedTags.push(tag);
      tagScore += TAG_POINT;
    }
  }
  tagScore = Math.min(tagScore, TAG_CAP);

  let catalogScore = 0;
  for (const item of unique(subject.catalogTexts)) {
    if (item && interestText.includes(item)) {
      catalogScore += CATALOG_POINT;
    }
  }
  catalogScore = Math.min(catalogScore, CATALOG_CAP);

  // 类别亲和：用户兴趣与该商家类别话题至少命中一个关键词即给加成
  const categoryBonus = matchedKeywords.length > 0 ? CATEGORY_BONUS : 0;
  const raw = keywordScore + tagScore + catalogScore + categoryBonus;
  const score = Math.max(0, Math.min(100, Math.round(raw)));

  const reasons: string[] = [];
  if (matchedKeywords.length > 0) {
    reasons.push(`兴趣关键词命中：${matchedKeywords.slice(0, 4).join('、')}`);
  }
  if (matchedTags.length > 0) {
    reasons.push(`标签与商家客群/目录重合：${matchedTags.slice(0, 4).join('、')}`);
  }
  if (reasons.length === 0) {
    reasons.push('暂无明显兴趣重合，按城市热门商家兜底推荐');
  }
  return { baId: subject.baId, score, reasons, matchedKeywords };
}

// 排序：分数降序，同分按商家 ID 字典序，保证结果确定性可复现；暂停/屏蔽商家由调用方先行过滤
export function rankBaMatches(subjects: BaMatchSubject[], context: BaInterestContext): BaMatchResult[] {
  return subjects
    .map((subject) => scoreBa(subject, context))
    .sort((a, b) => b.score - a.score || a.baId.localeCompare(b.baId));
}
