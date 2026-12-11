-- Simcity_network 商业化模块（阶段一：数字资产商城 + VIP 会员 + 统一订单与 Mock 支付）
-- 迁移只追加，不可修改已执行内容。金额一律使用 amount_minor（人民币分）整数存储。
-- 支付通道当前只有 mock（显式模拟，不产生真实扣款）；waffo 适配位见 payment_transactions.channel 注释。

-- 数字资产商品目录：平台官方商品与未来 UGC 创作者商品共用一张表
CREATE TABLE shop_assets (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,             -- agent 形象资产 | scene 场景资产 | social_fx 社交特效
  slot TEXT NOT NULL,                 -- 装备槽：同槽位仅可装备一件
  rarity TEXT NOT NULL DEFAULT 'common', -- common | rare | epic | limited
  price_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  preview_color TEXT NOT NULL DEFAULT '#6abe30',
  preview_pattern TEXT NOT NULL DEFAULT 'blocks', -- blocks | stripes | star | bubble | roof | badge
  season_tag TEXT NOT NULL DEFAULT '',          -- 季节/限定标签，空串表示常驻
  available_from TEXT,                -- 限时售卖窗口起（ISO 字符串），NULL 表示不限制
  available_to TEXT,                  -- 限时售卖窗口止（ISO 字符串），NULL 表示不限制
  duration_days INTEGER,              -- 限时使用商品的有效天数；NULL 表示永久
  creator_type TEXT NOT NULL DEFAULT 'platform', -- platform | creator（UGC 预留）
  creator_id TEXT NOT NULL DEFAULT '',
  review_status TEXT NOT NULL DEFAULT 'approved', -- pending_review | approved | rejected（UGC 审核预留）
  status TEXT NOT NULL DEFAULT 'on_sale', -- on_sale | off_sale
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_shop_assets_category ON shop_assets(category, sort_order);
CREATE INDEX idx_shop_assets_status ON shop_assets(status);

-- 用户库存：购买成功后写入；同用户同商品唯一，重复购买在服务端拦截
CREATE TABLE user_inventory (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  asset_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  equipped INTEGER NOT NULL DEFAULT 0,
  acquired_at TEXT NOT NULL,
  expires_at TEXT,                    -- 限时商品到期时间；NULL 表示永久归属
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (profile_id, asset_id),
  FOREIGN KEY (profile_id) REFERENCES profiles(id)
);
CREATE INDEX idx_user_inventory_profile ON user_inventory(profile_id, equipped);

-- VIP 会员状态：每个居民一行，无记录视为免费用户
CREATE TABLE vip_memberships (
  profile_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free',       -- free | lifetime
  status TEXT NOT NULL DEFAULT 'active',   -- active | expired
  source_order_id TEXT NOT NULL DEFAULT '',
  activated_at TEXT NOT NULL DEFAULT '',
  expires_at TEXT,                         -- 终身会员为 NULL；月/年订阅预留
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (profile_id) REFERENCES profiles(id)
);

-- 统一订单：数字资产购买与 VIP 开通共用，订单类型为后续广告/商家/活动订单预留枚举
CREATE TABLE commerce_orders (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  order_type TEXT NOT NULL,           -- asset_purchase | vip_purchase（预留 ad_order | merchant_service | event_registration）
  subject_id TEXT NOT NULL,           -- 商品 ID 或会员方案 ID
  title_snapshot TEXT NOT NULL,       -- 下单时的商品/方案名快照
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  status TEXT NOT NULL DEFAULT 'pending', -- pending | paid | failed | cancelled | refunded | partially_refunded
  channel TEXT NOT NULL DEFAULT 'mock',   -- mock | waffo（当前仅 mock 已实现）
  idempotency_key TEXT NOT NULL UNIQUE,   -- 防重复下单/重复扣款的业务幂等键
  price_snapshot_json TEXT NOT NULL DEFAULT '{}',
  fulfilled INTEGER NOT NULL DEFAULT 0,    -- 权益是否已发放（库存/会员），仅支付成功事务内置 1
  fail_reason TEXT NOT NULL DEFAULT '',
  paid_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (profile_id) REFERENCES profiles(id)
);
CREATE INDEX idx_commerce_orders_profile ON commerce_orders(profile_id, created_at);
CREATE INDEX idx_commerce_orders_status ON commerce_orders(profile_id, status);

-- 支付交易流水：一次订单可对应多次尝试（失败后可再次支付），完整记录模拟渠道结果
CREATE TABLE payment_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'pay',   -- pay | refund
  channel TEXT NOT NULL DEFAULT 'mock',
  status TEXT NOT NULL,                   -- succeeded | failed | cancelled
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  external_ref TEXT NOT NULL DEFAULT '',  -- mock 通道生成的模拟凭据；waffo 接入后存 PAY_xxx
  request_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES commerce_orders(id)
);
CREATE INDEX idx_payment_transactions_order ON payment_transactions(order_id, created_at);

