-- 0004：Business Agent 商家实体与 Auto B2P Trade 商业化阶段二。
-- 迁移只追加，不可修改已执行内容；本文件在工作台下次打开时自动应用。
-- 设计约束：Agent 不允许自动下单/支付/承诺消费；预约与领券只记录本地业务行，不产生任何交易流水。
-- 金额沿用 amount_minor 人民币分整数；JSON 结构以 TEXT 存储，仓储层负责解析与 DTO 映射。

-- 商家数字化实体（Business Agent 档案）：seed=平台虚构 4 家，merchant=用户在入驻表单创建
CREATE TABLE business_agents (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL DEFAULT 'merchant',   -- seed | merchant
  name TEXT NOT NULL,                            -- 商家名称
  brand TEXT NOT NULL DEFAULT '',                -- 品牌
  logo_color TEXT NOT NULL DEFAULT '#f2c14e',    -- 像素 Logo 配色（无外部图片资源）
  logo_pattern TEXT NOT NULL DEFAULT 'badge',    -- blocks | stripes | star | bubble | roof | badge
  category TEXT NOT NULL,                        -- restaurant | bookstore | cinema | hospital | cafe | life_service
  venue_id TEXT NOT NULL,                        -- 入驻街区（四大场所之一），决定地图落点与对话话题
  location TEXT NOT NULL DEFAULT '',             -- 地理位置
  intro TEXT NOT NULL DEFAULT '',                -- 店铺介绍
  photo_cards_json TEXT NOT NULL DEFAULT '[]',   -- 像素店铺照片卡片 [{color,pattern,caption}]
  price_min INTEGER NOT NULL DEFAULT 0,          -- 价格区间下限（分）
  price_max INTEGER NOT NULL DEFAULT 0,          -- 价格区间上限（分）
  currency TEXT NOT NULL DEFAULT 'CNY',
  business_hours TEXT NOT NULL DEFAULT '',       -- 营业时间
  promotion TEXT NOT NULL DEFAULT '',            -- 促销信息
  target_customers_json TEXT NOT NULL DEFAULT '[]', -- 目标客户群体（字符串数组）
  contact TEXT NOT NULL DEFAULT '',              -- 联系方式
  booking_methods_json TEXT NOT NULL DEFAULT '[]',  -- 预约方式（字符串数组）
  behavior_json TEXT NOT NULL DEFAULT '{}',      -- BA 行为开关（7 项布尔配置）
  status TEXT NOT NULL DEFAULT 'active',         -- active | paused（暂停营业，不删除）
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_business_agents_venue ON business_agents(venue_id);
CREATE INDEX idx_business_agents_status ON business_agents(status);

-- 商品和服务目录
CREATE TABLE ba_catalog_items (
  id TEXT PRIMARY KEY,
  ba_id TEXT NOT NULL,
  kind TEXT NOT NULL,                            -- product | service
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_minor INTEGER NOT NULL DEFAULT 0,        -- 0 表示免费/到店议价
  currency TEXT NOT NULL DEFAULT 'CNY',
  tags_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (ba_id) REFERENCES business_agents(id)
);
CREATE INDEX idx_ba_catalog_ba ON ba_catalog_items(ba_id, sort_order);

-- 优惠券和线下活动（kind 区分；capacity 为 NULL 表示不限名额）
CREATE TABLE ba_coupons (
  id TEXT PRIMARY KEY,
  ba_id TEXT NOT NULL,
  kind TEXT NOT NULL,                            -- coupon | event
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  discount_text TEXT NOT NULL DEFAULT '',        -- 优惠说明，如“满 ¥100 减 ¥20”
  event_start_at TEXT NOT NULL DEFAULT '',       -- 活动起止（ISO 字符串），优惠券可为空
  event_end_at TEXT NOT NULL DEFAULT '',
  capacity INTEGER,
  status TEXT NOT NULL DEFAULT 'active',         -- active | paused | ended
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (ba_id) REFERENCES business_agents(id)
);
CREATE INDEX idx_ba_coupons_ba ON ba_coupons(ba_id, sort_order);

-- 领券/报名记录：同一居民对同一券仅可领取一次
CREATE TABLE ba_coupon_claims (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL,
  ba_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (coupon_id, profile_id),
  FOREIGN KEY (coupon_id) REFERENCES ba_coupons(id),
  FOREIGN KEY (profile_id) REFERENCES profiles(id)
);
CREATE INDEX idx_ba_coupon_claims_ba ON ba_coupon_claims(ba_id);

-- 收藏商家
CREATE TABLE ba_favorites (
  ba_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (ba_id, profile_id),
  FOREIGN KEY (ba_id) REFERENCES business_agents(id),
  FOREIGN KEY (profile_id) REFERENCES profiles(id)
);

-- BA 对话：scene=进入场景的店铺对话（30 轮上限，BA 主动开场）；b2p=PA 与 BA 的 Auto B2P 自主沟通（8 条消息上限）
CREATE TABLE ba_conversations (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                            -- scene | b2p
  ba_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  rounds INTEGER NOT NULL DEFAULT 0,
  max_rounds INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',         -- active | completed
  engine TEXT NOT NULL DEFAULT 'local',          -- llm | local
  topic TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_ba_conversations_profile ON ba_conversations(profile_id, updated_at);
CREATE INDEX idx_ba_conversations_ba ON ba_conversations(ba_id);

CREATE TABLE ba_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_kind TEXT NOT NULL,                     -- ba | pa | user
  speaker_name TEXT NOT NULL,
  content TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_ba_messages_conversation ON ba_messages(conversation_id, round, created_at);

-- Auto B2P Trade 商机：PA 与 BA 自主沟通后待真人确认的推荐，Step 4 的全部用户动作收敛为 status
CREATE TABLE b2p_opportunities (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  ba_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  coupon_id TEXT NOT NULL DEFAULT '',            -- 推荐关联的优惠券/活动，可为空
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  match_score INTEGER NOT NULL DEFAULT 0,
  reasons_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',        -- pending | viewed | favorited | coupon_claimed | booked | ignored | blocked
  invite_citizen_id TEXT NOT NULL DEFAULT '',    -- 邀请匹配对象共同参加（本地模拟，不代表真实送达）
  invite_created_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_b2p_opportunities_profile ON b2p_opportunities(profile_id, created_at);

-- 预约与活动报名：仅记录预约关系，不生成订单、不触发支付
CREATE TABLE ba_bookings (
  id TEXT PRIMARY KEY,
  ba_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  coupon_id TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  contact_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested',      -- requested | confirmed | cancelled
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_ba_bookings_ba ON ba_bookings(ba_id, created_at);
CREATE INDEX idx_ba_bookings_profile ON ba_bookings(profile_id, created_at);

-- 客户互动事件流：经营台统计客户互动与转化的唯一事实来源
CREATE TABLE ba_interactions (
  id TEXT PRIMARY KEY,
  ba_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  event_type TEXT NOT NULL,                      -- scene_start | b2p_run | agent_view | favorite | unfavorite | coupon_claim | booking_create | invite | ignore | block
  ref_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_ba_interactions_ba ON ba_interactions(ba_id, created_at);

-- ===== 4 个虚构种子 Business Agent（餐厅/书店/电影院/医院），行为开关全开 =====
INSERT INTO business_agents
  (id, owner_type, name, brand, logo_color, logo_pattern, category, venue_id, location, intro,
   photo_cards_json, price_min, price_max, currency, business_hours, promotion,
   target_customers_json, contact, booking_methods_json, behavior_json, status, created_at, updated_at)
VALUES
  ('ba-001','seed','方块灶餐厅','红石餐饮连锁','#e84a39','roof','restaurant','restaurant','Simcity 风味街 12 号（风味餐厅街区一层）',
   '主打川湘小炒与创意家常菜的像素风餐厅，红石电路恒温灶台，辣度分三档可调，餐桌旁就是城市社交剧场。',
   '[{"color":"#c9604b","pattern":"roof","caption":"红砖门头与霓虹像素招牌"},{"color":"#6abe30","pattern":"blocks","caption":"草方块主题卡座与开放式厨房"}]',
   3200,12800,'CNY','周一至周日 10:30–22:00','工作日午餐套餐第二份半价；生日当月到店送甜品拼盘。',
   '["美食探店","无辣不欢","朋友聚餐","烘焙甜品爱好者"]','0571-8888-0101',
   '["电话预约","在线预约","到店排队"]',
   '{"autoIntro":true,"answerQuestions":true,"recommendProducts":true,"publishEvents":true,"offerCoupons":true,"acceptBookings":true,"trackStats":true}',
   'active','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('ba-002','seed','附魔书屋','拾光文化','#46d3d4','star','bookstore','bookstore','Simcity 书香巷 7 号（拾光书店街区二层）',
   '独立书店与文学沙龙空间，新书首发展、读诗会与手冲咖啡吧台共生，每个角落都适合安静地待一下午。',
   '[{"color":"#2b3a67","pattern":"star","caption":"星空顶阅读长廊"},{"color":"#8b5a2b","pattern":"blocks","caption":"橡木书架与咖啡吧台"}]',
   2800,19800,'CNY','周一至周日 09:30–21:30','会员日全场图书 88 折；沙龙套票含手冲咖啡一杯。',
   '["读小说","读哲学书","咖啡冲煮","安静社交","写作爱好者"]','0571-8888-0202',
   '["在线预约","活动报名","到店登记"]',
   '{"autoIntro":true,"answerQuestions":true,"recommendProducts":true,"publishEvents":true,"offerCoupons":true,"acceptBookings":true,"trackStats":true}',
   'active','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('ba-003','seed','红石影院','星幕影业','#9b7ede','bubble','cinema','cinema','Simcity 星幕大道 1 号（星幕电影院街区主厅）',
   '4K 激光厅与像素露天放映场并存，主打口碑片复映、导演剪辑版专场与影迷见面会，散场永远有话题。',
   '[{"color":"#24282c","pattern":"bubble","caption":"激光放映厅与复古灯牌"},{"color":"#9b7ede","pattern":"stripes","caption":"露天放映场阶梯座位"}]',
   3500,8800,'CNY','周一至周日 10:00–24:00','双人观影套餐含爆米花与汽水；周二会员日全场特价。',
   '["电影爱好者","剧本杀","约会社交","影像创作者"]','0571-8888-0303',
   '["在线选座","电话订票","现场购票"]',
   '{"autoIntro":true,"answerQuestions":true,"recommendProducts":true,"publishEvents":true,"offerCoupons":true,"acceptBookings":true,"trackStats":true}',
   'active','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('ba-004','seed','金苹果健康站','暖阳医疗','#6abe30','badge','hospital','hospital','Simcity 暖阳路 9 号（暖阳医院街区门诊侧楼）',
   '社区健康管理站，提供例行体检、睡眠咨询与运动康复指导，金苹果会员享有持续健康档案追踪。',
   '[{"color":"#6abe30","pattern":"badge","caption":"明亮的预检分诊大厅"},{"color":"#7fd4ff","pattern":"blocks","caption":"运动康复指导室"}]',
   0,59800,'CNY','周一至周六 08:30–18:00','首次健康评估免费；年度体检套餐限时立减。',
   '["跑步瑜伽","规律作息","亚健康管理","运动康复","健康饮食"]','0571-8888-0404',
   '["在线预约","电话预约","现场取号"]',
   '{"autoIntro":true,"answerQuestions":true,"recommendProducts":true,"publishEvents":true,"offerCoupons":true,"acceptBookings":true,"trackStats":true}',
   'active','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z');

-- 种子商品/服务目录
INSERT INTO ba_catalog_items (id, ba_id, kind, name, description, price_minor, currency, tags_json, sort_order, created_at) VALUES
  ('bac-001','ba-001','product','红石麻辣香锅','招牌三档辣度香锅，食材按像素格称重搭配。',6800,'CNY','["招牌","辣味"]',1,'2026-12-01T00:00:00.000Z'),
  ('bac-002','ba-001','product','草方块田园沙拉','轻食系列，搭配油醋汁，适合午休快速补给。',3200,'CNY','["轻食","素食友好"]',2,'2026-12-01T00:00:00.000Z'),
  ('bac-003','ba-001','service','四人包厢预订','主题包厢含桌游角，预订免服务费，消费到店结算。',0,'CNY','["包厢","聚餐"]',3,'2026-12-01T00:00:00.000Z'),
  ('bac-004','ba-002','product','独立杂志合辑','城市独立刊物季度合辑，仅限门店与沙龙会员购买。',2800,'CNY','["刊物","限定"]',1,'2026-12-01T00:00:00.000Z'),
  ('bac-005','ba-002','product','文学沙龙年卡','全年沙龙优先席位 + 手冲咖啡券 12 张。',19800,'CNY','["年卡","会员"]',2,'2026-12-01T00:00:00.000Z'),
  ('bac-006','ba-002','service','读书交流会席位','每周主题读书会，席位免费需提前报名。',0,'CNY','["沙龙","免费"]',3,'2026-12-01T00:00:00.000Z'),
  ('bac-007','ba-003','product','单人激光厅电影票','4K 激光厅普通场次，线上选座。',4500,'CNY','["电影票","单人"]',1,'2026-12-01T00:00:00.000Z'),
  ('bac-008','ba-003','product','双人观影套餐','两张电影票 + 爆米花 + 两杯汽水。',8800,'CNY','["套餐","约会"]',2,'2026-12-01T00:00:00.000Z'),
  ('bac-009','ba-003','service','导演见面会报名','月度映后谈，报名免费凭票入场。',0,'CNY','["映后谈","免费"]',3,'2026-12-01T00:00:00.000Z'),
  ('bac-010','ba-004','product','基础体检套餐','含血常规、代谢与基础影像检查，报告当日可取。',29800,'CNY','["体检","套餐"]',1,'2026-12-01T00:00:00.000Z'),
  ('bac-011','ba-004','product','睡眠咨询门诊','一对一作息评估与四周改善计划。',15800,'CNY','["睡眠","咨询"]',2,'2026-12-01T00:00:00.000Z'),
  ('bac-012','ba-004','service','周末健康讲座席位','公益健康讲座，免费开放需预约。',0,'CNY','["讲座","免费"]',3,'2026-12-01T00:00:00.000Z');

-- 种子优惠券与线下活动
INSERT INTO ba_coupons (id, ba_id, kind, title, description, discount_text, event_start_at, event_end_at, capacity, status, sort_order, created_at) VALUES
  ('bcp-001','ba-001','coupon','满减优惠券','堂食单笔订单满 100 元可用，每桌限用一张。','满 ¥100 减 ¥20','','',NULL,'active',1,'2026-12-01T00:00:00.000Z'),
  ('bcp-002','ba-001','event','周末辣味品鉴会','主厨带品三道新派川味，含饮品与风味投票环节。','品鉴票价 ¥88，含三菜一饮品','2026-12-19T11:00:00.000Z','2026-12-19T13:30:00.000Z',20,'active',2,'2026-12-01T00:00:00.000Z'),
  ('bcp-003','ba-002','coupon','图书 88 折券','门店全场正价图书可用，会员日可叠加其他权益。','正价图书 88 折','','',NULL,'active',1,'2026-12-01T00:00:00.000Z'),
  ('bcp-004','ba-002','event','咖啡与文学主题沙龙','手冲咖啡品鉴搭配短篇共读，会员享专属优惠。','套票 ¥68，会员 ¥58 并赠咖啡券','2026-12-20T14:00:00.000Z','2026-12-20T16:00:00.000Z',16,'active',2,'2026-12-01T00:00:00.000Z'),
  ('bcp-005','ba-003','coupon','双人套餐立减券','双人观影套餐专用，在线选座时自动备注。','双人套餐立减 ¥10','','',NULL,'active',1,'2026-12-01T00:00:00.000Z'),
  ('bcp-006','ba-003','event','午夜复映场《像素人生》','胶片质感复映场次，限一晚一场，映后自由讨论。','票价 ¥35，含纪念票根','2026-12-26T22:30:00.000Z','2026-12-27T00:45:00.000Z',30,'active',2,'2026-12-01T00:00:00.000Z'),
  ('bcp-007','ba-004','coupon','体检套餐立减券','年度基础体检套餐专用，不可与其他折扣叠加。','体检套餐立减 ¥50','','',NULL,'active',1,'2026-12-01T00:00:00.000Z'),
  ('bcp-008','ba-004','event','睡眠管理公益讲座','医生主讲作息与睡眠改善，现场免费血压测量。','免费活动，预约留座','2026-12-21T10:00:00.000Z','2026-12-21T11:30:00.000Z',25,'active',2,'2026-12-01T00:00:00.000Z');
