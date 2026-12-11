-- 0003：实时城市地图与三模式聊天通道。
-- 迁移只追加，不可修改已执行内容；本文件在工作台下次打开时自动应用。

-- 对话通道模式：a2a=孪生体对孪生体（默认，兼容历史数据）、r2a=真人对对方孪生体、r2r=真人对真人
-- 历史 conversations 行统一回填为 'a2a'，原有 mode(auto/human) 语义保持不变
ALTER TABLE conversations ADD COLUMN channel_mode TEXT NOT NULL DEFAULT 'a2a';

-- 市民维度的聊天历史查询索引（按市民拉取对话线程）
CREATE INDEX idx_conversations_citizen ON conversations(profile_id, citizen_id, updated_at);
