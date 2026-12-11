-- 0008：东方积木古城视觉重构的数据层配套（迁移只追加，不可修改已执行内容）。
-- 设计约束：
-- 1) 保留 ba-001..004 主键与全部外键关系，仅 UPDATE 文案/地址/照片/目录/券活动，历史领券与预约凭证不悬空；
-- 2) 金苹果健康站重新定位为健康生活方式养生亭院，移除体检/门诊/血压等医疗诊断表述，明确不提供医疗诊断；
-- 3) 附魔书屋更名为附魔书店；新增第 5 家种子商家 ba-005 红石铁馆健身工坊（fitness 类别，0.10.0 枚举追加）；
-- 4) 金额仍为 amount_minor 人民币分整数；JSON 结构以 TEXT 存储，仓储层负责解析与 DTO 映射。

-- ===== 四家种子商家：古城坊市文案重构（ID、owner_type、category、status、behavior 不变）=====
UPDATE business_agents SET
  brand = '方块灶老字号',
  location = 'Simcity 长乐坊食街 12 号',
  intro = '青砖灶膛、红木招牌的老字号饭馆，门口两串红灯笼入夜便暖黄透亮；开放式厨房柴火翻腾、蒸汽袅袅，院外摆着积木方桌长凳，招牌川湘小炒与创意家常菜辣度分三档可调。',
  photo_cards_json = '[{"color":"#c9604b","pattern":"roof","caption":"红木门头与大木招牌，红灯笼成双"},{"color":"#6abe30","pattern":"blocks","caption":"露天积木方桌长凳与开放式灶膛"}]',
  promotion = '工作日午市套餐第二份半价；生辰当月到店赠甜品拼盘一盏。',
  target_customers_json = '["美食探店","无辣不欢","朋友聚餐","烘焙甜品爱好者"]',
  updated_at = '2026-12-14T00:00:00.000Z'
WHERE id = 'ba-001';

UPDATE business_agents SET
  name = '附魔书店',
  brand = '拾光文化',
  location = 'Simcity 书香巷 7 号',
  intro = '黛瓦木窗的古建书店，院中一株老梧桐；橡木书架林立，卷轴与线装书并列，夜深时有几本附魔书泛着金光轻轻悬浮，茶香与书香在庭院里打转，每个角落都适合安静待一下午。',
  photo_cards_json = '[{"color":"#2b3a67","pattern":"star","caption":"浮光附魔书阅读长廊"},{"color":"#8b5a2b","pattern":"blocks","caption":"橡木书架与庭院手冲茶台"}]',
  promotion = '会员日全场正价图书 88 折；茶席沙龙套票含手冲茶一盏。',
  target_customers_json = '["读小说","读哲学书","咖啡冲煮","安静社交","写作爱好者"]',
  updated_at = '2026-12-14T00:00:00.000Z'
WHERE id = 'ba-002';

UPDATE business_agents SET
  location = 'Simcity 梨园大道 1 号',
  intro = '古戏楼外形与现代放映厅共生的积木影院：飞檐下挂着红石机关灯牌，门内海报林立，露天放映场的阶梯座位正对一方白玉银幕，昼夜皆有好戏，散场永远有话题。',
  photo_cards_json = '[{"color":"#24282c","pattern":"bubble","caption":"红石灯牌放映厅与复古戏楼门头"},{"color":"#9b7ede","pattern":"stripes","caption":"露天放映场阶梯座位与白玉银幕"}]',
  updated_at = '2026-12-14T00:00:00.000Z'
WHERE id = 'ba-003';

