# Simcity 商业化阶段一 · MVP 功能验收清单

> 范围：数字资产商城（模块 A）+ VIP 会员（模块 B）+ 基础订单与 Mock 支付（模块 F 的阶段一子集）+ 阶段一适用的隐私控制（模块 H 子集）。
> 模块 C/D/E/G 与 UGC 创作者经济属于第二至第四阶段，不在本清单内；所有勾选条目均有本阶段真实构建、测试或浏览器走查证据。

## 〇、实时城市地图与三模式聊天（0.3.0 迭代，2026-12）

- [x] Host 严格检查通过，typecheck 与 compilation 零诊断（最终 buildId `a287fedc6cca63b9b9806816ee3b4362f1a2acd3b89dafe49c9bcfae2d7907ed`）。
- [x] 自动化测试 41/41 通过：原 32 项 + 新增 `tests/city-sim.test.ts` 9 项（确定性复现、位置边界与实时移动、航点街区约束、在线桶 4/6 稳定与跨桶轮换、`isCityMapDto` 契约守卫、通道模式守卫、r2r 本地引擎标记），测试不访问正式数据库。
- [x] 迁移只追加：`0003_city_map_chat.sql` 为 `conversations` 增加 `channel_mode`（默认 a2a 回填历史行）与市民维度索引，未改动 0001/0002；stop→open 重启后 8 场对话通道分布与轮次完整保留（HTTP 实测）。
- [x] PA 实时位置：`GET /api/city/map` 返回百分比坐标与本人在线状态，2.5s 轮询实测 6/6 个标记位置随时间变化；位置由纯函数按时间确定性推导，不写库、重启结果不变；接口失败时浏览器本地降级并显示「本地模拟」徽标。
- [x] 点击市民打开公开资料弹窗：头像、在线状态徽标、职业简介等六类公开信息与公开标签，头像旁「发起聊天」按钮可直接跳转聊天界面（浏览器实测）。
- [x] 聊天界面展示与该 PA 的全部历史聊天（按市民聚合、通道中文标签、x/30 轮徽标），三种发起模式：Agent 对 Agent（默认，auto 托管双方各说一句，可推进/自动播放）、真人对 Agent（本人在线可手动发起，本人发言+Agent 回复）、真人对真人（双方在线可手动发起）。
- [x] 在线门禁服务端强制：本人离线时 r2a 返回 `R2A_SELF_OFFLINE`、r2r 返回 `R2R_NOT_AVAILABLE` 且按钮禁用并展示原因；对方离线时 r2r 同样拦截；a2a 离线仍可用（HTTP 实测后恢复在线状态）。
- [x] r2r 诚实性：种子市民无真实用户，回复固定 `engine=local` 本地模拟，不调用 LLM；建场无伪造开场白，UI 强制展示模拟声明条，不存在伪装真实送达的路径。
- [x] 三视口实测 360/768/1280px 无横向溢出（360px 文档宽=视口宽），模式卡片窄屏单列、弹窗自适应；截图归档于本机浏览器截图目录。

### 0.3.1 修复：城市地图显示玩家本人坐标（2026-12）

- [x] 根因：`CityMapDto` 与 `buildCityMap` 只聚合 6 位市民 PA，契约中没有玩家本人字段，前端 `CityMap` 自然无从渲染本人标记。
- [x] Host 严格检查通过，typecheck 与 compilation 零诊断（buildId `c0adb472f205529824bfb3cf64b3b3a417a0ad58d6f429c83a93d2d327b8db3a`）；自动化测试 43/43 通过（city-sim 用例由 9 项增至 11 项：新增本人位置确定性/边界/移动与未入驻 null 分支，契约守卫用例补 self 缺失/类型错误拒绝路径）。
- [x] 契约与模拟：`CityMapDto.self`（`MapSelfDto | null`）携带 id/昵称/社交状态与百分比坐标；`selfWaypoints()` 在全城范围生成固定航点并复用市民同款 7 秒/段 smoothstep 插值，不写库、无定时器、重启结果不变；未入驻时 `self=null` 且前端不渲染。
- [x] HTTP 实测 `GET /api/city/map`：返回 `self={id:"me",name:"恬芯Daisy",status:"auto",x,y}`，坐标落在 0-100 边界内；间隔 8 秒两次采样本人坐标与市民坐标均随时间变化（如 65.19%/90.93% → 61.9%/83.4%）。
- [x] 浏览器实测：`data-test-id="map-self-marker"` 唯一存在，aria-label「我的位置：恬芯Daisy，当前自动托管」，钻石青描边（rgb(70,211,212)）+「我」角标 + 金色 auto 状态点 +「恬芯Daisy（我）」名称标签；图例首项「我的位置」；6 个市民标记 `map-marker-*` 数量不变、功能不受影响；接口失败本地降级路径同样产出本人标记。
- [x] 响应式：360px 视口文档与地图横向溢出均为 0，本人标记完整可见；截图归档 `D:\attempt\Simcity_network\simcity-self-marker-verify.png`（1280px 地图区域）与 `simcity-self-marker-360px.png`（窄屏整页）。

