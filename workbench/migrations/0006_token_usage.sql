-- 0004：钱包 Token 计量模块。
-- 迁移只追加，不可修改已执行内容；本文件在工作台下次打开时自动应用。

-- Token 消耗台账：记录宿主真实计量（host）与本地降级估算（estimated）两类来源
CREATE TABLE token_usage_records (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL DEFAULT 'me',
  record_date TEXT NOT NULL,              -- YYYY-MM-DD，年月日筛选的等值列
  created_at TEXT NOT NULL,               -- ISO 时间戳
  feature TEXT NOT NULL,                  -- chat_a2a | chat_r2a | chat_r2r | portrait
  model_id TEXT NOT NULL DEFAULT '',
  meter_source TEXT NOT NULL,             -- host（宿主 usage）| estimated（本地估算）
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX idx_token_usage_date ON token_usage_records(profile_id, record_date);
CREATE INDEX idx_token_usage_created ON token_usage_records(profile_id, created_at);

-- 跨年月种子数据：覆盖 2026 年 10-12 月、多个日期与四种业务场景，保证年月日筛选可直接演练
INSERT INTO token_usage_records
  (id, profile_id, record_date, created_at, feature, model_id, meter_source, input_tokens, output_tokens, total_tokens, note) VALUES
  ('tur-seed-001','me','2026-10-08','2026-10-08T09:14:00.000Z','portrait','doubao-seed-evolving','host',420,186,606,'入驻画像生成'),
  ('tur-seed-002','me','2026-10-08','2026-10-08T09:21:00.000Z','chat_a2a','doubao-seed-evolving','host',512,238,750,'与林晚晴的 Agent 对 Agent 对话·第 1 轮'),
  ('tur-seed-003','me','2026-10-15','2026-10-15T20:02:00.000Z','chat_a2a','doubao-seed-evolving','estimated',488,221,709,'与陈默的 Agent 对 Agent 对话·第 2 轮（本地估算）'),
  ('tur-seed-004','me','2026-10-22','2026-10-22T12:40:00.000Z','chat_r2a','doubao-seed-evolving','host',366,154,520,'与苏念的真人对 Agent 对话·第 1 轮'),
  ('tur-seed-005','me','2026-10-22','2026-10-22T12:47:00.000Z','chat_r2a','doubao-seed-evolving','host',302,141,443,'与苏念的真人对 Agent 对话·第 2 轮'),
  ('tur-seed-006','me','2026-10-29','2026-10-29T22:05:00.000Z','chat_a2a','doubao-seed-evolving','estimated',533,246,779,'与周野的 Agent 对 Agent 对话·第 1 轮（本地估算）'),
  ('tur-seed-007','me','2026-11-03','2026-11-03T19:12:00.000Z','chat_a2a','doubao-seed-evolving','host',497,229,726,'与顾星河的 Agent 对 Agent 对话·第 1 轮'),
  ('tur-seed-008','me','2026-11-03','2026-11-03T19:18:00.000Z','chat_r2r','doubao-seed-evolving','estimated',128,96,224,'与顾星河的真人对真人对话·第 1 轮（本地估算）'),
  ('tur-seed-009','me','2026-11-11','2026-11-11T08:33:00.000Z','chat_a2a','doubao-seed-evolving','host',581,267,848,'与沈知夏的 Agent 对 Agent 对话·第 3 轮'),
  ('tur-seed-010','me','2026-11-18','2026-11-18T21:07:00.000Z','chat_r2a','doubao-seed-evolving','host',344,132,476,'与林晚晴的真人对 Agent 对话·第 1 轮'),
  ('tur-seed-011','me','2026-11-18','2026-11-18T21:15:00.000Z','chat_r2a','doubao-seed-evolving','estimated',298,119,417,'与林晚晴的真人对 Agent 对话·第 2 轮（本地估算）'),
  ('tur-seed-012','me','2026-11-25','2026-11-25T13:26:00.000Z','chat_a2a','doubao-seed-evolving','host',612,288,900,'与陈默的 Agent 对 Agent 对话·第 1 轮'),
  ('tur-seed-013','me','2026-11-25','2026-11-25T13:34:00.000Z','chat_r2r','doubao-seed-evolving','estimated',142,104,246,'与陈默的真人对真人对话·第 1 轮（本地估算）'),
  ('tur-seed-014','me','2026-12-01','2026-12-01T10:02:00.000Z','chat_a2a','doubao-seed-evolving','host',475,214,689,'与苏念的 Agent 对 Agent 对话·第 1 轮'),
  ('tur-seed-015','me','2026-12-01','2026-12-01T10:09:00.000Z','chat_a2a','doubao-seed-evolving','host',503,236,739,'与苏念的 Agent 对 Agent 对话·第 2 轮'),
  ('tur-seed-016','me','2026-12-03','2026-12-03T18:44:00.000Z','chat_r2a','doubao-seed-evolving','host',327,128,455,'与周野的真人对 Agent 对话·第 1 轮'),
  ('tur-seed-017','me','2026-12-05','2026-12-05T09:27:00.000Z','chat_a2a','doubao-seed-evolving','estimated',566,251,817,'与沈知夏的 Agent 对 Agent 对话·第 1 轮（本地估算）'),
  ('tur-seed-018','me','2026-12-05','2026-12-05T09:35:00.000Z','chat_a2a','doubao-seed-evolving','host',594,272,866,'与沈知夏的 Agent 对 Agent 对话·第 2 轮'),
  ('tur-seed-019','me','2026-12-08','2026-12-08T20:19:00.000Z','chat_r2r','doubao-seed-evolving','estimated',135,98,233,'与林晚晴的真人对真人对话·第 1 轮（本地估算）'),
  ('tur-seed-020','me','2026-12-08','2026-12-08T20:26:00.000Z','chat_r2r','doubao-seed-evolving','estimated',151,112,263,'与林晚晴的真人对真人对话·第 2 轮（本地估算）'),
  ('tur-seed-021','me','2026-12-09','2026-12-09T11:48:00.000Z','chat_a2a','doubao-seed-evolving','host',528,244,772,'与顾星河的 Agent 对 Agent 对话·第 1 轮'),
  ('tur-seed-022','me','2026-12-09','2026-12-09T11:55:00.000Z','chat_r2a','doubao-seed-evolving','host',356,147,503,'与顾星河的真人对 Agent 对话·第 1 轮'),
  ('tur-seed-023','me','2026-12-10','2026-12-10T08:12:00.000Z','chat_a2a','doubao-seed-evolving','host',489,221,710,'与林晚晴的 Agent 对 Agent 对话·第 1 轮'),
  ('tur-seed-024','me','2026-12-10','2026-12-10T08:20:00.000Z','chat_a2a','doubao-seed-evolving','estimated',517,239,756,'与林晚晴的 Agent 对 Agent 对话·第 2 轮（本地估算）');
