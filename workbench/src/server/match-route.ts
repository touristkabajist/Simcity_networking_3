// ABOUTME: 缘分匹配路由：双轨算法（定向 70% + 命理 30%）实时计算，支持四维定向筛选查询参数与丰富分析报告。

import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import type { MatchResponseDto, TagDto } from '../contracts/simcity.ts';
import { getProfileDto, listTags } from './data/profile-repo.ts';
import { listMatchSubjects } from './data/citizen-repo.ts';
import { fail, nowIso } from './route-helpers.ts';
import { rankMatches, type MatchContext, type MatchSubject } from './services/matching.ts';
import { parseMatchFilter, passesFilters, type DimensionSide, type FilterSubject } from './services/match-filters.ts';

function toDimensionSide(source: {
  tags: TagDto[];
  hobbies: string;
  diet: string;
  valuesText: string;
  worldview: string;
  lifeView: string;
  intro: string;
  idealPartner: string;
}): DimensionSide {
  return {
    tags: source.tags,
    hobbies: source.hobbies,
    diet: source.diet,
    valuesText: source.valuesText,
    worldview: source.worldview,
    lifeView: source.lifeView,
    intro: source.intro,
    idealPartner: source.idealPartner,
  };
}

export function registerMatchRoute(app: WorkbenchServer): void {
  app.route('GET', '/api/matches', ({ database, url }): MatchResponseDto | ReturnType<typeof fail> => {
    const profile = getProfileDto(database);
    if (!profile) return fail('PROFILE_MISSING', '尚未完成入驻');

    let filter;
    try {
      filter = parseMatchFilter(
        {
          tags: url.searchParams.get('tags'),
          interest: url.searchParams.get('interest'),
          reading: url.searchParams.get('reading'),
          diet: url.searchParams.get('diet'),
          values: url.searchParams.get('values'),
        },
        new Set(listTags(database).map((tag) => tag.id)),
      );
    } catch {
      return fail('MATCH_FILTER_INVALID', '定向筛选条件不合法，请检查标签与关键词');
    }

    const context: MatchContext = {
      myTags: profile.tags,
      myBirthDate: profile.birthDate,
      myBirthTime: profile.birthTime,
      myBirthPlace: profile.birthPlace,
      mySide: toDimensionSide({
        tags: profile.tags,
        hobbies: profile.hobbies,
        diet: profile.diet,
        valuesText: profile.valuesText,
        worldview: profile.worldview,
        lifeView: profile.lifeView,
        intro: profile.portrait,
        idealPartner: profile.idealPartner,
      }),
    };

    const subjects: MatchSubject[] = listMatchSubjects(database).map((row) => ({
      citizenId: row.id,
      citizenName: row.name,
      avatarColor: row.avatarColor,
      birthDate: row.birthDate,
      birthTime: row.birthTime,
      birthPlace: row.birthPlace,
      tags: row.tags,
      hobbies: row.hobbies,
      diet: row.diet,
      valuesText: row.valuesText,
      worldview: row.worldview,
      lifeView: row.lifeView,
      intro: row.intro,
      idealPartner: row.idealPartner,
    }));

    const filtered = subjects.filter((subject) => passesFilters(subject as FilterSubject, filter));
    const availableDiets = [...new Set(subjects.map((subject) => subject.diet).filter((diet) => diet.trim().length > 0))];

    return {
      matches: rankMatches(filtered, context),
      generatedAt: nowIso(),
      filters: filter,
      myTagOrigins: profile.tags.map((tag) => ({
        id: tag.id,
        name: tag.name,
        groupName: tag.groupName,
        origin: tag.origin,
      })),
      availableDiets,
    };
  });
}
