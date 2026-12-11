// ABOUTME: 数字资产商城与个人资产库：分类/稀有度/关键词筛选、像素预览、购买、装备槽管理与限时续费。

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, Search, ShoppingBag } from 'lucide-react';
import {
  ASSET_CATEGORIES,
  ASSET_RARITIES,
  type AssetCategory,
  type AssetRarity,
  type InventoryItemDto,
} from '../../contracts/monetization';
import {
  equipAsset,
  fetchInventory,
  fetchShopAssets,
  readApiError,
  unequipAsset,
  type ShopAssetCardDto,
  type InventoryEnvelope,
} from '../commerce-api';
import {
  availabilityReasonLabel,
  categoryLabel,
  formatMoney,
  rarityLabel,
  shortDate,
  slotLabel,
} from '../commerce-format';
import { AssetPreview } from './AssetPreview';
import { CheckoutModal } from './CheckoutModal';
import { TryOnModal } from './TryOnModal';
import { EmptyHint, ErrorBanner, PixelButton, PixelPanel, Segmented, TagChip } from './pixel';

type ViewMode = 'market' | 'inventory';
type CategoryFilter = 'all' | AssetCategory;
type RarityFilter = 'all' | AssetRarity;

interface CheckoutSubject {
  subjectId: string;
  title: string;
}

