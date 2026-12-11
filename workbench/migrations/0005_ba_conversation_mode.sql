-- 0005：为 BA 对话追加模式列（auto=Agent 托管 / human=真人发言；b2p 自主沟通固定 auto）。
-- 迁移只追加：0004 在 Host 检查登记后不可原地修改，mode 列以 ALTER 方式补齐，历史行默认回填 auto。

ALTER TABLE ba_conversations ADD COLUMN mode TEXT NOT NULL DEFAULT 'auto';
