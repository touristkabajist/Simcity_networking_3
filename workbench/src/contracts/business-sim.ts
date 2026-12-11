// ABOUTME: Business Agent 地图落点与在场模式纯函数（浏览器与服务端共用）：店铺是固定建筑，不随时间游走。
//
// 设计取舍：Business Agent 标记在唯一商业街区矩形内按确定性哈希选择网格槽位落位，不写库、无定时器，
// 服务重启结果不变；与 city-sim 的市民游走模型刻意区分——市民 PA 会移动，商家店铺固定。
// 内置（种子）商家的在场模式同样不写库：按时间桶做确定性哈希洗牌，在自动托管/离线/真人在线间轮换，
// 对观察者呈现为随机切换，桶内稳定不闪烁、跨桶轮换、重启结果不变；自建商家恒定自动托管。
// 本模块不导入任何服务端、数据库或 Host SDK 实现，可被浏览器页面直接引用。

import { COMMERCIAL_DISTRICT } from './city-sim.ts';
import type { BaOwnerType, BaPresenceMode } from './business.ts';

export interface BaMapPoint {
  x: number;
  y: number;
}

// 商业街区预留 3 列 x 4 行共 12 个店铺槽位，多家 Business Agent 按哈希散开，避免重叠
const GRID_COLUMNS = 3;
const GRID_ROWS = 4;

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// 店铺固定落点：相同 baId 永远落在商业街区内同一槽位中心，坐标为地图容器百分比（0-100）
export function baMapPosition(baId: string): BaMapPoint {
  const rect = COMMERCIAL_DISTRICT;
  const slot = hashString(`ba-slot:${baId}`) % (GRID_COLUMNS * GRID_ROWS);
  const column = slot % GRID_COLUMNS;
  const row = Math.floor(slot / GRID_COLUMNS);
  const cellWidth = rect.width / GRID_COLUMNS;
  const cellHeight = rect.height / GRID_ROWS;
  // 槽位中心略向内收，避开街区招牌与边界，保证标记完整可见
  const x = rect.x + cellWidth * column + cellWidth * 0.5;
  const y = rect.y + cellHeight * row + cellHeight * 0.55;
  return {
    x: round2(Math.min(98, Math.max(2, x))),
    y: round2(Math.min(96, Math.max(4, y))),
  };
}

// 在场模式轮换时间桶：桶内模式稳定不闪烁，跨桶重新洗牌，演示时每分钟可观察到一次随机切换
export const BA_PRESENCE_BUCKET_MS = 60_000;

// 每个时间桶内按洗牌排名分配模式：第 1 名真人在线、第 2 名离线、其余自动托管。
// 0.10.0 起内置商家扩为 5 家（新增红石铁馆健身工坊），每桶恰好呈现 1 真人 / 1 离线 / 3 托管，
// 三种模式同屏可见，且每个商家跨桶都会轮遍三种模式；排名超出表长时兜底自动托管。
const SEED_PRESENCE_PATTERN: readonly BaPresenceMode[] = ['human', 'offline', 'auto', 'auto', 'auto'];

// 确定性 PRNG：相同种子产生相同序列，保证模拟可复现、可测试（与 city-sim 同一算法）
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

// 内置 Business Agent 在场模式：由「商家种子 + 当前时间桶」确定性推导，不写库、无后台定时器。
// ownerType 非 seed（用户自建商家）不参与演示轮换，数字化实体恒定为自动托管。
export function baPresenceModeAt(
  baId: string,
  ownerType: BaOwnerType,
  allSeedBaIds: readonly string[],
  nowMs: number,
): BaPresenceMode {
  if (ownerType !== 'seed') return 'auto';
  const bucket = Math.floor(nowMs / BA_PRESENCE_BUCKET_MS);
  // 每个时间桶一个独立 PRNG 流做 Fisher–Yates 洗牌：排列无偏、桶间独立，
  // 避免直接对 FNV 哈希排序造成的排名相关性；相同桶与种子列表永远得到同一排列
  const order = [...allSeedBaIds];
  const rand = mulberry32(hashString(`ba-presence:${bucket}`));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const rank = order.indexOf(baId);
  if (rank < 0) return 'auto';
  return SEED_PRESENCE_PATTERN[rank] ?? 'auto';
}