## 一、工程与数据基座

- [x] Host 严格检查通过，typecheck 与 compilation 零诊断（最终 buildId `01a55d4216428a6650be9eba3265698811381db46776982ed408b72a8dc5dc87`）。
- [x] 自动化测试 24/24 通过：原 11 项 + 新增 `tests/monetization.test.ts` 13 项（契约守卫、金额口径、售卖资格、订单状态机、Mock 结算、幂等 ID、VIP 权益矩阵），测试不访问正式数据库。
- [x] 迁移只追加：`migrations/0002_monetization.sql` 新增七张表（shop_assets / user_inventory / vip_memberships / commerce_orders / payment_transactions / refund_requests / commerce_settings），未改动 0001；金额统一 `amount_minor` 人民币分整数。
- [x] 全部 HTTP/JSON 经 unknown 运行时守卫校验；仓储层 snake_case 行 → camelCase DTO；浏览器侧不引入 Node/Host SDK，仅经 `page.fetch` 访问本 App API。
- [x] 源码、演示数据不含任何凭据；Mock 通道不读取密钥、不发起外部网络请求。

## 二、数字资产商城（模块 A）

- [x] 15 件种子商品覆盖三大分类、四个稀有度、限定/季节标签与限时形态（含未开售窗口商品 a011、30 天限时使用商品 a015）。
- [x] 分类、稀有度、关键词筛选可用（HTTP 实测：agent + rare +「皇冠」精确命中 1 件）；商品展示名称、像素预览、描述、价格、分类/槽位标签。
- [x] 售卖窗口拦截：未开售商品下单返回 `ASSET_NOT_AVAILABLE`（实测 reason=`not_started`）。
- [x] 重复购买拦截：永久商品二次下单返回 `ASSET_ALREADY_OWNED`；限时商品过期后允许续费。
- [x] 支付成功在单事务内写入个人资产库（流水 + 订单状态 + 库存要么全成要么全回滚），浏览器走查确认入库与计数 +1。
- [x] 装备/卸下/更换：同槽位互斥（HTTP 与浏览器双重实测，装备新件自动卸下同槽旧件），未持有装备抛 `INVENTORY_NOT_OWNED`。
- [x] 永久归属与限时有效期：`duration_days` 为空即永久，限时项按天计算 `expires_at` 并有过期态展示。
- [x] UGC 预留：`creator_type / creator_id / review_status` 字段与平台抽成扩展位已建表，未实现创作者流程。
- [ ] **购买前试穿/试用（已知缺口）**：商品视觉预览已提供，但「试穿」需要 Agent/住宅外观渲染管线（当前装备态仅持久化标志，城市地图与画像页尚无穿戴渲染目标），数据层（equipped、槽位互斥、有效期）已就绪，待渲染管线落地后接通，不以前置假按钮冒充。

## 三、VIP 会员体系（模块 B）

- [x] 终身会员一次性付费 ¥198.00，月/年订阅仅保留结构位与文案说明，未开放。
- [x] 12 项权益分四组（定向匹配/社交增强/线下活动/身份权益），含「资源管理边界」声明，不承诺无限量高成本 AI 调用。
- [x] 免费用户基础社交资格不削减：VIP 仅增值，面板明示免费能力边界。
- [x] 支付成功同事务激活会员（`activateLifetimeMembership`），重复开通被 `VIP_ALREADY_ACTIVE` 拦截（实测）。
- [x] 会员状态与权益随时可查（`/api/vip/status` + 会员中心页），激活时间与「永久有效」展示正确。

## 四、统一订单与 Mock 支付（模块 F 阶段一子集）

- [x] 六态状态机齐备：pending/paid/failed/cancelled/refunded/partially_refunded，迁移白名单由纯函数约束并有单测。
- [x] 幂等防重：同一 idempotencyKey 重放返回既有订单且 `replayed=true`（实测订单 ID 一致），杜绝重复下单/扣款。
- [x] Mock 结算显式标注：结算台与钱包页均展示「不会产生真实扣款」声明，模拟凭据带 `mock-pay-` 前缀；无任何真实支付成功伪造路径。
- [x] 失败路径可重试：模拟失败 → 订单 failed 且带固定原因 → 重试成功转 paid（浏览器与 HTTP 双实测）。
- [x] 取消规则：仅 pending 可取消，重复取消返回 `ORDER_NOT_CANCELLABLE`；取消写入 cancelled 流水。
- [x] 退款申请：仅 paid 可申请、原因 1-300 字守卫、同订单仅一条待处理申请（唯一索引 + 服务端拦截），浏览器实测提交后展示「退款审核中」；审核动作属后续管理后台。
- [x] 完整交易日志：每次支付尝试独立流水，订单详情含全部流水与外部模拟凭据。
- [x] 钱包聚合金额复算无误：重启后实测 paidAmountMinor=27780（分）与逐笔 paid 订单求和一致。
- [x] Waffo X Pancake 仅做概念核实与适配预留：已核实签名头/Webhook 事件/测试卡等概念，收银台路径、验签、退款接口、结算币种等待复核项明确记录于 `payment-mock.ts` 注释，未假设未确认接口存在。

