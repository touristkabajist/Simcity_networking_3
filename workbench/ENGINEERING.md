# Simcity_network 工程约定

## 入口与模块职责

- `src/server/index.ts` 只负责组装：创建 WorkbenchServer 并注册全部路由后监听。
- `src/server/*-route.ts` 按业务域拆分路由：boot（首屏聚合）、onboarding（三问入驻）、profile（画像/隐私/状态/模型）、city（实时地图快照、商业街区与市民只读/公开资料）、chat（市民维度三模式对话生命周期）、match（缘分匹配）、model（宿主模型目录）、app（应用信息）、shop（商城目录与库存装备）、vip（会员状态与方案）、order（统一下单/Mock 结算/取消/退款申请）、wallet（钱包聚合与商业偏好、Token 计量台账的年月日筛选与批量删除）、business（Business Agent 商家档案/场景对话/领券收藏/预约/Auto B2P 匹配与商机转化/经营统计）。
- `src/server/data/` 是唯一访问 SQLite 的层：`profile-repo`（画像、同意记录、标签关联）、`citizen-repo`（种子市民与标签）、`chat-repo`（对话与消息，含通道模式与市民维度历史查询）、`shop-repo`（商品目录与用户库存）、`commerce-repo`（订单、交易流水、退款、会员状态与商业偏好）、`token-repo`（Token 消耗台账：年月日过滤下推 SQL、批量删除、筛选年月选项）、`business-repo`（Business Agent 十张表的唯一访问层：商家档案/目录/券/收藏/对话/商机/预约/互动统计，行结构 snake_case 在此映射为契约 DTO camelCase）。行结构（snake_case）在此映射为契约 DTO（camelCase），SQLite 输出统一经 `as unknown as` 双重断言收窄。
- `src/server/services/` 承载业务规则：`tag-engine`（确定性自动标签，别名+子串匹配）、`astrology`（西方星座元素、生肖年柱五行、六合六冲）、`matching`（标签 Jaccard + 八字 + 星盘加权）、`llm`（模型目录缓存/解析/安全调用包装）、`portrait`（画像生成）、`chat-engine`（市民社交对话生成、本地降级脚本与 r2r 本地模拟真人回复）、`ba-topics`（按商家类别推导场景话题的纯常量映射）、`commerce-rules`（金额格式化、售卖窗口、购买资格、订单状态机等纯函数）、`vip-plans`（终身会员方案与权益矩阵静态配置）、`payment-mock`（本地模拟结算与 ID 生成，无网络请求）、`b2p-matching`（B2P 兴趣关键词/标签重合评分与确定性排序纯函数，不访问数据库）、`ba-engine`（BA 主动开场、场景托管/真人对话与 B2P 自主沟通的 LLM 包装及本地确定性降级脚本）、`token-meter`（Token 计量纯函数：宿主 usage 安全读取、本地文本估算、台账汇总与日期工具，不访问数据库或网络）。
- `src/contracts/simcity.ts` 与 `src/contracts/monetization.ts` 是浏览器与服务端共用的 DTO 与运行时类型守卫；`src/contracts/business.ts` 承载 Business Agent 全量枚举、DTO 与请求守卫（含 30 轮场景上限常量 `BA_MAX_ROUNDS` 与 8 条消息 B2P 上限 `B2P_MAX_ROUNDS`），`src/contracts/business-sim.ts` 是浏览器侧 BA 地图固定落点与在场模式轮换纯函数（店铺不游走，按哈希选街区网格槽位；种子商家在场模式按时间桶确定性洗牌）；`src/contracts/city-sim.ts` 是双方共用的城市实时模拟纯函数（PA 位置插值、本人在线轮换、玩家本人位置推导、地图快照聚合与唯一商业街区矩形常量），`src/contracts/presence-sim.ts` 是商铺在场模拟纯函数（PA 游走/入座/对话三态与所在店铺的时间桶哈希推导），不导入任何服务端/宿主模块，浏览器可直接引用作为接口失败时的本地降级。HTTP/JSON 一律按 unknown 校验后再访问字段，浏览器侧不导入任何 Node 或 Host SDK。
- `src/ui/` 为 React 页面：`App.tsx` 负责启动引导与视图切换（所有 Hook 位于 early return 之前），`components/` 按页面拆分（含实时 `CityMap`、`CitizenModal` 公开资料弹窗、`CitizenChatPanel` 三模式聊天、`ShopPanel`/`VipPanel`/`WalletPanel`（内含 `TokenMeterPanel` 计量台账）/`CheckoutModal`/`AssetPreview`/`TryOnModal`），`api.ts` 是页面唯一数据出口（经 `page.fetch` 调用本 App API），`chat-format.ts` 维护通道模式文案，`commerce-api.ts` 封装商业化端点与错误文案，`business-api.ts` 封装 Business Agent 与 B2P 端点，`commerce-format.ts` 维护浏览器侧金额/枚举中文格式，`business-format.ts` 维护商家类别/券种/商机状态/行为开关中文标签与价格区间格式化，`messages.ts` 维护通用文案，默认中文。

