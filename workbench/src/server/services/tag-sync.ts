// ABOUTME: 自动标签统一同步入口：自我介绍资料与真人聊天历史双来源提取，入驻/资料编辑/真人发言三处复用。

import type { DatabaseSync } from 'node:sqlite';
import { getProfileDto, listTags, replaceAutoTags } from '../data/profile-repo.ts';
import { listUserMessageContents } from '../data/chat-repo.ts';
import { autoTagIdSets, profileTextBlob } from './tag-engine.ts';

// 重新计算并落库自动标签：资料来源（自我介绍等主动信息管理）优先，聊天来源只补充资料未覆盖的标签
export function syncProfileAutoTags(database: DatabaseSync, now: string): void {
  const profile = getProfileDto(database);
  if (!profile) return;
  const catalog = listTags(database);
  const profileBlob = profileTextBlob({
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
  // 仅真人本人发言（sender_kind='user'）参与提取，Agent 托管与孪生体消息不污染用户画像
  const chatBlob = listUserMessageContents(database).join(' ');
  const { profileIds, chatIds } = autoTagIdSets(catalog, profileBlob, chatBlob);
  replaceAutoTags(database, profileIds, chatIds, now);
}
