// ABOUTME: 东方积木古城等距场景的内部坐标布局（纯常量与纯函数，浏览器侧专用）。
//
// 设计取舍：city-sim/business-sim 输出的是地图容器百分比坐标（0-100），等距世界使用固定的
// 内部像素坐标系（WORLD_W × WORLD_H），本模块只做百分比→像素的确定性映射，不改动任何模拟契约；
// 相机缩放/平移由 IsoCamera 在世界外层完成，世界内部坐标保持稳定，服务重启结果不变。

import { COMMERCIAL_DISTRICT } from '../../contracts/city-sim.ts';

// 等距世界内部逻辑尺寸：所有地面元素、建筑与人偶都在该坐标系内定位
export const WORLD_W = 1160;
export const WORLD_H = 860;

export interface WorldPoint {
  x: number;
  y: number;
}

// 百分比坐标 → 世界像素坐标（与 CityMapDto 的 x/y 百分比口径一致）
export function pctToWorldX(pctX: number): number {
  return Math.round((pctX / 100) * WORLD_W);
}

export function pctToWorldY(pctY: number): number {
  return Math.round((pctY / 100) * WORLD_H);
}

export function pctToWorld(pctX: number, pctY: number): WorldPoint {
  return { x: pctToWorldX(pctX), y: pctToWorldY(pctY) };
}

// 商业街区矩形（世界像素），与 city-sim.COMMERCIAL_DISTRICT 同一布局常量推导
export const DISTRICT_RECT = {
  x: pctToWorldX(COMMERCIAL_DISTRICT.x),
  y: pctToWorldY(COMMERCIAL_DISTRICT.y),
  width: Math.round((COMMERCIAL_DISTRICT.width / 100) * WORLD_W),
  height: Math.round((COMMERCIAL_DISTRICT.height / 100) * WORLD_H),
} as const;

// 建筑占地：商业街区 3×4 网格槽位内的固定 footprint，保证 12 槽位互不重叠
export const BUILDING_FOOTPRINT = { width: 172, depth: 116 } as const;

// 人偶在世界中的站立高度（脚底离地的 translateZ，留出地面阴影与基座厚度）
export const FIGURE_LIFT_Z = 6;

// ===== 相机适配（纯函数，可单测）=====
// 世界根节点变换为 rotateX(55deg) rotateZ(-45deg)：矩形世界旋转后在屏幕上的外接菱形
// 水平外接 = (W+H)/√2；垂直外接 = 同值 × cos55°，另需为建筑/人偶的挤出高度预留垂直余量。
export const WORLD_ROTATE_X_DEG = 55;
const DIAMOND_SPAN = (WORLD_W + WORLD_H) / Math.SQRT2;
export const DIAMOND_W = Math.round(DIAMOND_SPAN);
export const DIAMOND_H = Math.round(DIAMOND_SPAN * Math.cos((WORLD_ROTATE_X_DEG * Math.PI) / 180));
// 挤出余量：最高建筑（台基+墙身+屋顶+屋脊约 102 world-z）与人偶/招牌在屏幕垂直方向的投影
export const EXTRUSION_ALLOW = 96;
const FIT_FACTOR = 0.97;
const MIN_FIT = 0.2;

// 视口尺寸 → 世界适配倍率：保证旋转菱形与全部挤出体完整入画，不依赖 DOM 可离线单测
export function computeFit(viewportWidth: number, viewportHeight: number): number {
  if (!Number.isFinite(viewportWidth) || !Number.isFinite(viewportHeight) || viewportWidth <= 0 || viewportHeight <= 0) {
    return MIN_FIT;
  }
  const fit = Math.min(viewportWidth / DIAMOND_W, viewportHeight / (DIAMOND_H + EXTRUSION_ALLOW)) * FIT_FACTOR;
  return Math.max(MIN_FIT, fit);
}

// ===== 环境装饰布局（全部为静态装饰，pointer-events:none，不拦截任何标记点击）=====

