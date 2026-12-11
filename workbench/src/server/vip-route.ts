// ABOUTME: VIP 会员路由：会员状态与终身会员方案（权益矩阵来自 vip-plans 静态配置）。
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import { getProfileDto } from './data/profile-repo.ts';
import { getMembership } from './data/commerce-repo.ts';
import { getLifetimeVipPlan } from './services/vip-plans.ts';
import { fail } from './route-helpers.ts';

type Envelope = Record<string, unknown> | Record<string, unknown>[] | ReturnType<typeof fail>;

export function registerVipRoute(app: WorkbenchServer): void {
  // 会员状态 + 方案与权益：免费用户返回 free 身份与完整权益对比
  app.route('GET', '/api/vip/status', ({ database }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    return {
      membership: getMembership(database),
      plan: getLifetimeVipPlan(),
    };
  });
}
