// ABOUTME: 实时城市模拟与聊天通道守卫测试：确定性、边界、在线轮换、地图契约与 r2r 本地模拟回复；不访问数据库或宿主。
// 去场所化后市民在全城自由游走，地图只保留唯一商业街区矩形，不再有任何场所街区归属。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COMMERCIAL_DISTRICT,
  ONLINE_BUCKET_MS,
  buildCityMap,
  citizenPositionAt,
  ownerOnlineAt,
  selfPositionAt,
  selfWaypoints,
  waypointsFor,
} from '../src/contracts/city-sim.ts';
import { realPersonReply, type ChatContext } from '../src/server/services/chat-engine.ts';
import {
  isChannelStart,
  isCityMapDto,
  type CitizenSummaryDto,
  type MapSelfSummary,
} from '../src/contracts/simcity.ts';

const CITIZENS: CitizenSummaryDto[] = [
  { id: 'c1', name: '林晚晴', avatarColor: '#6fbf5a', status: 'auto', occupation: '书店店员', intro: '爱阅读' },
  { id: 'c2', name: '陈默', avatarColor: '#5b8dd9', status: 'auto', occupation: '后端工程师', intro: '爱编程' },
  { id: 'c3', name: '苏念', avatarColor: '#e58ac2', status: 'auto', occupation: '烘焙师', intro: '爱烘焙' },
  { id: 'c4', name: '周野', avatarColor: '#c98a4b', status: 'auto', occupation: '户外摄影师', intro: '爱户外' },
  { id: 'c5', name: '顾星河', avatarColor: '#9b7ede', status: 'auto', occupation: '音乐学院研究生', intro: '爱音乐' },
  { id: 'c6', name: '沈知夏', avatarColor: '#d96a6a', status: 'auto', occupation: '内科医生', intro: '爱运动' },
];

const ALL_IDS = CITIZENS.map((item) => item.id);
const SELF: MapSelfSummary = { id: 'me', name: '麦小块', status: 'online' };
const NOW = 1_796_872_786_127;

test('同一时间输入产生完全相同的位置与在线状态（模拟可复现）', () => {
  for (const citizen of CITIZENS) {
    assert.deepEqual(citizenPositionAt(citizen.id, NOW), citizenPositionAt(citizen.id, NOW));
    assert.equal(ownerOnlineAt(citizen.id, ALL_IDS, NOW), ownerOnlineAt(citizen.id, ALL_IDS, NOW));
  }
});

test('实时位置始终落在地图百分比边界内，且会随时间移动而非冻结', () => {
  const seen = new Set<string>();
  for (let offset = 0; offset <= 60_000; offset += 1000) {
    for (const citizen of CITIZENS) {
      const point = citizenPositionAt(citizen.id, NOW + offset);
      assert.ok(point.x >= 0 && point.x <= 100, `${citizen.id} x 越界: ${point.x}`);
      assert.ok(point.y >= 0 && point.y <= 100, `${citizen.id} y 越界: ${point.y}`);
      seen.add(`${point.x},${point.y}`);
    }
  }
  assert.ok(seen.size > CITIZENS.length, '60 秒内位置应发生变化');
});

test('每位市民的航点都位于地图边界内，且不再归属任何场所街区', () => {
  for (const citizen of CITIZENS) {
    for (const point of waypointsFor(citizen.id)) {
      assert.ok(point.x >= 0 && point.x <= 100, `${citizen.id} 航点 x 超出地图`);
      assert.ok(point.y >= 0 && point.y <= 100, `${citizen.id} 航点 y 超出地图`);
    }
  }
});

test('每个在线时间桶恰好保持 4/6 位市民本人在线，同桶内状态稳定', () => {
  for (let bucket = 0; bucket < 8; bucket += 1) {
    const at = bucket * ONLINE_BUCKET_MS + 1000;
    const online = ALL_IDS.filter((id) => ownerOnlineAt(id, ALL_IDS, at));
    assert.equal(online.length, 4, `桶 ${bucket} 在线人数应为 4`);
    const again = ALL_IDS.filter((id) => ownerOnlineAt(id, ALL_IDS, at + 30_000));
    assert.deepEqual(again, online, '同一时间桶内在线集合必须稳定');
  }
});

test('在线名单跨时间桶轮换，市民状态会发生变化', () => {
  const first = ALL_IDS.filter((id) => ownerOnlineAt(id, ALL_IDS, 1000));
  let changed = false;
  for (let bucket = 1; bucket <= 12 && !changed; bucket += 1) {
    const current = ALL_IDS.filter((id) => ownerOnlineAt(id, ALL_IDS, bucket * ONLINE_BUCKET_MS + 1000));
    if (current.join('|') !== first.join('|')) changed = true;
  }
  assert.ok(changed, '连续 12 个时间桶内在线名单应发生轮换');
});