## 五、隐私与商业伦理（模块 H 阶段一适用项）

- [x] 个性化商业推荐可关闭，开关持久化（浏览器实测刷新后保留），默认开启。
- [x] 商业画像与社交匹配画像物理隔离：独立 `commerce_settings` 表，不读写画像隐私字段。
- [x] 阶段一无任何向第三方/商家披露用户资料、聊天记录或敏感字段的通路；广告标识、授权透出、B2P 授权对话等随阶段二/三落地。

## 六、UI/UX 与响应式

- [x] 三个新入口融入城市叙事：商城（购物中心）、会员中心（专属会所）、钱包订单（个人资产与交易中心），Minecraft 像素风与全站一致。
- [x] 无死按钮：所有按钮接真实 API；加载/失败/空态均有反馈，异步期间按钮禁用防重复提交。
- [x] 视口实测 360/768/1280px：360px 文档宽 345px 无横向溢出（标签栏内部横滚），768px 单列、1280px 四列网格，截图归档。
- [x] 首屏性能不回归：新标签懒加载，首屏仍只请求 `/api/boot`，封面 mock 契约测试不变。

## 七、持久化与重启验证

- [x] 运行时 stop → open 重启后数据完整：7 笔订单、5 件库存、VIP 激活、累计支付 ¥277.80、推荐开关设置均保留（最终构建 HTTP 实测）。

## 八、明确不在阶段一范围（后续阶段交付）

1. 试穿/穿戴可视化渲染（数据层已就绪，见第二节缺口）。
2. 钱包优惠券、商家活动报名记录（依赖阶段二/三商家与活动域）。
3. Business Agent 商家入驻、城市地图广告位与广告标识（模块 C/D，阶段二）。
4. Auto B2P Trade 授权对话与线下转化（模块 E，阶段三）。
5. UGC 创作者审核分成、经营分析 Admin Dashboard、退款审核后台（模块 G 与模块 A 扩展，阶段四）。
6. 真实 Waffo X Pancake 接入（待官方文档复核项闭环后替换 Mock 适配层）。

---

# Simcity 商业化阶段二 · Business Agent 与 Auto B2P Trade 验收（0.4.0，2026-12）

> 范围：模块 C/D（Business Agent 商家入驻与地图广告位标识）+ 模块 E（Auto B2P Trade 授权对话与线下转化）+ 模块 H 商业伦理扩展。所有勾选条目均有本阶段真实构建、测试、HTTP 冒烟或浏览器走查证据。

## 九、工程与数据基座

- [x] Host 严格检查通过，typecheck 与 compilation 零错误诊断（最终 buildId `cc8410582c21e36663575fa21c137c0f2a578f5950a4f8840b66b01bf8920a94`；`WORKBENCH_LARGE_MODULE` 三条为大文件维护建议，三个文件均为单一职责领域模块，不阻断构建）。
- [x] 自动化测试 55/55 通过：原 43 项 + 新增 `tests/business.test.ts` 12 项（请求/DTO 守卫、轮次常量、B2P 四类兴趣匹配与确定性、零命中兜底、地图落点边界、BA 主动开场、LLM 离线降级、B2P 对话结构与中文文案），测试不访问正式数据库。
- [x] 迁移只追加：`0004_business_agents.sql` 新增十张 BA 表与 4 个种子商家，`0005_ba_conversation_mode.sql` 以 ALTER 追加 `ba_conversations.mode`（0004 已被 Host 检查登记，遵守不可原地修改规则）；未改动 0001-0003。
- [x] 全部 HTTP/JSON 经 unknown 运行时守卫；仓储层 snake_case → camelCase DTO；浏览器侧不引入 Node/Host SDK；源码与演示数据不含凭据。

## 十、BA 管理：商家创建入口与行为配置（需求第一部分）