## 持久化对象（data.sqlite，迁移只追加）

- `profiles`：本机唯一居民（id 固定 `me`）的三问原文、画像摘要、隐私 JSON、在线状态、社交模式、模型偏好与协议签署信息。
- `consent_log`：协议签署审计记录。
- `tag_catalog` / `profile_tags` / `citizen_tags`：105 个标签字典（高校类 + 十大爱好类）、用户标签（默认仅自己可见）与市民标签。
- `citizens`：6 位虚构种子市民（数字孪生体），含 persona JSON；去场所化后不再归属任何场所，在全城范围自由游走。
- `conversations` / `messages`：市民社交对话（auto/human 两种模式、30 轮上限、引擎标记 llm/local）与逐条消息，话题统一落 `SOCIAL_TOPIC='日常社交'` 常量。
- 迁移 `0002_monetization.sql`（只追加）：`shop_assets`（15 件种子商品，含分类/槽位/稀有度/限时窗口/限时使用天数/UGC 审核预留字段）、`user_inventory`（同用户同商品唯一，装备槽互斥）、`vip_memberships`（无记录即免费用户）、`commerce_orders`（统一订单，幂等键唯一索引，六态状态机）、`payment_transactions`（一次订单多次尝试的完整流水）、`refund_requests`（同订单仅一条 requested 唯一索引）、`commerce_settings`（个性化推荐开关，商业画像与社交画像隔离）。金额一律 `amount_minor` 人民币分整数。
- 迁移 `0003_city_map_chat.sql`（只追加）：`conversations` 增加 `channel_mode` 列（`a2a`/`r2a`/`r2r`，默认 `a2a` 回填历史行，原 `mode` 列 auto/human 语义不变）与市民维度索引 `idx_conversations_citizen`。PA 实时位置与本人在线状态不写库，由 `contracts/city-sim.ts` 按当前时间确定性推导。
- 迁移 `0004_business_agents.sql`（只追加）：Business Agent 阶段二十张表——`business_agents`（商家数字化实体，7 项行为开关以 JSON 存储）、`ba_catalog_items`（商品/服务目录）、`ba_coupons` 与 `ba_coupon_claims`（优惠券/线下活动与领取记录，券+居民唯一约束防重领）、`ba_favorites`（收藏）、`ba_conversations` 与 `ba_messages`（BA 场景对话与 B2P 沟通）、`b2p_opportunities`（待真人确认推荐，七态状态机）、`ba_bookings`（预约/报名，三态）、`ba_interactions`（互动事件流，经营统计唯一事实来源）；内置 4 个种子 BA（方块灶餐厅/附魔书屋/红石影院/金苹果健康站），各含 3 条目录、1 券 1 活动、2 张像素照片与全开的行为配置。
- 迁移 `0005_ba_conversation_mode.sql`（只追加）：`ba_conversations` 追加 `mode` 列（`auto`/`human`，默认 `auto` 回填）；0004 已被 Host 检查登记不可原地修改，故以 ALTER 补齐通道语义，b2p 沟通固定 `auto`。
- 迁移 `0006_token_usage.sql`（只追加）：`token_usage_records` 台账表（`record_date` 等值列 + `created_at` 双索引，含 24 条跨 2026 年 10-12 月、覆盖四种业务场景与两种计量来源的种子数据）；PA 实时位置与本人在线状态不写库的既有原则不变，Token 计量为显式审计台账，每轮对话/每次画像生成落一条。
- 迁移 `0007_drop_venue_columns.sql`（只追加）：去场所化收尾——先 `DROP INDEX IF EXISTS idx_citizens_venue` 与 `idx_business_agents_venue`，再 `ALTER TABLE ... DROP COLUMN` 移除 `citizens`/`conversations`/`business_agents` 三表的 `venue_id` 列；三列均无外键与触发器依赖，原地执行且保留其余数据，已在临时库全量迁移链试跑验证。

## 外部副作用与降级策略

- 唯一外部调用是 Host LLM 能力（`manifest.capabilities: ["llm"]`）：`listModels` 解析模型目录，`generateText` 生成画像，`generateObject` 生成托管对话轮次。计费与账号由 Floatboat 宿主管理，App 不持有任何供应商密钥。
- 默认模型 `doubao-seed-evolving`，用户可在画像页切换宿主目录中的其他文本模型；解析顺序为「用户偏好 → doubao-seed-evolving → 宿主默认文本模型」。
- 任何 LLM 失败（含积分不足 HOST_CREDITS_EXHAUSTED、目录不可用）都捕获并降级到确定性本地引擎，响应中以 `engine: 'local'` 标记，业务流程不阻塞、不自动重试。
- 无网络请求、无第三方依赖、无文件资源写入；照片艺术化、语音等能力未启用。