-- 金苹果健康站：类别机器标识仍为 hospital（历史数据兼容），展示层标签改为康养休闲，内容全面去医疗诊断化
UPDATE business_agents SET
  brand = '金苹果养生堂',
  location = 'Simcity 百草园 9 号',
  intro = '白墙青瓦的养生亭院，门楣悬一枚金苹果徽记；百草园里草本青翠，提供太极晨练、冥想调息与作息陪伴等健康生活方式活动，倡导好好吃饭、好好睡觉、好好运动。本站不提供任何医疗诊断或治疗，身体不适请前往专业医疗机构。',
  photo_cards_json = '[{"color":"#6abe30","pattern":"badge","caption":"金苹果徽记门厅与暖光木廊"},{"color":"#7fd4ff","pattern":"blocks","caption":"草本庭院晨练坪与冥想石台"}]',
  business_hours = '周一至周六 07:30–18:30',
  promotion = '首次健康生活方式评估免费；四季养生工坊限时开放，会员可优先留座。',
  target_customers_json = '["跑步瑜伽","规律作息","作息调理","舒展拉伸","健康饮食"]',
  updated_at = '2026-12-14T00:00:00.000Z'
WHERE id = 'ba-004';

-- ===== 种子目录：古城坊市化重写（保留 bac-001..012 主键，历史订单/券引用不悬空）=====
UPDATE ba_catalog_items SET name = '灶膛麻辣香锅', description = '招牌三档辣度香锅，青砖灶膛现炒，食材按积木格称重搭配。' WHERE id = 'bac-001';
UPDATE ba_catalog_items SET name = '田园时蔬沙拉', description = '轻食系列，油醋汁调配田园时蔬，适合午休快速补给。' WHERE id = 'bac-002';
UPDATE ba_catalog_items SET name = '庭院雅间预订', description = '灯笼雅间含桌游角，预订免服务费，消费到店结算。' WHERE id = 'bac-003';
UPDATE ba_catalog_items SET name = '线装独立刊物合辑', description = '城市独立刊物季度合辑，线装装帧，仅限门店与沙龙会员购买。' WHERE id = 'bac-004';
UPDATE ba_catalog_items SET name = '文学沙龙年卡', description = '全年沙龙优先席位加手冲茶券 12 张。' WHERE id = 'bac-005';
UPDATE ba_catalog_items SET name = '读书交流会席位', description = '每周主题读书会，席位免费需提前报名留座。' WHERE id = 'bac-006';
UPDATE ba_catalog_items SET name = '单人激光厅电影票', description = '激光厅普通场次，线上选座，开场前报昵称取票。' WHERE id = 'bac-007';
UPDATE ba_catalog_items SET name = '双人观影套餐', description = '两张电影票加爆米花与两杯汽水，古戏楼夜市同款。' WHERE id = 'bac-008';
UPDATE ba_catalog_items SET name = '导演见面会报名', description = '月度映后谈，报名免费凭票入场。' WHERE id = 'bac-009';
-- 健康站目录去医疗化：体检/门诊替换为养生工坊与作息陪伴，描述显式声明非医疗项目
UPDATE ba_catalog_items SET name = '四季养生工坊套票', description = '含太极晨练、冥想调息与草本茶会共四次活动；本项目为健康生活方式活动，非医疗诊断或治疗。', price_minor = 29800 WHERE id = 'bac-010';
UPDATE ba_catalog_items SET name = '安神助眠作息营', description = '四周作息陪伴与睡眠日记共修，帮助建立规律作息习惯；不含任何诊疗服务。', price_minor = 15800 WHERE id = 'bac-011';
UPDATE ba_catalog_items SET name = '周末养生茶话会席位', description = '公益养生茶话会，免费开放需预约留座。' WHERE id = 'bac-012';

