// ABOUTME: 城市实时模拟纯函数（浏览器与服务端共用）：PA 实时位置插值、对方本人在线轮换与玩家本人位置推导。
//
// 设计取舍：位置与在线状态不写库、不依赖后台定时器，全部由「市民种子 + 当前时间」确定性推导。
// 任意时刻轮询都能得到时间精确的位置，服务重启结果不变，前端轮询即可呈现连续移动；
// 远程真实用户接入后只需把本模块替换为实时数据源，契约 DTO（simcity.ts 中的 CityMapDto）不变。
// 场所体系下线后市民在全城范围自由游走，Business Agent 店铺统一落在唯一的商业街区矩形内。
// 本模块不导入任何服务端、数据库或 Host SDK 实现，可被浏览器页面直接引用。

import type {
  CityMapDto,
  CitizenSummaryDto,
  CommercialDistrictDto,
  MapSelfDto,
  MapSelfSummary,
} from './simcity.ts';
import { PROFILE_ID } from './simcity.ts';

// 前端轮询节奏，随响应下发，组件按此值设置定时器
export const MAP_TICK_MS = 2500;
// 对方本人在线状态的时间桶：桶内状态稳定，跨桶轮换，避免 UI 频繁闪烁
export const ONLINE_BUCKET_MS = 90_000;
// 每个航点之间的移动时长
const SEGMENT_MS = 7000;
const WAYPOINT_COUNT = 4;
// 6 位种子市民保持 4 位本人在线（2/3），保证 r2r 始终有可发起对象
const ONLINE_RATIO = 2 / 3;

export interface SimPoint {
  x: number;
  y: number;
}

// 商业街区：地图上唯一的街区矩形，Business Agent 店铺在其中按网格固定落位；
// 地图容器百分比坐标系（0-100），浏览器与服务端共用同一套布局常量
export const COMMERCIAL_DISTRICT: CommercialDistrictDto = {
  name: '商业街区',
  x: 6,
  y: 10,
  width: 88,
  height: 76,
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// 确定性 PRNG：相同种子产生相同序列，保证模拟可复现、可测试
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

function smoothStep(t: number): number {
  return t * t * (3 - 2 * t);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// 全城航点：每位市民按自身种子在地图边界内生成一组固定航点循环游走，不再归属任何场所街区
export function waypointsFor(citizenId: string): SimPoint[] {
  const rand = mulberry32(hashString(`waypoint:${citizenId}`));
  const points: SimPoint[] = [];
  for (let i = 0; i < WAYPOINT_COUNT; i += 1) {
    points.push({
      x: round2(clamp(6 + rand() * 88, 2, 98)),
      y: round2(clamp(8 + rand() * 84, 4, 96)),
    });
  }
  return points;
}

// 实时位置：在相邻航点间做 smoothstep 插值，时间驱动、无需写库
export function citizenPositionAt(citizenId: string, nowMs: number): SimPoint {
  return positionAlongWaypoints(waypointsFor(citizenId), nowMs);
}

// 航点循环插值共用逻辑：市民与玩家本人走同一套 smoothstep 时间驱动模型
function positionAlongWaypoints(waypoints: SimPoint[], nowMs: number): SimPoint {
  const cycleMs = waypoints.length * SEGMENT_MS;
  const elapsed = ((nowMs % cycleMs) + cycleMs) % cycleMs;
  const index = Math.floor(elapsed / SEGMENT_MS) % waypoints.length;
  const next = (index + 1) % waypoints.length;
  const raw = (elapsed % SEGMENT_MS) / SEGMENT_MS;
  const eased = smoothStep(raw);
  return {
    x: round2(lerp(waypoints[index].x, waypoints[next].x, eased)),
    y: round2(lerp(waypoints[index].y, waypoints[next].y, eased)),
  };
}

// 玩家本人在全城范围内生成固定航点循环游走，种子固定保证可复现
export function selfWaypoints(): SimPoint[] {
  const rand = mulberry32(hashString(`waypoint:${PROFILE_ID}`));
  const points: SimPoint[] = [];
  for (let i = 0; i < WAYPOINT_COUNT; i += 1) {
    points.push({
      x: round2(clamp(6 + rand() * 88, 2, 98)),
      y: round2(clamp(8 + rand() * 84, 4, 96)),
    });
  }
  return points;
}

// 玩家本人实时位置：与市民相同的时间驱动插值，服务重启结果不变
export function selfPositionAt(nowMs: number): SimPoint {
  return positionAlongWaypoints(selfWaypoints(), nowMs);
}

// 对方本人在线：按时间桶做确定性洗牌，每个桶固定在线人数（总人数的 2/3 向上取整）
export function ownerOnlineAt(citizenId: string, allCitizenIds: string[], nowMs: number): boolean {
  const bucket = Math.floor(nowMs / ONLINE_BUCKET_MS);
  const order = [...allCitizenIds].sort(
    (a, b) => hashString(`${bucket}:${a}`) - hashString(`${bucket}:${b}`) || a.localeCompare(b),
  );
  const onlineCount = Math.max(1, Math.ceil(order.length * ONLINE_RATIO));
  return order.indexOf(citizenId) < onlineCount;
}

// 聚合实时地图快照：商业街区矩形、市民位置/本人在线状态 + 玩家本人位置，全部由当前时间确定性推导
// self 为 null（未入驻无 profile）时快照中 self 同样为 null，前端不渲染玩家标记
export function buildCityMap(
  citizens: CitizenSummaryDto[],
  self: MapSelfSummary | null,
  nowMs: number,
): CityMapDto {
  const allIds = citizens.map((citizen) => citizen.id);
  const selfPoint: MapSelfDto | null = self
    ? { ...self, ...selfPositionAt(nowMs) }
    : null;
  return {
    serverTime: new Date(nowMs).toISOString(),
    tickMs: MAP_TICK_MS,
    commercialDistrict: { ...COMMERCIAL_DISTRICT },
    citizens: citizens.map((citizen) => {
      const point = citizenPositionAt(citizen.id, nowMs);
      return {
        ...citizen,
        x: point.x,
        y: point.y,
        ownerOnline: ownerOnlineAt(citizen.id, allIds, nowMs),
      };
    }),
    self: selfPoint,
  };
}
