// ABOUTME: Token 消耗台账的数据访问；snake_case 行结构在此映射为 camelCase DTO，仅本层访问 SQLite。

import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { PROFILE_ID } from '../../contracts/simcity.ts';
import type {
  TokenMeterSource,
  TokenUsageFeature,
  TokenUsageFilterDto,
  TokenUsageOptionsDto,
  TokenUsageRecordDto,
} from '../../contracts/monetization.ts';
import { toRecordDate, type MeterRecordFields } from '../services/token-meter.ts';

interface TokenUsageRow {
  id: string;
  profile_id: string;
  record_date: string;
  created_at: string;
  feature: string;
  model_id: string;
  meter_source: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  note: string;
}

function toDto(row: TokenUsageRow): TokenUsageRecordDto {
  return {
    id: row.id,
    recordDate: row.record_date,
    createdAt: row.created_at,
    feature: row.feature as TokenUsageFeature,
    modelId: row.model_id,
    meterSource: row.meter_source as TokenMeterSource,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    totalTokens: row.total_tokens,
    note: row.note,
  };
}

export function insertTokenUsage(db: DatabaseSync, fields: MeterRecordFields, now: string): string {
  const id = `tur-${randomUUID()}`;
  db.prepare(
    `INSERT INTO token_usage_records
      (id, profile_id, record_date, created_at, feature, model_id, meter_source, input_tokens, output_tokens, total_tokens, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    PROFILE_ID,
    toRecordDate(now),
    now,
    fields.feature,
    fields.modelId,
    fields.meterSource,
    fields.inputTokens,
    fields.outputTokens,
    fields.totalTokens,
    fields.note,
  );
  return id;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

// 年月日过滤下推到 SQL：年用前缀匹配、年月用 7 位前缀、完整日期等值匹配，全部参数化
function whereClause(filter: TokenUsageFilterDto): { clause: string; params: string[] } {
  const conditions = ['profile_id = ?'];
  const params: string[] = [PROFILE_ID];
  if (filter.year !== null && filter.month === null) {
    conditions.push('substr(record_date, 1, 4) = ?');
    params.push(String(filter.year));
  } else if (filter.year !== null && filter.month !== null && filter.day === null) {
    conditions.push('substr(record_date, 1, 7) = ?');
    params.push(`${filter.year}-${pad2(filter.month)}`);
  } else if (filter.year !== null && filter.month !== null && filter.day !== null) {
    conditions.push('record_date = ?');
    params.push(`${filter.year}-${pad2(filter.month)}-${pad2(filter.day)}`);
  }
  return { clause: conditions.join(' AND '), params };
}

export function listTokenUsage(db: DatabaseSync, filter: TokenUsageFilterDto): TokenUsageRecordDto[] {
  const { clause, params } = whereClause(filter);
  const rows = db
    .prepare(`SELECT * FROM token_usage_records WHERE ${clause} ORDER BY created_at DESC, id DESC`)
    .all(...params) as unknown as TokenUsageRow[];
  return rows.map(toDto);
}

// 批量删除：单条删除即 ids 长度为 1 的特例；返回实际删除行数供路由核对
export function deleteTokenUsage(db: DatabaseSync, ids: string[]): number {
  const placeholders = ids.map(() => '?').join(', ');
  const result = db
    .prepare(`DELETE FROM token_usage_records WHERE profile_id = ? AND id IN (${placeholders})`)
    .run(PROFILE_ID, ...ids) as { changes?: number };
  return Number(result.changes ?? 0);
}

// 筛选项来自台账真实数据：年份升序，年份 -> 出现过的月份升序
export function tokenUsageFilterOptions(db: DatabaseSync): TokenUsageOptionsDto {
  const rows = db
    .prepare('SELECT DISTINCT record_date FROM token_usage_records WHERE profile_id = ? ORDER BY record_date')
    .all(PROFILE_ID) as Array<{ record_date: string }>;
  const yearsSet = new Set<number>();
  const monthsMap = new Map<string, Set<number>>();
  for (const row of rows) {
    const year = Number(row.record_date.slice(0, 4));
    const month = Number(row.record_date.slice(5, 7));
    if (!Number.isFinite(year) || !Number.isFinite(month)) continue;
    yearsSet.add(year);
    const key = String(year);
    const months = monthsMap.get(key) ?? new Set<number>();
    months.add(month);
    monthsMap.set(key, months);
  }
  const years = [...yearsSet].sort((a, b) => a - b);
  const monthsByYear: Record<string, number[]> = {};
  for (const key of [...monthsMap.keys()].sort()) {
    monthsByYear[key] = [...(monthsMap.get(key) ?? [])].sort((a, b) => a - b);
  }
  return { years, monthsByYear };
}
