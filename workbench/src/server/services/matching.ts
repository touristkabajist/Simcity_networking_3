// ABOUTME: 三维匹配算法：标签 Jaccard 重合度 + 八字年柱 + 星座元素，输出分项与加权总分。

import type { MatchScoreDto, TagDto } from '../../contracts/simcity.ts';
import { astrologyReason, astrologyScore, baziReason, baziScore } from './astrology.ts';

export interface MatchSubject {
  citizenId: string;
  citizenName: string;
  avatarColor: string;
  birthDate: string;
  citizenTags: TagDto[];
}

export interface MatchContext {
  myTags: TagDto[];
  myBirthDate: string;
}

function jaccardScore(a: TagDto[], b: TagDto[]): { score: number; shared: TagDto[] } {
  const left = new Map(a.map((tag) => [tag.id, tag]));
  const right = new Map(b.map((tag) => [tag.id, tag]));
  const shared: TagDto[] = [];
  for (const [id, tag] of left) {
    if (right.has(id)) shared.push(tag);
  }
  const unionSize = new Set([...left.keys(), ...right.keys()]).size;
  if (unionSize === 0) return { score: 0, shared };
  return { score: Math.round((shared.length / unionSize) * 100), shared };
}

export function computeMatch(subject: MatchSubject, context: MatchContext): MatchScoreDto {
  const { score: tagScore, shared } = jaccardScore(context.myTags, subject.citizenTags);
  const bazi = baziScore(context.myBirthDate, subject.birthDate);
  const astrology = astrologyScore(context.myBirthDate, subject.birthDate);

  // 缺失生日时把权重重新分配给标签维度
  let total: number;
  if (bazi === null || astrology === null) {
    total = Math.round(tagScore * 0.7 + ((bazi ?? 0) + (astrology ?? 0)) * 0.15);
  } else {
    total = Math.round(tagScore * 0.5 + bazi * 0.25 + astrology * 0.25);
  }

  const reasons: string[] = [];
  if (shared.length > 0) {
    reasons.push(`共同标签：${shared.slice(0, 5).map((tag) => tag.name).join('、')}`);
  } else {
    reasons.push('标签重合较少，属于互补型相遇');
  }
  const baziText = baziReason(context.myBirthDate, subject.birthDate);
  if (baziText) reasons.push(baziText);
  const astrologyText = astrologyReason(context.myBirthDate, subject.birthDate);
  if (astrologyText) reasons.push(astrologyText);

  return {
    citizenId: subject.citizenId,
    citizenName: subject.citizenName,
    avatarColor: subject.avatarColor,
    total: Math.max(0, Math.min(100, total)),
    tagScore,
    baziScore: bazi,
    astrologyScore: astrology,
    sharedTags: shared.map((tag) => tag.name),
    reasons,
  };
}

export function rankMatches(subjects: MatchSubject[], context: MatchContext): MatchScoreDto[] {
  return subjects
    .map((subject) => computeMatch(subject, context))
    .sort((a, b) => b.total - a.total || a.citizenId.localeCompare(b.citizenId));
}
