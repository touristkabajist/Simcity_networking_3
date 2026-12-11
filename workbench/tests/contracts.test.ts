// ABOUTME: 跨端契约校验与封面演示数据结构测试，不访问正式数据库。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  isBootDto,
  isOnboardingSubmission,
  isPrivacyUpdate,
  isStatusUpdate,
} from '../src/contracts/simcity.ts';

test('入驻提交必须包含理想对象描述且显式同意协议', () => {
  assert.equal(
    isOnboardingSubmission({ who: { name: '小方块' }, ideal: '温柔有趣的人', consent: true }),
    true,
  );
  assert.equal(
    isOnboardingSubmission({ who: { name: '小方块' }, ideal: '温柔有趣的人', consent: false }),
    false,
  );
  assert.equal(isOnboardingSubmission({ who: {}, ideal: '   ', consent: true }), false);
  assert.equal(isOnboardingSubmission(null), false);
});

test('状态与隐私更新只接受契约内枚举与布尔值', () => {
  assert.equal(isStatusUpdate({ status: 'auto' }), true);
  assert.equal(isStatusUpdate({ status: 'dreaming' }), false);
  assert.equal(isPrivacyUpdate({ privacy: { basic: true, hobbies: false } }), true);
  assert.equal(isPrivacyUpdate({ privacy: { secret: true } }), false);
});

test('封面演示数据符合 BootDto 真实接口契约', () => {
  const previewPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'workbench.preview.json');
  const preview = JSON.parse(readFileSync(previewPath, 'utf8')) as {
    readyTestId: string;
    responses: Array<{ method: string; path: string; body: unknown }>;
  };
  assert.equal(preview.readyTestId, 'simcity-city-ready');
  const boot = preview.responses.find((item) => item.path === '/api/boot');
  assert.ok(boot, '演示数据必须包含 /api/boot');
  assert.equal(isBootDto(boot.body), true);
});