-- ===== 种子券/活动：文案古城化与去医疗化（保留 bcp-001..008 主键与领券记录）=====
UPDATE ba_coupons SET description = '堂食单笔订单满 100 元可用，每桌限用一张，灯笼雅间同样适用。' WHERE id = 'bcp-001';
UPDATE ba_coupons SET title = '周末辣味品鉴会', description = '主厨带品三道新派川味，含饮品与风味投票环节，灶膛前排席位。' WHERE id = 'bcp-002';
UPDATE ba_coupons SET title = '茶席与文学主题沙龙', description = '手冲茶品鉴搭配短篇共读，会员享专属优惠。', discount_text = '套票 ¥68，会员 ¥58 并赠茶券' WHERE id = 'bcp-004';
UPDATE ba_coupons SET title = '养生工坊立减券', description = '四季养生工坊套票专用，不可与其他折扣叠加；本券不涉及任何医疗项目。', discount_text = '养生工坊立减 ¥50' WHERE id = 'bcp-007';
UPDATE ba_coupons SET title = '安神助眠分享会', description = '作息陪伴师分享睡眠习惯养成方法，现场免费草本茶品鉴；不提供医疗建议。', discount_text = '免费活动，预约留座' WHERE id = 'bcp-008';

-- ===== 第 5 家种子商家：红石铁馆健身工坊（古代武馆形制的健身工坊，fitness 类别）=====
INSERT INTO business_agents
  (id, owner_type, name, brand, logo_color, logo_pattern, category, location, intro,
   photo_cards_json, price_min, price_max, currency, business_hours, promotion,
   target_customers_json, contact, booking_methods_json, behavior_json, status, created_at, updated_at)
VALUES
  ('ba-005','seed','红石铁馆健身工坊','红石武道场','#e8553d','blocks','fitness','Simcity 演武场横街 5 号',
   '古代武馆形制的健身工坊：红柱青瓦的演武大厅配红石机关灯，院中木人桩、石锁与木质平台一字排开；晨练团课、力量训练与武道切磋在此交汇，纪律与汗水同样闪闪发光。',
   '[{"color":"#e8553d","pattern":"blocks","caption":"演武大厅木人桩与红石灯架"},{"color":"#8b5a2b","pattern":"stripes","caption":"露天晨练庭院与木质平台"}]',
   0,39800,'CNY','周一至周日 06:30–22:00','新客首节团课免费体验；月度挑战完赛赠定制木牌徽章。',
   '["健身撸铁","跑步","攀岩","拳击","飞盘","自律打卡"]','0571-8888-0505',
   '["在线预约","现场登记","团课报名"]',
   '{"autoIntro":true,"answerQuestions":true,"recommendProducts":true,"publishEvents":true,"offerCoupons":true,"acceptBookings":true,"trackStats":true}',
   'active','2026-12-14T00:00:00.000Z','2026-12-14T00:00:00.000Z');

INSERT INTO ba_catalog_items (id, ba_id, kind, name, description, price_minor, currency, tags_json, sort_order, created_at) VALUES
  ('bac-013','ba-005','product','石锁力量训练月卡','木坪力量区不限次训练，含石锁与木人桩基础指导。',12800,'CNY','["月卡","力量"]',1,'2026-12-14T00:00:00.000Z'),
  ('bac-014','ba-005','service','太极晨练团课','每周二四六清晨庭院团课，舒展调息，免费需报名。',0,'CNY','["团课","免费","太极"]',2,'2026-12-14T00:00:00.000Z'),
  ('bac-015','ba-005','product','武道切磋季卡','含季度团课、挑战席位与工坊储物柜。',39800,'CNY','["季卡","武道"]',3,'2026-12-14T00:00:00.000Z');

INSERT INTO ba_coupons (id, ba_id, kind, title, description, discount_text, event_start_at, event_end_at, capacity, status, sort_order, created_at) VALUES
  ('bcp-009','ba-005','coupon','新客体验券','首节私教指导课 0 元体验，含体态评估与训练建议。','首节私教 0 元体验','','',NULL,'active',1,'2026-12-14T00:00:00.000Z'),
  ('bcp-010','ba-005','event','冬季木人桩挑战赛','限时三项全能挑战：石锁、木人桩与庭院冲刺，完赛发定制木牌徽章。','报名费 ¥39，完赛赠木牌徽章','2026-12-27T09:00:00.000Z','2026-12-27T12:00:00.000Z',24,'active',2,'2026-12-14T00:00:00.000Z');
