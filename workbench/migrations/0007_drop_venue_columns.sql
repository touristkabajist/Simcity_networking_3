-- 0007：去场所化——移除具名场所体系的最后数据库痕迹。
-- 迁移只追加，不可修改已执行内容；本文件在工作台下次打开时自动应用。
-- 场所（风味餐厅/拾光书店/星幕电影院/暖阳医院）下线后，市民在全城自由游走，
-- Business Agent 店铺统一落在唯一商业街区矩形内，落点由 business-sim 按 baId 哈希推导，
-- 对话话题改由 ba-topics 按商家类别推导，因此三张表的 venue_id 列与配套索引不再需要。

-- 先删索引：SQLite 的 DROP COLUMN 不允许删除仍被索引引用的列
DROP INDEX IF EXISTS idx_citizens_venue;
DROP INDEX IF EXISTS idx_business_agents_venue;

-- 再删列：三列均无外键引用、无触发器依赖，DROP COLUMN 可原地执行且保留其余数据
ALTER TABLE citizens DROP COLUMN venue_id;
ALTER TABLE conversations DROP COLUMN venue_id;
ALTER TABLE business_agents DROP COLUMN venue_id;
