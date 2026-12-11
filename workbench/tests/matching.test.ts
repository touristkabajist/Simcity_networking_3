// ABOUTME: 自动标签引擎与三维匹配算法的纯函数测试。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoTagIds } from '../src/server/services/tag-engine.ts';
import { rankMatches, type MatchSubject } from '../src/server/services/matching.ts';
import type { TagDto } from '../src/contracts/simcity.ts';

const catalog: TagDto[] = [
  { id: 't001', category: 'education', groupName: '高校类', name: '985' },
  { id: 't007', category: 'hobby', groupName: '运动健身类', name: '游泳' },
  { id: 't019', category: 'hobby', groupName: '运动健身类', name: '健身撸铁' },
  { id: 't061', category: 'hobby', groupName: '美食烹饪类', name: '咖啡冲煮' },
  { id: 't086', category: 'hobby', groupName: '游戏数码类', name: '编程' },
];

test('自动标签支持名称匹配与别名匹配并保持字典顺序', () => {
  const ids = autoTagIds(catalog, '我喜欢编程和游泳，平时爱撸铁，毕业于 985 院校，每天靠咖啡续命');
  assert.deepEqual(ids, ['t001', 't007', 't019', 't061', 't086']);
  assert.deepEqual(autoTagIds(catalog, '毫无相关内容的文本'), []);
});

function tag(id: string): TagDto {
  return catalog.find((item) => item.id === id) as TagDto;
}

function subject(id: string, tags: TagDto[], birthDate: string): MatchSubject {
  return {
    citizenId: id,
    citizenName: `市民${id}`,
    avatarColor: '#6abe30',
    birthDate,
    citizenTags: tags,
  };
}

test('匹配总分限定在 0-100 并按总分降序排列', () => {
  const myTags = [tag('t086'), tag('t007')];
  const subjects: MatchSubject[] = [
    subject('c2', [tag('t086'), tag('t019')], '1995-11-03'),
    subject('c6', [tag('t007'), tag('t001')], '1996-01-25'),
    subject('c9', [], '1999-07-07'),
  ];
  const matches = rankMatches(subjects, { myTags, myBirthDate: '1999-04-12' });
  assert.equal(matches.length, 3);
  assert.ok(matches.every((item) => item.total >= 0 && item.total <= 100));
  assert.ok(matches[0].total >= matches[1].total && matches[1].total >= matches[2].total);
  assert.ok(matches[0].tagScore > 0);
});

test('生日缺失时八字与星盘分数为 null，权重并入标签维度', () => {
  const matches = rankMatches(
    [subject('c1', [tag('t086')], '1998-06-12')],
    { myTags: [tag('t086')], myBirthDate: '' },
  );
  assert.equal(matches[0].baziScore, null);
  assert.equal(matches[0].astrologyScore, null);
  assert.ok(matches[0].total > 0);
});