- [x] 商家数字化实体全量字段可配置：名称/品牌、类别与入驻街区、像素 Logo 与照片卡片、地理位置、介绍、商品服务目录、价格区间、营业时间、促销、目标客群、联系方式、预约方式（浏览器走查表单 64 个可交互元素，含动态目录/券/照片行与 datetime 选择器）。
- [x] 7 项 BA 行为开关（自动介绍/问答/推荐/发活动/发券/收预约/统计）持久化，自建商家行为配置在详情页完整回显（HTTP 实测 `publishEvents=false` 等自定义值保留）。
- [x] 4 个虚构种子 BA（方块灶餐厅/附魔书屋/红石影院/金苹果健康站）分别对应餐厅/书店/电影院/医院，各含 3 条目录、1 券 1 活动、2 张照片；种子商家只读，编辑/暂停返回 `BA_NOT_EDITABLE`（HTTP 实测）。
- [x] 自建商家可编辑、暂停/恢复；暂停商家拒绝对话与预约（`BA_PAUSED`，HTTP 实测）；系统不提供删除入口，符合非破坏原则。
- [x] 进入场景 BA 主动开场：建场即写入本地开场白（首条消息 sender=ba），托管 auto 与真人 human 两模式，服务端强制 30 轮上限（`BA_ROUND_LIMIT`）与通道门禁（`BA_CONVERSATION_MODE_MISMATCH`，HTTP 实测）；浏览器实测开场文案与 1/30 轮徽标。
- [x] LLM 真实可用时引擎标记 `llm`（HTTP 实测场景推进与 B2P 沟通均走智能模型），离线/失败统一降级 `local` 确定性脚本，业务不阻塞。

## 十一、Auto B2P Trade 五步机制（需求第二部分）

- [x] 授权门禁：复用个性化商业推荐开关，关闭时 `B2P_NOT_AUTHORIZED` 拦截自主匹配，开启后一键运行（HTTP 实测开关切换与拦截/恢复）。
- [x] Step 1/2 画像分析与商家匹配：纯函数 `b2p-matching` 基于授权标签/爱好/饮食/价值观/画像做关键词与标签重合评分，四类兴趣分别命中对应场所商家，结果确定性可复现，零重合给 0 分兜底推荐，屏蔽商家不进入候选（单测 + HTTP 实测匹配分与理由）。
- [x] Step 3 自主沟通：PA 先开口、pa/ba 交替、上限 8 条消息，一次性落库为 `kind=b2p` 对话并生成待确认商机；本地脚本严格遵循“PA 交真人确认、BA 不自动下单”的话术约束（单测断言）。
- [x] Step 4 真人确认七动作：查看详情、收藏商家、领取优惠券、预约活动、邀请匹配对象（本地模拟并显式声明不代表真实送达）、忽略、屏蔽；领券重复拦截 `BA_COUPON_ALREADY_CLAIMED`、容量/状态校验齐备，屏蔽后不再被匹配（HTTP 全动作实测）。
- [x] Step 5 商业转化约束：预约只写 `ba_bookings`（requested/confirmed/cancelled 三态，重复操作 `BA_BOOKING_NOT_ACTIONABLE`），**BA 模块任何路径都不创建 commerce_orders、不调用 Mock 支付、不产生交易流水**；UI 固定展示“不生成订单、不触发支付”声明。
- [x] 经营统计：`ba_interactions` 事件流聚合互动/对话/B2P/浏览/收藏/领券/预约/屏蔽九指标与转化率，浏览器实测统计卡与 HTTP 数据一致（如金苹果健康站互动 6、转化率 50%）。

## 十二、UI/UX、响应式与持久化

- [x] 新增「商业街区」导航与三视图（城市商家/Auto B2P 引荐/商家经营台），城市地图新增金色 BA 店铺标记（固定落点、点击进详情），懒加载不回归首屏单请求契约，封面 mock 与 `isBootDto` 测试不变。
- [x] 浏览器走查：地图 5 个 BA 标记、商家详情六面板、类别筛选与关键词搜索（含空态与复合筛选交集）、场景对话开场与历史持久化、B2P 一键匹配与商机卡、经营台统计/预约/自建商家列表、入驻表单全字段。
- [x] 响应式：沿用全站 768/420px 断点，商家网格与统计卡窄屏降单列、长表单弹窗近全高；浏览器自动化工具不支持视口缩放，窄屏以媒体查询走查 + 同模式既有页面验证间接覆盖。
- [x] 持久化：stop→open 重启后 5 商家、5 场 BA 对话（3 scene + 2 b2p）、2 条商机（含 booked/邀请标记）、2 条预约与全部统计完整保留（HTTP 实测）；运行时诊断零错误。

---

# 内置 Business Agent 在场模式轮换验收（0.7.2，2026-12）

> 范围：demo 内置（种子）Business Agent 在自动托管 / 离线 / 真人在线三种模式间随机切换的匹配系统优化。在场模式为运行时派生字段，无数据库迁移、无后台定时器、无外部网络依赖。

## 十三、工程与测试