## 关键业务规则

- 未签署数据协议（consent=false）不能入驻；重复入驻返回 `ONBOARDING_DUPLICATE`。
- 单场对话服务端强制不超过 30 轮，超限返回 `CONVERSATION_ROUND_LIMIT`；auto 模式只允许轮次推进，human 模式只允许真人发言。
- 资料每次保存后重算自动标签（手工标签保留）；标签默认 `is_public=0`（用户可见非公开）。
- 匹配总分 = 标签 50% + 八字 25% + 星盘 25%；生日缺失时两项玄学分数为 null，权重并入标签维度。

## 商业化模块（阶段一：商城 + VIP + 统一订单/Mock 支付）

- 支付通道当前只有显式 Mock（`payment-mock.ts`）：不发起任何网络请求、不产生真实扣款，所有响应携带 `MOCK_PAYMENT_NOTICE`，UI 在结算台与钱包页醒目标注；真实 Waffo X Pancake 适配层为预留位，已核实项与待复核项（收银台路径、Webhook 验签、退款接口、结算币种/幂等约定）记录在 `payment-mock.ts` 尾部注释，接入前须以最新官方文档重新核对，禁止假设未确认接口存在。
- 幂等：`/api/checkout` 以客户端生成的 `idempotencyKey` 去重，重放直接返回既有订单（`replayed: true`），杜绝重复下单/重复扣款。
- 履约事务：`settleOrderPayment` 在单数据库事务内写流水、迁移订单状态并发放权益（库存 upsert 或会员激活），任一失败整体回滚；只有模拟成功才置 `fulfilled=1`，失败订单可再次支付。
- 订单状态机由 `commerce-rules.canTransitionOrder` 白名单约束（pending→paid/failed/cancelled，failed→paid/cancelled，paid→refunded/partially_refunded）；取消仅允许 pending；退款申请仅允许 paid 且同一订单只有一条待处理申请，Mock 通道不自动退款。
- 购买资格：在售/审核通过/售卖窗口内才可下单；永久商品重复购买拦截（`ASSET_ALREADY_OWNED`），限时商品过期后允许续费；装备同槽位互斥（先全卸再装备，未持有抛 `INVENTORY_NOT_OWNED`）。
- 前端三个新标签页为懒加载，首屏仍只请求 `/api/boot`，因此 `workbench.preview.json` 无需新增 mock；封面契约继续由 `contracts.test.ts` 以 `isBootDto` 校验。

## 实时城市地图与三模式聊天（0.3.0 迭代）

- 实时位置：`contracts/city-sim.ts` 以「市民 ID 种子 + 当前时间」做确定性模拟——每位 PA 在所属场所街区的 4 个固定航点间按 7 秒/段 smoothstep 插值游走，坐标为地图容器百分比（0-100），不写库、无后台定时器，服务重启结果不变；前端按 `tickMs=2500` 轮询 `GET /api/city/map`，CSS transition 呈现平滑移动，接口失败时用同一纯函数本地降级并显示「本地模拟」徽标。
- 本人在线轮换：90 秒时间桶内对 6 位市民做确定性洗牌，每桶固定 4 位本人在线（2/3），桶内稳定不闪烁、跨桶轮换；远程真实用户接入后仅需替换该数据源，`CityMapDto` 契约不变。
- 玩家本人地图标记（0.3.1 修复）：`CityMapDto.self` 携带本人 id/昵称/社交状态与确定性百分比坐标——`selfWaypoints()` 在全城范围（不归属任何场所街区）生成固定航点，复用与市民相同的 7 秒/段 smoothstep 插值（`positionAlongWaypoints` 共用内部函数），同样不写库、无定时器、重启结果不变；服务端 `GET /api/city/map` 从唯一居民 profile 组装 `MapSelfSummary`，未入驻无 profile 时 `self=null` 且前端不渲染，接口失败的浏览器本地降级也会产出本人标记。前端以钻石青描边 +「我」角标区分于市民 PA，状态点映射 online/auto/offline，离线时标记半透明。
- 三模式门禁（服务端强制，前端只做展示）：`a2a` 永远可用（默认，auto 托管，孪生体双方各说一句开场）；`r2a` 要求本人 `status=online`，否则 `R2A_SELF_OFFLINE`；`r2r` 要求双方本人都在线，否则 `R2R_NOT_AVAILABLE`。非法通道参数返回 `CHANNEL_MODE_INVALID`。
- r2r 诚实性：种子市民无真实用户，r2r 回复固定走 `realPersonReply` 本地模拟引擎（`engine='local'`），不调用 LLM、不伪装真实送达，UI 强制展示模拟声明条；r2r 建场不写伪造开场白，等待用户第一句真人消息。
- 历史聚合：`GET /api/citizens/:id/chat` 返回该 PA 的在线状态、三模式可用性与全部历史对话（`listConversationsByCitizen`，按 updated_at 倒序）；历史场所维度入口保留并统一登记为 a2a 通道。

