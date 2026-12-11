// ABOUTME: 数字资产商城与个人库存路由：商品浏览/筛选、库存查看与装备槽管理。
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import { getProfileDto } from './data/profile-repo.ts';
import {
  countInventory,
  equipInventoryItem,
  getInventoryItem,
  getShopAsset,
  listInventory,
  listOwnedSummaries,
  listShopAssets,
  unequipInventoryItem,
} from './data/shop-repo.ts';
import { assetAvailability, canPurchaseAsset } from './services/commerce-rules.ts';
import { fail, nowIso } from './route-helpers.ts';

type Envelope = Record<string, unknown> | Record<string, unknown>[] | ReturnType<typeof fail>;

export function registerShopRoute(app: WorkbenchServer): void {
  // 商城商品列表：支持分类、稀有度与关键词筛选
  app.route('GET', '/api/shop/assets', ({ database, url }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const category = url.searchParams.get('category') ?? undefined;
    const rarity = url.searchParams.get('rarity') ?? undefined;
    const query = url.searchParams.get('q')?.trim() || undefined;
    const now = nowIso();
    const assets = listShopAssets(database, { category, rarity, query }).map((asset) => ({
      ...asset,
      availability: assetAvailability(asset, now),
    }));
    return { assets };
  });

  app.route('GET', '/api/shop/assets/:assetId', ({ database, params }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const asset = getShopAsset(database, params.assetId);
    if (!asset) return fail('SHOP_ASSET_NOT_FOUND', '商品不存在或已下架');
    return { asset: { ...asset, availability: assetAvailability(asset, nowIso()) } };
  });

  // 个人资产库（库存）
  app.route('GET', '/api/inventory', ({ database }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    return { items: listInventory(database), counts: countInventory(database) };
  });

  // 装备：同槽位互斥，未持有返回 INVENTORY_NOT_OWNED
  app.route('POST', '/api/inventory/:assetId/equip', ({ database, params }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const item = getInventoryItem(database, params.assetId);
    if (!item) return fail('INVENTORY_NOT_OWNED', '尚未拥有该资产，无法装备');
    const now = nowIso();
    equipInventoryItem(database, item.assetId, item.slot, now);
    return { item: getInventoryItem(database, params.assetId) };
  });

  app.route('POST', '/api/inventory/:assetId/unequip', ({ database, params }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const item = getInventoryItem(database, params.assetId);
    if (!item) return fail('INVENTORY_NOT_OWNED', '尚未拥有该资产');
    unequipInventoryItem(database, params.assetId, nowIso());
    return { item: getInventoryItem(database, params.assetId) };
  });

  // 购买前预检：供下单路由复用的纯查询，返回当前持有与资格状态
  app.route('GET', '/api/shop/assets/:assetId/purchase-eligibility', ({ database, params }): Envelope => {
    if (!getProfileDto(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    const asset = getShopAsset(database, params.assetId);
    if (!asset) return fail('SHOP_ASSET_NOT_FOUND', '商品不存在或已下架');
    const now = nowIso();
    const availability = assetAvailability(asset, now);
    const ownership = canPurchaseAsset(asset, listOwnedSummaries(database), now);
    return { assetId: asset.id, availability, ownership };
  });
}