test('buildCityMap 输出唯一商业街区、六位市民与玩家本人标记，并通过 isCityMapDto 契约守卫', () => {
  const map = buildCityMap(CITIZENS, SELF, NOW);
  assert.equal(isCityMapDto(map), true);
  assert.equal(map.commercialDistrict.name, COMMERCIAL_DISTRICT.name);
  assert.deepEqual(map.commercialDistrict, { ...COMMERCIAL_DISTRICT });
  assert.equal(map.citizens.length, CITIZENS.length);
  assert.ok(map.tickMs > 0);
  assert.equal(typeof map.serverTime, 'string');
  const online = map.citizens.filter((item) => item.ownerOnline);
  assert.equal(online.length, 4);
  assert.ok(map.citizens.every((item) => typeof item.x === 'number' && typeof item.y === 'number'));
  // 玩家本人标记：身份字段透传，位置为 0-100 百分比坐标
  assert.ok(map.self);
  assert.equal(map.self.id, SELF.id);
  assert.equal(map.self.name, SELF.name);
  assert.equal(map.self.status, SELF.status);
  assert.ok(map.self.x >= 0 && map.self.x <= 100 && map.self.y >= 0 && map.self.y <= 100);
});

test('玩家本人位置确定性复现、始终落在地图边界内且随时间移动而非冻结', () => {
  assert.deepEqual(selfPositionAt(NOW), selfPositionAt(NOW));
  const seen = new Set<string>();
  for (let offset = 0; offset <= 60_000; offset += 1000) {
    const point = selfPositionAt(NOW + offset);
    assert.ok(point.x >= 0 && point.x <= 100, `本人 x 越界: ${point.x}`);
    assert.ok(point.y >= 0 && point.y <= 100, `本人 y 越界: ${point.y}`);
    seen.add(`${point.x},${point.y}`);
  }
  assert.ok(seen.size > 1, '60 秒内本人位置应发生变化');
  for (const point of selfWaypoints()) {
    assert.ok(point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100, '本人航点超出地图边界');
  }
});

test('未入驻（self 为 null）时快照省略玩家标记，但仍通过契约守卫', () => {
  const map = buildCityMap(CITIZENS, null, NOW);
  assert.equal(map.self, null);
  assert.equal(isCityMapDto(map), true);
});

test('地图契约守卫拒绝结构缺失或类型错误的响应', () => {
  const map = buildCityMap(CITIZENS, SELF, NOW);
  assert.equal(isCityMapDto(null), false);
  assert.equal(isCityMapDto({ ...map, citizens: [{ id: 123 }] }), false);
  assert.equal(isCityMapDto({ ...map, commercialDistrict: { name: '', x: 0, y: 0, width: 10, height: 10 } }), false);
  assert.equal(isCityMapDto({ ...map, commercialDistrict: undefined }), false);
  assert.equal(isCityMapDto({ ...map, tickMs: '2500' }), false);
  assert.equal(isCityMapDto({ ...map, serverTime: null }), false);
  // self 为必填字段：缺失、原始类型错误或字段类型错误均拒绝，null 与合法对象在上面的用例中放行
  assert.equal(isCityMapDto({ ...map, self: undefined }), false);
  assert.equal(isCityMapDto({ ...map, self: 'me' }), false);
  assert.equal(isCityMapDto({ ...map, self: { id: 'me', name: '麦小块', status: 'online', x: '1', y: 2 } }), false);
  assert.equal(isCityMapDto({ ...map, self: { id: 'me', name: '麦小块', status: 'ghost', x: 1, y: 2 } }), false);
});

test('通道模式守卫只接受 a2a/r2a/r2r 三种合法值', () => {
  assert.equal(isChannelStart({ channelMode: 'a2a' }), true);
  assert.equal(isChannelStart({ channelMode: 'r2a' }), true);
  assert.equal(isChannelStart({ channelMode: 'r2r' }), true);
  assert.equal(isChannelStart({ channelMode: 'human' }), false);
  assert.equal(isChannelStart({ mode: 'a2a' }), false);
  assert.equal(isChannelStart(null), false);
});

test('r2r 真人回复固定走本地模拟引擎且始终有可读内容', () => {
  const ctx: ChatContext = {
    round: 1,
    twin: { name: '麦小块', occupation: '游戏策划', hobbies: '游泳', diet: '无辣不欢', valuesText: '真诚', intro: '' },
    citizen: { name: '陈默', occupation: '后端工程师', hobbies: '编程', diet: '无辣不欢', valuesText: '逻辑', intro: '' },
    history: [],
  };
  const reply = realPersonReply(ctx);
  assert.equal(reply.engine, 'local');
  assert.ok(reply.text.trim().length > 0);
  const second = realPersonReply({ ...ctx, round: 2, history: [{ id: 'm1', conversationId: 'cv1', senderKind: 'user', senderId: 'me', speakerName: '麦小块', content: '你好', round: 1, createdAt: NOW.toString() }] });
  assert.ok(second.text.trim().length > 0);
});
