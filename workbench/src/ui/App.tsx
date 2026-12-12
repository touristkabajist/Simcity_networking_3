// ABOUTME: Simcity 页面根组件：启动引导、入驻向导与城市/画像/匹配三视图切换。

import { useCallback, useEffect, useState } from 'react';
import { Crown, Heart, Map, RefreshCw, ShoppingBag, Store, UserRound, Wallet } from 'lucide-react';
import { apiGet, ApiError } from './api';
import type { BootDto, ProfileDto } from '../contracts/simcity';
import type { BusinessAgentDto } from '../contracts/business';
import { LoadingScreen } from './components/Loading';
import { Onboarding } from './components/Onboarding';
import { CityMap } from './components/CityMap';
import { CitizenModal } from './components/CitizenModal';
import { CitizenChatPanel } from './components/CitizenChatPanel';
import { ProfilePanel } from './components/ProfilePanel';
import { MatchPanel } from './components/MatchPanel';
import { ShopPanel } from './components/ShopPanel';
import { VipPanel } from './components/VipPanel';
import { WalletPanel } from './components/WalletPanel';
import { BusinessPanel } from './components/BusinessPanel';
import { BaDetailModal } from './components/BaDetailModal';
import { BaSceneChatModal } from './components/BaSceneChatModal';
import { ErrorBanner, PixelButton } from './components/pixel';

type Tab = 'city' | 'business' | 'shop' | 'vip' | 'wallet' | 'profile' | 'match';

type AppModal =
  | { kind: 'citizen'; citizenId: string }
  | { kind: 'chat'; citizenId: string }
  | { kind: 'baDetail'; baId: string }
  | { kind: 'baChat'; agent: BusinessAgentDto }
  | null;

const STATUS_TEXT: Record<string, string> = {
  online: '在线',
  auto: '自动托管',
  offline: '离线',
};

