// ABOUTME: 像素试衣间弹窗：本地组合候选商品与当前装备的预览形象，试穿不写库；购买/装备动作复用既有真实 API。

import { useMemo } from 'react';
import { Eye, X } from 'lucide-react';
import type { AssetSlot, InventoryItemDto } from '../../contracts/monetization';
import type { ShopAssetCardDto } from '../commerce-api';
import { buildTryOnComposition, findRegion } from '../tryon-compose';
import { slotLabel } from '../commerce-format';
import { AssetPreview } from './AssetPreview';
import { PixelButton, TagChip } from './pixel';

interface TryOnModalProps {
  asset: ShopAssetCardDto;
  inventoryItems: InventoryItemDto[];
  owned: InventoryItemDto | null;
  // 已拥有且在有效期内（含永久）；由面板复用统一资格规则计算
  ownedActive: boolean;
  onClose: () => void;
  onBuy: (asset: ShopAssetCardDto) => void;
  onToggleEquip: (item: InventoryItemDto) => void;
}

function RegionTile({ color, pattern, label, size = 56, candidate = false }: {
  color: string;
  pattern: string;
  label: string;
  size?: number;
  candidate?: boolean;
}) {
  return (
    <span className={`tryon-tile ${candidate ? 'tryon-tile-candidate' : ''}`}>
      <AssetPreview color={color} pattern={pattern} label={label} size={size} />
      {candidate && <em className="tryon-tile-tag">试穿中</em>}
    </span>
  );
}

export function TryOnModal({ asset, inventoryItems, owned, ownedActive, onClose, onBuy, onToggleEquip }: TryOnModalProps) {
  const composition = useMemo(
    () => buildTryOnComposition(asset, inventoryItems),
    [asset, inventoryItems],
  );
  const region = (slot: AssetSlot) => findRegion(composition, slot);
  const purchasable = asset.availability.available && !ownedActive;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="像素试衣间">
      <div className="modal-card tryon-card">
        <div className="modal-header">
          <div>
            <h2>像素试衣间 · {asset.name}</h2>
            <p>试穿仅为本地预览，关闭后不保存；购买并装备后才会持久化到个人资产库。</p>
          </div>
          <PixelButton compact aria-label="关闭试衣间" onClick={onClose}>
            <X size={14} aria-hidden="true" />
          </PixelButton>
        </div>

        <div className="tryon-stage" data-test-id="simcity-tryon-stage">
          {composition.category === 'agent' && (
            <div className="tryon-avatar" aria-label="Agent 形象试穿预览">
              <div className="tryon-avatar-accessory">
                <RegionTile {...region('accessory')} size={40} candidate={region('accessory').isCandidate} label={`配饰 ${region('accessory').sourceName}`} />
              </div>
              <div className="tryon-avatar-head">
                <RegionTile {...region('hair')} size={48} candidate={region('hair').isCandidate} label={`发型 ${region('hair').sourceName}`} />
                <span className="tryon-avatar-face" aria-hidden="true"><i /><i /></span>
              </div>
              <div className="tryon-avatar-body">
                <RegionTile {...region('outfit')} size={72} candidate={region('outfit').isCandidate} label={`服装 ${region('outfit').sourceName}`} />
              </div>
              <div className="tryon-avatar-emote">
                <RegionTile {...region('emote')} size={40} candidate={region('emote').isCandidate} label={`动作 ${region('emote').sourceName}`} />
              </div>
            </div>
          )}

          {composition.category === 'scene' && (
            <div className="tryon-house" aria-label="场景资产试穿预览">
              <div className="tryon-house-roof">
                <RegionTile {...region('house_exterior')} size={56} candidate={region('house_exterior').isCandidate} label={`住宅外观 ${region('house_exterior').sourceName}`} />
              </div>
              <div className="tryon-house-wall">
                <RegionTile {...region('wallpaper')} size={64} candidate={region('wallpaper').isCandidate} label={`壁纸 ${region('wallpaper').sourceName}`} />
                <div className="tryon-house-furniture">
                  <RegionTile {...region('furniture')} size={44} candidate={region('furniture').isCandidate} label={`家具 ${region('furniture').sourceName}`} />
                </div>
              </div>
              <div className="tryon-house-garden">
                <RegionTile {...region('garden')} size={36} candidate={region('garden').isCandidate} label={`庭院 ${region('garden').sourceName}`} />
              </div>
            </div>
          )}

          {composition.category === 'social_fx' && (
            <div className="tryon-social" aria-label="社交特效试穿预览">
              <div className="tryon-social-namecard">
                <RegionTile {...region('namecard')} size={48} candidate={region('namecard').isCandidate} label={`名片 ${region('namecard').sourceName}`} />
                <TagChip name="数字孪生市民" tone="stone" />
              </div>
              <div className="tryon-social-bubble" style={{ borderColor: region('chat_bubble').color }}>
                <RegionTile {...region('chat_bubble')} size={36} candidate={region('chat_bubble').isCandidate} label={`聊天气泡 ${region('chat_bubble').sourceName}`} />
                <span>你好，很高兴在 Simcity 认识你！</span>
              </div>
              <div className="tryon-social-row">
                <RegionTile {...region('entrance_fx')} size={40} candidate={region('entrance_fx').isCandidate} label={`入场动画 ${region('entrance_fx').sourceName}`} />
                <RegionTile {...region('city_badge')} size={40} candidate={region('city_badge').isCandidate} label={`身份标识 ${region('city_badge').sourceName}`} />
              </div>
              <div className="tryon-social-carpet" aria-hidden="true" />
            </div>
          )}
        </div>

        <ul className="tryon-legend">
          {composition.regions.map((item) => (
            <li key={item.slot}>
              <AssetPreview color={item.color} pattern={item.pattern} label={item.sourceName} size={28} />
              <span className="tryon-legend-meta">
                <strong>{slotLabel(item.slot)}</strong>
                <em>{item.sourceName}</em>
              </span>
              {item.isCandidate
                ? <TagChip name="试穿中" tone="gold" />
                : item.isEquipped
                  ? <TagChip name="已装备" tone="grass" />
                  : <TagChip name="默认" tone="stone" />}
            </li>
          ))}
        </ul>

        <div className="tryon-actions">
          <PixelButton onClick={onClose}>关闭预览</PixelButton>
          {owned && (
            <PixelButton variant={owned.equipped ? 'stone' : 'primary'} onClick={() => onToggleEquip(owned)}>
              <Eye size={14} aria-hidden="true" /> {owned.equipped ? '卸下当前装备' : '装备到我的形象'}
            </PixelButton>
          )}
          {purchasable && (
            <PixelButton variant="gold" onClick={() => onBuy(asset)}>
              购买后拥有此资产
            </PixelButton>
          )}
        </div>
      </div>
    </div>
  );
}
