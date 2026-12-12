// ABOUTME: 双轨匹配算法：显式定向匹配 70%（加权标签 Jaccard + 兴趣/阅读/饮食/价值观四维）
// 与隐式命理匹配 30%（四柱八字 + 星盘元素 + 简化紫微），输出分项分数、命理画像对照与加权总分。

import type {
  DestinyReportDto,
  MatchScoreDto,
  ProfileTagDto,
  TagDto,
  TagOrigin,
} from '../../contracts/simcity.ts';
import { astrologyReason, astrologyScore, baziReason, baziScore } from './astrology.ts';
import {
  baziFourScore,
  destinyFacets,
  resolveDestiny,
  ziweiScore,
  type DestinyInput,
  type DestinySelfInfo,
} from './destiny.ts';
import { dimensionScore, scoreDimensions, type DimensionSide } from './match-filters.ts';

// 双轨权重常量：定向匹配 70%，隐式命理 30%；命理轨道不可用时权重整体并入定向轨道
export const PRIORITY_WEIGHT = 0.7;
export const DESTINY_WEIGHT = 0.3;

// 定向轨道内部配比：加权标签 55%，兴趣 15%，阅读/饮食/价值观各 10%
const TAG_PART_WEIGHT = 0.55;
const DIMENSION_WEIGHTS = { interest: 0.15, reading: 0.1, diet: 0.1, values: 0.1 } as const;

// 标签来源权重：真人聊天提取的行为信号最强，手工标签次之，资料提取为基线
const TAG_ORIGIN_WEIGHT: Record<TagOrigin, number> = { chat: 1.2, manual: 1.1, profile: 1.0 };

export interface MatchSubject extends DimensionSide {
  citizenId: string;
  citizenName: string;
  avatarColor: string;
  birthDate: string;
  birthTime: string;
  birthPlace: string;
}

export interface MatchContext {
  myTags: ProfileTagDto[];
  myBirthDate: string;
  myBirthTime: string;
  myBirthPlace: string;
  mySide: DimensionSide;
}

function weightedTagJaccard(myTags: ProfileTagDto[], theirTags: TagDto[]): { score: number; shared: TagDto[] } {
  const myMap = new Map(myTags.map((tag) => [tag.id, tag]));
  const theirMap = new Map(theirTags.map((tag) => [tag.id, tag]));
  const shared: TagDto[] = [];
  let intersectionWeight = 0;
  let unionWeight = 0;
  for (const id of new Set([...myMap.keys(), ...theirMap.keys()])) {
    const mine = myMap.get(id);
    const theirs = theirMap.get(id);
    const weight = mine ? TAG_ORIGIN_WEIGHT[mine.origin] : 1;
    unionWeight += weight;
    if (mine && theirs) {
      intersectionWeight += weight;
      shared.push(theirs);
    }
  }
  if (unionWeight === 0) return { score: 0, shared };
  return { score: Math.round((intersectionWeight / unionWeight) * 100), shared };
}

function destinyInput(birthDate: string, birthTime: string, birthPlace: string): DestinyInput {
  return { birthDate, birthTime: birthTime ?? '', birthPlace: birthPlace ?? '' };
}

function selfInfo(side: DimensionSide): DestinySelfInfo {
  const blob = [side.valuesText, side.worldview, side.lifeView, side.idealPartner].join(' ');
  return { familyBlob: blob, innerBlob: blob, hobbyBlob: side.hobbies };
}

