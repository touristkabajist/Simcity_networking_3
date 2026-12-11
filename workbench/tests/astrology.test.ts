// ABOUTME: 星座与八字基础算法的确定性测试。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  astrologyScore,
  baziScore,
  chineseZodiac,
  westernZodiac,
} from '../src/server/services/astrology.ts';

test('西方星座按日期边界判定并归属四象', () => {
  assert.deepEqual(westernZodiac('1998-06-12'), { sign: '双子座', element: '风' });
  assert.deepEqual(westernZodiac('2000-03-21'), { sign: '白羊座', element: '火' });
  assert.deepEqual(westernZodiac('1996-01-25'), { sign: '水瓶座', element: '风' });
  assert.deepEqual(westernZodiac('1995-11-03'), { sign: '天蝎座', element: '水' });
  assert.deepEqual(westernZodiac('1996-01-05'), { sign: '摩羯座', element: '土' });
  assert.equal(westernZodiac('not-a-date'), null);
});

test('生肖与年柱天干五行按年份推算', () => {
  assert.equal(chineseZodiac('1998-06-12')?.animal, '虎');
  assert.equal(chineseZodiac('1996-01-25')?.animal, '鼠');
  assert.equal(chineseZodiac('2000-03-21')?.animal, '龙');
  assert.equal(chineseZodiac('1899-01-01'), null);
});

test('契合度分数落在 0-100，生日缺失返回 null', () => {
  const bazi = baziScore('1996-01-25', '1995-11-03');
  assert.ok(bazi !== null && bazi >= 0 && bazi <= 100);
  const astro = astrologyScore('1998-06-12', '1996-01-25');
  assert.ok(astro !== null && astro >= 0 && astro <= 100);
  assert.equal(baziScore('bad', '1995-11-03'), null);
  assert.equal(astrologyScore('1998-06-12', ''), null);
});

test('六合生肖配对得分高于基准，六冲低于基准', () => {
  const harmony = baziScore('1996-01-25', '1997-09-15'); // 鼠与牛六合
  const clash = baziScore('1996-01-25', '2002-07-07'); // 鼠与马六冲
  assert.ok(harmony !== null && clash !== null);
  assert.ok(harmony > clash);
});
