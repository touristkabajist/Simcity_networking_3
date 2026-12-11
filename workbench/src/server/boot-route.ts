// ABOUTME: 首屏引导接口：一次请求返回入驻状态、画像、市民、标签与模型目录。

import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import type { BootDto } from '../contracts/simcity.ts';
import { listTags, getProfileDto } from './data/profile-repo.ts';
import { listCitizenSummaries } from './data/citizen-repo.ts';
import { buildModelsDto } from './route-helpers.ts';

export function registerBootRoute(app: WorkbenchServer): void {
  app.route('GET', '/api/boot', async ({ database, host }): Promise<BootDto> => {
    const profile = getProfileDto(database);
    return {
      app: { name: app.manifest.name, version: app.manifest.version },
      onboarding: { onboarded: profile !== null, consented: profile?.consent ?? false },
      profile,
      citizens: listCitizenSummaries(database),
      models: await buildModelsDto(host, profile?.modelId ?? ''),
      tags: listTags(database),
    };
  });
}
