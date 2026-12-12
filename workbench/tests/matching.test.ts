// ABOUTME: 双来源自动标签与双轨匹配算法（定向 70% + 命理 30%）的纯函数测试。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoTagIds, autoTagIdSets } from '../src/server/services/tag-engine.ts';
import {
  DESTINY_WEIGHT,
  PRIORITY_WEIGHT,
  computeMatch,
  rankMatches,
  type MatchContext,
  type MatchSubject,
} from '../src/server/services/matching.ts';
import {
  EMPTY_MATCH_FILTER,
  parseMatchFilter,
  passesFilters,
  type DimensionSide,
} from '../src/server/services/match-filters.ts';
import type { ProfileTagDto, TagDto, TagOrigin } from '../src/contracts/simcity.ts';

const catalog: TagDto[] = [
  { id: 't001', category: 'education', groupName: '高校类', name: '985' },
  { id: 't007', category: 'hobby', groupName: '运动健身类', name: '游泳' },
  { id: 't019', category: 'hobby', groupName: '运动健身类', name: '健身撸铁' },
  { id: 't031', category: 'hobby', groupName: '阅读写作类', name: '读小说' },
  { id: 't061', category: 'hobby', groupName: '美食烹饪类', name: '咖啡冲煮' },
  { id: 't086', category: 'hobby', groupName: '游戏数码类', name: '编程' },
];

test('自动标签支持名称匹配与别名匹配并保持字典顺序', () => {
  const ids = autoTagIds(catalog, '我喜欢编程和游泳，平时爱撸铁，毕业于 985 院校，每天靠咖啡续命');
  assert.deepEqual(ids, ['t001', 't007', 't019', 't061', 't086']);
  assert.deepEqual(autoTagIds(catalog, '毫无相关内容的文本'), []);
});

test('双来源标签：聊天集只保留资料集未覆盖的标签，资料来源优先', () => {
  const sets = autoTagIdSets(catalog, '我的爱好是编程', '今天游泳很开心，还聊了很多编程话题');
  assert.deepEqual(sets.profileIds, ['t086']);
  assert.deepEqual(sets.chatIds, ['t007']);
});

function profileTag(id: string, origin: TagOrigin = 'profile'): ProfileTagDto {
  const base = catalog.find((item) => item.id === id) as TagDto;
  return { ...base, source: origin === 'manual' ? 'manual' : 'auto', origin, isPublic: false };
}

function side(overrides: Partial<DimensionSide> = {}): DimensionSide {
  return {
    tags: [], hobbies: '', diet: '', valuesText: '', worldview: '', lifeView: '', intro: '', idealPartner: '',
    ...overrides,
  };
}

function subject(id: string, overrides: Partial<MatchSubject> = {}): MatchSubject {
  return {
    citizenId: id,
    citizenName: `市民${id}`,
    avatarColor: '#6abe30',
    birthDate: '1998-06-12',
    birthTime: '',
    birthPlace: '',
    ...side(),
    ...overrides,
  };
}

function context(overrides: Partial<MatchContext> = {}): MatchContext {
  return {
    myTags: [],
    myBirthDate: '1996-01-25',
    myBirthTime: '',
    myBirthPlace: '',
    mySide: side(),
    ...overrides,
  };
}

test('匹配总分限定在 0-100 并按总分降序排列', () => {
  const ctx = context({ myTags: [profileTag('t086'), profileTag('t007')] });
  const subjects: MatchSubject[] = [
    subject('c2', { tags: [profileTag('t086'), profileTag('t019')], birthDate: '1995-11-03' }),
    subject('c6', { tags: [profileTag('t007'), profileTag('t001')], birthDate: '1996-01-25' }),
    subject('c9', { birthDate: '1999-07-07' }),
  ];
  const matches = rankMatches(subjects, ctx);
  assert.equal(matches.length, 3);
  assert.ok(matches.every((item) => item.total >= 0 && item.total <= 100));
  assert.ok(matches[0].total >= matches[1].total && matches[1].total >= matches[2].total);
  assert.ok(matches[0].tagScore > 0);
});

test('生日缺失时命理轨道为 null，权重整体并入定向轨道', () => {
  const match = computeMatch(
    subject('c1', { tags: [profileTag('t086')] }),
    context({ myBirthDate: '', myTags: [profileTag('t086')] }),
  );
  assert.equal(match.destinyScore, null);
  assert.equal(match.baziScore, null);
  assert.equal(match.astrologyScore, null);
  assert.equal(match.total, match.priorityScore);
  assert.ok(match.total > 0);
});

