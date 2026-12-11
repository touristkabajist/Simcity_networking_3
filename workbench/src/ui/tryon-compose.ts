// ABOUTME: 试穿编排纯函数：把候选商品与当前装备状态合成为像素试衣间区域模型；不访问 DOM、网络或数据库。

import type { AssetCategory, AssetSlot, InventoryItemDto, ShopAssetDto } from '../contracts/monetization';

export interface TryOnRegionState {
  slot: AssetSlot;
  color: string;
  pattern: string;
  sourceName: string;
  // 试穿候选商品占据的区域（预览语义上临时替换当前装备，不写库）
  isCandidate: boolean;
  // 用户当前已装备商品占据的区域
  isEquipped: boolean;
}

export interface TryOnComposition {
  category: AssetCategory;
  candidateSlot: AssetSlot;
  regions: TryOnRegionState[];
}

// 每个分类舞台固定四个装备槽区域，与 0002 迁移中的 slot 枚举一一对应
export const STAGE_SLOTS: Record<AssetCategory, AssetSlot[]> = {
  agent: ['outfit', 'hair', 'accessory', 'emote'],
  scene: ['house_exterior', 'wallpaper', 'furniture', 'garden'],
  social_fx: ['chat_bubble', 'entrance_fx', 'city_badge', 'namecard'],
};

// 未装备任何商品时的中性默认外观，保证试衣间永远有完整形象，不出现空白区域
const DEFAULT_REGION: Record<AssetSlot, { color: string; pattern: string; name: string }> = {
  outfit: { color: '#7d8388', pattern: 'blocks', name: '默认服装' },
  hair: { color: '#5c6165', pattern: 'stripes', name: '默认发型' },
  accessory: { color: '#3d434a', pattern: 'badge', name: '暂无配饰' },
  emote: { color: '#3d434a', pattern: 'star', name: '默认动作' },
  house_exterior: { color: '#8b5a2b', pattern: 'roof', name: '默认住宅外观' },
  wallpaper: { color: '#3d434a', pattern: 'blocks', name: '默认壁纸' },
  furniture: { color: '#6b4423', pattern: 'blocks', name: '默认家具' },
  garden: { color: '#6abe30', pattern: 'blocks', name: '默认庭院' },
  chat_bubble: { color: '#4a86e8', pattern: 'bubble', name: '默认聊天气泡' },
  entrance_fx: { color: '#3d434a', pattern: 'stripes', name: '默认入场效果' },
  city_badge: { color: '#7d8388', pattern: 'badge', name: '默认身份标识' },
  namecard: { color: '#3d434a', pattern: 'bubble', name: '默认名片' },
};

export function buildTryOnComposition(
  candidate: ShopAssetDto,
  inventoryItems: InventoryItemDto[],
): TryOnComposition {
  const equippedBySlot = new Map<AssetSlot, InventoryItemDto>();
  for (const item of inventoryItems) {
    if (item.equipped) equippedBySlot.set(item.slot, item);
  }
  const regions = STAGE_SLOTS[candidate.category].map((slot) => {
    // 试穿候选优先渲染：即使该槽位已有装备，预览中也由候选临时替换
    if (slot === candidate.slot) {
      return {
        slot,
        color: candidate.previewColor,
        pattern: candidate.previewPattern,
        sourceName: candidate.name,
        isCandidate: true,
        isEquipped: false,
      };
    }
    const equipped = equippedBySlot.get(slot);
    if (equipped) {
      return {
        slot,
        color: equipped.previewColor,
        pattern: equipped.previewPattern,
        sourceName: equipped.name,
        isCandidate: false,
        isEquipped: true,
      };
    }
    const fallback = DEFAULT_REGION[slot];
    return {
      slot,
      color: fallback.color,
      pattern: fallback.pattern,
      sourceName: fallback.name,
      isCandidate: false,
      isEquipped: false,
    };
  });
  return { category: candidate.category, candidateSlot: candidate.slot, regions };
}

export function findRegion(composition: TryOnComposition, slot: AssetSlot): TryOnRegionState {
  const region = composition.regions.find((item) => item.slot === slot);
  if (!region) throw new Error(`TRYON_REGION_MISSING:${slot}`);
  return region;
}
