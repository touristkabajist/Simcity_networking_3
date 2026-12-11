// ABOUTME: 商业街区主容器：商家目录与入驻入口、Auto B2P 引荐中心、经营台三视图切换及弹窗编排。

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageSquareText, Plus, Search, Store } from 'lucide-react';
import {
  BA_CATEGORIES,
  type BaCategory,
  type BusinessAgentDetailDto,
  type BusinessAgentDto,
} from '../../contracts/business';
import { ApiError } from '../api';
import { fetchAgentDetail, fetchAgents, unfavoriteAgent, favoriteAgent } from '../business-api';
import { baCategoryLabel, baPresenceLabel, baPresenceTone, priceRangeLabel } from '../business-format';
import { AssetPreview } from './AssetPreview';
import { EmptyHint, ErrorBanner, PixelButton, PixelPanel, Segmented, TagChip } from './pixel';
import { BaDetailModal } from './BaDetailModal';
import { BaSceneChatModal } from './BaSceneChatModal';
import { BaFormModal } from './BaFormModal';
import { B2pCenter } from './B2pCenter';
import { MerchantConsole } from './MerchantConsole';

type ViewMode = 'agents' | 'b2p' | 'console';
type CategoryFilter = 'all' | BaCategory;

type ModalState =
  | { kind: 'detail'; baId: string }
  | { kind: 'chat'; agent: BusinessAgentDto }
  | { kind: 'form'; existing: BusinessAgentDetailDto | null }
  | null;

function errorText(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}

interface BusinessPanelProps {
  // 店内实况点击市民头像：交给根组件打开市民公开资料弹窗，并可继续发起聊天
  onSelectCitizen: (citizenId: string) => void;
}