test('双轨合成严格遵循定向 70% + 命理 30%，出生时刻齐备时紫微分数可用', () => {
  const ctx = context({ myBirthDate: '1996-01-25', myBirthTime: '12:05', myBirthPlace: '北京' });
  const match = computeMatch(
    subject('c1', { birthDate: '1998-06-12', birthTime: '07:30', birthPlace: '杭州' }),
    ctx,
  );
  assert.ok(match.destinyScore !== null);
  assert.ok(match.destiny.ziweiScore !== null);
  const expected = Math.round(match.priorityScore * PRIORITY_WEIGHT + (match.destinyScore ?? 0) * DESTINY_WEIGHT);
  assert.equal(match.total, expected);
  assert.equal(match.destiny.myFacets.length, 3);
  assert.equal(match.destiny.theirFacets.length, 3);
});

test('四维评分固定四个维度且分数均在 0-100', () => {
  const match = computeMatch(
    subject('c1', {
      tags: [profileTag('t031')],
      hobbies: '读小说、写日记',
      diet: '素食',
      valuesText: '真诚比热闹更重要',
    }),
    context({
      myTags: [profileTag('t031')],
      mySide: side({ hobbies: '读小说', diet: '清淡饮食', valuesText: '相信真诚与善意' }),
    }),
  );
  assert.deepEqual(match.dimensions.map((item) => item.key), ['interest', 'reading', 'diet', 'values']);
  assert.ok(match.dimensions.every((item) => item.score >= 0 && item.score <= 100 && item.note.length > 0));
});

test('聊天来源标签在加权 Jaccard 中权重高于资料来源', () => {
  const target = subject('c2', { tags: [profileTag('t086')] });
  const byProfile = computeMatch(target, context({ myTags: [profileTag('t086', 'profile'), profileTag('t007', 'profile')] }));
  const byChat = computeMatch(target, context({ myTags: [profileTag('t086', 'chat'), profileTag('t007', 'profile')] }));
  assert.ok(byChat.tagScore > byProfile.tagScore);
});

test('命理画像中自我介绍明确说明优先，命理推演不覆盖用户信息', () => {
  const match = computeMatch(
    subject('c1', { hobbies: '读小说、咖啡冲煮' }),
    context({ mySide: side({ hobbies: '游泳、跑步' }) }),
  );
  const myHobby = match.destiny.myFacets.find((facet) => facet.key === 'hobby');
  const theirHobby = match.destiny.theirFacets.find((facet) => facet.key === 'hobby');
  assert.equal(myHobby?.source, 'self');
  assert.equal(myHobby?.selfText, '游泳、跑步');
  assert.equal(theirHobby?.source, 'self');
  assert.ok(myHobby?.destinyText.length > 0);
});

test('定向硬过滤：标签/关键词/饮食/价值观多条件 AND，非法标签抛错', () => {
  const target = subject('c1', {
    citizenId: 'c1',
    tags: [profileTag('t031'), profileTag('t061')],
    hobbies: '读小说、咖啡冲煮',
    diet: '素食',
    valuesText: '真诚比热闹更重要',
    worldview: '',
    lifeView: '',
    intro: '书店店员',
    idealPartner: '',
  });
  assert.equal(passesFilters(target, EMPTY_MATCH_FILTER), true);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, tags: ['t031'] }), true);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, tags: ['t019'] }), false);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, interest: '咖啡' }), true);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, reading: '小说' }), true);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, values: '真诚' }), true);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, values: '冒险' }), false);
  // 清淡与素食亲和 80 分放行，嗜辣与素食亲和 45 分拦截
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, diet: '清淡' }), true);
  assert.equal(passesFilters(target, { ...EMPTY_MATCH_FILTER, diet: '无辣不欢' }), false);
  const validIds = new Set(catalog.map((tag) => tag.id));
  assert.throws(() => parseMatchFilter({ tags: 't031,unknown' }, validIds));
  const parsed = parseMatchFilter({ tags: ' t031 ', interest: ' 咖啡 ', diet: '素食' }, validIds);
  assert.deepEqual(parsed.tags, ['t031']);
  assert.equal(parsed.interest, '咖啡');
});

test('同一输入重复计算结果完全一致（确定性可复现）', () => {
  const subjects: MatchSubject[] = [subject('c1'), subject('c2', { birthDate: '1995-11-03' })];
  const ctx = context({ myBirthTime: '08:00', myBirthPlace: '杭州' });
  assert.deepEqual(rankMatches(subjects, ctx), rankMatches(subjects, ctx));
});
