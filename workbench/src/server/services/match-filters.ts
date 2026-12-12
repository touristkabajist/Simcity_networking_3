// ABOUTME: 定向匹配四维引擎（纯函数、确定性、不访问数据库）：兴趣/阅读/饮食/价值观评分与硬条件过滤。
// 输入由路由层从 profile 与 citizens 组装；所有分数截断 0-100，信息不足时给中性分并在 note 中说明。

import type { MatchDimensionDto, MatchFilterDto, MatchDimensionKey, TagDto } from '../../contracts/simcity.ts';

export const EMPTY_MATCH_FILTER: MatchFilterDto = { tags: [], interest: '', reading: '', diet: '', values: '' };

export interface DimensionSide {
  tags: TagDto[];
  hobbies: string;
  diet: string;
  valuesText: string;
  worldview: string;
  lifeView: string;
  intro: string;
  idealPartner: string;
}

export interface FilterSubject extends DimensionSide {
  citizenId: string;
}

// ===== 饮食：归一化别名 + 亲和矩阵 =====

export type DietKind = 'veggie' | 'light' | 'sweet' | 'spicy' | 'omni' | 'unknown';

const DIET_ALIASES: Array<[DietKind, string[]]> = [
  ['veggie', ['素食', '吃素', '蔬食', '全素']],
  ['light', ['清淡', '轻食', '养生', '低盐']],
  ['sweet', ['甜食', '甜品', '甜点', '嗜甜']],
  ['spicy', ['辣', '重口', '重口味']],
  ['omni', ['杂食', '什么都吃', '不忌口']],
];

export function normalizeDiet(text: string): DietKind {
  const haystack = (text ?? '').trim();
  if (!haystack) return 'unknown';
  for (const [kind, aliases] of DIET_ALIASES) {
    if (aliases.some((alias) => haystack.includes(alias))) return kind;
  }
  return 'unknown';
}

// 亲和分：同口味 100，杂食兼容 70，未知按中性 55，清淡↔嗜辣冲突 30
const DIET_AFFINITY: Record<DietKind, Record<DietKind, number>> = {
  veggie: { veggie: 100, light: 80, sweet: 70, spicy: 45, omni: 70, unknown: 55 },
  light: { veggie: 80, light: 100, sweet: 65, spicy: 30, omni: 70, unknown: 55 },
  sweet: { veggie: 70, light: 65, sweet: 100, spicy: 50, omni: 70, unknown: 55 },
  spicy: { veggie: 45, light: 30, sweet: 50, spicy: 100, omni: 70, unknown: 55 },
  omni: { veggie: 70, light: 70, sweet: 70, spicy: 70, omni: 100, unknown: 55 },
  unknown: { veggie: 55, light: 55, sweet: 55, spicy: 55, omni: 55, unknown: 55 },
};

const DIET_LABELS: Record<DietKind, string> = {
  veggie: '素食',
  light: '清淡',
  sweet: '甜食',
  spicy: '嗜辣',
  omni: '杂食',
  unknown: '未注明',
};

function dietDimension(myDiet: string, theirDiet: string): MatchDimensionDto {
  const mine = normalizeDiet(myDiet);
  const theirs = normalizeDiet(theirDiet);
  const score = DIET_AFFINITY[mine][theirs];
  const note = score >= 90
    ? `饮食同为${DIET_LABELS[mine]}，吃饭节奏完全同频`
    : score <= 40
      ? `你偏${DIET_LABELS[mine]}而对方偏${DIET_LABELS[theirs]}，餐桌口味需要磨合`
      : `你的${DIET_LABELS[mine]}与对方的${DIET_LABELS[theirs]}基本可兼容`;
  return { key: 'diet', label: '饮食契合', score, note };
}

// ===== 价值观词库：分组命中后做组级 Jaccard =====