- [x] Host 严格检查通过，typecheck 与 compilation 零错误诊断（最终 buildId `5911c3476fd38eea84ce4e6114213cd930ad0120ee3a9b7f3adf4e0b4cc45c42`；`WORKBENCH_LARGE_MODULE` 三条为历史遗留大文件维护建议，不阻断构建）。
- [x] 自动化测试 61/61 通过：`business.test.ts` 由 12 项增至 18 项，新增 6 项在场模式用例——枚举守卫（含越界/缺失拒绝）、自建商家恒定自动托管与未知 ID 兜底、时间桶内稳定与确定性复现、每桶 1 真人/1 离线/2 托管分布、36 桶内每个种子商家轮遍三种模式、中文标签与色调映射；测试不访问正式数据库。
- [x] 无 schema 变更：`presenceMode` 由 `business-sim.baPresenceModeAt` 按 60 秒时间桶 + mulberry32/Fisher–Yates 确定性洗牌推导（早期 FNV 哈希排序方案实测存在排名相关性，已废弃），不写库、重启结果不变；`workbench.preview.json` 首屏 mock 契约不变。

## 十四、服务端门禁与 HTTP 冒烟（正式库实例）

- [x] `GET /api/business/agents` 每个商家返回 `presenceMode` 枚举；4 个种子商家任意时刻恰好 1 真人在线 / 1 离线 / 2 自动托管，自建商家恒定 `auto`（多次采样实测，跨时间桶观察到模式整体轮换）。
- [x] 离线门禁：离线商家建场返回 `BA_OFFLINE`（对话）、预约返回 `BA_OFFLINE`（预约），HTTP 实测错误信封文案正确。
- [x] 通道对齐：真人在线商家请求 auto 通道、自动托管商家请求 human 通道均返回 `BA_PRESENCE_MODE_MISMATCH` 并带中文引导；模式匹配的正向建场（auto/human 各一）成功，返回 `mode` 与请求一致且含 BA 主动开场白。
- [x] Auto B2P：`POST /api/business/b2p/run` 自动跳过离线商家（实测离线 ba-001 未被选中，命中在线 ba-004，匹配分 44）；全量不可用时 `B2P_NO_MATCH` 文案含离线原因。

## 十五、浏览器走查（browserUrl 实测）

- [x] 商业街区卡片：模式徽标（自动托管/离线/真人在线）与标题区同排展示，离线商家卡片置灰且「进入场景」入口禁用，详情弹窗同徽标与离线提示条。
- [x] 场景对话弹窗：顶部「当前在场模式」提示条随商家模式变化；两张模式卡片仅匹配当前模式者可点击，禁用卡片描述位替换为门禁原因（实测文案「商家当前由 Business Agent 自动托管，请使用托管对话」）；历史对话标签不受轮换影响。
- [x] 城市地图：金色店铺标记右上角状态点（草绿/金/石头灰）与图例三项（店铺真人在线/自动托管/离线），aria-label 朗读当前模式；两次观察间实测模式整体轮换（如同屏商家由「附魔书屋离线」切换为「金苹果健康站离线」）。


## 十三、城市地图中国古代 × 乐高 2K 视觉重构（0.7.1，2026-12）

- [x] Host 严格检查通过，typecheck/compilation 零错误诊断（最终 buildId `00aaef70bfce0905cba9ddb5bac7ce2f4687f27c547970b34138355c18ce94c3`；3 个 WORKBENCH_LARGE_MODULE 为既有结构警告非错误）；node:test 61/61 全绿。
- [x] 纯表现层边界：`CityMapDto` 契约、2.5s 轮询、city-sim/business-sim 坐标纯函数与全部 data-test-id 零变更；HTTP 冒烟 `/api/city/map`（4 街区/6 市民/self 百分比坐标）与 `/api/business/agents`（5 商家，presence 实测含 auto/offline/human 三模式）正常。
- [x] 浏览器 DOM 核验：`.map-precinct`=4、市民 `map-marker-*`=6、`map-self-marker` 存在且 aria-label 正确、`.ba-map-marker`=5 且 class 覆盖 auto/human/offline 三种在场模式、牌匾 font-family 解析为楷体栈、头像 borderRadius=10px、地图圆角 12px、文档横向溢出=0。
- [x] 视觉要素截图确认：青砖凸点乐高底板、红日祥云与城墙雉堞、四大木质楷体牌匾、迷你飞檐店铺、光泽积木头像与头顶凸点、本人钻石青「我」标记同屏无遮挡。
- [x] 响应式：360px 视口文档与地图横向溢出均为 0，全部标记与牌匾完整可见；截图归档 `D:\attempt\Simcity_network\simcity-ancient-lego-1280.png` 与 `simcity-ancient-lego-360px.png`。
- [x] 同期修复并行迭代遗留：presenceMode 半成品重构的 7 处编译错误（DTO 字段/仓储导入/路由残片/弹窗变量与导入/组件导入/格式化类型导入）与 manifest.json 拼接残片，修复后全量测试与构建闭环。