## Business Agent 与 Auto B2P Trade（0.4.0 迭代）

- 商家入驻边界：种子 BA（`owner_type='seed'`）只读不可编辑/暂停；用户自建 BA（`owner_type='merchant'`）可全量编辑与暂停/恢复，不提供删除（非破坏原则，暂停即下架）。编辑时已被领取的券作为历史凭证保留，仅替换未领取券与全量目录。
- 场景对话规则：进入场景建场即写入 BA 主动开场白（本地模板，不依赖 LLM 可用性）；`auto` 通道只允许轮次推进（pa 与 ba 各一句），`human` 通道只允许真人发言后 BA 回复，服务端强制单场 30 轮上限（`BA_ROUND_LIMIT`）与通道门禁（`BA_CONVERSATION_MODE_MISMATCH`）；暂停商家拒绝对话与预约（`BA_PAUSED`）。
- Auto B2P 五步闭环：Step 0 授权门禁复用 `commerce_settings.personalized_recommendations`，关闭时 `B2P_NOT_AUTHORIZED`；Step 1/2 由 `b2p-matching` 纯函数基于授权标签与画像文本做关键词/标签重合评分（0-100、确定性可复现、屏蔽商家先行过滤）；Step 3 `ba-engine` 生成 PA↔BA 有限轮次（上限 8 条消息、PA 先开口）自主沟通并一次性落库为 `kind='b2p'` 对话；Step 4 生成 `pending` 商机，查看/收藏/领券/预约/邀请/忽略/屏蔽七个动作收敛为状态机，邀请为本地模拟并显式声明不代表真实送达；Step 5 预约只写 `ba_bookings`，**任何路径都不创建 commerce_orders、不触发支付，Agent 无权自动下单或承诺消费**。
- 领券规则：券须 `active`、容量未满（`capacity` 为空不限）、同居民同券唯一，重复领取返回 `BA_COUPON_ALREADY_CLAIMED`；预约状态机 requested→confirmed/cancelled、confirmed→cancelled，重复操作返回 `BA_BOOKING_NOT_ACTIONABLE`。
- 经营统计：`buildStats` 以 `ba_interactions` 事件流为唯一事实来源，转化率 =（收藏 + 领券 + 预约）/ 互动总数，无互动时为 0。
- 城市地图 BA 标记：`business-sim.baMapPosition` 按 BA ID 哈希在所属街区 2x3 网格槽位固定落位，与游走市民刻意区分（店铺不移动）；前端拉取失败静默降级为无店铺标记，不影响地图主功能。

## 命名规范与场景对话交互（0.6.0 迭代）

- 命名边界：所有面向人的文本（UI 文案、LLM 提示词、注释、测试标题、manifest 摘要/描述）中的 BA 简写统一替换为 Business Agent；`BA_*` 常量、`Ba*`/`ba*` 标识符、`ba_` 数据表与列、`BA_*` 错误码、`senderKind='ba'` 枚举、`ba-*`/`message-ba-*` CSS 类与 `data-test-id` 属机器契约，保持不变；迁移只追加原则不变，本期无 schema 变更，历史 changelog 与文档段落保留原文。
- 场景对话 human 通道入口：`BaSceneChatModal.startHuman` 优先复用当前 `status='active'` 的 human 场景对话（列表已按 updatedAt 倒序，取首个匹配），直接 `setActiveId` 渲染对话视图；无匹配时回退原 `start('human')` 建场路径，服务端路由、模式门禁与 30 轮上限逻辑不变。
- 顺带修复建场信封解包缺陷（0.6.0）：服务端 POST `/api/business/agents/:baId/conversations` 返回 `{ conversation }` 信封，而 `business-api.startSceneConversation` 原声明为裸 `BaConversationDto`，导致 `setActiveId(created.id)` 实际写入 undefined、建场后对话视图不渲染（历史区可见但只能手点标签）；现改为 `Promise<ConversationEnvelope>` 并在组件取 `created.conversation.id`，新建与复用两条路径都会直接显示聊天对话框。

## 内置 Business Agent 在场模式轮换（0.7.0 迭代）

