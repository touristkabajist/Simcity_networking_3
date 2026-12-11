// ABOUTME: 古风积木人偶与建筑外观纯函数离线测试：确定性、可区分度与枚举完整性；不访问数据库。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { characterStyleFor, styleSignature, HAIR_STYLES, ROBE_STYLES, ACCESSORIES, FACES } from '../src/ui/ancient/character-style.ts';
import { buildingStyleFor } from '../src/ui/ancient/architecture.ts';
import { BA_CATEGORIES } from '../src/contracts/business.ts';
import {
  BUILDING_FOOTPRINT, computeFit, DIAMOND_H, DIAMOND_W, EXTRUSION_ALLOW,
  pctToWorld, pctToWorldX, pctToWorldY, WORLD_H, WORLD_W,
} from '../src/ui/ancient/world-layout.ts';

const ALL_FIGURE_IDS = ['me', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

test('人偶外观：同一 ID 任意时刻得到完全一致的配置（服务重启结果不变）', () => {
  for (const id of ALL_FIGURE_IDS) {
    assert.deepEqual(characterStyleFor(id), characterStyleFor(id));
  }
});

test('人偶外观：全部字段落在合法枚举与调色板内', () => {
  for (const id of ALL_FIGURE_IDS) {
    const style = characterStyleFor(id);
    assert.ok(HAIR_STYLES.includes(style.hairStyle));
    assert.ok(ROBE_STYLES.includes(style.robeStyle));
    assert.ok(ACCESSORIES.includes(style.accessory));
    assert.ok(FACES.includes(style.face));
    assert.match(style.skin, /^#[0-9a-f]{6}$/i);
    assert.match(style.hairColor, /^#[0-9a-f]{6}$/i);
    assert.match(style.robe, /^#[0-9a-f]{6}$/i);
  }
});

test('人偶外观：七位角色（本人 + 六市民）剪影签名两两不同，小地图尺度可辨', () => {
  const signatures = ALL_FIGURE_IDS.map((id) => styleSignature(characterStyleFor(id)));
  assert.equal(new Set(signatures).size, signatures.length, '存在外观签名重复的角色');
});

test('建筑风格：五家种子商铺各有独立徽记与装饰主题', () => {
  const seeds = [
    { id: 'ba-001', category: 'restaurant', emblem: 'wok', decor: 'kitchen' },
    { id: 'ba-002', category: 'bookstore', emblem: 'book', decor: 'floatingBooks' },
    { id: 'ba-003', category: 'cinema', emblem: 'film', decor: 'redstoneLamp' },
    { id: 'ba-004', category: 'hospital', emblem: 'apple', decor: 'herbs' },
    { id: 'ba-005', category: 'fitness', emblem: 'dumbbell', decor: 'trainingYard' },
  ] as const;
  for (const seed of seeds) {
    const style = buildingStyleFor({ id: seed.id, ownerType: 'seed', category: seed.category });
    assert.equal(style.emblem, seed.emblem, `${seed.id} 徽记不符`);
    assert.equal(style.decor, seed.decor, `${seed.id} 装饰主题不符`);
    assert.ok(style.height > 0 && style.lanterns >= 2, `${seed.id} 建筑参数异常`);
  }
});

test('建筑风格：七个类别全部有基线配置，自建商家走通用铺面并以 Logo 色染墙', () => {
  for (const category of BA_CATEGORIES) {
    const seedStyle = buildingStyleFor({ id: `ba-${category}`, ownerType: 'seed', category });
    assert.ok(seedStyle.emblem.length > 0);
  }
  const merchant = buildingStyleFor({ id: 'ba-merchant-9', ownerType: 'merchant', category: 'cafe', logoColor: '#12ab34' });
  assert.equal(merchant.decor, 'generic');
  assert.equal(merchant.emblem, 'shop');
  assert.match(merchant.wall, /^#[0-9a-f]{6}$/i);
  // 非法颜色回退默认木色，不抛出
  const fallback = buildingStyleFor({ id: 'ba-merchant-x', ownerType: 'merchant', category: 'cafe', logoColor: 'red' });
  assert.match(fallback.wall, /^#[0-9a-f]{6}$/i);
});

test('世界坐标：百分比映射确定且落在世界边界内，建筑 footprint 小于街区网格槽位', () => {
  assert.equal(pctToWorldX(0), 0);
  assert.equal(pctToWorldX(100), WORLD_W);
  assert.equal(pctToWorldY(0), 0);
  assert.equal(pctToWorldY(100), WORLD_H);
  assert.deepEqual(pctToWorld(50, 50), { x: WORLD_W / 2, y: WORLD_H / 2 });
  // 商业街区 3×4 网格槽位约 255×218px，footprint 必须留足间距避免重叠
  assert.ok(BUILDING_FOOTPRINT.width < 255);
  assert.ok(BUILDING_FOOTPRINT.depth < 218);
});

test('相机适配：菱形外接尺寸推导正确，computeFit 保证整城含挤出体入画', () => {
  // rotateX(55) rotateZ(-45) 后水平外接 = (W+H)/√2，垂直外接再乘 cos55
  const expectedW = Math.round((WORLD_W + WORLD_H) / Math.SQRT2);
  assert.equal(DIAMOND_W, expectedW);
  assert.ok(DIAMOND_H > 0 && DIAMOND_H < DIAMOND_W);
  assert.ok(EXTRUSION_ALLOW > 0);
  // 典型桌面视口：倍率为正且不超过 1（世界菱形比视口宽），高度约束因挤出余量生效
  const desktop = computeFit(1244, 544);
  assert.ok(desktop > 0.2 && desktop <= 1);
  const expected = Math.min(1244 / DIAMOND_W, 544 / (DIAMOND_H + EXTRUSION_ALLOW)) * 0.97;
  assert.ok(Math.abs(desktop - expected) < 1e-9);
  // 视口越大倍率越大（单调），窄屏降级到下限不抛错
  assert.ok(computeFit(1920, 1080) > desktop);
  assert.equal(computeFit(0, 0), 0.2);
  assert.equal(computeFit(Number.NaN, 600), 0.2);
  // 同尺寸任意时刻结果一致（纯函数，重启不变）
  assert.equal(computeFit(800, 600), computeFit(800, 600));
});