# 钱包 Token 计量台账验收（0.8.0，2026-12）

## 十六、工程与测试

- [x] Host 严格检查通过，typecheck/compilation 零错误诊断（最终 buildId `fbf35294c40def1514b5ee0ac088701ee3fbe540dfe57832df80e2585d6f8fdf`；3 个 WORKBENCH_LARGE_MODULE 为 BA 模块既有结构警告非错误）；node:test 70/70 全绿，含新增 `token-usage.test.ts` 9 项（年月日过滤层级与越界拦截、删除请求守卫与 200 条上限、本地文本估算口径、宿主 usage 读取容错、台账汇总、记录日期回退、DTO 守卫），测试不访问正式数据库。
- [x] 迁移只追加：`0006_token_usage.sql` 新增 `token_usage_records` 表（record_date/created_at 双索引）与 24 条跨 2026 年 10-12 月种子记录，未改动 0001-0005；stop→open 重启后台账与筛选能力完整保留（实测 17 条记录、9771 tokens 不丢，重启后新对话计量继续写入）。
- [x] 全部 HTTP/JSON 经 unknown 运行时守卫校验；仓储层 snake_case 行 → camelCase DTO；浏览器侧不引入 Node/Host SDK（token-meter 纯函数位于 services 仅供服务端，UI 格式化独立维护在 commerce-format）。
- [x] 同期修复并行迭代遗留：0.7.x BA 重构误删的 `VenueDto` 接口声明（city-route/route-helpers/simcity 三处引用断裂）按 buildVenues 实际产出恢复原结构。

## 十七、按年月日查找 Token 消耗记录（需求第 1 点）

- [x] 年/月/日三级级联筛选：月依赖选年、日依赖选月，未满足前置条件下拉禁用；选项由台账真实数据派生（实测 monthsByYear 随删除动态收缩，11 月删空后下拉不再出现）。
- [x] HTTP 实测：无参数返回全量 24 条；`year=2026` 返回 24 条；`year=2026&month=11` 返回 7 条且日期前缀全部为 2026-11；`year=2026&month=12&day=1` 精确返回 2 条；有月无年、有日无月均返回 `TOKEN_FILTER_INVALID`，越界月份 13/日期 32/年份 1999 同样拦截。
- [x] 筛选结果汇总联动：四格统计（记录条数/输入/输出/合计 Tokens）随筛选实时重算，数字千分位格式化。

## 十八、删除记录与二次确认（需求第 2、3 点）

- [x] 单条手动删除：每行红石红删除按钮，HTTP 实测删除后同筛选结果减 1 且实际删除行数与请求一致。
- [x] 多选/全选批量删除：行复选框多选、表头复选框全选并支持 indeterminate 半选态，批量按钮实时显示已选条数；服务端强制单次上限 200 条，空数组与超上限返回 `TOKEN_DELETE_INVALID`（HTTP 实测）。
- [x] 删除前确认对话框：单条与批量均弹出居中确认弹窗，明示影响范围（单条含时间/场景/合计 Tokens，批量含筛选范围与条数）与「删除后不可恢复」；「确认删除」红石红按钮执行、「取消」石头灰按钮关闭且数据零变化（浏览器实测取消后记录数不变）。
- [x] 删除后选择集自动清空、列表与汇总即时重算，筛选结果为空时展示统一空态引导。

## 十九、计量来源诚实性与浏览器走查

- [x] 双来源可追溯：宿主 LLM 返回合法 usage 时记 `meter_source=host` 真实 Tokens（实测 a2a 对话落库 564/1151 tokens、模型 ID 完整）；usage 缺失、本地降级与 r2r 模拟回复走 `estimateUsage` 文本估算并标 `meter_source=estimated`（实测 r2r 估算 25 tokens、model_id 为空），UI 以钻石青/石头灰徽标区分，不存在把估算包装成宿主计量的路径。
- [x] 覆盖落库点：a2a/r2a/r2r 三类对话每轮一条、入驻画像生成一条，备注含市民名、场景中文名与轮次。
- [x] 浏览器走查（browserUrl 实测）：钱包页 Token 计量面板渲染 24 行种子+实时记录、级联筛选与汇总联动、单删确认/取消两路径、多选 2 条与全选 4 条批量删除（含半选态）、删除后空态文案；360px 视口文档宽 345px 无横向溢出（筛选降双列、批量按钮全宽、宽表内部横滚），截图归档于本机浏览器截图目录。

# 完整去场所化验收（0.9.0，2026-12）

## 二十、工程与数据基座