-- 退款申请：模拟通道不自动退款，审核后台在后续阶段交付
CREATE TABLE refund_requests (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested', -- requested | approved | rejected
  review_note TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES commerce_orders(id)
);
CREATE INDEX idx_refund_requests_order ON refund_requests(order_id);
-- 同一订单只允许存在一条待处理申请
CREATE UNIQUE INDEX idx_refund_open_once ON refund_requests(order_id) WHERE status = 'requested';

-- 商业化偏好：个性化推荐开关等；商业画像与社交匹配画像权限隔离
CREATE TABLE commerce_settings (
  profile_id TEXT PRIMARY KEY,
  personalized_recommendations INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (profile_id) REFERENCES profiles(id)
);

-- 种子商品：15 件平台官方数字资产，覆盖三大分类、四个稀有度与限定/限时形态
INSERT INTO shop_assets
  (id, sku, name, description, category, slot, rarity, price_minor, currency, preview_color, preview_pattern, season_tag, available_from, available_to, duration_days, creator_type, creator_id, review_status, status, sort_order, created_at, updated_at)
VALUES
  ('a001','SKU-AGENT-OUTFIT-01','草方块卫衣','像素风草绿卫衣，日常出街基础款。','agent','outfit','common',600,'CNY','#6abe30','blocks','',NULL,NULL,NULL,'platform','','approved','on_sale',1,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a002','SKU-AGENT-HAIR-01','潮流像素短发','利落的像素短发，适合所有脸型。','agent','hair','common',500,'CNY','#8b5a2b','stripes','',NULL,NULL,NULL,'platform','','approved','on_sale',2,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a003','SKU-AGENT-EMOTE-01','挥手打招呼动画','见面时挥动像素小手，社交破冰必备。','agent','emote','common',800,'CNY','#7fd4ff','star','',NULL,NULL,NULL,'platform','','approved','on_sale',3,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a004','SKU-AGENT-ACCESSORY-01','皇冠头饰','金色小皇冠，派对焦点身份标识。','agent','accessory','rare',2880,'CNY','#f7d54d','badge','',NULL,NULL,NULL,'platform','','approved','on_sale',4,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a005','SKU-AGENT-OUTFIT-02','钻石护甲套装','钻石光泽铠甲，硬核玩家的史诗外观。','agent','outfit','epic',3200,'CNY','#46d3d4','blocks','',NULL,NULL,NULL,'platform','','approved','on_sale',5,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a006','SKU-AGENT-OUTFIT-03','新春限定唐装','春节限定红色唐装，仅节日季返场售卖。','agent','outfit','limited',2880,'CNY','#e84a39','stripes','春节限定',NULL,NULL,NULL,'platform','','approved','on_sale',6,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a007','SKU-SCENE-HOUSE-01','红砖小屋外观','温暖红砖外墙，新手屋主的第一套皮肤。','scene','house_exterior','common',1200,'CNY','#c9604b','roof','',NULL,NULL,NULL,'platform','','approved','on_sale',7,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a008','SKU-SCENE-WALL-01','星空壁纸','深蓝夜空繁星壁纸，装饰你的小屋内墙。','scene','wallpaper','rare',700,'CNY','#2b3a67','star','',NULL,NULL,NULL,'platform','','approved','on_sale',8,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a009','SKU-SCENE-FURN-01','橡木家具套装','一套橡木桌椅与书柜，小屋氛围立刻成型。','scene','furniture','common',900,'CNY','#a0763f','blocks','',NULL,NULL,NULL,'platform','','approved','on_sale',9,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a010','SKU-SCENE-HOUSE-02','云端城堡外观','漂浮在云上的史诗城堡，邻居一眼记住你。','scene','house_exterior','epic',6800,'CNY','#dfe9f5','roof','',NULL,NULL,NULL,'platform','','approved','on_sale',10,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a011','SKU-SCENE-GARDEN-01','冬日庭院花园','雪地庭院与冰灯装饰，冬季限时上架。','scene','garden','rare',1600,'CNY','#bfe3f0','blocks','冬季限定','2027-01-01T00:00:00.000Z','2027-02-01T00:00:00.000Z',NULL,'platform','','approved','on_sale',11,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a012','SKU-SOCIAL-BUBBLE-01','钻石聊天气泡','消息包裹在钻石气泡里，聊天自带高光。','social_fx','chat_bubble','rare',1000,'CNY','#7fe0e1','bubble','',NULL,NULL,NULL,'platform','','approved','on_sale',12,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a013','SKU-SOCIAL-ENTRANCE-01','红毯入场动画','进入场所时红毯展开，史诗级出场特效。','social_fx','entrance_fx','epic',2600,'CNY','#d94f6f','stripes','',NULL,NULL,NULL,'platform','','approved','on_sale',13,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a014','SKU-SOCIAL-BADGE-01','金色城市身份标识','名字旁的金色铭牌，城市老居民象征。','social_fx','city_badge','common',1200,'CNY','#f2c14e','badge','',NULL,NULL,NULL,'platform','','approved','on_sale',14,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
  ('a015','SKU-SOCIAL-NAMECARD-01','樱花季限定名片','樱花飘落动态名片，30 天限时使用。','social_fx','namecard','limited',1500,'CNY','#f4a7c0','bubble','樱花季限定',NULL,NULL,30,'platform','','approved','on_sale',15,'2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z');
