// ABOUTME: 用户画像生成：优先宿主 LLM 摘要，失败时使用确定性本地模板，流程永不阻塞。

import type { HostClient } from '../../../sdk/host.mjs';
import type { ChatEngine, OnboardingWhoDto } from '../../contracts/simcity.ts';
import { safeLlmCall } from './llm.ts';
import { readHostUsage, type MeterUsage } from './token-meter.ts';

export interface PortraitInput {
  who: OnboardingWhoDto;
  ideal: string;
}

export interface PortraitResult {
  text: string;
  engine: ChatEngine;
  usage?: MeterUsage;
}

function compact(value: string | undefined): string {
  return (value ?? '').trim();
}

function localPortrait(input: PortraitInput): string {
  const who = input.who;
  const parts: string[] = [];
  const name = compact(who.name) || '这位居民';
  const identity = [compact(who.occupation), compact(who.bioSex) ? `生理性别${who.bioSex}` : '']
    .filter(Boolean)
    .join('，');
  parts.push(`${name}${identity ? `是一名${identity}` : '来到 Simcity 的新居民'}。`);
  const life = [compact(who.hobbies) ? `爱好${who.hobbies}` : '', compact(who.diet) ? `饮食习惯：${who.diet}` : '']
    .filter(Boolean)
    .join('；');
  if (life) parts.push(`${life}。`);
  const views = [compact(who.values) ? `价值观：${who.values}` : '', compact(who.worldview) ? `世界观：${who.worldview}` : '', compact(who.lifeView) ? `人生观：${who.lifeView}` : '']
    .filter(Boolean)
    .join('；');
  if (views) parts.push(`${views}。`);
  if (compact(input.ideal)) parts.push(`期待的另一半：${input.ideal.trim()}。`);
  return parts.join('');
}

export async function generatePortrait(host: HostClient, model: string, input: PortraitInput): Promise<PortraitResult> {
  const who = input.who;
  const prompt = [
    '你是 Simcity 数字孪生社交网络的画像官。请根据下面的用户入驻问答，生成一段 2-4 句的中文用户画像摘要。',
    '要求：第二人称视角、真诚活泼、只基于给定信息、不要编造职业或经历、不要输出标题或列表。',
    '',
    `姓名：${compact(who.name) || '未填写'}`,
    `职业：${compact(who.occupation) || '未填写'}`,
    `爱好：${compact(who.hobbies) || '未填写'}`,
    `饮食习惯：${compact(who.diet) || '未填写'}`,
    `出生日期：${compact(who.birthDate) || '未填写'}`,
    `生理性别：${compact(who.bioSex) || '未填写'}`,
    `心理性别：${compact(who.psychoSex) || '未填写'}`,
    `性取向：${compact(who.orientation) || '未填写'}`,
    `价值观：${compact(who.values) || '未填写'}`,
    `世界观：${compact(who.worldview) || '未填写'}`,
    `人生观：${compact(who.lifeView) || '未填写'}`,
    `自由介绍：${compact(who.raw) || '未填写'}`,
    `理想的另一半：${input.ideal.trim()}`,
  ].join('\n');

  const result = await safeLlmCall(() =>
    host.llm.generateText({ model, prompt, temperature: 0.7, maxOutputTokens: 400 }),
  );
  if (result.ok && result.value.text.trim().length > 0) {
    return {
      text: result.value.text.trim(),
      engine: 'llm',
      usage: readHostUsage(result.value) ?? undefined,
    };
  }
  return { text: localPortrait(input), engine: 'local' };
}
