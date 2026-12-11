-- Simcity_network 初始 schema：用户画像、标签字典、种子市民（数字孪生）、场所对话与消息。
-- 迁移只追加，不可修改已执行内容；本文件在工作台首次打开时执行。

-- 本地用户画像（单用户工作台，主键固定为 'me'）
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  occupation TEXT NOT NULL DEFAULT '',
  hobbies TEXT NOT NULL DEFAULT '',
  diet TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  bio_sex TEXT NOT NULL DEFAULT '',
  psycho_sex TEXT NOT NULL DEFAULT '',
  orientation TEXT NOT NULL DEFAULT '',
  values_text TEXT NOT NULL DEFAULT '',
  worldview TEXT NOT NULL DEFAULT '',
  life_view TEXT NOT NULL DEFAULT '',
  who_answer TEXT NOT NULL DEFAULT '',
  ideal_partner TEXT NOT NULL DEFAULT '',
  ideal_answer TEXT NOT NULL DEFAULT '',
  portrait TEXT NOT NULL DEFAULT '',
  privacy_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'online',
  action_mode TEXT NOT NULL DEFAULT 'agent',
  model_id TEXT NOT NULL DEFAULT '',
  consent INTEGER NOT NULL DEFAULT 0,
  consent_version TEXT NOT NULL DEFAULT '',
  consented_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE consent_log (
  id TEXT PRIMARY KEY,
  agreed INTEGER NOT NULL,
  version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 标签字典：高校类 + 十大爱好类
CREATE TABLE tag_catalog (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  group_name TEXT NOT NULL,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL
);

-- 用户标签：默认用户可见非公开（is_public=0）
CREATE TABLE profile_tags (
  profile_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  source TEXT NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, tag_id)
);

-- 种子市民：其他真实用户的数字孪生体（MVP 为内置虚构居民，结构预留远程用户扩展）
CREATE TABLE citizens (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  venue_id TEXT NOT NULL,
  occupation TEXT NOT NULL DEFAULT '',
  hobbies TEXT NOT NULL DEFAULT '',
  diet TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  bio_sex TEXT NOT NULL DEFAULT '',
  orientation TEXT NOT NULL DEFAULT '',
  values_text TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  ideal_partner TEXT NOT NULL DEFAULT '',
  persona_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'auto',
  created_at TEXT NOT NULL
);

CREATE TABLE citizen_tags (
  citizen_id TEXT NOT NULL,
  tag_id TEXT NOT NULL,
  PRIMARY KEY (citizen_id, tag_id)
);

-- 场所对话：mode=auto 为 Agent 托管，human 为真人接管；max_rounds 固定 30
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  venue_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  citizen_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  rounds INTEGER NOT NULL DEFAULT 0,
  max_rounds INTEGER NOT NULL DEFAULT 30,
  status TEXT NOT NULL DEFAULT 'active',
  engine TEXT NOT NULL DEFAULT 'local',
  topic TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_kind TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  speaker_name TEXT NOT NULL,
  content TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_messages_conversation ON messages(conversation_id, round, created_at);
CREATE INDEX idx_conversations_profile ON conversations(profile_id, updated_at);
CREATE INDEX idx_citizens_venue ON citizens(venue_id);

