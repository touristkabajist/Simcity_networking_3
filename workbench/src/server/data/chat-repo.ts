// ABOUTME: 市民社交对话与消息的持久化；30 轮上限的状态字段在此维护。
// 场所体系下线后 conversations 不再记录场所，仅保留统一话题文本与通道模式。

import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  MAX_ROUNDS,
  PROFILE_ID,
  type ChannelMode,
  type ChatEngine,
  type ConversationDto,
  type ConversationMode,
  type MessageDto,
  type SenderKind,
} from '../../contracts/simcity.ts';

interface ConversationRow {
  id: string;
  mode: string;
  channel_mode: string | null;
  citizen_id: string;
  profile_id: string;
  rounds: number;
  max_rounds: number;
  status: string;
  engine: string;
  topic: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_kind: string;
  sender_id: string;
  speaker_name: string;
  content: string;
  round: number;
  created_at: string;
}

function toMessageDto(row: MessageRow): MessageDto {
  const kind: SenderKind = row.sender_kind === 'citizen' ? 'citizen' : row.sender_kind === 'user' ? 'user' : 'twin';
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderKind: kind,
    senderId: row.sender_id,
    speakerName: row.speaker_name,
    content: row.content,
    round: row.round,
    createdAt: row.created_at,
  };
}

function toChannelMode(value: string | null): ChannelMode {
  return value === 'r2a' || value === 'r2r' ? value : 'a2a';
}

export function createConversation(
  db: DatabaseSync,
  mode: ConversationMode,
  channelMode: ChannelMode,
  citizenId: string,
  topic: string,
  now: string,
): string {
  const id = `cv-${randomUUID()}`;
  db.prepare(
    `INSERT INTO conversations (id, mode, channel_mode, citizen_id, profile_id, rounds, max_rounds, status, engine, topic, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, 'active', 'local', ?, ?, ?)`,
  ).run(id, mode, channelMode, citizenId, PROFILE_ID, MAX_ROUNDS, topic, now, now);
  return id;
}

export function getConversationRow(db: DatabaseSync, conversationId: string): ConversationRow | undefined {
  return db.prepare('SELECT * FROM conversations WHERE id = ? AND profile_id = ?')
    .get(conversationId, PROFILE_ID) as ConversationRow | undefined;
}

export function listConversations(db: DatabaseSync): ConversationDto[] {
  const rows = db.prepare('SELECT * FROM conversations WHERE profile_id = ? ORDER BY updated_at DESC').all(PROFILE_ID) as unknown as ConversationRow[];
  return rows.map((row) => hydrateConversation(db, row));
}

// 市民维度聊天历史：与某位 PA 的全部对话，最新在前
export function listConversationsByCitizen(db: DatabaseSync, citizenId: string): ConversationDto[] {
  const rows = db
    .prepare('SELECT * FROM conversations WHERE profile_id = ? AND citizen_id = ? ORDER BY updated_at DESC')
    .all(PROFILE_ID, citizenId) as unknown as ConversationRow[];
  return rows.map((row) => hydrateConversation(db, row));
}

export function getConversationDto(db: DatabaseSync, conversationId: string): ConversationDto | null {
  const row = getConversationRow(db, conversationId);
  return row ? hydrateConversation(db, row) : null;
}

function hydrateConversation(db: DatabaseSync, row: ConversationRow): ConversationDto {
  const messages = (db
    .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY round, created_at')
    .all(row.id) as unknown as MessageRow[]).map(toMessageDto);
  const citizen = db.prepare('SELECT name FROM citizens WHERE id = ?').get(row.citizen_id) as { name: string } | undefined;
  return {
    id: row.id,
    mode: row.mode === 'human' ? 'human' : 'auto',
    channelMode: toChannelMode(row.channel_mode),
    citizenId: row.citizen_id,
    citizenName: citizen?.name ?? '未知居民',
    profileId: row.profile_id,
    rounds: row.rounds,
    maxRounds: row.max_rounds,
    status: row.status === 'completed' ? 'completed' : 'active',
    engine: row.engine === 'llm' ? 'llm' : 'local',
    topic: row.topic,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messages,
  };
}

export interface AppendMessage {
  senderKind: SenderKind;
  senderId: string;
  speakerName: string;
  content: string;
}

// 追加一轮消息并推进轮次；engine 取本轮实际使用的引擎（llm 优先于 local）
export function appendRound(
  db: DatabaseSync,
  conversationId: string,
  round: number,
  engine: ChatEngine,
  messages: AppendMessage[],
  now: string,
): void {
  const insert = db.prepare(
    'INSERT INTO messages (id, conversation_id, sender_kind, sender_id, speaker_name, content, round, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (const message of messages) {
    insert.run(`msg-${randomUUID()}`, conversationId, message.senderKind, message.senderId, message.speakerName, message.content, round, now);
  }
  const completed = round >= MAX_ROUNDS;
  db.prepare(
    `UPDATE conversations SET rounds = ?, status = ?, engine = ?, updated_at = ? WHERE id = ?`,
  ).run(round, completed ? 'completed' : 'active', engine, now, conversationId);
}

export function listMessages(db: DatabaseSync, conversationId: string): MessageDto[] {
  const rows = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY round, created_at').all(conversationId) as unknown as MessageRow[];
  return rows.map(toMessageDto);
}

// 真人聊天历史原文：仅取 sender_kind='user' 的本人发言，作为聊天来源自动标签的提取语料
export function listUserMessageContents(db: DatabaseSync): string[] {
  const rows = db
    .prepare(
      `SELECT m.content FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       WHERE m.sender_kind = 'user' AND c.profile_id = ?
       ORDER BY m.created_at`,
    )
    .all(PROFILE_ID) as unknown as Array<{ content: string }>;
  return rows.map((row) => row.content);
}
