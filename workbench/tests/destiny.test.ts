// ABOUTME: 隐式命理引擎纯函数测试：四柱锚点与节气边界、真太阳时、简化紫微、命理画像 self 优先合并。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  baziFourScore,
  destinyFacets,
  fourPillars,
  parseBirthTime,
  ziweiPalace,
  ziweiScore,
} from '../src/server/services/destiny.ts';

test('出生时刻解析只接受合法 HH:MM', () => {
  assert.deepEqual(parseBirthTime('23:10'), { hour: 23, minute: 10 });
  assert.equal(parseBirthTime('24:00'), null);
  assert.equal(parseBirthTime('12:60'), null);
  assert.equal(parseBirthTime(''), null);
  assert.equal(parseBirthTime('bad'), null);
});

test('日柱以 1949-10-01 甲子为锚点按日递进', () => {
  const anchor = fourPillars({ birthDate: '1949-10-01', birthTime: '', birthPlace: '' });
  assert.ok(anchor);
  assert.equal(anchor?.day.stem, '甲');
  assert.equal(anchor?.day.branch, '子');
  const next = fourPillars({ birthDate: '1949-10-02', birthTime: '', birthPlace: '' });
  assert.equal(next?.day.stem, '乙');
  assert.equal(next?.day.branch, '丑');
});

test('年柱以立春换年，月柱按近似节气与五虎遁推算', () => {
  const before = fourPillars({ birthDate: '1998-02-03', birthTime: '', birthPlace: '' });
  assert.equal(before?.year.stem, '丁');
  assert.equal(before?.year.branch, '丑');
  const after = fourPillars({ birthDate: '1998-02-04', birthTime: '', birthPlace: '' });
  assert.equal(after?.year.stem, '戊');
  assert.equal(after?.year.branch, '寅');
  // 1998-06-12 过芒种入午月，戊年甲寅起正月 → 戊午月
  const summer = fourPillars({ birthDate: '1998-06-12', birthTime: '', birthPlace: '' });
  assert.equal(summer?.month.branch, '午');
  assert.equal(summer?.month.stem, '戊');
});

test('真太阳时按城市经度校正时辰，未知城市不校正', () => {
  const chengdu = fourPillars({ birthDate: '1996-01-25', birthTime: '23:10', birthPlace: '成都' });
  assert.equal(chengdu?.solarOffsetMinutes, -64);
  assert.equal(chengdu?.hour?.branch, '亥');
  const unknown = fourPillars({ birthDate: '1996-01-25', birthTime: '23:10', birthPlace: '' });
  assert.equal(unknown?.solarOffsetMinutes, 0);
  assert.equal(unknown?.hour?.branch, '子');
  const noTime = fourPillars({ birthDate: '1996-01-25', birthTime: '', birthPlace: '北京' });
  assert.equal(noTime?.hour, null);
  assert.equal(noTime?.solarMinute, null);
});

test('非法生日四柱返回 null，合法结果结构完整', () => {
  assert.equal(fourPillars({ birthDate: 'not-a-date', birthTime: '08:00', birthPlace: '北京' }), null);
  const pillars = fourPillars({ birthDate: '1996-01-25', birthTime: '12:05', birthPlace: '北京' });
  assert.ok(pillars?.hour);
  for (const pillar of [pillars?.year, pillars?.month, pillars?.day, pillars?.hour]) {
    assert.ok(pillar && pillar.stem && pillar.branch && pillar.element);
  }
});

test('四柱合婚分数在 0-100，六合配对高于六冲配对', () => {
  const rat = fourPillars({ birthDate: '1996-06-01', birthTime: '08:00', birthPlace: '北京' });
  const ox = fourPillars({ birthDate: '1997-06-01', birthTime: '09:00', birthPlace: '上海' });
  const horse = fourPillars({ birthDate: '2002-06-01', birthTime: '10:00', birthPlace: '广州' });
  const harmony = baziFourScore(rat, ox);
  const clash = baziFourScore(rat, horse);
  assert.ok(harmony && clash);
  assert.ok(harmony.score >= 0 && harmony.score <= 100);
  assert.ok(harmony.score > clash.score);
  assert.equal(baziFourScore(null, ox), null);
});

test('简化紫微需要出生时刻且确定性复现', () => {
  assert.equal(ziweiPalace({ birthDate: '1996-01-25', birthTime: '', birthPlace: '北京' }), null);
  const input = { birthDate: '1996-01-25', birthTime: '12:05', birthPlace: '北京' };
  const first = ziweiPalace(input);
  const second = ziweiPalace(input);
  assert.ok(first);
  assert.deepEqual(first, second);
  assert.ok(['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'].includes(first?.palaceBranch ?? ''));
  if (first?.star) {
    assert.ok(['紫微', '天机', '太阳', '武曲', '天同', '廉贞', '天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'].includes(first.star));
  }
});

test('紫微契合：同构输入高分，缺时刻返回 null', () => {
  const a = ziweiPalace({ birthDate: '1996-01-25', birthTime: '12:05', birthPlace: '北京' });
  const b = ziweiPalace({ birthDate: '1996-01-25', birthTime: '12:05', birthPlace: '北京' });
  const same = ziweiScore(a, b);
  assert.ok(same && same.score === 88);
  assert.equal(ziweiScore(a, null), null);
  const c = ziweiPalace({ birthDate: '1998-06-12', birthTime: '07:30', birthPlace: '杭州' });
  const cross = ziweiScore(a, c);
  assert.ok(cross && cross.score >= 0 && cross.score <= 100);
});

test('命理画像三 facet 完整且自我介绍优先于命理推演', () => {
  const pillars = fourPillars({ birthDate: '1996-01-25', birthTime: '12:05', birthPlace: '北京' });
  const palace = ziweiPalace({ birthDate: '1996-01-25', birthTime: '12:05', birthPlace: '北京' });
  const facets = destinyFacets(pillars, palace, {
    familyBlob: '我的家庭氛围很开明，父母尊重我的选择。',
    innerBlob: '',
    hobbyBlob: '跑步、游泳、读科普读物',
  });
  assert.equal(facets.length, 3);
  const family = facets.find((item) => item.key === 'family');
  const hobby = facets.find((item) => item.key === 'hobby');
  const inner = facets.find((item) => item.key === 'innerChild');
  assert.equal(family?.source, 'self');
  assert.ok(family?.selfText?.includes('家庭'));
  assert.equal(hobby?.source, 'self');
  assert.equal(hobby?.selfText, '跑步、游泳、读科普读物');
  assert.equal(inner?.source, 'destiny');
  assert.equal(inner?.selfText, null);
  assert.ok(inner?.destinyText.length > 0);
});

test('四柱缺失时命理画像回退到中性推演而非抛错', () => {
  const facets = destinyFacets(null, null, { familyBlob: '', innerBlob: '', hobbyBlob: '' });
  assert.equal(facets.length, 3);
  assert.ok(facets.every((facet) => facet.source === 'destiny' && facet.destinyText.length > 0));
});