-- 标签字典种子数据
INSERT INTO tag_catalog (id, category, group_name, name, sort_order) VALUES
('t001','education','高校类','985',1),('t002','education','高校类','211',2),('t003','education','高校类','QS100',3),('t004','education','高校类','QS50',4),('t005','education','高校类','QS30',5),
('t006','hobby','运动健身类','跑步',6),('t007','hobby','运动健身类','游泳',7),('t008','hobby','运动健身类','瑜伽',8),('t009','hobby','运动健身类','骑行',9),('t010','hobby','运动健身类','登山',10),
('t011','hobby','运动健身类','篮球',11),('t012','hobby','运动健身类','羽毛球',12),('t013','hobby','运动健身类','乒乓球',13),('t014','hobby','运动健身类','足球',14),('t015','hobby','运动健身类','网球',15),
('t016','hobby','运动健身类','滑雪',16),('t017','hobby','运动健身类','攀岩',17),('t018','hobby','运动健身类','拳击',18),('t019','hobby','运动健身类','健身撸铁',19),('t020','hobby','运动健身类','飞盘',20),
('t021','hobby','音乐类','吉他弹奏',21),('t022','hobby','音乐类','钢琴演奏',22),('t023','hobby','音乐类','唱歌',23),('t024','hobby','音乐类','听古典乐',24),('t025','hobby','音乐类','听摇滚乐',25),
('t026','hobby','音乐类','听爵士乐',26),('t027','hobby','音乐类','音乐制作',27),('t028','hobby','音乐类','打鼓',28),('t029','hobby','音乐类','尤克里里',29),('t030','hobby','音乐类','合唱',30),
('t031','hobby','阅读写作类','读小说',31),('t032','hobby','阅读写作类','读历史书',32),('t033','hobby','阅读写作类','读科普读物',33),('t034','hobby','阅读写作类','写日记',34),('t035','hobby','阅读写作类','写诗',35),
('t036','hobby','阅读写作类','写小说',36),('t037','hobby','阅读写作类','读书笔记',37),('t038','hobby','阅读写作类','散文创作',38),('t039','hobby','阅读写作类','读哲学书',39),('t040','hobby','阅读写作类','书评写作',40),
('t041','hobby','艺术创作类','水彩画',41),('t042','hobby','艺术创作类','油画',42),('t043','hobby','艺术创作类','素描',43),('t044','hobby','艺术创作类','书法',44),('t045','hobby','艺术创作类','国画',45),
('t046','hobby','艺术创作类','手工陶艺',46),('t047','hobby','艺术创作类','剪纸',47),('t048','hobby','艺术创作类','插画',48),('t049','hobby','艺术创作类','漫画创作',49),('t050','hobby','艺术创作类','篆刻',50),
('t051','hobby','摄影影像类','风景摄影',51),('t052','hobby','摄影影像类','人像摄影',52),('t053','hobby','摄影影像类','街拍',53),('t054','hobby','摄影影像类','星空摄影',54),('t055','hobby','摄影影像类','手机摄影',55),
('t056','hobby','摄影影像类','视频剪辑',56),('t057','hobby','摄影影像类','微电影拍摄',57),('t058','hobby','摄影影像类','延时摄影',58),
('t059','hobby','美食烹饪类','烘焙',59),('t060','hobby','美食烹饪类','家常菜烹饪',60),('t061','hobby','美食烹饪类','咖啡冲煮',61),('t062','hobby','美食烹饪类','品茶',62),
('t063','hobby','美食烹饪类','调酒',63),('t064','hobby','美食烹饪类','甜品制作',64),('t065','hobby','美食烹饪类','面食制作',65),('t066','hobby','美食烹饪类','美食探店',66),
('t067','hobby','手工DIY类','编织',67),('t068','hobby','手工DIY类','木工',68),('t069','hobby','手工DIY类','拼装模型',69),('t070','hobby','手工DIY类','乐高搭建',70),
('t071','hobby','手工DIY类','刺绣',71),('t072','hobby','手工DIY类','皮具制作',72),('t073','hobby','手工DIY类','香薰蜡烛制作',73),('t074','hobby','手工DIY类','手账制作',74),
('t075','hobby','户外自然类','露营',75),('t076','hobby','户外自然类','钓鱼',76),('t077','hobby','户外自然类','观鸟',77),('t078','hobby','户外自然类','徒步',78),
('t079','hobby','户外自然类','园艺种植',79),('t080','hobby','户外自然类','多肉养护',80),('t081','hobby','户外自然类','野外观星',81),('t082','hobby','户外自然类','采摘体验',82),
('t083','hobby','游戏数码类','电子游戏',83),('t084','hobby','游戏数码类','桌游',84),('t085','hobby','游戏数码类','剧本杀',85),('t086','hobby','游戏数码类','编程',86),
('t087','hobby','游戏数码类','无人机飞行',87),('t088','hobby','游戏数码类','3D打印',88),('t089','hobby','游戏数码类','机器人搭建',89),('t090','hobby','游戏数码类','数码测评',90),
('t091','hobby','收藏鉴赏类','邮票收藏',91),('t092','hobby','收藏鉴赏类','钱币收藏',92),('t093','hobby','收藏鉴赏类','手办收藏',93),('t094','hobby','收藏鉴赏类','古董鉴赏',94),
('t095','hobby','收藏鉴赏类','黑胶唱片收藏',95),('t096','hobby','收藏鉴赏类','矿石收藏',96),('t097','hobby','收藏鉴赏类','球鞋收藏',97),
('t098','hobby','表演社交类','话剧表演',98),('t099','hobby','表演社交类','脱口秀',99),('t100','hobby','表演社交类','舞蹈',100),('t101','hobby','表演社交类','魔术',101),
('t102','hobby','表演社交类','相声',102),('t103','hobby','表演社交类','配音',103),('t104','hobby','表演社交类','旅行摄影',104),('t105','hobby','表演社交类','志愿者活动',105);