const VALUE_GROUPS: Array<{ key: string; keywords: string[] }> = [
  { key: '真诚', keywords: ['真诚', '坦诚', '诚实', '不装'] },
  { key: '自律', keywords: ['自律', '规律', '负责', '责任', '靠谱'] },
  { key: '自由', keywords: ['自由', '独立', '不受拘束', '自在'] },
  { key: '冒险', keywords: ['冒险', '挑战', '探索', '刺激', '新鲜'] },
  { key: '安稳', keywords: ['安稳', '稳定', '踏实', '平淡', '安心'] },
  { key: '创造', keywords: ['创造', '创作', '创新', '创意', '想象力'] },
  { key: '自然', keywords: ['自然', '山野', '户外', '旷野', '生态'] },
  { key: '理性', keywords: ['逻辑', '理性', '系统', '思考', '分析'] },
  { key: '善意', keywords: ['善意', '温柔', '治愈', '同理心', '包容'] },
  { key: '陪伴', keywords: ['陪伴', '长久', '承诺', '家庭', '相守'] },
];

function valueBlob(side: DimensionSide): string {
  return [side.valuesText, side.worldview, side.lifeView, side.idealPartner].join(' ');
}

function valueGroupsHit(blob: string): string[] {
  return VALUE_GROUPS.filter((group) => group.keywords.some((keyword) => blob.includes(keyword))).map((group) => group.key);
}

function valuesDimension(mine: DimensionSide, theirs: DimensionSide): MatchDimensionDto {
  const left = new Set(valueGroupsHit(valueBlob(mine)));
  const right = new Set(valueGroupsHit(valueBlob(theirs)));
  if (left.size === 0 || right.size === 0) {
    return { key: 'values', label: '价值观共鸣', score: 50, note: '价值观自述信息不足，按中性分处理' };
  }
  const shared = [...left].filter((key) => right.has(key));
  const union = new Set([...left, ...right]).size;
  const score = Math.round((shared.length / union) * 100);
  return {
    key: 'values',
    label: '价值观共鸣',
    score,
    note: shared.length > 0 ? `共同看重：${shared.join('、')}` : '价值排序差异明显，属于互补型组合',
  };
}

// ===== 阅读：阅读写作类标签 + 阅读关键词双向命中 =====

const READING_KEYWORDS = ['书', '阅读', '小说', '哲学', '历史', '科普', '写作', '诗', '日记', '读书', '文学', '书评'];
const READING_GROUP = '阅读写作类';

function readingTags(tags: TagDto[]): TagDto[] {
  return tags.filter((tag) => tag.groupName === READING_GROUP);
}

function readingDimension(mine: DimensionSide, theirs: DimensionSide): MatchDimensionDto {
  const myTags = readingTags(mine.tags);
  const theirTags = readingTags(theirs.tags);
  const myNames = new Set(myTags.map((tag) => tag.name));
  const sharedTags = theirTags.filter((tag) => myNames.has(tag.id) || myNames.has(tag.name));
  const tagPart = Math.min(sharedTags.length * 25, 60);

  const myBlob = [mine.hobbies, mine.intro].join(' ');
  const theirBlob = [theirs.hobbies, theirs.intro].join(' ');
  const sharedKeywords = READING_KEYWORDS.filter((keyword) => myBlob.includes(keyword) && theirBlob.includes(keyword));
  const keywordPart = Math.min(sharedKeywords.length * 10, 40);
  const score = tagPart + keywordPart;

  if (score === 0) {
    return { key: 'reading', label: '阅读同好', score: 40, note: '双方阅读信号较少，按中性分处理' };
  }
  const clues = [...sharedTags.map((tag) => tag.name), ...sharedKeywords].slice(0, 4);
  return { key: 'reading', label: '阅读同好', score: Math.max(score, 40), note: `阅读交集：${clues.join('、')}` };
}

// ===== 兴趣：爱好标签 Jaccard + 爱好文本双向子串 =====

function hobbyTags(tags: TagDto[]): TagDto[] {
  return tags.filter((tag) => tag.category === 'hobby' && tag.groupName !== READING_GROUP);
}

function splitFragments(text: string): string[] {
  return text.split(/[、,，/；;\s]+/).map((item) => item.trim()).filter((item) => item.length >= 2);
}

