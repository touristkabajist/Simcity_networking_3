// ABOUTME: Token 计量契约守卫与纯函数测试：年月日过滤、删除请求校验、本地估算、宿主 usage 读取与汇总；不访问数据库。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TOKEN_DELETE_LIMIT,
  isTokenUsageDeleteRequest,
  isTokenUsageRecordDto,
  normalizeTokenFilter,
  type TokenUsageRecordDto,
} from '../src/contracts/monetization.ts';
import {
  estimateTextTokens,
  estimateUsage,
  readHostUsage,
  summarizeTokenUsage,
  toRecordDate,
} from '../src/server/services/token-meter.ts';

test('年月日过滤：空条件返回全 null 筛选，完整日期逐层保留', () => {
  assert.deepEqual(normalizeTokenFilter({}), { year: null, month: null, day: null });
  assert.deepEqual(normalizeTokenFilter({ year: '2026', month: '', day: '' }), { year: 2026, month: null, day: null });
  assert.deepEqual(normalizeTokenFilter({ year: 2026, month: 12 }), { year: 2026, month: 12, day: null });
  assert.deepEqual(normalizeTokenFilter({ year: '2026', month: '12', day: '9' }), { year: 2026, month: 12, day: 9 });
});

test('年月日过滤：层级缺失或越界一律拒绝', () => {
  assert.equal(normalizeTokenFilter(null), null);
  assert.equal(normalizeTokenFilter('2026-12'), null);
  assert.equal(normalizeTokenFilter({ month: 12 }), null);
  assert.equal(normalizeTokenFilter({ year: 2026, day: 9 }), null);
  assert.equal(normalizeTokenFilter({ year: 2026, month: 13 }), null);
  assert.equal(normalizeTokenFilter({ year: 2026, month: 0 }), null);
  assert.equal(normalizeTokenFilter({ year: 2026, month: 12, day: 32 }), null);
  assert.equal(normalizeTokenFilter({ year: 1999, month: 12, day: 9 }), null);
  assert.equal(normalizeTokenFilter({ year: '2026x', month: '12' }), null);
});

test('删除请求守卫：单条与批量合法，空数组或超上限拒绝', () => {
  assert.equal(isTokenUsageDeleteRequest({ ids: ['tur-1'] }), true);
  assert.equal(isTokenUsageDeleteRequest({ ids: ['tur-1', 'tur-2'] }), true);
  assert.equal(isTokenUsageDeleteRequest({ ids: [] }), false);
  assert.equal(isTokenUsageDeleteRequest({ ids: 'tur-1' }), false);
  assert.equal(isTokenUsageDeleteRequest({ ids: [123] }), false);
  assert.equal(isTokenUsageDeleteRequest({ ids: [''] }), false);
  assert.equal(isTokenUsageDeleteRequest({}), false);
  const limitBatch = Array.from({ length: TOKEN_DELETE_LIMIT + 1 }, (_, index) => `tur-${index}`);
  assert.equal(isTokenUsageDeleteRequest({ ids: limitBatch }), false);
  const maxBatch = Array.from({ length: TOKEN_DELETE_LIMIT }, (_, index) => `tur-${index}`);
  assert.equal(isTokenUsageDeleteRequest({ ids: maxBatch }), true);
});

test('本地估算：中日韩字符按字计、ASCII 按 4 字符分组、空文本为 0', () => {
  assert.equal(estimateTextTokens(''), 0);
  assert.equal(estimateTextTokens('   \n\t '), 0);
  assert.equal(estimateTextTokens('你好世界'), 4);
  assert.equal(estimateTextTokens('abcdefgh'), 2);
  assert.equal(estimateTextTokens('你好 abcd'), 3);
  // 非空文本至少计 1 token
  assert.equal(estimateTextTokens('a'), 1);
});

test('一次业务动作的估算用量按输入/输出分别求和', () => {
  const usage = estimateUsage(['你好世界', 'abcd'], ['回复内容']);
  assert.equal(usage.inputTokens, 4 + 1);
  assert.equal(usage.outputTokens, 4);
  assert.equal(usage.totalTokens, usage.inputTokens + usage.outputTokens);
  assert.deepEqual(estimateUsage([], []), { inputTokens: 0, outputTokens: 0, totalTokens: 0 });
});

test('宿主 usage 读取：结构合法时透传整数，缺失或非法返回 null', () => {
  assert.deepEqual(
    readHostUsage({ usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 } }),
    { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
  );
  assert.equal(readHostUsage({}), null);
  assert.equal(readHostUsage({ usage: null }), null);
  assert.equal(readHostUsage({ usage: { inputTokens: '12', outputTokens: 8, totalTokens: 20 } }), null);
  assert.equal(readHostUsage({ usage: { inputTokens: -1, outputTokens: 8, totalTokens: 7 } }), null);
  assert.equal(readHostUsage(null), null);
});

test('台账汇总：记录数与三类 token 分别累加', () => {
  const records: TokenUsageRecordDto[] = [
    { id: 'tur-1', recordDate: '2026-12-01', createdAt: '2026-12-01T08:00:00.000Z', feature: 'chat_a2a', modelId: 'm', meterSource: 'host', inputTokens: 10, outputTokens: 5, totalTokens: 15, note: '' },
    { id: 'tur-2', recordDate: '2026-12-02', createdAt: '2026-12-02T08:00:00.000Z', feature: 'portrait', modelId: 'm', meterSource: 'estimated', inputTokens: 20, outputTokens: 10, totalTokens: 30, note: '' },
  ];
  assert.deepEqual(summarizeTokenUsage(records), { count: 2, inputTokens: 30, outputTokens: 15, totalTokens: 45 });
  assert.deepEqual(summarizeTokenUsage([]), { count: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 });
});

test('记录日期提取：合法 ISO 取前 10 位，非法输入回退当天日期', () => {
  assert.equal(toRecordDate('2026-12-09T11:48:00.000Z'), '2026-12-09');
  const fallback = toRecordDate('not-a-date');
  assert.match(fallback, /^\d{4}-\d{2}-\d{2}$/);
});

test('Token 记录 DTO 守卫校验场景枚举、来源枚举与数值字段', () => {
  const valid = {
    id: 'tur-1', recordDate: '2026-12-01', createdAt: '2026-12-01T08:00:00.000Z',
    feature: 'chat_r2r', modelId: '', meterSource: 'estimated',
    inputTokens: 1, outputTokens: 2, totalTokens: 3, note: 'x',
  };
  assert.equal(isTokenUsageRecordDto(valid), true);
  assert.equal(isTokenUsageRecordDto({ ...valid, feature: 'unknown' }), false);
  assert.equal(isTokenUsageRecordDto({ ...valid, meterSource: 'host' }), true);
  assert.equal(isTokenUsageRecordDto({ ...valid, totalTokens: '3' }), false);
  assert.equal(isTokenUsageRecordDto(null), false);
});