export function App() {
  const [boot, setBoot] = useState<BootDto | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('city');
  const [modal, setModal] = useState<AppModal>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let disposed = false;
    setBootError(null);
    void (async () => {
      try {
        const value = await apiGet<BootDto>('/api/boot');
        if (!disposed) {
          setBoot(value);
          document.title = value.app.name;
        }
      } catch (cause) {
        if (!disposed) setBootError(cause instanceof ApiError ? cause.message : '启动失败，请稍后重试');
      }
    })();
    return () => { disposed = true; };
  }, [reloadKey]);

  const handleOnboarded = useCallback((profile: ProfileDto) => {
    setBoot((current) => current ? {
      ...current,
      onboarding: { onboarded: true, consented: true },
      profile,
    } : current);
    setTab('city');
  }, []);

  const handleProfileUpdated = useCallback((profile: ProfileDto) => {
    setBoot((current) => current ? { ...current, profile } : current);
  }, []);

  // 注意：Hook 必须位于所有 early return 之前，避免首屏加载前后钩子数量不一致
  const openChat = useCallback((citizenId: string) => {
    setModal({ kind: 'chat', citizenId });
  }, []);

  const openBusinessDetail = useCallback((baId: string) => {
    setModal({ kind: 'baDetail', baId });
  }, []);

  if (bootError) {
    return (
      <main className="app-fatal">
        <ErrorBanner message={bootError} onRetry={() => setReloadKey((key) => key + 1)} />
      </main>
    );
  }
  if (!boot) {
    return (
      <main className="app-root">
        <LoadingScreen />
      </main>
    );
  }
  if (!boot.onboarding.onboarded || !boot.profile) {
    return (
      <main className="app-root">
        <Onboarding onDone={handleOnboarded} />
      </main>
    );
  }

  const profile = boot.profile;

  return (
    <main className="app-root" data-test-id="simcity-app">
      <header className="game-header">
        <div className="game-brand">
          <span className="brand-blocks" aria-hidden="true"><span /><span /><span /></span>
          <h1>Simcity</h1>
          <em>数字孪生社交城市</em>
        </div>
        <div className="game-meta">
          <span className={`status-pill status-${profile.status}`}>{STATUS_TEXT[profile.status] ?? profile.status}</span>
          <span className="model-pill" title="对话模型偏好">{profile.modelId || boot.models.defaultModel}</span>
          <PixelButton compact onClick={() => setReloadKey((key) => key + 1)}>
            <RefreshCw size={14} aria-hidden="true" /> 刷新
          </PixelButton>
        </div>
      </header>

      <nav className="game-tabs" aria-label="主导航">
        <button type="button" className={tab === 'city' ? 'is-active' : ''} onClick={() => setTab('city')}>
          <Map size={16} aria-hidden="true" /> 城市地图
        </button>
        <button type="button" className={tab === 'business' ? 'is-active' : ''} onClick={() => setTab('business')}>
          <Store size={16} aria-hidden="true" /> 商业街区
        </button>
        <button type="button" className={tab === 'profile' ? 'is-active' : ''} onClick={() => setTab('profile')}>
          <UserRound size={16} aria-hidden="true" /> 我的画像
        </button>
        <button type="button" className={tab === 'match' ? 'is-active' : ''} onClick={() => setTab('match')}>
          <Heart size={16} aria-hidden="true" /> 缘分匹配
        </button>
        <button type="button" className={tab === 'shop' ? 'is-active' : ''} onClick={() => setTab('shop')}>
          <ShoppingBag size={16} aria-hidden="true" /> 商城
        </button>
        <button type="button" className={tab === 'vip' ? 'is-active' : ''} onClick={() => setTab('vip')}>
          <Crown size={16} aria-hidden="true" /> 会员中心
        </button>
        <button type="button" className={tab === 'wallet' ? 'is-active' : ''} onClick={() => setTab('wallet')}>
          <Wallet size={16} aria-hidden="true" /> 钱包订单
        </button>
      </nav>

      <div className="game-content">
        {tab === 'city' && (
          <CityMap
            citizens={boot.citizens}
            self={{ id: profile.id, name: profile.name, status: profile.status }}
            onSelectCitizen={(citizenId) => setModal({ kind: 'citizen', citizenId })}
            onSelectBusiness={openBusinessDetail}
          />
        )}
        {tab === 'business' && (
          <BusinessPanel onSelectCitizen={(citizenId) => setModal({ kind: 'citizen', citizenId })} />
        )}
        {tab === 'profile' && (
          <ProfilePanel
            profile={profile}
            tags={boot.tags}
            models={boot.models}
            onUpdated={handleProfileUpdated}
          />
        )}
        {tab === 'match' && (
          <MatchPanel onChatWith={openChat} tags={boot.tags} />
        )}
        {tab === 'shop' && <ShopPanel />}
        {tab === 'vip' && <VipPanel />}
        {tab === 'wallet' && <WalletPanel />}
      </div>

      {modal?.kind === 'citizen' && (
        <CitizenModal
          citizenId={modal.citizenId}
          onClose={() => setModal(null)}
          onChat={openChat}
        />
      )}
      {modal?.kind === 'chat' && (
        <CitizenChatPanel
          citizenId={modal.citizenId}
          onClose={() => setModal(null)}
          onGoProfile={() => { setModal(null); setTab('profile'); }}
        />
      )}
      {modal?.kind === 'baDetail' && (
        <BaDetailModal
          baId={modal.baId}
          onClose={() => setModal(null)}
          onChat={(agent) => setModal({ kind: 'baChat', agent })}
          onChanged={() => undefined}
          onSelectCitizen={(citizenId) => setModal({ kind: 'citizen', citizenId })}
        />
      )}
      {modal?.kind === 'baChat' && (
        <BaSceneChatModal agent={modal.agent} onClose={() => setModal(null)} />
      )}
    </main>
  );
}