- [x] 迁移只追加：新增 `0007_drop_venue_columns.sql`，先 DROP `idx_citizens_venue`/`idx_business_agents_venue` 两个场所索引，再 DROP `citizens`/`conversations`/`business_agents` 三表 `venue_id` 列；临时库全量迁移链（0001→0007）试跑通过——列与索引清除、种子行数不变（citizens=6、business_agents=4、tag_catalog=105、目录 12、券 8）、去列后三表插入正常；正式库 `workbench_runtime open` 启动零诊断，迁移自动应用成功。
- [x] 活代码零场所残留：`src/`、`tests/`、`workbench.preview.json`、`manifest.json` 全量 grep 无 venue/Venue/districts/四大场所名称命中（「咖啡风味」等自然语义词除外）；`services/venues.ts` 文件删除，历史迁移 0001/0004 保持只追加不修改。
- [x] 自动化测试：`node --test tests/*.test.ts` 78 项全绿（基线 70 + 新增 8 项 presence-sim 用例；重写 city-sim/business/matching 耦合用例对齐单街区与六类别签名）；Host `check_workbench_project` strict typecheck/compilation 通过，仅余 3 个既有 LARGE_MODULE 结构警告（非错误）。
- [x] Token 计量链路完整保留：`recordChatMeter`、宿主 usage 通道、`estimateUsage` 估算、`insertTokenUsage` 台账与 token-repo/token-meter 零 venue 耦合，token-usage 9 项用例不受影响。

## 二十一、四项硬性需求验收

- [x] 需求① PA 自由行走：`city-sim` 航点改为全城边界单参推导（`waypointsFor(citizenId)`/`citizenPositionAt(citizenId, nowMs)`），地图快照仅含 `commercialDistrict` 单街区矩形；HTTP 实测 `/api/city/map` 无 districts 键、commercialDistrict={name:商业街区，x:6,y:10,width:88,height:76}、6 市民与 self 标记齐全，浏览器实测市民标记持续平滑游走。
- [x] 需求② 话题社交迁移 BA：`ba-topics.baTopic(category)` 六类话题映射承接原四场所话题域，场景对话建场 topic 全部由类别推导；市民社交对话统一 `SOCIAL_TOPIC='日常社交'` 落库，`b2p-matching` 关键词表改按 `BaCategory` 组织，四类兴趣命中对应类别商家的单测全绿。
- [x] 需求③ 店内 PA 列表与市民跳转：`presence-sim` 纯函数 + `GET /api/business/agents/:baId/presence` 端点（HTTP 实测返回访客信封、不存在商家返回 BA_NOT_FOUND、跨店访客互斥且一名市民同桶最多一店）；浏览器实测商家详情「店内实况」面板空态文案与真实访客卡片（顾星河·与 Business Agent 对话中）均渲染，点击访客卡片成功打开市民公开资料弹窗（含「发起聊天」入口的既有 CitizenModal）。
- [x] 需求④ 自动托管概率行为：45 秒时间桶确定性推导 roaming/seated/talking 三态（进店概率 0.5、进店对话概率 0.45），单测覆盖桶内稳定、跨桶轮遍三态、店铺散开、50% 进店比例分布与暂停店铺零访客；浏览器跨分钟观察到 BA 在场模式轮换与访客列表自动刷新。

## 二十二、契约、封面与浏览器走查

- [x] 契约守卫：新增 `isShopPresenceDto`/`isShopVisitorDto` 运行时守卫，枚举越界、字段类型错误与空 baId 均拒绝；`isCityMapDto` 改为校验 commercialDistrict 单街区结构，守卫拒绝用例同步更新且全绿。
- [x] 封面演示：`workbench.preview.json` 移除 venues 数组与 6 名市民的 venueId 字段，app.version 同步 0.9.0，`contracts.test.ts` 的 `isBootDto` 校验通过，首屏仍只请求 `/api/boot`。
- [x] 浏览器走查（browserUrl 实测）：地图仅渲染单一「商业街区」牌匾且四个具名场所名称零出现；商业街区列表→商家详情→店内实况→市民公开资料弹窗全链路可达；BaFormModal 入驻表单无任何街区/场所字段；BA 地图标记与详情页在场模式徽标随时间桶轮换正常。

# 东方积木古城 3D 等距重建与视觉重构验收（0.10.0 / 0.10.1，2026-12）

> 范围：城市地图视觉层由 2.5D 像素底板切换为纯 CSS preserve-3d 等距三维古城；契约、服务端、数据模型与业务流程零改动，迁移 0008 仅做种子文案重构与第 5 家种子商家追加。

## 二十三、工程与测试

