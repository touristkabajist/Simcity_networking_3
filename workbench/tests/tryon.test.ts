// ABOUTME: 试穿编排纯函数测试：候选覆盖、装备回填、默认区域与不可变性；不访问 DOM 或数据库。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InventoryItemDto, ShopAssetDto } from '../src/contracts/monetization.ts';
import { STAGE_SLOTS, buildTryOnComposition, findRegion } from '../src/ui/tryon-compose.ts';

function asset(overrides: Partial<ShopAssetDto> = {}): ShopAssetDto {
  return {
    id: 'a004',
    sku: 'SKU-AGENT-ACCESSORY-01',
    name: '皇冠头饰',
    description: '测试候选商品',
    category: 'agent',
    slot: 'accessory',
    rarity: 'rare',
    priceMinor: 2880,
    currency: 'CNY',
    previewColor: '#f7d54d',
    previewPattern: 'badge',
    seasonTag: '',
    availableFrom: null,
    availableTo: null,
    durationDays: null,
    creatorType: 'platform',
    reviewStatus: 'approved',
    status: 'on_sale',
    sortOrder: 4,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function inventoryItem(overrides: Partial<InventoryItemDto> = {}): InventoryItemDto {
  return {
    id: 'inv-1',
    assetId: 'a001',
    orderId: 'ord-1',
    equipped: true,
    acquiredAt: '2026-12-10T00:00:00.000Z',
    expiresAt: null,
    name: '草方块卫衣',
    category: 'agent',
    slot: 'outfit',
    rarity: 'common',
    previewColor: '#6abe30',
    previewPattern: 'blocks',
    seasonTag: '',
    durationDays: null,
    ...overrides,
  };
}

test('试穿组合只包含候选商品所属分类的四个槽位区域', () => {
  for (const category of ['agent', 'scene', 'social_fx'] as const) {
    const candidate = asset({ category, slot: STAGE_SLOTS[category][0] });
    const composition = buildTryOnComposition(candidate, []);
    assert.equal(composition.category, category);
    assert.deepEqual(composition.regions.map((region) => region.slot), STAGE_SLOTS[category]);
    assert.equal(composition.regions.length, 4);
  }
});

test('候选商品在其槽位区域标记为试穿中并覆盖同槽位已装备商品', () => {
  const sameSlotEquipped = inventoryItem({ assetId: 'a004', slot: 'accessory', name: '旧配饰', previewColor: '#111111' });
  const composition = buildTryOnComposition(asset(), [sameSlotEquipped]);
  const accessory = findRegion(composition, 'accessory');
  assert.equal(accessory.isCandidate, true);
  assert.equal(accessory.isEquipped, false);
  assert.equal(accessory.color, '#f7d54d');
  assert.equal(accessory.sourceName, '皇冠头饰');
});

test('其他槽位回填当前已装备商品，未装备区域使用中性默认外观', () => {
  const equippedOutfit = inventoryItem();
  const composition = buildTryOnComposition(asset(), [equippedOutfit]);
  const outfit = findRegion(composition, 'outfit');
  assert.equal(outfit.isEquipped, true);
  assert.equal(outfit.isCandidate, false);
  assert.equal(outfit.color, '#6abe30');
  assert.equal(outfit.sourceName, '草方块卫衣');
  const hair = findRegion(composition, 'hair');
  assert.equal(hair.isEquipped, false);
  assert.equal(hair.isCandidate, false);
  assert.ok(hair.sourceName.includes('默认'));
  assert.ok(hair.color.startsWith('#'));
});

test('未装备的商品不会出现在试穿组合中', () => {
  const unequipped = inventoryItem({ equipped: false });
  const composition = buildTryOnComposition(asset(), [unequipped]);
  const outfit = findRegion(composition, 'outfit');
  assert.equal(outfit.isEquipped, false);
  assert.ok(outfit.sourceName.includes('默认'));
});

test('十二个槽位在三个分类舞台中全部有默认外观且互不重复', () => {
  const allSlots = Object.values(STAGE_SLOTS).flat();
  assert.equal(allSlots.length, 12);
  assert.equal(new Set(allSlots).size, 12);
  for (const category of ['agent', 'scene', 'social_fx'] as const) {
    const composition = buildTryOnComposition(asset({ category, slot: STAGE_SLOTS[category][0] }), []);
    for (const region of composition.regions) {
      assert.ok(region.color.length > 0, `${region.slot} 缺少默认配色`);
      assert.ok(region.pattern.length > 0, `${region.slot} 缺少默认图案`);
      assert.ok(region.sourceName.length > 0, `${region.slot} 缺少默认名称`);
    }
  }
});

test('试穿编排不修改输入的商品与库存数组', () => {
  const candidate = asset();
  const items = [inventoryItem()];
  const candidateSnapshot = JSON.stringify(candidate);
  const itemsSnapshot = JSON.stringify(items);
  buildTryOnComposition(candidate, items);
  assert.equal(JSON.stringify(candidate), candidateSnapshot);
  assert.equal(JSON.stringify(items), itemsSnapshot);
});

test('查找不存在的区域显式抛错而不是返回 undefined', () => {
  const composition = buildTryOnComposition(asset(), []);
  assert.throws(() => findRegion(composition, 'garden'), /TRYON_REGION_MISSING/);
});