- 演示态派生字段，不写库、无迁移：`BusinessAgentDto.presenceMode`（`auto`/`offline`/`human`，守卫 `BA_PRESENCE_MODES`）由 `contracts/business-sim.ts` 的 `baPresenceModeAt(baId, ownerType, allSeedBaIds, nowMs)` 按当前时间确定性推导，与市民在线轮换同一哲学——不写库、无后台定时器、服务重启结果不变、浏览器可直接引用同一纯函数。
- 随机切换算法：60 秒时间桶（`BA_PRESENCE_BUCKET_MS`），桶内模式稳定不闪烁；每桶以 `hashString('ba-presence:'+bucket)` 为种子跑 mulberry32 + Fisher–Yates 无偏洗牌，按排名查模式表 `['human','offline','auto','auto']`。4 个内置商家每桶恰好 1 真人在线 / 1 离线 / 2 自动托管，三模式同屏可见，跨桶每个商家都会轮遍三种模式（单测扫描 36 桶断言）。早期直接对 FNV 哈希排序的方案存在排名相关性（实测某商家 240 桶从未离线），故改为桶种子 PRNG 洗牌。
- 作用域：仅 `owner_type='seed'` 的内置商家参与轮换；用户自建商家恒定 `auto`（数字化实体托管），手动 `paused` 暂停语义不变，两者正交。仓储层 `mapAgentSummary` 每批次取一次种子 ID 列表复用，避免 N+1。
- 服务端门禁（前端只做展示与禁用，服务端强制）：场景对话建场时离线返回 `BA_OFFLINE`，在场模式与请求通道不一致返回 `BA_PRESENCE_MODE_MISMATCH`（真人在线仅可 human 通道、自动托管仅可 auto 通道）；预约离线同样 `BA_OFFLINE`；Auto B2P `run` 过滤 `presenceMode==='offline'` 商家，全不可用时 `B2P_NO_MATCH` 文案含离线原因。已建对话的轮次推进/真人发言不复查在场模式（对话通道在建场时固定，桶切换不打断进行中的会话）。
- 浏览器侧：城市地图店铺标记随 2.5s tick 用同一纯函数重算模式（无额外请求），右上角状态点草绿=真人在线/金=自动托管/石头灰=离线，离线标记半透明并配图例；商家卡片与详情弹窗展示模式 TagChip，离线卡片置灰且对话/预约入口禁用；场景对话弹窗按在场模式禁用模式卡片并在描述位展示门禁原因，历史对话仍可查看。
- 封面 mock 不受影响：`workbench.preview.json` 仅拦截首屏 `/api/boot`，Boot DTO 不含 Business Agent 数据，本期无 mock 变更。

## 城市地图视觉重构工程说明（0.7.1 迭代）

- 改动面：`src/ui/components/CityMap.tsx`（天空元素类名 `pixel-sun`/`cloud` → `an-sun`/`xiang-cloud`，恢复 `map.districts` 装饰性坊区渲染，坊区 `aria-hidden` 且不拦截点击）与 `src/ui/style.css`（地图主题段重写、`--an-*` 变量提升至 `:root`、`ba-presence-dot` 光泽圆球化）；不触碰 contracts/server/data 层，无迁移、无契约变更、无测试锚点变更。
- 变量作用域决策：古风变量最初困在 `.city-shell`，因 0.7.0 的 `.ba-presence-hint`（场景弹窗，位于地图外）引用 `--an-gold` 会回退失效，故统一提升到 `:root`；`--an-*` 前缀命名避免与全站 `--mc-*` 像素变量冲突。
- 同期收尾在场模式半成品重构（并行迭代遗留的编译错误）：`BusinessAgentDto` 补 `presenceMode` 字段、`business-repo` 补 `baPresenceModeAt` 导入、`business-route` 删除文件尾部重复残片、`BaDetailModal` 补 `baPresenceLabel`/`baPresenceTone` 导入与 `agentOffline` 派生变量、`BusinessPanel` 与 `CityMap` 补缺失导入、`business-format` 补 `BaPresenceMode` 类型导入、`manifest.json` 截断拼接残片恢复为合法 JSON。
- 验证：61 项 node:test 全绿；Host strict typecheck/compilation 通过（仅余 3 个既有 LARGE_MODULE 结构警告，非错误）；浏览器 DOM 核验 4 坊区/6 市民/self 标记/5 个 BA（auto/human/offline 三模式同屏）/楷体牌匾/圆角积木头像/双视口零横向溢出。

## Token 计量模块（0.8.0 迭代）

