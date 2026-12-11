// ABOUTME: 数字资产商品目录与用户库存的数据访问；行结构（snake_case）在此映射为契约 DTO（camelCase）。
import type { DatabaseSync } from 'node:sqlite';
import { PROFILE_ID } from '../../contracts/simcity.ts';
import type { InventoryItemDto, ShopAssetDto } from '../../contracts/monetization.ts';
import type { AssetCategory, AssetRarity, AssetSlot } from '../../contracts/monetization.ts';

interface AssetRow {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  slot: string;
  rarity: string;
  price_minor: number;
  currency: string;
  preview_color: string;
  preview_pattern: string;
  season_tag: string;
  available_from: string | null;
  available_to: string | null;
  duration_days: number | null;
  creator_type: string;
  creator_id: string;
  review_status: string;
  status: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function mapAsset(row: AssetRow): ShopAssetDto {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    category: row.category as AssetCategory,
    slot: row.slot as AssetSlot,
    rarity: row.rarity as AssetRarity,
    priceMinor: row.price_minor,
    currency: row.currency,
    previewColor: row.preview_color,
    previewPattern: row.preview_pattern,
    seasonTag: row.season_tag,
    availableFrom: row.available_from,
    availableTo: row.available_to,
    durationDays: row.duration_days,
    creatorType: row.creator_type,
    reviewStatus: row.review_status,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listShopAssets(
  db: DatabaseSync,
  filters: { category?: string; rarity?: string; query?: string },
): ShopAssetDto[] {
  const where: string[] = ["status = 'on_sale'", "review_status = 'approved'"];
  const params: string[] = [];
  if (filters.category) {
    where.push('category = ?');
    params.push(filters.category);
  }
  if (filters.rarity) {
    where.push('rarity = ?');
    params.push(filters.rarity);
  }
  if (filters.query) {
    where.push('(name LIKE ? OR description LIKE ?)');
    const keyword = `%${filters.query}%`;
    params.push(keyword, keyword);
  }
  const rows = db.prepare(
    `SELECT * FROM shop_assets WHERE ${where.join(' AND ')} ORDER BY sort_order, id`,
  ).all(...params) as unknown as AssetRow[];
  return rows.map(mapAsset);
}

export function getShopAsset(db: DatabaseSync, assetId: string): ShopAssetDto | null {
  const row = db.prepare('SELECT * FROM shop_assets WHERE id = ?').get(assetId) as unknown as AssetRow | undefined;
  return row ? mapAsset(row) : null;
}

interface InventoryRow {
  id: string;
  profile_id: string;
  asset_id: string;
  order_id: string;
  equipped: number;
  acquired_at: string;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  name: string;
  category: string;
  slot: string;
  rarity: string;
  preview_color: string;
  preview_pattern: string;
  season_tag: string;
  duration_days: number | null;
}

function mapInventory(row: InventoryRow): InventoryItemDto {
  return {
    id: row.id,
    assetId: row.asset_id,
    orderId: row.order_id,
    equipped: row.equipped === 1,
    acquiredAt: row.acquired_at,
    expiresAt: row.expires_at,
    name: row.name,
    category: row.category as AssetCategory,
    slot: row.slot as AssetSlot,
    rarity: row.rarity as AssetRarity,
    previewColor: row.preview_color,
    previewPattern: row.preview_pattern,
    seasonTag: row.season_tag,
    durationDays: row.duration_days,
  };
}

export function listInventory(db: DatabaseSync): InventoryItemDto[] {
  const rows = db.prepare(
    `SELECT ui.*, a.name, a.category, a.slot, a.rarity, a.preview_color, a.preview_pattern,
            a.season_tag, a.duration_days
       FROM user_inventory ui
       JOIN shop_assets a ON a.id = ui.asset_id
      WHERE ui.profile_id = ?
      ORDER BY ui.acquired_at DESC, ui.id`,
  ).all(PROFILE_ID) as unknown as InventoryRow[];
  return rows.map(mapInventory);
}

export function getInventoryItem(db: DatabaseSync, assetId: string): InventoryItemDto | null {
  const row = db.prepare(
    `SELECT ui.*, a.name, a.category, a.slot, a.rarity, a.preview_color, a.preview_pattern,
            a.season_tag, a.duration_days
       FROM user_inventory ui
       JOIN shop_assets a ON a.id = ui.asset_id
      WHERE ui.profile_id = ? AND ui.asset_id = ?`,
  ).get(PROFILE_ID, assetId) as unknown as InventoryRow | undefined;
  return row ? mapInventory(row) : null;
}

export function listOwnedSummaries(
  db: DatabaseSync,
): Array<{ assetId: string; expiresAt: string | null }> {
  const rows = db.prepare(
    'SELECT asset_id AS assetId, expires_at AS expiresAt FROM user_inventory WHERE profile_id = ?',
  ).all(PROFILE_ID) as unknown as Array<{ assetId: string; expiresAt: string | null }>;
  return rows;
}

// 购买履约：插入库存；限时商品续费走 UPDATE 并重置有效期
export function upsertInventoryItem(
  db: DatabaseSync,
  item: {
    id: string;
    assetId: string;
    orderId: string;
    expiresAt: string | null;
    now: string;
  },
): void {
  db.prepare(
    `INSERT INTO user_inventory (id, profile_id, asset_id, order_id, equipped, acquired_at, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)
     ON CONFLICT (profile_id, asset_id) DO UPDATE SET
       order_id = excluded.order_id,
       expires_at = excluded.expires_at,
       updated_at = excluded.updated_at`,
  ).run(item.id, PROFILE_ID, item.assetId, item.orderId, item.now, item.expiresAt, item.now, item.now);
}

// 装备：同槽位先全部卸下，再装备目标商品，保证单槽唯一
export function equipInventoryItem(db: DatabaseSync, assetId: string, slot: string, now: string): void {
  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE user_inventory
          SET equipped = 0, updated_at = ?
        WHERE profile_id = ? AND equipped = 1
          AND asset_id IN (SELECT id FROM shop_assets WHERE slot = ?)`,
    ).run(now, PROFILE_ID, slot);
    const result = db.prepare(
      'UPDATE user_inventory SET equipped = 1, updated_at = ? WHERE profile_id = ? AND asset_id = ?',
    ).run(now, PROFILE_ID, assetId);
    if (result.changes === 0) {
      throw new Error('INVENTORY_NOT_OWNED');
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function unequipInventoryItem(db: DatabaseSync, assetId: string, now: string): void {
  db.prepare(
    'UPDATE user_inventory SET equipped = 0, updated_at = ? WHERE profile_id = ? AND asset_id = ?',
  ).run(now, PROFILE_ID, assetId);
}

export function countInventory(db: DatabaseSync): { total: number; equipped: number } {
  const row = db.prepare(
    'SELECT COUNT(*) AS total, SUM(equipped) AS equipped FROM user_inventory WHERE profile_id = ?',
  ).get(PROFILE_ID) as unknown as { total: number; equipped: number | null };
  return { total: row.total, equipped: row.equipped ?? 0 };
}
