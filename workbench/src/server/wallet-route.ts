// ABOUTME: 钱包与订单中心路由：聚合会员、库存、订单数据、商业偏好与 Token 计量台账（年月日筛选、批量删除）。
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import {
  isCommerceSettingsUpdate,
  isTokenUsageDeleteRequest,
  normalizeTokenFilter,
  type TokenUsagePageDto,
} from '../contracts/monetization.ts';
import { getProfileDto } from './data/profile-repo.ts';
import { buildWallet, saveCommerceSettings } from './data/commerce-repo.ts';
import {
  deleteTokenUsage,
  listTokenUsage,
  tokenUsageFilterOptions,
} from './data/token-repo.ts';
import { summarizeTokenUsage } from './services/token-meter.ts';
import { fail, nowIso } from './route-helpers.ts';

type Envelope = Record<string, unknown> | Record<string, unknown>[] | ReturnType<typeof fail>;

export function registerWalletRoute(app: WorkbenchServer): void {
  // 钱包聚合视图：会员状态、资产数量、全部订单与支付通道信息
  app.route('GET', '/api/wallet', ({ database }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    return { wallet: buildWallet(database, nowIso()) };
  });

  // 商业偏好：个性化推荐开关；商业画像与社交匹配画像权限隔离
  app.route('PUT', '/api/wallet/commerce-settings', ({ database, body }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isCommerceSettingsUpdate(body)) return fail('COMMERCE_SETTINGS_INVALID', '商业偏好设置不合法');
    const now = nowIso();
    // upsert 自带默认行创建，无需预读；商业画像与社交匹配画像权限隔离
    const settings = saveCommerceSettings(
      database,
      {
        personalizedRecommendations: body.personalizedRecommendations,
        updatedAt: now,
      },
      now,
    );
    return { settings };
  });

  // Token 计量台账：按年月日可选筛选，返回当前筛选结果、汇总与筛选项
  app.route('GET', '/api/wallet/token-usage', ({ database, url }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const filter = normalizeTokenFilter({
      year: url.searchParams.get('year'),
      month: url.searchParams.get('month'),
      day: url.searchParams.get('day'),
    });
    if (!filter) return fail('TOKEN_FILTER_INVALID', '年月日筛选参数不合法');
    const records = listTokenUsage(database, filter);
    const page: TokenUsagePageDto = {
      records,
      summary: summarizeTokenUsage(records),
      filter,
      options: tokenUsageFilterOptions(database),
    };
    return { page };
  });

  // 批量删除：单条删除即长度为 1 的特例；服务端二次校验 id 列表与上限
  app.route('DELETE', '/api/wallet/token-usage', ({ database, body }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isTokenUsageDeleteRequest(body)) return fail('TOKEN_DELETE_INVALID', '删除请求不合法或超出单次上限');
    const deleted = deleteTokenUsage(database, body.ids);
    return { deleted, ids: body.ids };
  });
}
