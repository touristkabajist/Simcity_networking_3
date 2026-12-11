// ABOUTME: 五类古风商铺的建筑外观配置（纯常量与纯函数，浏览器侧专用）。
//
// 设计取舍：商家身份、目录、券活动与行为开关全部保留在既有 business_agents 数据模型中，
// 本模块只派生「房子长什么样」——按 BaCategory 给出门墙、黛瓦、灯笼、徽记与装饰主题，
// 种子商家（ba-001..005）有专属微调，用户自建商家走通用古风铺面并以其 logoColor 染色。
// 不引入外部图片资源，所有质感由 CSS 渐变与积木面片承担。

import type { BaCategory, BaOwnerType } from '../../contracts/business.ts';

// 建筑装饰主题：对应五类商家的叙事道具，CSS 组件按此键渲染专属细节
export type BuildingDecor =
  | 'kitchen'        // 开放式灶膛 + 蒸汽
  | 'floatingBooks'  // 悬浮附魔书
  | 'herbs'          // 百草园草本
  | 'redstoneLamp'   // 红石机关灯牌
  | 'trainingYard'   // 木人桩与石锁
  | 'generic';

export type BuildingEmblem = 'wok' | 'book' | 'apple' | 'film' | 'dumbbell' | 'shop';

export interface BuildingStyle {
  wall: string;
  wallDark: string;
  pillar: string;
  roof: string;
  roofDark: string;
  ridge: string;
  signBg: string;
  signText: string;
  lanterns: number;
  glow: string;
  emblem: BuildingEmblem;
  decor: BuildingDecor;
  height: number;
}

interface BuildingSeed {
  wall: string;
  wallDark: string;
  pillar: string;
  roof: string;
  roofDark: string;
  ridge: string;
  signBg: string;
  signText: string;
  lanterns: number;
  glow: string;
  emblem: BuildingEmblem;
  decor: BuildingDecor;
  height: number;
}

// 类别基线：七类机器枚举（含 cafe/life_service 通用铺位）各自的古风建筑语言。
// 0.10.1 调色：矮胖玩具比例（墙身 54-72）、高明度积木色墙、带彩度的黛瓦（弃用近黑屋顶），
// 配合 CSS 屋顶凸点与暖色AO渐变，贴近 LEGO 2K 式迷你积木质感。
const CATEGORY_BASE: Record<BaCategory, BuildingSeed> = {
  restaurant: {
    wall: '#d96a4f', wallDark: '#b04a36', pillar: '#8a3b28', roof: '#4a6072', roofDark: '#374b5c',
    ridge: '#f2c14e', signBg: '#6b3220', signText: '#ffe9c4', lanterns: 4, glow: '#ff9a3d',
    emblem: 'wok', decor: 'kitchen', height: 64,
  },
  bookstore: {
    wall: '#b07a45', wallDark: '#8a5a2e', pillar: '#5e3d20', roof: '#3f5486', roofDark: '#2e3f6b',
    ridge: '#e8c87e', signBg: '#2e3f6b', signText: '#f0e6cf', lanterns: 2, glow: '#7fd4ff',
    emblem: 'book', decor: 'floatingBooks', height: 68,
  },
  cinema: {
    wall: '#7d63a0', wallDark: '#5f4980', pillar: '#463560', roof: '#5c4670', roofDark: '#453457',
    ridge: '#ff7a5c', signBg: '#3a2c4e', signText: '#ffd9c2', lanterns: 2, glow: '#ff5a4d',
    emblem: 'film', decor: 'redstoneLamp', height: 72,
  },
  hospital: {
    wall: '#f2ead8', wallDark: '#d8ccb2', pillar: '#7a8f6a', roof: '#57856b', roofDark: '#41664f',
    ridge: '#f2c14e', signBg: '#41664f', signText: '#f6f3e4', lanterns: 2, glow: '#ffe9a8',
    emblem: 'apple', decor: 'herbs', height: 58,
  },
  cafe: {
    wall: '#c98f52', wallDark: '#a36e38', pillar: '#6e4520', roof: '#6b513c', roofDark: '#523d2c',
    ridge: '#e8c87e', signBg: '#523d2c', signText: '#ffe9c4', lanterns: 2, glow: '#ffb86b',
    emblem: 'shop', decor: 'generic', height: 54,
  },
  life_service: {
    wall: '#aebcc6', wallDark: '#8898a3', pillar: '#5f707c', roof: '#4a6072', roofDark: '#374b5c',
    ridge: '#e8c87e', signBg: '#374b5c', signText: '#f0e6cf', lanterns: 2, glow: '#ffe9a8',
    emblem: 'shop', decor: 'generic', height: 52,
  },
  fitness: {
    wall: '#cc5a4a', wallDark: '#a34134', pillar: '#7a2c22', roof: '#5c4038', roofDark: '#452f29',
    ridge: '#ff7a5c', signBg: '#452f29', signText: '#ffd9c2', lanterns: 2, glow: '#ff6a4d',
    emblem: 'dumbbell', decor: 'trainingYard', height: 66,
  },
};

// 种子商家微调键：保证五家招牌店铺各有独立建筑身份，后续新增种子在此扩展
const SEED_OVERRIDES: Record<string, Partial<BuildingSeed>> = {
  'ba-001': { lanterns: 4, height: 66 },
  'ba-002': { lanterns: 2, height: 70 },
  'ba-003': { lanterns: 2, height: 74 },
  'ba-004': { lanterns: 2, height: 60 },
  'ba-005': { lanterns: 2, height: 68 },
};

export interface BuildingStyleInput {
  id: string;
  ownerType: BaOwnerType;
  category: BaCategory;
  logoColor?: string;
}

// 商家 → 建筑风格：种子店走类别基线 + 专属微调；自建店走通用铺面并以 Logo 色染墙
export function buildingStyleFor(input: BuildingStyleInput): BuildingStyle {
  const base = CATEGORY_BASE[input.category] ?? CATEGORY_BASE.life_service;
  if (input.ownerType === 'seed') {
    return { ...base, ...(SEED_OVERRIDES[input.id] ?? {}) };
  }
  const tint = input.logoColor && /^#[0-9a-fA-F]{6}$/.test(input.logoColor) ? input.logoColor : '#a8743f';
  return {
    ...CATEGORY_BASE.life_service,
    wall: tint,
    wallDark: shade(tint, -28),
    pillar: shade(tint, -46),
    emblem: 'shop',
    decor: 'generic',
  };
}

// 十六进制颜色明暗调整：amount 负向加深、正向提亮，返回 #rrggbb
function shade(hex: string, amount: number): string {
  const value = hex.replace('#', '');
  const num = parseInt(value, 16);
  const clamp = (channel: number) => Math.max(0, Math.min(255, channel + amount));
  const r = clamp((num >> 16) & 255);
  const g = clamp((num >> 8) & 255);
  const b = clamp(num & 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