// 命理轨道合成：八字 40%、星盘 30%、紫微 30%，缺项按可用权重重新归一；生日缺失整体为 null
function composeDestiny(context: MatchContext, subject: MatchSubject): DestinyReportDto {
  const myDestiny = resolveDestiny(destinyInput(context.myBirthDate, context.myBirthTime, context.myBirthPlace));
  const theirDestiny = resolveDestiny(destinyInput(subject.birthDate, subject.birthTime, subject.birthPlace));

  const four = baziFourScore(myDestiny.pillars, theirDestiny.pillars);
  const astroScore = astrologyScore(context.myBirthDate, subject.birthDate);
  const astroText = astrologyReason(context.myBirthDate, subject.birthDate);
  const ziwei = ziweiScore(myDestiny.palace, theirDestiny.palace);

  const parts: Array<{ weight: number; score: number }> = [];
  if (four) parts.push({ weight: 0.4, score: four.score });
  if (astroScore !== null) parts.push({ weight: 0.3, score: astroScore });
  if (ziwei) parts.push({ weight: 0.3, score: ziwei.score });
  const weightSum = parts.reduce((sum, part) => sum + part.weight, 0);
  const destinyScore = weightSum === 0
    ? null
    : Math.round(parts.reduce((sum, part) => sum + part.score * part.weight, 0) / weightSum);

  return {
    baziScore: four?.score ?? null,
    baziReason: four?.reason ?? null,
    astrologyScore: astroScore,
    astrologyReason: astroText,
    ziweiScore: ziwei?.score ?? null,
    ziweiReason: ziwei?.reason ?? null,
    destinyScore,
    myFacets: destinyFacets(myDestiny.pillars, myDestiny.palace, selfInfo(context.mySide)),
    theirFacets: destinyFacets(theirDestiny.pillars, theirDestiny.palace, selfInfo(subject)),
  };
}

export function computeMatch(subject: MatchSubject, context: MatchContext): MatchScoreDto {
  const { score: tagScore, shared } = weightedTagJaccard(context.myTags, subject.tags);
  const dimensions = scoreDimensions(context.mySide, subject);
  const interest = dimensionScore('interest', dimensions);
  const reading = dimensionScore('reading', dimensions);
  const diet = dimensionScore('diet', dimensions);
  const values = dimensionScore('values', dimensions);

  const priorityScore = Math.round(
    tagScore * TAG_PART_WEIGHT
      + interest * DIMENSION_WEIGHTS.interest
      + reading * DIMENSION_WEIGHTS.reading
      + diet * DIMENSION_WEIGHTS.diet
      + values * DIMENSION_WEIGHTS.values,
  );

  const destiny = composeDestiny(context, subject);
  const total = destiny.destinyScore === null
    ? priorityScore
    : Math.round(priorityScore * PRIORITY_WEIGHT + destiny.destinyScore * DESTINY_WEIGHT);

  // 兼容字段：legacy 年柱八字与星盘分数保留，生日缺失为 null
  const legacyBazi = baziScore(context.myBirthDate, subject.birthDate);
  const legacyAstro = astrologyScore(context.myBirthDate, subject.birthDate);

  const reasons: string[] = [];
  if (shared.length > 0) {
    reasons.push(`共同标签：${shared.slice(0, 5).map((tag) => tag.name).join('、')}`);
  } else {
    reasons.push('标签重合较少，属于互补型相遇');
  }
  for (const dimension of dimensions) {
    if (dimension.score >= 75) reasons.push(dimension.note);
  }
  const legacyBaziText = baziReason(context.myBirthDate, subject.birthDate);
  if (legacyBaziText) reasons.push(legacyBaziText);
  if (legacyAstro !== null && destiny.ziweiScore === null) reasons.push(destiny.astrologyReason ?? '');

  return {
    citizenId: subject.citizenId,
    citizenName: subject.citizenName,
    avatarColor: subject.avatarColor,
    total: Math.max(0, Math.min(100, total)),
    priorityScore,
    destinyScore: destiny.destinyScore,
    dimensions,
    destiny,
    tagScore,
    baziScore: legacyBazi,
    astrologyScore: legacyAstro,
    sharedTags: shared.map((tag) => tag.name),
    reasons: reasons.filter(Boolean),
  };
}

export function rankMatches(subjects: MatchSubject[], context: MatchContext): MatchScoreDto[] {
  return subjects
    .map((subject) => computeMatch(subject, context))
    .sort((a, b) => b.total - a.total || a.citizenId.localeCompare(b.citizenId));
}
