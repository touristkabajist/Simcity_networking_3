// ABOUTME: 城市与市民只读接口：实时地图快照、市民列表与市民公开资料。

import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import type {
  CitizenPublicDto,
  CityMapDto,
  CitizenSummaryDto,
  MapSelfSummary,
} from '../contracts/simcity.ts';
import { getCitizenDetail, listCitizenSummaries } from './data/citizen-repo.ts';
import { getProfileDto } from './data/profile-repo.ts';
import { buildCityMap, ownerOnlineAt } from '../contracts/city-sim.ts';
import { fail } from './route-helpers.ts';

interface CityResponse {
  citizens: CitizenSummaryDto[];
}

export function registerCityRoute(app: WorkbenchServer): void {
  app.route('GET', '/api/city', ({ database }): CityResponse => ({
    citizens: listCitizenSummaries(database),
  }));

  // 实时地图：位置与本人在线状态由 city-sim 按当前时间确定性推导，前端按 tickMs 轮询
  app.route('GET', '/api/city/map', ({ database }): CityMapDto => {
    const citizens = listCitizenSummaries(database);
    // 玩家本人标记：从唯一居民 profile 取身份/昵称/状态，位置仍由 city-sim 时间驱动推导
    const profile = getProfileDto(database);
    const self: MapSelfSummary | null = profile
      ? { id: profile.id, name: profile.name, status: profile.status }
      : null;
    return buildCityMap(citizens, self, Date.now());
  });

  app.route('GET', '/api/citizens', ({ database }): { citizens: CitizenSummaryDto[] } => ({
    citizens: listCitizenSummaries(database),
  }));

  app.route('GET', '/api/citizens/:citizenId', ({ database, params }): CitizenPublicDto | ReturnType<typeof fail> => {
    const citizen = getCitizenDetail(database, params.citizenId);
    if (!citizen) return fail('CITIZEN_NOT_FOUND', '没有找到这位市民');
    const allIds = listCitizenSummaries(database).map((item) => item.id);
    return { ...citizen, ownerOnline: ownerOnlineAt(citizen.id, allIds, Date.now()) };
  });
}
