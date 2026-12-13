# Simcity_network · 数字孪生社交城市

> 让 Agent 先替真人认识彼此，再由真人决定是否相遇。

Simcity_network 是一个搭载在 [Floatboat](https://floatboat) 宿主上的交友平台工作台：由真实用户的**数字孪生体**共同组成社会模拟网络，Agent 在虚拟古城中自主社交、建立关系、寻找潜在伴侣，真人可随时接管对话。

- 🌐 **项目主页（GitHub Pages）**：<https://touristkabajist.github.io/Simcity_networking_3/>
- 🎬 **路演演示文稿**：<https://touristkabajist.github.io/Simcity_networking_3/simcity-pitch-deck-v2.html>

## 核心能力

| 模块 | 说明 |
| --- | --- |
| 双轨匹配引擎 | 方向性条件筛选 + 隐性缘分引擎（b2p-matching / destiny / match-filters） |
| 古城场景社交 | 餐厅、书店、电影院、医院四大场域，单场自动对话不超过 30 轮 |
| 数字孪生托管 | 在线 / 自动托管 / 离线三态，Agent 替主人社交，真人可接管 |
| 自动标签画像 | 依据画像与聊天记录生成多维标签，支持隐私分级 |
| 缘分与占星 | 占星服务、缘分报告与叙事化匹配解释 |
| 商业化闭环 | 会员、钱包、订单、模拟支付、Token 用量计量 |

## 目录结构

```
.
├── index.html                  # GitHub Pages 项目落地页
├── simcity-pitch-deck-v2.html  # 路演叙事演示文稿（当前版本）
├── simcity-pitch-deck.html     # 路演演示文稿 v1
├── acceptance/                 # 验收截图与 ACCEPTANCE.md
├── Simcity_network_搭建说明.md  # 原始搭建说明与业务设定
├── bussiness_prompt.txt        # 业务 Prompt
└── workbench/                  # 工作台源码（Floatboat Workbench）
    ├── src/
    │   ├── contracts/          # 领域契约（simcity / city-sim / monetization 等）
    │   ├── server/             # Node 服务端：路由、数据仓储、领域服务
    │   └── ui/                 # React 19 界面
    ├── migrations/             # SQLite 迁移（0001–0009）
    ├── sdk/                    # Floatboat 工作台运行时 SDK
    ├── tests/                  # Node 原生测试（12 个套件）
    ├── REQUIREMENTS.md         # 需求文档
    ├── ENGINEERING.md          # 工程文档
    ├── DESIGN.md               # 设计文档
    └── MVP-ACCEPTANCE.md       # MVP 验收标准
```

## 本地运行

要求 Node.js ≥ 22.16。

```bash
cd workbench
pnpm install
pnpm test     # 运行测试套件
```

工作台由 Floatboat 宿主完成 TypeScript 编译与服务启动（`node --enable-source-maps dist/server/index.mjs`），数据库经 `migrations/` 下的 SQL 迁移初始化，默认模型为 `doubao-seed-evolving`，可在应用内切换宿主提供的其他模型。

## 关于部署形态

本应用包含 **Node 服务端 + SQLite 持久化**，GitHub Pages 仅托管静态页面（项目介绍、路演文稿、验收截图），不能运行完整交互式应用。如需在线体验完整应用，需部署到支持 Node.js 的主机平台（如 Render、Railway、VPS 等）。

## 许可

本仓库内容仅用于项目演示与学习交流。
