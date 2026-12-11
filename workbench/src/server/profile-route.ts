// ABOUTME: 画像管理：资料编辑（无限次）、隐私开关、在线状态、托管模式与模型偏好；编辑后重算自动标签。

import type { DatabaseSync } from 'node:sqlite';
import type { WorkbenchServer } from '../../sdk/runtime.mjs';
import {
  isActionModeUpdate,
  isModelUpdate,
  isPrivacyUpdate,
  isProfileUpdate,
  isStatusUpdate,
  PRIVACY_KEYS,
  type ProfileDto,
} from '../contracts/simcity.ts';
import {
  getProfileDto,
  getProfileRow,
  listTags,
  replaceAutoTags,
  saveActionMode,
  saveModel,
  savePrivacy,
  saveStatus,
  updateProfileFields,
} from './data/profile-repo.ts';
import { fail, nowIso } from './route-helpers.ts';
import { autoTagIds, profileTextBlob } from './services/tag-engine.ts';

type Envelope = ProfileDto | ReturnType<typeof fail>;

function refreshAutoTags(database: DatabaseSync, now: string): void {
  const profile = getProfileDto(database);
  if (!profile) return;
  const catalog = listTags(database);
  const blob = profileTextBlob({
    name: profile.name,
    occupation: profile.occupation,
    hobbies: profile.hobbies,
    diet: profile.diet,
    values: profile.valuesText,
    worldview: profile.worldview,
    lifeView: profile.lifeView,
    ideal: profile.idealPartner,
    whoAnswer: profile.whoAnswer,
  });
  replaceAutoTags(database, autoTagIds(catalog, blob), now);
}

export function registerProfileRoute(app: WorkbenchServer): void {
  app.route('GET', '/api/profile', ({ database }): Envelope => {
    const profile = getProfileDto(database);
    return profile ?? fail('PROFILE_MISSING', '尚未完成入驻');
  });

  app.route('PUT', '/api/profile', ({ database, body }): Envelope => {
    if (!getProfileRow(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isProfileUpdate(body)) return fail('PROFILE_UPDATE_INVALID', '资料字段不合法');
    const patch: Record<string, string> = {};
    for (const [key, value] of Object.entries(body)) {
      if (typeof value === 'string') patch[key] = value;
    }
    const now = nowIso();
    updateProfileFields(database, patch, now);
    refreshAutoTags(database, now);
    return getProfileDto(database) ?? fail('PROFILE_PERSIST_FAILED', '画像保存失败，请重试');
  });

  app.route('PUT', '/api/profile/privacy', ({ database, body }): Envelope => {
    const current = getProfileDto(database);
    if (!current) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isPrivacyUpdate(body)) return fail('PRIVACY_UPDATE_INVALID', '隐私设置不合法');
    const merged = { ...current.privacy };
    for (const key of PRIVACY_KEYS) {
      if (typeof body.privacy[key] === 'boolean') merged[key] = body.privacy[key] as boolean;
    }
    savePrivacy(database, merged, nowIso());
    return getProfileDto(database) ?? fail('PROFILE_PERSIST_FAILED', '隐私设置保存失败，请重试');
  });

  app.route('PUT', '/api/profile/status', ({ database, body }): Envelope => {
    if (!getProfileRow(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isStatusUpdate(body)) return fail('STATUS_UPDATE_INVALID', '状态值不合法');
    saveStatus(database, body.status, nowIso());
    return getProfileDto(database) ?? fail('PROFILE_PERSIST_FAILED', '状态保存失败，请重试');
  });

  app.route('PUT', '/api/profile/action-mode', ({ database, body }): Envelope => {
    if (!getProfileRow(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isActionModeUpdate(body)) return fail('ACTION_MODE_INVALID', '行动模式不合法');
    saveActionMode(database, body.actionMode, nowIso());
    return getProfileDto(database) ?? fail('PROFILE_PERSIST_FAILED', '行动模式保存失败，请重试');
  });

  app.route('PUT', '/api/profile/model', ({ database, body }): Envelope => {
    if (!getProfileRow(database)) return fail('PROFILE_MISSING', '尚未完成入驻');
    if (!isModelUpdate(body)) return fail('MODEL_UPDATE_INVALID', '模型标识不合法');
    saveModel(database, body.modelId.trim(), nowIso());
    return getProfileDto(database) ?? fail('PROFILE_PERSIST_FAILED', '模型偏好保存失败，请重试');
  });
}
