// ABOUTME: 路由共享助手：业务错误信封、模型快照与对话人格构造。

import type { DatabaseSync } from 'node:sqlite';
import type { HostClient } from '../../sdk/host.mjs';
import type { ApiErrorEnvelope, CitizenDetailDto, ModelsDto, ProfileDto } from '../contracts/simcity.ts';
import { DEFAULT_MODEL_ID } from '../contracts/simcity.ts';
import { fetchTextModels, resolveChatModel } from './services/llm.ts';
import type { ChatPersona } from './services/chat-engine.ts';

export function fail(code: string, message: string): ApiErrorEnvelope {
  return { error: { code, message } };
}

export function nowIso(): string {
  return new Date().toISOString();
}

export async function buildModelsDto(host: HostClient, preferred: string): Promise<ModelsDto> {
  const snapshot = await fetchTextModels(host);
  // 与对话引擎共用同一解析逻辑：用户偏好 → doubao-seed-evolving → 宿主默认文本模型
  const resolved = await resolveChatModel(host, preferred);
  return {
    available: snapshot.available,
    defaultModel: resolved.model || DEFAULT_MODEL_ID,
    preferredModel: preferred,
    models: snapshot.entries.map((entry) => ({ id: entry.id, source: entry.source })),
  };
}

export function twinPersona(profile: ProfileDto): ChatPersona {
  return {
    name: profile.name || '我的孪生体',
    occupation: profile.occupation,
    hobbies: profile.hobbies,
    diet: profile.diet,
    valuesText: profile.valuesText,
    intro: profile.portrait,
  };
}

export function citizenPersona(citizen: CitizenDetailDto): ChatPersona {
  return {
    name: citizen.name,
    occupation: citizen.occupation,
    hobbies: citizen.hobbies,
    diet: citizen.diet,
    valuesText: citizen.valuesText,
    intro: citizen.intro,
  };
}
