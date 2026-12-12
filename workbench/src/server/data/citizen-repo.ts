// ABOUTME: 种子市民（数字孪生体）与其标签的数据访问。
// 场所体系下线后市民不再归属任何场所，仅保留身份、画像与标签字段。

import type { DatabaseSync } from 'node:sqlite';
import type { CitizenDetailDto, CitizenSummaryDto, TagDto } from '../../contracts/simcity.ts';

interface CitizenRow {
  id: string;
  name: string;
  avatar_color: string;
  occupation: string;
  hobbies: string;
  diet: string;
  birth_date: string;
  bio_sex: string;
  orientation: string;
  values_text: string;
  intro: string;
  ideal_partner: string;
  persona_json: string;
  birth_time: string;
  birth_place: string;
  worldview: string;
  life_view: string;
  status: string;
}

export function listCitizenSummaries(db: DatabaseSync): CitizenSummaryDto[] {
  const rows = db.prepare(
    'SELECT id, name, avatar_color, status, occupation, intro FROM citizens ORDER BY id',
  ).all() as unknown as CitizenRow[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    avatarColor: row.avatar_color,
    status: row.status,
    occupation: row.occupation,
    intro: row.intro,
  }));
}

export function listCitizenTags(db: DatabaseSync, citizenId: string): TagDto[] {
  const rows = db
    .prepare(
      `SELECT t.id, t.category, t.group_name, t.name FROM citizen_tags ct
       JOIN tag_catalog t ON t.id = ct.tag_id WHERE ct.citizen_id = ? ORDER BY t.sort_order`,
    )
    .all(citizenId) as Array<{ id: string; category: string; group_name: string; name: string }>;
  return rows.map((row) => ({ id: row.id, category: row.category, groupName: row.group_name, name: row.name }));
}

export function getCitizenDetail(db: DatabaseSync, citizenId: string): CitizenDetailDto | null {
  const row = db.prepare('SELECT * FROM citizens WHERE id = ?').get(citizenId) as CitizenRow | undefined;
  if (!row) return null;
  let persona: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(row.persona_json);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      persona = parsed as Record<string, unknown>;
    }
  } catch {
    persona = {};
  }
  return {
    id: row.id,
    name: row.name,
    avatarColor: row.avatar_color,
    status: row.status,
    occupation: row.occupation,
    intro: row.intro,
    hobbies: row.hobbies,
    diet: row.diet,
    birthDate: row.birth_date,
    bioSex: row.bio_sex,
    orientation: row.orientation,
    valuesText: row.values_text,
    idealPartner: row.ideal_partner,
    persona,
    tags: listCitizenTags(db, row.id),
    birthTime: row.birth_time,
    birthPlace: row.birth_place,
  };
}

export interface CitizenMatchSubject {
  id: string;
  name: string;
  avatarColor: string;
  birthDate: string;
  birthTime: string;
  birthPlace: string;
  occupation: string;
  intro: string;
  hobbies: string;
  diet: string;
  valuesText: string;
  worldview: string;
  lifeView: string;
  idealPartner: string;
  tags: TagDto[];
}

export function listMatchSubjects(db: DatabaseSync): CitizenMatchSubject[] {
  const rows = db.prepare(
    `SELECT id, name, avatar_color, birth_date, birth_time, birth_place, occupation, intro,
            hobbies, diet, values_text, worldview, life_view, ideal_partner
     FROM citizens ORDER BY id`,
  ).all() as unknown as CitizenRow[];
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    avatarColor: row.avatar_color,
    birthDate: row.birth_date,
    birthTime: row.birth_time,
    birthPlace: row.birth_place,
    occupation: row.occupation,
    intro: row.intro,
    hobbies: row.hobbies,
    diet: row.diet,
    valuesText: row.values_text,
    worldview: row.worldview,
    lifeView: row.life_view,
    idealPartner: row.ideal_partner,
    tags: listCitizenTags(db, row.id),
  }));
}
