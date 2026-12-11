// ABOUTME: 宿主 LLM 模型解析与安全调用；目录查询失败或调用报错时由业务侧降级到本地引擎。

import type { HostClient, ModelCatalogEntry } from '../../../sdk/host.mjs';
import { errorFields } from '../../../sdk/errors.mjs';
import { DEFAULT_MODEL_ID } from '../../contracts/simcity.ts';

interface CatalogCache {
  at: number;
  entries: ModelCatalogEntry[];
  defaultModel: string;
}

const CATALOG_TTL_MS = 5 * 60 * 1000;
let catalogCache: CatalogCache | null = null;

export interface ResolvedModel {
  model: string;
  available: boolean;
}

// 优先用户选择，其次需求指定的 doubao-seed-evolving，再次宿主默认文本模型
export async function resolveChatModel(host: HostClient, preferred: string): Promise<ResolvedModel> {
  const now = Date.now();
  if (!catalogCache || now - catalogCache.at > CATALOG_TTL_MS) {
    try {
      const catalog = await host.llm.listModels({ kind: 'text' });
      catalogCache = {
        at: now,
        entries: catalog.models,
        defaultModel: catalog.defaults.text ?? DEFAULT_MODEL_ID,
      };
    } catch {
      catalogCache = null;
    }
  }
  if (!catalogCache) {
    return { model: preferred || DEFAULT_MODEL_ID, available: false };
  }
  const ids = new Set(catalogCache.entries.map((entry) => entry.id));
  const pick = (id: string): string | null => (id && ids.has(id) ? id : null);
  const model = pick(preferred) ?? pick(DEFAULT_MODEL_ID) ?? catalogCache.defaultModel ?? DEFAULT_MODEL_ID;
  return { model, available: true };
}

export interface TextModelsSnapshot {
  available: boolean;
  entries: ModelCatalogEntry[];
  defaultModel: string;
}

// 模型选择器使用：目录不可用时 available=false，业务仍保留默认模型 ID
export async function fetchTextModels(host: HostClient): Promise<TextModelsSnapshot> {
  const now = Date.now();
  if (!catalogCache || now - catalogCache.at > CATALOG_TTL_MS) {
    try {
      const catalog = await host.llm.listModels({ kind: 'text' });
      catalogCache = {
        at: now,
        entries: catalog.models,
        defaultModel: catalog.defaults.text ?? DEFAULT_MODEL_ID,
      };
    } catch {
      catalogCache = null;
    }
  }
  if (!catalogCache) {
    return { available: false, entries: [], defaultModel: DEFAULT_MODEL_ID };
  }
  return { available: true, entries: catalogCache.entries, defaultModel: catalogCache.defaultModel };
}

export type SafeLlmResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: string; message: string };

export async function safeLlmCall<T>(operation: () => Promise<T>): Promise<SafeLlmResult<T>> {
  try {
    return { ok: true, value: await operation() };
  } catch (error) {
    const fields = errorFields(error);
    return { ok: false, code: fields.code ?? 'LLM_CALL_FAILED', message: fields.message };
  }
}