// 北城墙与城门楼：城墙横贯世界北缘，城门楼居中
export const CITY_WALL = { x: 0, y: 0, width: WORLD_W, depth: 34, height: 26 } as const;
export const GATE_TOWER = { x: WORLD_W / 2 - 96, y: 6, width: 192, depth: 92, height: 96 } as const;

// 水道与石桥：南城水脉横贯，石桥接两岸步道
export const CANAL = { x: 0, y: 724, width: WORLD_W, depth: 64 } as const;
export const STONE_BRIDGE = { x: WORLD_W / 2 - 110, y: 708, width: 220, depth: 96, height: 18 } as const;

// 百草园（西南角园林）：池塘、假山、花木围合的安静角落
export const GARDEN = { x: 36, y: 556, width: 268, height: 152 } as const;
export const GARDEN_POND = { x: 60, y: 600, width: 128, depth: 84 } as const;

// 积木树：树干圆柱 + 分层叶团，沿城缘与园林散布
export const TREES: ReadonlyArray<WorldPoint & { scale: number }> = [
  { x: 74, y: 96, scale: 1 },
  { x: 1080, y: 84, scale: 1.08 },
  { x: 1062, y: 268, scale: 0.92 },
  { x: 88, y: 318, scale: 0.9 },
  { x: 1096, y: 470, scale: 1 },
  { x: 70, y: 520, scale: 0.82 },
  { x: 236, y: 584, scale: 0.86 },
  { x: 268, y: 668, scale: 0.78 },
  { x: 1042, y: 636, scale: 0.9 },
];

// 街角灯笼杆：暖光沿街道排布，入夜氛围由 CSS 发光动画承担
export const LANTERN_POLES: ReadonlyArray<WorldPoint> = [
  { x: 156, y: 150 },
  { x: 992, y: 156 },
  { x: 150, y: 430 },
  { x: 1004, y: 420 },
  { x: 360, y: 700 },
  { x: 806, y: 700 },
];

// 假山石与花丛：小体量碎景，打破大面积铺地的单调感
export const ROCKS: ReadonlyArray<WorldPoint & { scale: number }> = [
  { x: 210, y: 632, scale: 1 },
  { x: 244, y: 656, scale: 0.7 },
  { x: 990, y: 690, scale: 0.9 },
  { x: 132, y: 700, scale: 0.66 },
];

export const FLOWER_BEDS: ReadonlyArray<WorldPoint & { tint: string }> = [
  { x: 120, y: 566, tint: '#e58ac2' },
  { x: 176, y: 572, tint: '#f2c14e' },
  { x: 252, y: 612, tint: '#d96a6a' },
  { x: 1020, y: 556, tint: '#9b7ede' },
  { x: 1070, y: 586, tint: '#e58ac2' },
  { x: 336, y: 128, tint: '#f2c14e' },
  { x: 828, y: 122, tint: '#e58ac2' },
  { x: 986, y: 668, tint: '#d96a6a' },
];

// 石板步道：城门楼→商业街区的中轴直街与一条横向街坊，平面贴片不拦截点击
export const STONE_PATHS: ReadonlyArray<{ x: number; y: number; width: number; height: number }> = [
  { x: WORLD_W / 2 - 26, y: 104, width: 52, height: 612 },
  { x: 96, y: 388, width: WORLD_W - 192, height: 44 },
];

// 百草园凉亭：四柱攒尖顶小亭，园林视觉焦点
export const GARDEN_PAVILION = { x: 238, y: 636, width: 64, depth: 48, height: 46 } as const;

// 节庆彩旗串：红灯笼杆之间张拉的新春三角串旗（季节装饰），平面贴片 + 重复渐变绘制
export const FESTIVE_BANNERS: ReadonlyArray<{ x: number; y: number; width: number }> = [
  { x: 172, y: 132, width: 804 },
  { x: 178, y: 408, width: 800 },
];
