// ABOUTME: 三问入驻：校验协议签署 → 生成画像 → 落库 → 自动打标签。

import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import {
  CONSENT_VERSION,
  isOnboardingSubmission,
  normalizeOnboardingWho,
  type OnboardingSubmission,
  type ProfileDto,
} from '../contracts/simcity.ts';
import { createProfile, getProfileDto, getProfileRow, listTags, replaceAutoTags } from './data/profile-repo.ts';
import { insertTokenUsage } from './data/token-repo.ts';
import { estimateUsage, TOKEN_FEATURE_NOTE_LABELS } from './services/token-meter.ts';
import { fail, nowIso } from './route-helpers.ts';
import { generatePortrait } from './services/portrait.ts';
import { resolveChatModel } from './services/llm.ts';
import { autoTagIds, profileTextBlob } from './services/tag-engine.ts';

type RouteResult = ProfileDto | ReturnType<typeof fail>;

export function registerOnboardingRoute(app: WorkbenchServer): void {
  app.route('POST', '/api/onboarding', async ({ database, host, body }): Promise<RouteResult> => {
    if (getProfileRow(database)) {
      return fail('ONBOARDING_DUPLICATE', '本机居民已完成入驻，请勿重复提交');
    }
    if (!isOnboardingSubmission(body)) {
      return fail('ONBOARDING_INVALID', '请完整回答三问，并勾选同意数据使用协议');
    }
    const submission: OnboardingSubmission = {
      who: normalizeOnboardingWho(body.who as Record<string, unknown>),
      ideal: body.ideal,
      consent: true,
    };
    const now = nowIso();
    const resolved = await resolveChatModel(host, '');
    const portrait = await generatePortrait(host, resolved.model, { who: submission.who, ideal: submission.ideal });
    createProfile(database, submission, portrait.text, CONSENT_VERSION, now);

    // 画像生成计量：宿主 usage 优先，本地降级时按问答与画像文本估算
    const portraitUsage = portrait.usage ?? estimateUsage(
      [JSON.stringify(submission.who), submission.ideal],
      [portrait.text],
    );
    insertTokenUsage(database, {
      feature: 'portrait',
      modelId: resolved.model,
      meterSource: portrait.usage ? 'host' : 'estimated',
      inputTokens: portraitUsage.inputTokens,
      outputTokens: portraitUsage.outputTokens,
      totalTokens: portraitUsage.totalTokens,
      note: TOKEN_FEATURE_NOTE_LABELS.portrait,
    }, now);

    const catalog = listTags(database);
    const blob = profileTextBlob({
      name: submission.who.name,
      occupation: submission.who.occupation,
      hobbies: submission.who.hobbies,
      diet: submission.who.diet,
      values: submission.who.values,
      worldview: submission.who.worldview,
      lifeView: submission.who.lifeView,
      raw: submission.who.raw,
      ideal: submission.ideal,
    });
    replaceAutoTags(database, autoTagIds(catalog, blob), now);

    const profile = getProfileDto(database);
    if (!profile) return fail('PROFILE_PERSIST_FAILED', '画像保存失败，请重试');
    return profile;
  });
}