-- 六位虚构居民（数字孪生体）
INSERT INTO citizens (id, name, avatar_color, venue_id, occupation, hobbies, diet, birth_date, bio_sex, orientation, values_text, intro, ideal_partner, persona_json, status, created_at) VALUES
('c1','林晚晴','#6fbf5a','bookstore','书店店员 / 自由撰稿人','读小说、读哲学书、写日记、咖啡冲煮、品茶','素食','1998-06-12','女','异性恋','相信文字的力量，真诚比热闹更重要','白天在书店整理书架，晚上写自己的小故事，享受安静但不沉闷的生活。','希望对方爱阅读、爱思考，能一起在书店待一下午也不尴尬。','{"worldview":"世界是一本读不完的书","lifeView":"认真生活的人自带光芒","favoriteBooks":["《小王子》","《存在与时间》"],"favoriteMovies":["《情书》","《海街日记》"]}','auto','2026-12-01T00:00:00.000Z'),
('c2','陈默','#5b8dd9','restaurant','后端工程师','编程、电子游戏、桌游、数码测评、健身撸铁','无辣不欢','1995-11-03','男','异性恋','用逻辑理解世界，用火锅奖励自己','写代码时极度专注，周末组局桌游和撸铁，自称被Bug耽误的美食家。','希望对方性格开朗、能吃辣，愿意一起探索城市里的苍蝇小馆。','{"worldview":"万物皆可系统化","lifeView":"先解决问题，再享受生活","favoriteBooks":["《代码大全》","《三体》"],"favoriteMovies":["《星际穿越》","《头号玩家》"]}','auto','2026-12-01T00:00:00.000Z'),
('c3','苏念','#e58ac2','restaurant','烘焙师','烘焙、甜品制作、手账制作、水彩画、露营、唱歌','甜食控','2000-03-21','女','双性恋','把日子过成甜品，一层一层都有惊喜','经营一家小烘焙工作室，相信奶油和笑容可以治愈大部分不开心。','希望对方热爱生活、情绪稳定，周末愿意一起去露营看星星。','{"worldview":"温柔是一种创造力","lifeView":"每天都要留下一点甜","favoriteBooks":["《小妇人》","《甜食史》"],"favoriteMovies":["《布达佩斯大饭店》","《天使爱美丽》"]}','auto','2026-12-01T00:00:00.000Z'),
('c4','周野','#c98a4b','cinema','户外摄影师','风景摄影、星空摄影、徒步、登山、露营、钓鱼','杂食','1997-09-15','男','异性恋','自然是最好的布景，人要活在旷野里','常年背着相机在山野间跑，拍下过银河、日出和许多陌生人的笑脸。','希望对方也喜欢户外，体力在线，能一起追一场凌晨四点的日出。','{"worldview":"城市之外才有答案","lifeView":"镜头朝前，脚步不停","favoriteBooks":["《瓦尔登湖》","《国家地理》"],"favoriteMovies":["《徒手攀岩》","《白日梦想家》"]}','auto','2026-12-01T00:00:00.000Z'),
('c5','顾星河','#9b7ede','cinema','音乐学院研究生','钢琴演奏、吉他弹奏、听古典乐、合唱、视频剪辑','清淡饮食','1999-07-07','男','异性恋','音乐是情绪的翻译官','每天练琴四小时，业余给独立短片做配乐，相信旋律比语言更诚实。','希望对方愿意听他弹琴，也能分享自己热爱的事物，互相成为听众。','{"worldview":"万物皆有节拍","lifeView":"把平凡的日子弹出旋律","favoriteBooks":["《约翰·克利斯朵夫》","《音乐的故事》"],"favoriteMovies":["《海上钢琴师》","《初恋这首情歌》"]}','auto','2026-12-01T00:00:00.000Z'),
('c6','沈知夏','#d96a6a','hospital','内科医生','跑步、游泳、瑜伽、读科普读物、羽毛球','清淡饮食','1996-01-25','女','异性恋','自律不是约束，是对生活的负责','白大褂之外是运动达人，相信好身体和好奇心同样重要。','希望对方生活规律、有责任心，能一起晨跑也能一起安静看书。','{"worldview":"科学与善意并行","lifeView":"照顾好自己，才有余力照顾别人","favoriteBooks":["《枪炮、病菌与钢铁》","《人体简史》"],"favoriteMovies":["《心灵奇旅》","《入殓师》"]}','auto','2026-12-01T00:00:00.000Z');

INSERT INTO citizen_tags (citizen_id, tag_id) VALUES
('c1','t031'),('c1','t039'),('c1','t034'),('c1','t061'),('c1','t062'),('c1','t001'),
('c2','t086'),('c2','t083'),('c2','t084'),('c2','t090'),('c2','t019'),('c2','t002'),
('c3','t059'),('c3','t064'),('c3','t074'),('c3','t041'),('c3','t075'),('c3','t023'),
('c4','t051'),('c4','t054'),('c4','t078'),('c4','t010'),('c4','t075'),('c4','t076'),('c4','t003'),
('c5','t022'),('c5','t021'),('c5','t024'),('c5','t030'),('c5','t056'),('c5','t005'),
('c6','t006'),('c6','t007'),('c6','t008'),('c6','t033'),('c6','t012'),('c6','t004');