function interestDimension(mine: DimensionSide, theirs: DimensionSide): MatchDimensionDto {
  const myHobby = hobbyTags(mine.tags);
  const theirHobby = hobbyTags(theirs.tags);
  const myIds = new Set(myHobby.map((tag) => tag.id));
  const shared = theirHobby.filter((tag) => myIds.has(tag.id));
  const union = new Set([...myHobby.map((tag) => tag.id), ...theirHobby.map((tag) => tag.id)]).size;
  const tagPart = union === 0 ? 0 : Math.round((shared.length / union) * 70);

  const theirText = `${theirs.hobbies} ${theirs.intro}`;
  const myText = `${mine.hobbies} ${mine.intro}`;
  const fragmentHits = splitFragments(mine.hobbies).filter((fragment) => theirText.includes(fragment));
  const reverseHits = splitFragments(theirs.hobbies).filter((fragment) => myText.includes(fragment));
  const textPart = Math.min(new Set([...fragmentHits, ...reverseHits]).size * 10, 30);

  const score = tagPart + textPart;
  if (score === 0) {
    return { key: 'interest', label: '兴趣相投', score: 40, note: '兴趣资料不足或重合较少，按中性分处理' };
  }
  const clues = [...shared.map((tag) => tag.name), ...fragmentHits].slice(0, 4);
  return { key: 'interest', label: '兴趣相投', score, note: clues.length > 0 ? `共同兴趣：${clues.join('、')}` : '兴趣互补，可探索彼此的新世界' };
}

// 四维评分汇总，固定键顺序便于 UI 渲染
export function scoreDimensions(mine: DimensionSide, theirs: DimensionSide): MatchDimensionDto[] {
  return [
    interestDimension(mine, theirs),
    readingDimension(mine, theirs),
    dietDimension(mine.diet, theirs.diet),
    valuesDimension(mine, theirs),
  ];
}

export function dimensionScore(key: MatchDimensionKey, dimensions: MatchDimensionDto[]): number {
  return dimensions.find((item) => item.key === key)?.score ?? 0;
}

// ===== 定向硬过滤：多条件 AND，标签命中任一即通过该条件；资料缺失不做排除 =====

function subjectText(subject: FilterSubject): string {
  return [subject.hobbies, subject.intro, subject.valuesText, subject.worldview, subject.lifeView, subject.idealPartner]
    .join(' ');
}

export function passesFilters(subject: FilterSubject, filter: MatchFilterDto): boolean {
  if (filter.tags.length > 0) {
    const wanted = new Set(filter.tags);
    if (!subject.tags.some((tag) => wanted.has(tag.id))) return false;
  }
  const text = subjectText(subject);
  if (filter.interest.trim() && !text.includes(filter.interest.trim())
    && !subject.tags.some((tag) => tag.name.includes(filter.interest.trim()))) {
    return false;
  }
  if (filter.reading.trim()) {
    const keyword = filter.reading.trim();
    const readingHit = readingTags(subject.tags).some((tag) => tag.name.includes(keyword))
      || `${subject.hobbies} ${subject.intro}`.includes(keyword);
    if (!readingHit) return false;
  }
  if (filter.values.trim() && !`${subject.valuesText} ${subject.worldview} ${subject.lifeView}`.includes(filter.values.trim())) {
    return false;
  }
  if (filter.diet.trim()) {
    const affinity = DIET_AFFINITY[normalizeDiet(filter.diet)][normalizeDiet(subject.diet)];
    if (affinity < 60) return false;
  }
  return true;
}

// 路由层查询参数解析：标签 id 必须存在于字典，文本截断防注入超长，全部非法时抛错由路由转错误信封
export function parseMatchFilter(raw: {
  tags?: string | null;
  interest?: string | null;
  reading?: string | null;
  diet?: string | null;
  values?: string | null;
}, validTagIds: Set<string>): MatchFilterDto {
  const tags = (raw.tags ?? '').split(',').map((item) => item.trim()).filter(Boolean);
  for (const tagId of tags) {
    if (!validTagIds.has(tagId)) throw new Error(`UNKNOWN_TAG:${tagId}`);
  }
  const clip = (value: string | null | undefined): string => (value ?? '').trim().slice(0, 32);
  return {
    tags: [...new Set(tags)],
    interest: clip(raw.interest),
    reading: clip(raw.reading),
    diet: clip(raw.diet),
    values: clip(raw.values),
  };
}
