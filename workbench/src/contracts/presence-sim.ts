// ABOUTME: 商铺在场模拟纯函数（浏览器与服务端共用）：自动托管下 PA 在「城市游走 / 入座 / 与 Business Agent 对话」
// 三态间按时间桶确定性切换，并推导当前所在店铺；不写库、不依赖后台定时器，服务重启结果不变。
//
// 设计取舍与 city-sim/business-sim 同一哲学：在场状态不持久化，全部由「市民种子 + 营业店铺集合 + 当前时间桶」
// 哈希推导。任意时刻轮询都得到时间精确且可复现的结果，前端轮询即可呈现 PA 随时进出店铺的生动感；
// 远程真实用户接入后只需把本模块替换为实时数据源，ShopPresenceDto 契约不变。
// 本模块不导入任何服务端、数据库或 Host SDK 实现，可被浏览器页面直接引用。

// 在场状态时间桶：桶内状态稳定不闪烁，跨桶重新洗牌；45 秒一轮，演示时每分钟可观察到 1-2 次进出变化
export const PRESENCE_BUCKET_MS = 45_000;
// 每个时间桶内单名 PA 进入任意店铺的概率约 50%，其余时间在城市公共区域自由游走
export const INSIDE_SHOP_RATIO = 0.5;
// 进店后与 Business Agent 对话的概率（余下为入座），呼应「有概率对话、有概率入座或离开」的需求
export const TALKING_RATIO = 0.45;

export type CitizenPresenceState = 'roaming' | 'seated' | 'talking';

export interface CitizenPresence {
  citizenId: string;
  state: CitizenPresenceState;
  // roaming（城市游走/离开店铺）时为 null；seated/talking 时为所在 Business Agent 店铺 id
  baId: string | null;
}

// 店铺维度的在场访客：只可能是入座或对话两种店内状态
export interface ShopVisitor {
  citizenId: string;
  state: 'seated' | 'talking';
}

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

// 归一到 [0, 1) 的确定性哈希骰：相同桶与种子永远得到同一骰值
function hashRoll(scope: string, bucket: number, citizenId: string): number {
  return hashString(`${scope}:${bucket}:${citizenId}`) / 4294967296;
}

// 单名市民的实时在场：时间桶 + 身份 + 当前营业店铺集合确定性推导，空店铺集合时全员城市游走
export function citizenPresenceAt(
  citizenId: string,
  activeBaIds: readonly string[],
  nowMs: number,
): CitizenPresence {
  const bucket = Math.floor(nowMs / PRESENCE_BUCKET_MS);
  const inside = hashRoll('presence:inside', bucket, citizenId) < INSIDE_SHOP_RATIO;
  if (!inside || activeBaIds.length === 0) {
    return { citizenId, state: 'roaming', baId: null };
  }
  // 店铺归属用整数哈希取模（归一化浮点值取模会得到小数索引），保证落点始终是合法数组下标
  const shopIndex = hashString(`presence:shop:${bucket}:${citizenId}`) % activeBaIds.length;
  const baId = activeBaIds[shopIndex];
  const talking = hashRoll('presence:state', bucket, citizenId) < TALKING_RATIO;
  return { citizenId, state: talking ? 'talking' : 'seated', baId };
}

// 某家店铺当前的店内 PA 列表：按传入市民顺序稳定排序，仅包含入座/对话两种店内状态
export function shopVisitorsAt(
  baId: string,
  citizenIds: readonly string[],
  activeBaIds: readonly string[],
  nowMs: number,
): ShopVisitor[] {
  const visitors: ShopVisitor[] = [];
  for (const citizenId of citizenIds) {
    const presence = citizenPresenceAt(citizenId, activeBaIds, nowMs);
    if (presence.baId === baId && presence.state !== 'roaming') {
      visitors.push({ citizenId, state: presence.state });
    }
  }
  return visitors;
}
