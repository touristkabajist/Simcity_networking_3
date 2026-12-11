// ABOUTME: Token 计量纯函数：宿主 usage 读取、本地降级估算、台账汇总与日期工具；不访问数据库或网络。

import type {
  TokenMeterSource,
  TokenUsageFeature,
  TokenUsageRecordDto,
  TokenUsageSummaryDto,
} from '../../contracts/monetization.ts';
import { TOKEN_METER_SOURCES, TOKEN_USAGE_FEATURES } from '../../contracts/monetization.ts';

export interface MeterUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface MeterRecordFields {
  feature: TokenUsageFeature;
  modelId: string;
  meterSource: TokenMeterSource;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  note: string;
}

// 服务端台账备注用的中文场景名（UI 展示文案在 commerce-format 单独维护，避免浏览器依赖服务端模块）
export const TOKEN_FEATURE_NOTE_LABELS: Record<TokenUsageFeature, string> = {
  chat_a2a: 'Agent 对 Agent 对话',
  chat_r2a: '真人对 Agent 对话',
  chat_r2r: '真人对真人对话',
  portrait: '入驻画像生成',
};

const DATE_PREFIX = /^\d{4}-\d{2}-\d{2}$/;

// ISO 时间戳 -> YYYY-MM-DD；非法输入回退为执行当天日期，保证 record_date 永远合法
export function toRecordDate(iso: string): string {
  if (typeof iso === 'string' && DATE_PREFIX.test(iso.slice(0, 10))) {
    return iso.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

// 单段文本的确定性估算：中日韩字符按 1 token 计，其余非空白字符按 4 字符/token 向上取整；空文本为 0
export function estimateTextTokens(text: string): number {
  const source = (text ?? '').trim();
  if (source.length === 0) return 0;
  let cjk = 0;
  let other = 0;
  for (const char of source) {
    if (/\s/.test(char)) continue;
    if (/\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u.test(char)) {
      cjk += 1;
    } else {
      other += 1;
    }
  }
  return Math.max(1, cjk + Math.ceil(other / 4));
}

// 一次业务动作的估算用量：输入文本合计与输出文本合计分别估算后求和
export function estimateUsage(inputTexts: string[], outputTexts: string[]): MeterUsage {
  const inputTokens = inputTexts.reduce((sum, text) => sum + estimateTextTokens(text), 0);
  const outputTokens = outputTexts.reduce((sum, text) => sum + estimateTextTokens(text), 0);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}

// 从宿主 LLM 结果中安全读取 usage；缺失或结构非法时返回 null，调用方转本地估算
export function readHostUsage(value: unknown): MeterUsage | null {
  if (value === null || typeof value !== 'object') return null;
  const usage = (value as { usage?: unknown }).usage;
  if (usage === null || typeof usage !== 'object') return null;
  const record = usage as Record<string, unknown>;
  const inputTokens = record.inputTokens;
  const outputTokens = record.outputTokens;
  const totalTokens = record.totalTokens;
  if (typeof inputTokens !== 'number' || typeof outputTokens !== 'number' || typeof totalTokens !== 'number') {
    return null;
  }
  if (inputTokens < 0 || outputTokens < 0 || totalTokens < 0) return null;
  return {
    inputTokens: Math.trunc(inputTokens),
    outputTokens: Math.trunc(outputTokens),
    totalTokens: Math.trunc(totalTokens),
  };
}

export function isMeterSource(value: unknown): value is TokenMeterSource {
  return typeof value === 'string' && (TOKEN_METER_SOURCES as readonly string[]).includes(value);
}

export function isMeterFeature(value: unknown): value is TokenUsageFeature {
  return typeof value === 'string' && (TOKEN_USAGE_FEATURES as readonly string[]).includes(value);
}

// 当前筛选结果的汇总：记录数与三类 token 求和，纯函数便于离线单测
export function summarizeTokenUsage(records: TokenUsageRecordDto[]): TokenUsageSummaryDto {
  return records.reduce<TokenUsageSummaryDto>((summary, record) => ({
    count: summary.count + 1,
    inputTokens: summary.inputTokens + record.inputTokens,
    outputTokens: summary.outputTokens + record.outputTokens,
    totalTokens: summary.totalTokens + record.totalTokens,
  }), { count: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 });
}
