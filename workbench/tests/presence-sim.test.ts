// ABOUTME: 商铺在场模拟纯函数测试：确定性、时间桶稳定、三态概率分布、店铺归属与访客列表过滤；不访问数据库或宿主。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  INSIDE_SHOP_RATIO,
  PRESENCE_BUCKET_MS,
  TALKING_RATIO,
  citizenPresenceAt,
  shopVisitorsAt,
} from '../src/contracts/presence-sim.ts';

const CITIZEN_IDS = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
const BA_IDS = ['ba-001', 'ba-002', 'ba-003', 'ba-004'];
const NOW = 1_796_872_786_127;

test('相同输入完全可复现，且同一时间桶内任意毫秒结果一致', () => {
  for (const citizenId of CITIZEN_IDS) {
    const first = citizenPresenceAt(citizenId, BA_IDS, NOW);
    assert.deepEqual(citizenPresenceAt(citizenId, BA_IDS, NOW), first);
    const bucketStart = Math.floor(NOW / PRESENCE_BUCKET_MS) * PRESENCE_BUCKET_MS;
    for (let offset = 0; offset < PRESENCE_BUCKET_MS; offset += 7000) {
      assert.deepEqual(citizenPresenceAt(citizenId, BA_IDS, bucketStart + offset), first);
    }
  }
});

test('没有营业店铺时全员城市游走，baId 为 null', () => {
  for (const citizenId of CITIZEN_IDS) {
    const presence = citizenPresenceAt(citizenId, [], NOW);
    assert.equal(presence.state, 'roaming');
    assert.equal(presence.baId, null);
  }
});

test('游走状态 baId 为 null；进店状态只可能是入座或对话，且店铺 id 始终属于营业集合', () => {
  for (let bucket = 0; bucket < 60; bucket += 1) {
    const at = bucket * PRESENCE_BUCKET_MS + 1000;
    for (const citizenId of CITIZEN_IDS) {
      const presence = citizenPresenceAt(citizenId, BA_IDS, at);
      if (presence.state === 'roaming') {
        assert.equal(presence.baId, null);
      } else {
        assert.ok(presence.state === 'seated' || presence.state === 'talking');
        assert.ok(presence.baId !== null && BA_IDS.includes(presence.baId));
      }
    }
  }
});

test('足够多时间桶内每位市民都会轮遍游走、入座、对话三种状态', () => {
  for (const citizenId of CITIZEN_IDS) {
    const seen = new Set<string>();
    const shops = new Set<string>();
    for (let bucket = 0; bucket < 120; bucket += 1) {
      const presence = citizenPresenceAt(citizenId, BA_IDS, bucket * PRESENCE_BUCKET_MS + 1000);
      seen.add(presence.state);
      if (presence.baId) shops.add(presence.baId);
    }
    assert.deepEqual([...seen].sort(), ['roaming', 'seated', 'talking'], `${citizenId} 未轮遍三态`);
    // 进店会分散到不同店铺，而非永远只进同一家
    assert.ok(shops.size >= 2, `${citizenId} 进店店铺未散开`);
  }
});

test('进店比例围绕 50% 概率常量分布，对话比例低于入座比例', () => {
  const buckets = 200;
  let inside = 0;
  let talking = 0;
  let seated = 0;
  let total = 0;
  for (let bucket = 0; bucket < buckets; bucket += 1) {
    const at = bucket * PRESENCE_BUCKET_MS + 1000;
    for (const citizenId of CITIZEN_IDS) {
      const presence = citizenPresenceAt(citizenId, BA_IDS, at);
      total += 1;
      if (presence.state !== 'roaming') inside += 1;
      if (presence.state === 'talking') talking += 1;
      if (presence.state === 'seated') seated += 1;
    }
  }
  const insideRatio = inside / total;
  assert.ok(insideRatio > 0.3 && insideRatio < 0.7, `进店比例偏离设计值 ${INSIDE_SHOP_RATIO}: ${insideRatio}`);
  // 对话条件概率常量小于入座，大样本下对话总数应低于入座总数
  assert.ok(talking < seated, '对话样本不应多于入座样本');
  assert.ok(talking / total < TALKING_RATIO + 0.15);
});

test('shopVisitorsAt 只返回目标店铺的店内市民，且保持入参顺序稳定', () => {
  const at = 12 * PRESENCE_BUCKET_MS + 5000;
  for (const baId of BA_IDS) {
    const visitors = shopVisitorsAt(baId, CITIZEN_IDS, BA_IDS, at);
    for (const visitor of visitors) {
      assert.ok(visitor.state === 'seated' || visitor.state === 'talking');
      const presence = citizenPresenceAt(visitor.citizenId, BA_IDS, at);
      assert.equal(presence.baId, baId);
      assert.equal(presence.state, visitor.state);
    }
    // 顺序与 CITIZEN_IDS 输入顺序一致
    const indices = visitors.map((visitor) => CITIZEN_IDS.indexOf(visitor.citizenId));
    assert.deepEqual(indices, [...indices].sort((a, b) => a - b));
  }
});

test('各店铺访客并集恰好等于当前时间桶所有进店市民，且一名市民同一桶最多进入一家店铺', () => {
  const at = 30 * PRESENCE_BUCKET_MS + 2000;
  const union = new Set<string>();
  for (const baId of BA_IDS) {
    for (const visitor of shopVisitorsAt(baId, CITIZEN_IDS, BA_IDS, at)) {
      assert.equal(union.has(visitor.citizenId), false, '同一市民不能同时出现在两家店铺');
      union.add(visitor.citizenId);
    }
  }
  const expected = CITIZEN_IDS.filter((citizenId) => citizenPresenceAt(citizenId, BA_IDS, at).baId !== null);
  assert.deepEqual([...union].sort(), [...expected].sort());
});

test('暂停/不存在的店铺不会分配到访客', () => {
  const at = 40 * PRESENCE_BUCKET_MS + 2000;
  // ba-004 不在营业集合中：其访客列表必须恒为空
  const visitors = shopVisitorsAt('ba-004', CITIZEN_IDS, BA_IDS.slice(0, 3), at);
  assert.equal(visitors.length, 0);
});