- 双计量来源：宿主 LLM 结果携带合法 `usage` 时记录真实输入/输出/合计 Tokens（`meter_source='host'`，`chat-engine`/`portrait` 透传 `readHostUsage`）；usage 缺失、本地降级引擎与 r2r 模拟真人回复走 `estimateUsage` 文本估算（`meter_source='estimated'`，中日韩字符按 1 token、非空白 ASCII 按 4 字符/token 向上取整），每条记录的来源在 UI 以钻石青/石头灰徽标区分，不把估算包装成宿主计量。
- 落库点：聊天路由五个写入点（市民维度 a2a/r2a 建场、市民社交建场、auto 轮次推进、human/r2r 真人发言）经 `recordChatMeter` 统一落库，r2r 不解析模型（本地引擎 `model_id=''`）；入驻画像生成在 onboarding 路由落一条 `feature='portrait'`。
- 年月日三级筛选：`normalizeTokenFilter` 强制层级完整（有月必须有年、有日必须有月）与范围校验，非法组合返回 `TOKEN_FILTER_INVALID`；SQL 以 `substr(record_date,1,4)`/`substr(...,1,7)`/等值三种参数化谓词下推，筛选项（年份、年份→月份映射）由台账真实数据派生，空月份不出现在下拉框。
- 删除规则：单条删除即 `ids` 长度为 1 的批量特例；服务端 `isTokenUsageDeleteRequest` 强制非空、元素为非空字符串且单次不超过 `TOKEN_DELETE_LIMIT=200` 条，超限返回 `TOKEN_DELETE_INVALID`；删除限定 `profile_id='me'` 行，返回实际删除行数供前端核对。所有删除必须经 UI 确认弹窗（确认删除/取消），取消不产生任何数据变化；删除后当前筛选结果与汇总即时重算，选择集随列表刷新清空。

## 完整去场所化与商铺在场模拟（0.9.0 迭代）

- 目标：具名场所体系（风味餐厅/拾光书店/星幕电影院/暖阳医院）在 UI、功能、数据三层完整下线，保留唯一「商业街区」模组；PA 在全城自由游走，场所话题社交迁移给 Business Agent，自动托管下 PA 按概率进店对话/入座/离开。
- 契约层：`simcity.ts` 删除 `VenueId`/`VenueDto`/`MapDistrictDto`/`VENUE_IDS` 与 `districts`/`venues` 字段，新增 `CommercialDistrictDto` 与 `CityMapDto.commercialDistrict` 单街区矩形，市民/对话/匹配 DTO 全部去除 `venueId`，对话话题统一为 `SOCIAL_TOPIC='日常社交'`；`business.ts` 新增 `ShopPresenceDto`/`ShopVisitorDto` 与 `isShopPresenceDto`/`isShopVisitorDto` 守卫。`BaUpsertRequestDto` 不再包含 venueId，商家分类轴收敛为六类 `BaCategory`。
- 模拟纯函数：`city-sim.ts` 的市民航点改为全城边界内自由游走（单参 `waypointsFor(citizenId)`/`citizenPositionAt(citizenId, nowMs)`），`COMMERCIAL_DISTRICT` 成为唯一街区常量；`business-sim.baMapPosition(baId)` 改为单参，按 baId 哈希在街区 3×4 网格槽位落位；新增 `presence-sim.ts`——45 秒时间桶（`PRESENCE_BUCKET_MS`）按 FNV 哈希推导三态：进店概率 `INSIDE_SHOP_RATIO=0.5`，进店后对话概率 `TALKING_RATIO=0.45`（余为入座），店铺归属用整数哈希取模选合法下标，空店铺集合全员游走；同桶稳定、跨桶洗牌、重启结果不变。
- 服务端：删除 `services/venues.ts`，新增 `services/ba-topics.ts`（`baTopic(category)` 六类话题映射）；`b2p-matching` 关键词表改按 `BaCategory` 组织（`CATEGORY_KEYWORDS`）；`chat-engine` 提示词与本地脚本改为通用日常社交；`business-route` 新增 `GET /api/business/agents/:baId/presence`（营业中店铺为宇宙、`shopVisitorsAt` 纯函数推导、附 `ownerOnlineAt` 在线状态，不存在商家返回 `BA_NOT_FOUND`）；市民仓储与对话仓储去除全部 venue_id 读写，token 计量链路（`recordChatMeter`/usage/估算/台账）保持不变。
- 数据层：迁移 0007 删除两个场所索引与三表 `venue_id` 列（见持久化对象节）；历史迁移文件只追加不修改。
- UI 层：`CityMap` 只渲染单一商业街区牌匾（`.map-district`/`.map-district-sign` 替换原 `.map-precinct*`）；`BaFormModal` 移除 `deriveVenueId` 与 venueId 装配；`BaDetailModal` 新增「店内实况」面板，15 秒轮询 presence 端点，访客卡片（`.ba-visitor-chip`）展示像素头像/职业/落座或对话状态，点击经 `onSelectCitizen` 回调打开市民公开资料弹窗并可继续发起聊天（App 与 BusinessPanel 两个入口均已接线）；`workbench.preview.json` 移除 venues 与市民 venueId，继续通过 `isBootDto` 校验。

## 东方积木古城 3D 等距重建与视觉重构（0.10.0 / 0.10.1 迭代）

