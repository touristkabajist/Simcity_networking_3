// ABOUTME: 缘分匹配路由：标签 + 八字年柱 + 星座元素三维加权，实时计算并排序。

import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import type { MatchScoreDto } from '../contracts/simcity.ts';
import { getProfileDto } from './data/profile-repo.ts';
import { listMatchSubjects } from './data/citizen-repo.ts';
import { fail, nowIso } from './route-helpers.ts';
import { rankMatches } from './services/matching.ts';

interface MatchResponse {
  matches: MatchScoreDto[];
  generatedAt: string;
}

export function registerMatchRoute(app: WorkbenchServer): void {
  app.route('GET', '/api/matches', ({ database }): MatchResponse | ReturnType<typeof fail> => {
    const profile = getProfileDto(database);
    if (!profile) return fail('PROFILE_MISSING', '尚未完成入驻');
    const subjects = listMatchSubjects(database).map((subject) => ({
      citizenId: subject.id,
      citizenName: subject.name,
      avatarColor: subject.avatarColor,
      birthDate: subject.birthDate,
      citizenTags: subject.tags,
    }));
    return {
      matches: rankMatches(subjects, { myTags: profile.tags, myBirthDate: profile.birthDate }),
      generatedAt: nowIso(),
    };
  });
}
