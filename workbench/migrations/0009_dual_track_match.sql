-- 0009：双轨匹配算法（定向匹配 70% + 隐式命理匹配 30%）的数据层配套（迁移只追加，不可修改已执行内容）。
-- 1) profiles/citizens 追加出生时刻与出生地点：命理引擎需要「年月日时地点」五要素，地点用于真太阳时近似校正；
-- 2) profile_tags.source 由 'auto' 细化为 'auto_profile'（自我介绍等主动资料提取）与 'auto_chat'（真人聊天历史提取），
--    历史自动标签统一回填为 'auto_profile'，手工标签 'manual' 保持不变；
-- 3) 六位虚构种子市民补演示范式出生时刻与地点（虚构数据，仅用于命理推演演示，不代表真人隐私）。

ALTER TABLE profiles ADD COLUMN birth_time TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN birth_place TEXT NOT NULL DEFAULT '';
ALTER TABLE citizens ADD COLUMN birth_time TEXT NOT NULL DEFAULT '';
ALTER TABLE citizens ADD COLUMN birth_place TEXT NOT NULL DEFAULT '';
-- 市民表原本只在 persona_json 内携带世界观/人生观，匹配引擎需要可索引列：补列并从种子 persona 回填
ALTER TABLE citizens ADD COLUMN worldview TEXT NOT NULL DEFAULT '';
ALTER TABLE citizens ADD COLUMN life_view TEXT NOT NULL DEFAULT '';

UPDATE profile_tags SET source = 'auto_profile' WHERE source = 'auto';

UPDATE citizens SET worldview = '世界是一本读不完的书', life_view = '认真生活的人自带光芒' WHERE id = 'c1';
UPDATE citizens SET worldview = '万物皆可系统化', life_view = '先解决问题，再享受生活' WHERE id = 'c2';
UPDATE citizens SET worldview = '温柔是一种创造力', life_view = '每天都要留下一点甜' WHERE id = 'c3';
UPDATE citizens SET worldview = '城市之外才有答案', life_view = '镜头朝前，脚步不停' WHERE id = 'c4';
UPDATE citizens SET worldview = '万物皆有节拍', life_view = '把平凡的日子弹出旋律' WHERE id = 'c5';
UPDATE citizens SET worldview = '科学与善意并行', life_view = '照顾好自己，才有余力照顾别人' WHERE id = 'c6';

UPDATE citizens SET birth_time = '07:30', birth_place = '杭州' WHERE id = 'c1';
UPDATE citizens SET birth_time = '23:10', birth_place = '成都' WHERE id = 'c2';
UPDATE citizens SET birth_time = '06:15', birth_place = '广州' WHERE id = 'c3';
UPDATE citizens SET birth_time = '05:40', birth_place = '昆明' WHERE id = 'c4';
UPDATE citizens SET birth_time = '16:20', birth_place = '西安' WHERE id = 'c5';
UPDATE citizens SET birth_time = '12:05', birth_place = '北京' WHERE id = 'c6';