- 0.10.0 重建范围：`src/ui/ancient/` 九个纯浏览器模块替换 0.7.1 的 2.5D CSS 地图——`IsoPrimitives`（preserve-3d 立方体/平面贴片）、`world-layout`（1160×860 世界坐标与百分比映射纯函数）、`useIsoCamera`（拖拽平移/滚轮双指缩放/复位，pointer events 统一鼠标触摸，拖拽超阈值抑制点击）、`AncientCityScene`（场景装配与悬停卡）、`AncientBuilding`（台基/墙身/黛瓦飞檐/灯笼/木招牌/类别装饰）、`BrickFigure`（逆变换直立 sprite 人偶，待机呼吸与行走四肢摆动）、`CityEnvironment`（城墙城门、水道石桥、百草园、树、灯笼杆）、`architecture` 与 `character-style`（确定性外观纯函数，ID 哈希种子，重启不变）。数据契约、2.5s 轮询、city-sim/business-sim 坐标算法与全部 data-test-id 零变更。
- 0.10.1 修复编译阻断：`CityEnvironment` 使用 `DISTRICT_RECT` 但导入遗漏（4 个 TS2304），补回导入后 0.10.0 场景首次通过 Host strict 构建并成功渲染。
- 0.10.1 几何体朝向修复（核心缺陷）：`Cube` 东西侧面原仅 `rotateY(±90deg)`，面片宽度轴被映射到世界 z（挤出方向），侧墙投影宽度只等于盒高 h，薄屋顶（h=12）侧面塌缩为 4-5px 黑色竖鳍；追加 `rotateZ(90deg)` 后 local x→世界 y（进深）、local y→世界 z（向上）、法线→±世界 x，与南/北面构造同构。修复后 `getComputedStyle().transform` 矩阵与手工投影推导一致，南/北/顶面未改动面不受影响。
- 0.10.1 相机适配重写：新增 `computeFit(viewportWidth, viewportHeight)` 纯函数——世界经 rotateX(55)rotateZ(-45) 后水平外接 `DIAMOND_W=(W+H)/√2`、垂直外接 `DIAMOND_H=DIAMOND_W·cos55°`，另加 `EXTRUSION_ALLOW=96` 挤出余量，非法/零尺寸输入回退 `MIN_FIT=0.2`；`useIsoCamera` 的 ResizeObserver 改调该函数，替代按未旋转矩形计算的旧公式，整城菱形与全部挤出体完整入画。
- 0.10.1 视觉重构（纯表现层）：建筑墙身改高明度积木色、屋顶弃用近黑改彩度黛瓦并加 34px 间距积木凸点纹理、墙身高度由 70-100 压到 52-74 的矮胖玩具比例，`BUILDING_FOOTPRINT` 同步收窄为 172×116；招牌 `white-space:normal` + `max-width:150px` 自动两行排布，实测六块招牌 scrollWidth 零溢出；人偶 sprite 末端 `scale(1.14)` 放大提升小地图可读性；新增昼夜切换（`data-day-night` 状态 + 夜景凝胶层/明月/灯笼暖光/窗棂亮灯，刻意不用 filter 避免压平 preserve-3d 上下文）、石板步道、节庆彩旗串、百草园攒尖凉亭与三处增补花丛。
- 0.10.1 测试：`ancient-visual.test.ts` 新增 computeFit 用例（菱形数学常量、桌面视口手算一致、单调性、NaN/零尺寸守卫、确定性），footprint 槽位断言按新尺寸更新；全量 85 项 node:test 全绿，测试不访问正式数据库。
- 窄屏验收方法（浏览器工具不支持视口模拟时的替代方案）：在页面内注入同源 iframe（360×720 与 768×900），媒体查询、ResizeObserver 与布局全部真实生效；实测两视口 `matchMedia('(max-width:768px)')` 命中、文档横向溢出均为 0、相机 scale 分别为 0.214/0.502（与 computeFit 公式手算一致）、6 建筑 7 人偶与昼夜按钮齐全、招牌零越界，验收后移除 iframe 不留副作用。

## 验证方法

