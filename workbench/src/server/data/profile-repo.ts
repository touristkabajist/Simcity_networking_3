// ABOUTME: 用户画像、同意记录与标签的数据访问；行结构在此映射为跨端 DTO。

import type { DatabaseSync } from 'node:sqlite';
import {
  ACTION_MODES,
  PRIVACY_KEYS,
  PROFILE_ID,
  PROFILE_STATUSES,
  type ActionMode,
  type OnboardingSubmission,
  type PrivacyKey,
  type ProfileDto,
  type ProfileStatus,
  type ProfileTagDto,
  type TagDto,
} from '../../contracts/simcity.ts';

interface ProfileRow {
  id: string;
  name: string;
  occupation: string;
  hobbies: string;
  diet: string;
  birth_date: string;
  bio_sex: string;
  psycho_sex: string;
  orientation: string;
  values_text: string;
  worldview: string;
  life_view: string;
  who_answer: string;
  ideal_partner: string;
  ideal_answer: string;
  portrait: string;
  birth_time: string;
  birth_place: string;
  privacy_json: string;
  status: string;
  action_mode: string;
  model_id: string;
  consent: number;
  consent_version: string;
  consented_at: string;
  created_at: string;
  updated_at: string;
}

interface TagRow {
  id: string;
  category: string;
  group_name: string;
  name: string;
  sort_order: number;
}

function defaultPrivacy(): Record<PrivacyKey, boolean> {
  return { basic: false, hobbies: false, ideal: false, values: false };
}

function parsePrivacy(raw: string): Record<PrivacyKey, boolean> {
  const fallback = defaultPrivacy();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const key of PRIVACY_KEYS) {
      if (typeof parsed[key] === 'boolean') fallback[key] = parsed[key];
    }
  } catch {
    // 损坏的隐私配置回退到全私有
  }
  return fallback;
}

export function listTags(db: DatabaseSync): TagDto[] {
  const rows = db.prepare('SELECT id, category, group_name, name FROM tag_catalog ORDER BY sort_order').all() as unknown as TagRow[];
  return rows.map((row) => ({ id: row.id, category: row.category, groupName: row.group_name, name: row.name }));
}

export function getProfileRow(db: DatabaseSync): ProfileRow | undefined {
  return db.prepare('SELECT * FROM profiles WHERE id = ?').get(PROFILE_ID) as ProfileRow | undefined;
}

export function getProfileDto(db: DatabaseSync): ProfileDto | null {
  const row = getProfileRow(db);
  if (!row) return null;
  const tagRows = db
    .prepare(
      `SELECT t.id, t.category, t.group_name, t.name, pt.source, pt.is_public
       FROM profile_tags pt JOIN tag_catalog t ON t.id = pt.tag_id
       WHERE pt.profile_id = ? ORDER BY t.sort_order`,
    )
    .all(PROFILE_ID) as unknown as Array<TagRow & { source: string; is_public: number }>;
  const tags: ProfileTagDto[] = tagRows.map((row) => ({
    id: row.id,
    category: row.category,
    groupName: row.group_name,
    name: row.name,
    source: row.source === 'manual' ? 'manual' : 'auto',
    origin: row.source === 'manual' ? 'manual' : row.source === 'auto_chat' ? 'chat' : 'profile',
    isPublic: row.is_public === 1,
  }));
  return {
    id: row.id,
    name: row.name,
    occupation: row.occupation,
    hobbies: row.hobbies,
    diet: row.diet,
    birthDate: row.birth_date,
    bioSex: row.bio_sex,
    psychoSex: row.psycho_sex,
    orientation: row.orientation,
    valuesText: row.values_text,
    worldview: row.worldview,
    lifeView: row.life_view,
    whoAnswer: row.who_answer,
    idealPartner: row.ideal_partner,
    idealAnswer: row.ideal_answer,
    portrait: row.portrait,
    birthTime: row.birth_time,
    birthPlace: row.birth_place,
    privacy: parsePrivacy(row.privacy_json),
    status: PROFILE_STATUSES.includes(row.status as ProfileStatus) ? (row.status as ProfileStatus) : 'online',
    actionMode: ACTION_MODES.includes(row.action_mode as ActionMode) ? (row.action_mode as ActionMode) : 'agent',
    modelId: row.model_id,
    consent: row.consent === 1,
    consentedAt: row.consented_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    tags,
  };
}