- [x] 编译阻断修复：`CityEnvironment.tsx` 缺失 `DISTRICT_RECT` 导入（4 个 TS2304）补回后，0.10.0 古城场景首次通过 Host strict 构建；最终构建 buildId `aa9290a1b6fb73db45df48660a87559f546b1216c3b2d44d3eeb23c7dabe2d03`，typecheck/compilation 零错误诊断（仅 3 个既有 LARGE_MODULE 结构警告）。
- [x] 自动化测试 85/85 通过：原 78 项 + `ancient-visual.test.ts` 7 项（人偶外观确定性/枚举合法/七角色剪影签名互异、五种子商铺徽记装饰、七类别基线与自建店 Logo 染色兜底、世界坐标边界、computeFit 菱形适配数学与 NaN 守卫），测试不访问正式数据库。
- [x] 迁移只追加：0008 保留 ba-001..004 主键与全部外键关系，仅 UPDATE 文案/地址/照片/目录/券活动；新增 ba-005 红石铁馆健身工坊（fitness 枚举末尾追加，向后兼容）；HTTP 实测 6 商家全部 active，ba-004 介绍文案无体检/门诊/血压/诊断治疗残留。
- [x] 封面 mock 契约：`workbench.preview.json` 版本同步 0.10.1，`isBootDto` 字符串版本守卫通过，首屏仍只请求 `/api/boot`。

## 二十四、几何体与相机修复（0.10.1 核心缺陷）

- [x] 立方体东西侧面朝向修复：原 `rotateY(±90deg)` 使面片宽度轴错误映射世界 z，侧墙投影宽度仅等于盒高（薄屋顶塌缩为 4-5px 黑色竖鳍）；追加 `rotateZ(90deg)` 后计算矩阵与手工投影推导一致（local x→世界 y、local y→世界 z、法线→±世界 x），截图确认竖鳍消失、建筑呈现真实侧墙体积，南/北/顶面未改动面行为不变。
- [x] 相机适配重写：`computeFit` 纯函数按 rotateX(55)rotateZ(-45) 菱形外接（DIAMOND_W=(W+H)/√2、DIAMOND_H=DIAMOND_W·cos55°、挤出余量 96px）推导，实测桌面视口 scale=0.577 与公式手算一致；非法/零尺寸输入回退下限 0.2 不抛错；放大两级 scale 0.620→0.930、复位精确回到初始 transform。

## 二十五、浏览器走查（browserUrl 实测，1280px 视口）

- [x] 场景 DOM 核验：`.iso-viewport`/`.iso-world` 各 1、`.bld-anchor`=6（5 种子 + 1 自建，三态在场模式 class 齐全）、`.fig-anchor`=7（6 市民 + map-self-marker，含「我」金牌）、城墙/城门楼/水道/石桥/园林/池塘/9 树/6 灯笼杆/14 建筑灯笼/3 相机按钮 + 1 昼夜按钮、「商业街区」牌匾存在，文档横向溢出=0。
- [x] 人偶差异化：7 个 fig-sprite 的发型/袍式/表情 class 组合签名两两不同（uniqueFigureSigs=7/7），姓名名牌与在线状态点正确。
- [x] 交互链路：悬停建筑出现 `.iso-hover-card`（店名/类别/在场模式/营业时间/当期活动）移出消失；DOM 点击 ba-001 打开详情弹窗，七面板（店内实况/店铺介绍/店铺照片/商品服务目录/优惠券活动/预约报名/行为配置）与 3 目录行 2 券卡齐全且无医疗表述；点击市民人偶打开公开资料弹窗含「发起聊天」按钮。
- [x] 昼夜切换：`data-day-night` 在 day/night 间切换，夜景凝胶层 + 明月 + 灯笼暖光 + 窗棂亮灯渲染正常，preserve-3d 未被压平（截图 07 实证）。
- [x] 招牌零截断：6 块 `.bld-signboard` 全部 scrollWidth ≤ clientWidth，长店名（红石铁馆健身工坊/工作室）自动两行排布。

## 二十六、窄屏响应式验收（同源 iframe 模拟，媒体查询真实生效）

- [x] 360×720：`matchMedia('(max-width:768px)')` 命中，文档横向溢出=0，iso-viewport 315×443，相机 scale=0.214（与 computeFit 手算一致），6 建筑/7 人偶/昼夜按钮齐全，招牌越界数=0；截图 `acceptance/09-ancient-city-360px.png`。
- [x] 768×900（边界视口）：窄屏媒体查询命中，横向溢出=0，iso-viewport 739×555，scale=0.502，元素计数齐全，招牌越界数=0；截图 `acceptance/10-ancient-city-768px.png`。
- [x] 1280px 桌面：白昼/夜景/放大细节三张截图归档 `acceptance/06-ancient-city-rework-day.png`、`07-ancient-city-rework-night.png`、`08-ancient-city-zoom-detail.png`；验收后注入 iframe 已全部移除，页面无残留副作用。