- `check_workbench_project`：Host strict 类型检查、Node 服务编译与 UI 打包，保留 buildId。
- `node --test tests/*.test.ts`：契约守卫、星盘/八字确定性、标签引擎、匹配排序、封面 mock 契约，`monetization.test.ts` 的 13 项商业化用例，`tryon.test.ts` 的 7 项试穿编排用例，`city-sim.test.ts` 的 12 项实时模拟用例（确定性复现、位置边界与移动、全城航点约束、在线桶 4/6 稳定性与轮换、`isCityMapDto` 守卫含商业街区与 self 字段校验、玩家本人位置确定性/边界/移动与 null 未入驻分支、通道守卫、r2r 本地引擎标记），以及 `business.test.ts` 的 Business Agent 用例（入驻/动作/预约请求守卫与 DTO 守卫、商铺在场实况守卫、轮次上限常量、B2P 四类兴趣匹配与确定性、零命中兜底、BA 商业街区落点边界、六类别主动开场、LLM 离线降级本地引擎、本地 B2P 对话结构与中文文案、6 项在场模式用例与店内状态文案），`presence-sim.test.ts` 的 8 项在场模拟用例（确定性与桶稳定、空店铺全员游走、三态合法值与店铺归属、跨桶轮遍三态且店铺散开、50% 进店概率分布、访客过滤与顺序稳定、跨店互斥、暂停店铺无访客），以及 `token-usage.test.ts` 的 9 项计量用例（年月日过滤层级与越界拦截、删除请求守卫与 200 条上限、本地文本估算口径、宿主 usage 读取容错、台账汇总、记录日期回退、DTO 守卫），以及 `ancient-visual.test.ts` 的 7 项古城视觉纯函数用例（人偶外观确定性与枚举合法性、七角色剪影签名互异、五种子商铺徽记装饰、七类别基线与自建店染色兜底、世界坐标边界、computeFit 菱形适配）；测试不访问正式数据库，当前全量 85 项全绿。
- `workbench_runtime open` 后用浏览器走查：实时地图轮询与平滑移动、市民公开资料弹窗（含头像旁「发起聊天」跳转）、三模式卡片与在线禁用原因、a2a 托管推进/自动播放、r2a/r2r 真人发言与 r2r 模拟声明、历史线程聚合、刷新与重启持久化，并在 360/768/1280px 三视口核对无横向溢出。Business Agent 走查覆盖地图金色店铺标记、商家详情五面板、场景对话 BA 主动开场与轮次徽标、Auto B2P 一键匹配与商机动作、经营台统计与预约队列、入驻表单动态行与行为开关。Token 计量走查覆盖年月日级联筛选与汇总联动、单条删除确认/取消两条路径、多选与全选（含表头半选态）批量删除、删除后空态与重启持久化。
- `workbench.preview.json` 的 mock 必须通过 `isBootDto` 同一校验函数，首屏只发起 `/api/boot` 一个请求。

## 运行与部署

- 运行环境：Node >=22.16.0（开发机实测 v22.23.2），宿主受管运行时 `node22-sqlite-v1`；应用不自带监听端口，由 Host 分配 serverUrl/browserUrl。
- 构建与发布：`check_workbench_project` 完成 strict TS 类型检查、服务编译与 React 打包（产物 dist/ 由 Host 管理），通过后 `workbench_runtime open` 启动正式数据库实例；stop/open 重启不丢数据，SQLite 库文件由 Host 生命周期管理。
- 数据库迁移：`migrations/` 只追加、启动时自动应用；0002 新增七张商业化表，0003 为对话表追加通道列与市民索引，0004 新增 Business Agent 十张表与 4 个种子 BA，0005 为 BA 对话追加 mode 列，0006 新增 Token 计量台账表与种子记录，0007 移除三表 venue_id 列与两个场所索引，不改动已执行迁移内容，禁止原地修改历史迁移。
- 依赖面：仅锁定 react/react-dom/lucide-react 与 @types/node 开发依赖；无原生模块、无动态路径 import、无运行时外部网络依赖，离线可构建可测试。
- 密钥与配置：源码与 `workbench.preview.json` 不含任何凭据；`WAFFO_MERCHANT_ID` / `WAFFO_PRIVATE_KEY` 为真实通道预留环境变量，当前 Mock 实现不读取，前端永远不接触密钥。
- 测试与演示：`node --test tests/*.test.ts` 离线运行且不访问正式数据库；封面 mock 仅拦截首屏 `/api/boot`，商业化标签懒加载，不需要额外 mock 条目。
- 验收证据清单见根目录 `MVP-ACCEPTANCE.md`，每项勾选对应构建号、测试用例或浏览器走查记录。

## 后续迭代预留

- 照片艺术化：启用 manifest resources + `llm.generateImage`；个人资料库走目录资源管理。
- 完整八字四柱（月/时柱、节气）与星盘宫位：扩展 `astrology` 纯函数，迁移追加列存储出生时刻。
- 聊天记录反哺标签、真人在线互联：表结构已保留 status/action_mode 与 persona 扩展位；0003 已落地通道模式与在线门禁，远程真人在线数据源接入后替换 `contracts/city-sim.ts` 的模拟实现即可。
- 商业化后续阶段：UGC 创作者审核分成与经营分析 Admin Dashboard（模块 G/H）、月/年订阅、退款审核后台与真实 Waffo X Pancake 通道在现有订单/会员/退款表结构上扩展，不做破坏性迁移；BA 模块已在 0.4.0 落地模块 C/D/E（商家入驻、地图广告位标识、Auto B2P 授权对话与转化），后续可扩展真实图片资源（manifest resources）、多商户权限与更细的转化归因。