export function BusinessPanel({ onSelectCitizen }: BusinessPanelProps) {
  const [view, setView] = useState<ViewMode>('agents');
  const [agents, setAgents] = useState<BusinessAgentDto[] | null>(null);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [modal, setModal] = useState<ModalState>(null);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await fetchAgents();
      setAgents(result.agents);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const reload = useCallback(() => setReloadTick((tick) => tick + 1), []);

  const filtered = useMemo(() => {
    const list = agents ?? [];
    const keyword = appliedQuery.trim();
    return list.filter((agent) => {
      if (category !== 'all' && agent.category !== category) return false;
      if (!keyword) return true;
      const haystack = [agent.name, agent.brand, agent.intro, agent.location, agent.promotion].join(' ');
      return haystack.includes(keyword);
    });
  }, [agents, category, appliedQuery]);

  const openDetail = useCallback((baId: string) => setModal({ kind: 'detail', baId }), []);
  const openChat = useCallback((agent: BusinessAgentDto) => setModal({ kind: 'chat', agent }), []);

  const openEditForm = useCallback(async (baId: string) => {
    try {
      const result = await fetchAgentDetail(baId);
      setModal({ kind: 'form', existing: result.agent });
    } catch (cause) {
      setActionError(errorText(cause));
    }
  }, []);

  const toggleFavorite = useCallback(async (agent: BusinessAgentDto) => {
    setActionError('');
    try {
      if (agent.isFavorited) {
        await unfavoriteAgent(agent.id);
      } else {
        await favoriteAgent(agent.id);
      }
      reload();
    } catch (cause) {
      setActionError(errorText(cause));
    }
  }, [reload]);

  return (
    <div className="commerce-shell" data-test-id={agents ? 'simcity-business-ready' : undefined}>
      <PixelPanel title="商业街区 · Business Agent 网络" icon={<Store size={16} aria-hidden="true" />}>
        <Segmented<ViewMode>
          value={view}
          onChange={setView}
          options={[
            { value: 'agents', label: '城市商家' },
            { value: 'b2p', label: 'Auto B2P 引荐' },
            { value: 'console', label: '商家经营台' },
          ]}
        />
        {actionError && <ErrorBanner message={actionError} onRetry={reload} />}
      </PixelPanel>

      {view === 'agents' && (
        <>
          <PixelPanel>
            <div className="shop-toolbar">
              <select
                aria-label="商家类别筛选"
                value={category}
                onChange={(event) => setCategory(event.target.value as CategoryFilter)}
              >
                <option value="all">全部类别</option>
                {BA_CATEGORIES.map((value) => (
                  <option key={value} value={value}>{baCategoryLabel(value)}</option>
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
                  aria-label="搜索商家"
                  placeholder="搜索商家名称、品牌或介绍"
                  value={queryInput}
                  onChange={(event) => setQueryInput(event.target.value)}
                />
                <PixelButton compact variant="primary" type="submit">
                  <Search size={14} aria-hidden="true" /> 搜索
                </PixelButton>
              </form>
              <PixelButton compact variant="gold" onClick={() => setModal({ kind: 'form', existing: null })}>
                <Plus size={14} aria-hidden="true" /> 入驻新商家
              </PixelButton>
            </div>
            {error && <ErrorBanner message={error} onRetry={reload} />}
          </PixelPanel>

          <PixelPanel>
            {!agents && <p className="match-loading" role="status">正在加载商业街区…</p>}
            {agents && filtered.length === 0 && (
              <EmptyHint>没有符合条件的商家，换个类别或关键词试试。</EmptyHint>
            )}
            <div className="ba-grid">
              {filtered.map((agent) => {
                const offline = agent.presenceMode === 'offline';
                return (
                <article
                  className={`ba-card ${agent.status === 'paused' ? 'ba-card-paused' : ''} ${offline ? 'ba-card-offline' : ''}`}
                  key={agent.id}
                >
                  <div className="ba-card-head">
                    <AssetPreview color={agent.logoColor} pattern={agent.logoPattern} label={agent.name} size={52} />
                    <div className="ba-card-title">
                      <h3>{agent.name}</h3>
                      <span className="panel-hint">{agent.brand || '独立店铺'}</span>
                    </div>
                    {agent.status === 'paused'
                      ? <TagChip name="暂停营业" tone="stone" />
                      : <TagChip name={baPresenceLabel(agent.presenceMode)} tone={baPresenceTone(agent.presenceMode)} />}
                  </div>
                  <div className="ba-chip-row">
                    <TagChip name={baCategoryLabel(agent.category)} tone="gold" />
                    {agent.ownerType === 'seed' && <TagChip name="种子商家" tone="grass" />}
                  </div>
                  <p className="ba-card-intro" title={agent.intro}>{agent.intro || '商家暂未填写介绍。'}</p>
                  <div className="ba-card-meta">
                    <span>{priceRangeLabel(agent.priceMin, agent.priceMax, agent.currency)}</span>
                    <span className="ba-card-hours">{agent.businessHours || '营业时间待补充'}</span>
                  </div>
                  {agent.promotion && <p className="ba-promotion">{agent.promotion}</p>}
                  <div className="ba-card-actions">
                    <PixelButton compact onClick={() => openDetail(agent.id)}>商家详情</PixelButton>
                    <PixelButton
                      compact
                      variant="primary"
                      disabled={agent.status === 'paused' || offline}
                      title={offline ? '商家当前离线，暂时无法对话' : undefined}
                      onClick={() => openChat(agent)}
                    >
                      <MessageSquareText size={14} aria-hidden="true" /> 进入场景
                    </PixelButton>
                    <PixelButton compact variant={agent.isFavorited ? 'gold' : 'stone'} onClick={() => void toggleFavorite(agent)}>
                      {agent.isFavorited ? '已收藏' : '收藏'}
                    </PixelButton>
                  </div>
                </article>
                );
              })}
            </div>
          </PixelPanel>
        </>
      )}

      {view === 'b2p' && <B2pCenter onViewAgent={openDetail} reloadTick={reloadTick} />}
      {view === 'console' && (
        <MerchantConsole reloadTick={reloadTick} onEditAgent={(baId) => void openEditForm(baId)} onChanged={reload} />
      )}

      {modal?.kind === 'detail' && (
        <BaDetailModal
          baId={modal.baId}
          onClose={() => setModal(null)}
          onChat={(agent) => setModal({ kind: 'chat', agent })}
          onChanged={reload}
          onSelectCitizen={onSelectCitizen}
        />
      )}
      {modal?.kind === 'chat' && (
        <BaSceneChatModal agent={modal.agent} onClose={() => setModal(null)} />
      )}
      {modal?.kind === 'form' && (
        <BaFormModal
          existing={modal.existing}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