export function ShopPanel() {
  const [view, setView] = useState<ViewMode>('market');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [rarity, setRarity] = useState<RarityFilter>('all');
  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const [assets, setAssets] = useState<ShopAssetCardDto[] | null>(null);
  const [assetsLoading, setAssetsLoading] = useState(true);
  const [assetsError, setAssetsError] = useState('');

  const [inventory, setInventory] = useState<InventoryEnvelope | null>(null);
  const [inventoryError, setInventoryError] = useState('');
  const [actionError, setActionError] = useState('');
  const [checkout, setCheckout] = useState<CheckoutSubject | null>(null);
  const [tryOnAsset, setTryOnAsset] = useState<ShopAssetCardDto | null>(null);

  useEffect(() => {
    if (view !== 'market') return;
    let disposed = false;
    setAssetsLoading(true);
    setAssetsError('');
    void (async () => {
      try {
        const result = await fetchShopAssets({
          category: category === 'all' ? undefined : category,
          rarity: rarity === 'all' ? undefined : rarity,
          query: appliedQuery || undefined,
        });
        if (!disposed) setAssets(result.assets);
      } catch (cause) {
        if (!disposed) setAssetsError(readApiError(cause));
      } finally {
        if (!disposed) setAssetsLoading(false);
      }
    })();
    return () => { disposed = true; };
  }, [view, category, rarity, appliedQuery, reloadTick]);

  useEffect(() => {
    let disposed = false;
    setInventoryError('');
    void (async () => {
      try {
        const result = await fetchInventory();
        if (!disposed) setInventory(result);
      } catch (cause) {
        if (!disposed) setInventoryError(readApiError(cause));
      }
    })();
    return () => { disposed = true; };
  }, [reloadTick]);

  const ownedMap = useMemo(() => {
    const map = new Map<string, InventoryItemDto>();
    for (const item of inventory?.items ?? []) map.set(item.assetId, item);
    return map;
  }, [inventory]);

  const nowIso = useMemo(() => new Date().toISOString(), [reloadTick]);
  const isItemActive = useCallback((item: InventoryItemDto): boolean => (
    item.expiresAt === null || item.expiresAt > nowIso
  ), [nowIso]);

  const reloadAll = useCallback(() => setReloadTick((tick) => tick + 1), []);

  const toggleEquip = useCallback(async (item: InventoryItemDto) => {
    setActionError('');
    try {
      if (item.equipped) {
        await unequipAsset(item.assetId);
      } else {
        await equipAsset(item.assetId);
      }
      reloadAll();
    } catch (cause) {
      setActionError(readApiError(cause));
    }
  }, [reloadAll]);

  const ready = view === 'market' ? assets !== null : inventory !== null;

  return (
    <div className="commerce-shell" data-test-id={ready ? 'simcity-shop-ready' : undefined}>
      <PixelPanel title="城市购物中心 · 数字资产商城" icon={<ShoppingBag size={16} aria-hidden="true" />}>
        <div className="shop-toolbar">
          <Segmented<ViewMode>
            value={view}
            onChange={setView}
            options={[
              { value: 'market', label: '商城' },
              { value: 'inventory', label: `我的资产库${inventory ? `（${inventory.counts.total}）` : ''}` },
            ]}
          />
          {view === 'market' && (
            <>
              <Segmented<CategoryFilter>
                value={category}
                onChange={setCategory}
                options={[
                  { value: 'all', label: '全部分类' },
                  ...ASSET_CATEGORIES.map((value) => ({ value, label: categoryLabel(value) })),
                ]}
              />
              <select
                aria-label="稀有度筛选"
                value={rarity}
                onChange={(event) => setRarity(event.target.value as RarityFilter)}
              >
                <option value="all">全部稀有度</option>
                {ASSET_RARITIES.map((value) => (
                  <option key={value} value={value}>{rarityLabel(value)}</option>
                ))}
              </select>
              <form
                className="shop-search"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAppliedQuery(queryInput.trim());
                }}
              >
                <input
                  type="search"
                  aria-label="搜索商品"
                  placeholder="搜索商品名称或描述"
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                />
                <PixelButton compact variant="primary" type="submit">
                  <Search size={14} aria-hidden="true" /> 搜索
                </PixelButton>
              </form>
            </>
          )}
        </div>
        {actionError && <ErrorBanner message={actionError} onRetry={reloadAll} />}
      </PixelPanel>

      {view === 'market' && (
        <PixelPanel>
          {assetsLoading && <p className="match-loading" role="status">正在上架商品…</p>}
          {!assetsLoading && assetsError && (
            <ErrorBanner message={assetsError} onRetry={reloadAll} />
          )}
          {!assetsLoading && !assetsError && assets && assets.length === 0 && (
            <EmptyHint>没有符合筛选条件的商品，换个关键词或分类试试。</EmptyHint>
          )}
          {!assetsLoading && !assetsError && assets && (
            <div className="shop-grid">
              {assets.map((asset) => {
                const owned = ownedMap.get(asset.id);
                const ownedActive = Boolean(owned && isItemActive(owned));
                const canBuy = asset.availability.available && !ownedActive;
                return (
                  <article className={`asset-card rarity-${asset.rarity}`} key={asset.id}>
                    <div className="asset-card-preview">
                      <AssetPreview color={asset.previewColor} pattern={asset.previewPattern} label={asset.name} />
                      <span className={`rarity-flag rarity-flag-${asset.rarity}`}>{rarityLabel(asset.rarity)}</span>
                    </div>
                    <div className="asset-card-body">
                      <h3>{asset.name}</h3>
                      <p className="asset-desc" title={asset.description}>{asset.description}</p>
                      <div className="asset-tags">
                        <TagChip name={categoryLabel(asset.category)} tone="stone" />
                        <TagChip name={slotLabel(asset.slot)} tone="stone" />
                        {asset.seasonTag && <TagChip name={asset.seasonTag} tone="gold" />}
                        <TagChip name={asset.durationDays ? `${asset.durationDays} 天限时` : '永久归属'} tone="grass" />
                      </div>
                      <div className="asset-card-footer">
                        <strong className="asset-price">{formatMoney(asset.priceMinor, asset.currency)}</strong>
                        {asset.availability.available && (
                          <PixelButton compact onClick={() => setTryOnAsset(asset)}>
                            试穿
                          </PixelButton>
                        )}
                        {!asset.availability.available && (
                          <PixelButton compact disabled>
                            {availabilityReasonLabel(asset.availability.reason ?? 'off_sale')}
                          </PixelButton>
                        )}
                        {asset.availability.available && ownedActive && (
                          <PixelButton compact disabled>
                            {owned?.equipped ? '已装备' : '已拥有'}
                          </PixelButton>
                        )}
                        {canBuy && (
                          <PixelButton
                            compact
                            variant="gold"
                            onClick={() => setCheckout({
                              subjectId: asset.id,
                              title: asset.name,
                            })}
                          >
                            {owned && !isItemActive(owned) ? '续费购买' : '购买'}
                          </PixelButton>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </PixelPanel>
      )}

      {view === 'inventory' && (
        <PixelPanel title="个人资产库 · 装备与续费" icon={<Package size={16} aria-hidden="true" />}>
          {inventoryError && <ErrorBanner message={inventoryError} onRetry={reloadAll} />}
          {!inventoryError && !inventory && <p className="match-loading" role="status">正在整理背包…</p>}
          {inventory && inventory.items.length === 0 && (
            <EmptyHint>资产库还是空的，去商城挑选第一件像素装备吧。</EmptyHint>
          )}
          {inventory && inventory.items.length > 0 && (
            <div className="inventory-list">
              {inventory.items.map((item) => {
                const active = isItemActive(item);
                return (
                  <div className={`inventory-row ${active ? '' : 'inventory-row-expired'}`} key={item.id}>
                    <AssetPreview color={item.previewColor} pattern={item.previewPattern} label={item.name} size={48} />
                    <div className="inventory-meta">
                      <strong>{item.name}</strong>
                      <span>
                        {categoryLabel(item.category)} · {slotLabel(item.slot)} · {rarityLabel(item.rarity)}
                      </span>
                      <span className="inventory-dates">
                        获取于 {shortDate(item.acquiredAt)}
                        {item.expiresAt
                          ? ` · ${active ? '到期' : '已于'} ${shortDate(item.expiresAt)}`
                          : ' · 永久归属'}
                      </span>
                    </div>
                    <div className="inventory-actions">
                      {item.equipped && <TagChip name="装备中" tone="gold" />}
                      {!active && <TagChip name="已过期" tone="stone" />}
                      {active && (
                        <PixelButton compact onClick={() => void toggleEquip(item)}>
                          {item.equipped ? '卸下' : '装备'}
                        </PixelButton>
                      )}
                      {!active && (
                        <PixelButton
                          compact
                          variant="gold"
                          onClick={() => setCheckout({
                            subjectId: item.assetId,
                            title: `续费：${item.name}`,
                          })}
                        >
                          续费购买
                        </PixelButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PixelPanel>
      )}

      {checkout && (
        <CheckoutModal
          orderType="asset_purchase"
          subjectId={checkout.subjectId}
          title={checkout.title}
          onClose={() => setCheckout(null)}
          onSettled={() => {
            setCheckout(null);
            reloadAll();
          }}
        />
      )}

      {tryOnAsset && (
        <TryOnModal
          asset={tryOnAsset}
          inventoryItems={inventory?.items ?? []}
          owned={ownedMap.get(tryOnAsset.id) ?? null}
          ownedActive={(() => {
            const ownedItem = ownedMap.get(tryOnAsset.id);
            return Boolean(ownedItem && isItemActive(ownedItem));
          })()}
          onClose={() => setTryOnAsset(null)}
          onBuy={(target) => {
            setTryOnAsset(null);
            setCheckout({ subjectId: target.id, title: target.name });
          }}
          onToggleEquip={(item) => void toggleEquip(item)}
        />
      )}
    </div>
  );
}
