// ABOUTME: 宿主文本模型目录接口，供工作台模型选择器使用。

import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import type { ModelsDto } from '../contracts/simcity.ts';
import { getProfileDto } from './data/profile-repo.ts';
import { buildModelsDto } from './route-helpers.ts';

export function registerModelRoute(app: WorkbenchServer): void {
  app.route('GET', '/api/models', async ({ database, host }): Promise<ModelsDto> => {
    const profile = getProfileDto(database);
    return buildModelsDto(host, profile?.modelId ?? '');
  });
}