export function createProfile(
  db: DatabaseSync,
  submission: OnboardingSubmission,
  portrait: string,
  consentVersion: string,
  now: string,
): void {
  const who = submission.who;
  db.prepare(
    `INSERT INTO profiles (
      id, name, occupation, hobbies, diet, birth_date, birth_time, birth_place, bio_sex, psycho_sex, orientation,
      values_text, worldview, life_view, who_answer, ideal_partner, ideal_answer, portrait,
      privacy_json, status, action_mode, model_id, consent, consent_version, consented_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', 'agent', '', 1, ?, ?, ?, ?)`,
  ).run(
    PROFILE_ID,
    who.name ?? '', who.occupation ?? '', who.hobbies ?? '', who.diet ?? '', who.birthDate ?? '',
    who.birthTime ?? '', who.birthPlace ?? '',
    who.bioSex ?? '', who.psychoSex ?? '', who.orientation ?? '', who.values ?? '', who.worldview ?? '',
    who.lifeView ?? '', who.raw ?? '', submission.ideal.trim(), submission.ideal.trim(), portrait,
    JSON.stringify(defaultPrivacy()), consentVersion, now, now, now,
  );
  db.prepare('INSERT INTO consent_log (id, agreed, version, created_at) VALUES (?, 1, ?, ?)')
    .run(`consent-${Date.now()}`, consentVersion, now);
}

export function updateProfileFields(db: DatabaseSync, patch: Record<string, string>, now: string): void {
  const columnMap: Record<string, string> = {
    name: 'name', occupation: 'occupation', hobbies: 'hobbies', diet: 'diet', birthDate: 'birth_date',
    birthTime: 'birth_time', birthPlace: 'birth_place',
    bioSex: 'bio_sex', psychoSex: 'psycho_sex', orientation: 'orientation', valuesText: 'values_text',
    worldview: 'worldview', lifeView: 'life_view', idealPartner: 'ideal_partner',
  };
  const sets: string[] = [];
  const values: string[] = [];
  for (const [key, column] of Object.entries(columnMap)) {
    if (key in patch) {
      sets.push(`${column} = ?`);
      values.push(patch[key]);
    }
  }
  if (sets.length === 0) return;
  sets.push('updated_at = ?');
  values.push(now, PROFILE_ID);
  db.prepare(`UPDATE profiles SET ${sets.join(', ')} WHERE id = ?`).run(...values);
  // 理想另一半的原文与编辑值保持同步
  if ('idealPartner' in patch) {
    db.prepare('UPDATE profiles SET ideal_answer = ideal_partner WHERE id = ?').run(PROFILE_ID);
  }
}

export function savePrivacy(db: DatabaseSync, privacy: Record<PrivacyKey, boolean>, now: string): void {
  db.prepare('UPDATE profiles SET privacy_json = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(privacy), now, PROFILE_ID);
}

export function saveStatus(db: DatabaseSync, status: ProfileStatus, now: string): void {
  db.prepare('UPDATE profiles SET status = ?, updated_at = ? WHERE id = ?').run(status, now, PROFILE_ID);
}

export function saveActionMode(db: DatabaseSync, mode: ActionMode, now: string): void {
  db.prepare('UPDATE profiles SET action_mode = ?, updated_at = ? WHERE id = ?').run(mode, now, PROFILE_ID);
}

export function saveModel(db: DatabaseSync, modelId: string, now: string): void {
  db.prepare('UPDATE profiles SET model_id = ?, updated_at = ? WHERE id = ?').run(modelId, now, PROFILE_ID);
}

// 用最新自动标签替换旧的自动标签（资料/聊天双来源），手工标签保留；同一标签以资料来源优先
export function replaceAutoTags(db: DatabaseSync, profileTagIds: string[], chatTagIds: string[], now: string): void {
  db.prepare("DELETE FROM profile_tags WHERE profile_id = ? AND source LIKE 'auto_%'").run(PROFILE_ID);
  const insert = db.prepare(
    'INSERT OR IGNORE INTO profile_tags (profile_id, tag_id, source, is_public, created_at) VALUES (?, ?, ?, 0, ?)',
  );
  for (const tagId of profileTagIds) {
    insert.run(PROFILE_ID, tagId, 'auto_profile', now);
  }
  for (const tagId of chatTagIds) {
    insert.run(PROFILE_ID, tagId, 'auto_chat', now);
  }
}

export function getProfileTagIds(db: DatabaseSync): string[] {
  const rows = db.prepare('SELECT tag_id FROM profile_tags WHERE profile_id = ?').all(PROFILE_ID) as Array<{ tag_id: string }>;
  return rows.map((row) => row.tag_id);
}
