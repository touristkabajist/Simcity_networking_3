// ABOUTME: 实时城市地图容器（东方积木古城 3D 等距版）：按 tick 轮询 PA 实时位置与本人在线状态。
// 数据契约与轮询节奏完全沿用 city-sim：2.5s 拉取 /api/city/map，失败时用同一纯函数本地降级；
// 本组件只负责数据装配与工具条，渲染全部委托 ancient/AncientCityScene（CSS preserve-3d 等距世界）。
// 玩家本人以钻石青描边人偶同图展示（含在线/托管/离线状态点）；Business Agent 店铺为固定建筑不游走。

import { useCallback, useEffect, useRef, useState } from 'react';
import { Radio, Store } from 'lucide-react';
import type { CityMapDto, CitizenSummaryDto, MapSelfSummary } from '../../contracts/simcity';
import type { BusinessAgentDto } from '../../contracts/business';
import { baPresenceModeAt } from '../../contracts/business-sim';
import { apiGet, ApiError } from '../api';
import { buildCityMap, MAP_TICK_MS } from '../../contracts/city-sim';
import { baPresenceLabel } from '../business-format';
import { AncientCityScene } from '../ancient/AncientCityScene';

interface CityMapProps {
  citizens: CitizenSummaryDto[];
  self: MapSelfSummary;
  onSelectCitizen: (citizenId: string) => void;
  onSelectBusiness: (baId: string) => void;
}

export function CityMap({ citizens, self, onSelectCitizen, onSelectBusiness }: CityMapProps) {
  const [map, setMap] = useState<CityMapDto | null>(null);
  const [live, setLive] = useState(true);
  const [signalHint, setSignalHint] = useState<string | null>(null);
  // Business Agent 店铺为固定建筑：只拉取一次，失败时静默降级为无店铺标记，不影响地图主功能
  const [baMarkers, setBaMarkers] = useState<BusinessAgentDto[]>([]);
  const citizensRef = useRef(citizens);
  citizensRef.current = citizens;
  const selfRef = useRef(self);
  selfRef.current = self;

  const tick = useCallback(async () => {
    if (document.hidden) return;
    try {
      const remote = await apiGet<CityMapDto>('/api/city/map');
      setMap(remote);
      setLive(true);
      setSignalHint(null);
    } catch (cause) {
      setMap(buildCityMap(citizensRef.current, selfRef.current, Date.now()));
      setLive(false);
      setSignalHint(cause instanceof ApiError ? cause.message : '实时信号中断，显示本地模拟位置');
    }
  }, []);

  useEffect(() => {
    void tick();
    const timer = setInterval(() => { void tick(); }, MAP_TICK_MS);
    return () => clearInterval(timer);
  }, [tick]);

  useEffect(() => {
    let disposed = false;
    apiGet<{ agents: BusinessAgentDto[] }>('/api/business/agents')
      .then((result) => {
        if (!disposed) setBaMarkers(result.agents.filter((agent) => agent.status === 'active'));
      })
      .catch(() => {
        if (!disposed) setBaMarkers([]);
      });
    return () => { disposed = true; };
  }, []);

  const onlineCount = map?.citizens.filter((item) => item.ownerOnline).length ?? 0;
  // 店铺在场模式随地图 tick 重算：纯函数时间桶推导，不额外发请求，离线建筑置灰
  const seedBaIds = baMarkers.filter((agent) => agent.ownerType === 'seed').map((agent) => agent.id);
  const presenceSummary = baMarkers.reduce(
    (acc, agent) => {
      const mode = baPresenceModeAt(agent.id, agent.ownerType, seedBaIds, Date.now());
      acc[mode] += 1;
      return acc;
    },
    { human: 0, auto: 0, offline: 0 } as Record<'human' | 'auto' | 'offline', number>,
  );

  return (
    <div className="city-shell" data-test-id="simcity-city-ready">
      <div className="map-toolbar">
        <span className={`map-live ${live ? 'is-live' : 'is-local'}`}>
          <Radio size={14} aria-hidden="true" />
          {live ? '实时信号' : '本地模拟'}
        </span>
        <span className="map-legend" aria-label="在线状态图例">
          <span className="legend-item"><i className="legend-dot legend-dot-self" /> 我的位置</span>
          <span className="legend-item"><i className="legend-dot legend-dot-online" /> 本人在线 {onlineCount} 人</span>
          <span className="legend-item"><i className="legend-dot legend-dot-auto" /> 仅孪生体在线</span>
          <span className="legend-item"><Store size={13} aria-hidden="true" /> 店铺 {presenceSummary.human} 真人 / {presenceSummary.auto} 托管 / {presenceSummary.offline} 离线</span>
        </span>
      </div>
      {signalHint && <p className="map-signal-hint" role="status">{signalHint}</p>}

      {!map ? (
        <div className="map-loading">正在接收城市实时信号…</div>
      ) : (
        <AncientCityScene
          map={map}
          baMarkers={baMarkers}
          seedBaIds={seedBaIds}
          onSelectCitizen={onSelectCitizen}
          onSelectBusiness={onSelectBusiness}
        />
      )}

      <p className="city-tip">拖拽平移、滚轮或双指缩放视角；点击人偶查看公开资料并发起聊天，点击商铺建筑进入 Business Agent 档案与店内实况，悬停可快速浏览信息。</p>
    </div>
  );
}
