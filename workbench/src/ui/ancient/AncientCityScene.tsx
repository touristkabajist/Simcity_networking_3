// ABOUTME: 东方积木古城等距场景：相机控制 + 3D 世界 + 商铺建筑 + 积木人偶 + 悬浮信息卡。
//
// 数据契约零改动：消费既有 CityMapDto 与 BusinessAgentDto，位置百分比经 world-layout 映射为世界像素；
// 相机缩放/平移只作用在外层 wrapper，等距旋转与深度遮挡全部由 CSS preserve-3d 承担，无外部依赖。

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Home, Minus, Moon, Plus, Sun } from 'lucide-react';
import type { CityMapDto } from '../../contracts/simcity.ts';
import type { BusinessAgentDto } from '../../contracts/business.ts';
import { baMapPosition, baPresenceModeAt } from '../../contracts/business-sim.ts';
import { baCategoryLabel, baPresenceLabel } from '../business-format.ts';
import { useIsoCamera } from './useIsoCamera.ts';
import { CityEnvironment } from './CityEnvironment.tsx';
import { AncientBuilding, type BuildingHoverInfo } from './AncientBuilding.tsx';
import { BrickFigure, type FigureHoverInfo } from './BrickFigure.tsx';
import { buildingStyleFor } from './architecture.ts';
import { DISTRICT_RECT, pctToWorld, WORLD_H, WORLD_W } from './world-layout.ts';

interface HoverCard {
  title: string;
  lines: string[];
  clientX: number;
  clientY: number;
}

interface AncientCitySceneProps {
  map: CityMapDto;
  baMarkers: BusinessAgentDto[];
  seedBaIds: string[];
  onSelectCitizen: (citizenId: string) => void;
  onSelectBusiness: (baId: string) => void;
}

const WALK_MS = 2300;

export function AncientCityScene({ map, baMarkers, seedBaIds, onSelectCitizen, onSelectBusiness }: AncientCitySceneProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const camera = useIsoCamera(viewportRef);
  const [hover, setHover] = useState<HoverCard | null>(null);
  const [night, setNight] = useState(false);
  const [walkingIds, setWalkingIds] = useState<ReadonlySet<string>>(new Set());
  const prevPositions = useRef(new Map<string, { x: number; y: number }>());

  // 行走动画：tick 间位置发生变化的人偶进入行走态，一个过渡周期后自动回到待机动画
  useEffect(() => {
    const subjects = [
      ...map.citizens.map((citizen) => ({ id: citizen.id, x: citizen.x, y: citizen.y })),
      ...(map.self ? [{ id: map.self.id, x: map.self.x, y: map.self.y }] : []),
    ];
    const moved: string[] = [];
    for (const subject of subjects) {
      const prev = prevPositions.current.get(subject.id);
      if (prev && (prev.x !== subject.x || prev.y !== subject.y)) moved.push(subject.id);
      prevPositions.current.set(subject.id, { x: subject.x, y: subject.y });
    }
    if (moved.length === 0) return;
    setWalkingIds((current) => new Set([...current, ...moved]));
    const timers = moved.map((id) => window.setTimeout(() => {
      setWalkingIds((current) => {
        if (!current.has(id)) return current;
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, WALK_MS));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [map]);

  const guardClick = () => !camera.suppressClickRef.current;

  const showFigureHover = (info: FigureHoverInfo | null, event?: ReactMouseEvent) => {
    if (!info || !event) { setHover(null); return; }
    setHover({ title: info.name, lines: [info.detail], clientX: event.clientX, clientY: event.clientY });
  };

  const showBuildingHover = (info: BuildingHoverInfo | null, event?: ReactMouseEvent) => {
    if (!info || !event) { setHover(null); return; }
    setHover({ title: info.name, lines: info.detail.split('\n').filter(Boolean), clientX: event.clientX, clientY: event.clientY });
  };

  return (
    <div
      className={`iso-viewport${night ? ' is-night' : ''}`}
      ref={viewportRef}
      {...camera.viewportHandlers}
      data-test-id="simcity-map-world"
      data-day-night={night ? 'night' : 'day'}
    >
      <div className="iso-camera" style={camera.cameraStyle}>
        <div className="iso-world" style={{ width: WORLD_W, height: WORLD_H }}>
          <CityEnvironment />

          {/* 商业街区牌匾（直立 sprite，楷体） */}
          <span className="district-plaque" style={{ left: DISTRICT_RECT.x + 18, top: DISTRICT_RECT.y + 10 }} aria-hidden="true">
            商业街区
          </span>

          {baMarkers.map((agent) => {
            const pct = baMapPosition(agent.id);
            const position = pctToWorld(pct.x, pct.y);
            const presence = baPresenceModeAt(agent.id, agent.ownerType, seedBaIds, Date.now());
            const style = buildingStyleFor({ id: agent.id, ownerType: agent.ownerType, category: agent.category, logoColor: agent.logoColor });
            const hoverDetail = [
              `${baCategoryLabel(agent.category)} · ${baPresenceLabel(presence)}`,
              agent.businessHours ? `营业时间：${agent.businessHours}` : '',
              agent.promotion ? `当期活动：${agent.promotion}` : '',
            ].join('\n');
            return (
              <AncientBuilding
                key={agent.id}
                id={agent.id}
                name={agent.name}
                position={position}
                style={style}
                presence={presence}
                presenceLabel={baPresenceLabel(presence)}
                ariaLabel={`查看商家 ${agent.name} 的 Business Agent 档案与店内实况，当前${baPresenceLabel(presence)}`}
                testId={`ba-map-marker-${agent.id}`}
                onClick={() => { if (guardClick()) onSelectBusiness(agent.id); }}
                onHover={showBuildingHover}
                hoverDetail={hoverDetail}
              />
            );
          })}

          {map.citizens.map((citizen) => {
            const point = pctToWorld(citizen.x, citizen.y);
            return (
              <BrickFigure
                key={citizen.id}
                id={citizen.id}
                name={citizen.name}
                x={point.x}
                y={point.y}
                walking={walkingIds.has(citizen.id)}
                offline={false}
                online={citizen.ownerOnline}
                ariaLabel={`查看 ${citizen.name} 的公开资料，${citizen.ownerOnline ? '对方本人在线' : '对方孪生体在线'}`}
                testId={`map-marker-${citizen.id}`}
                onClick={() => { if (guardClick()) onSelectCitizen(citizen.id); }}
                onHover={showFigureHover}
                hoverDetail={`${citizen.occupation} · ${citizen.ownerOnline ? '本人在线' : '孪生体在线'}\n${citizen.intro}`}
              />
            );
          })}

          {map.self && (
            <BrickFigure
              id={map.self.id}
              name={map.self.name}
              x={pctToWorld(map.self.x, map.self.y).x}
              y={pctToWorld(map.self.x, map.self.y).y}
              walking={walkingIds.has(map.self.id)}
              offline={map.self.status === 'offline'}
              isSelf
              nonInteractive
              statusLabel={map.self.status === 'online' ? '在线' : map.self.status === 'auto' ? '托管' : '离线'}
              ariaLabel={`我的位置：${map.self.name}，当前${map.self.status}`}
              testId="map-self-marker"
              onClick={() => undefined}
              onHover={showFigureHover}
              hoverDetail={`这是你在 Simcity 的数字孪生分身，状态：${map.self.status === 'online' ? '在线' : map.self.status === 'auto' ? '自动托管' : '离线'}`}
            />
          )}
        </div>
      </div>

      {/* 相机控制：缩放、复位与昼夜切换（夜景强化灯笼照明与窗暖光） */}
      <div className="iso-controls" aria-label="相机控制">
        <button type="button" onClick={camera.zoomIn} aria-label="放大地图"><Plus size={16} /></button>
        <button type="button" onClick={camera.zoomOut} aria-label="缩小地图"><Minus size={16} /></button>
        <button type="button" onClick={camera.reset} aria-label="复位视角"><Home size={15} /></button>
        <button
          type="button"
          className={night ? 'is-night-btn' : ''}
          onClick={() => setNight((value) => !value)}
          aria-label={night ? '切换回白昼视角' : '切换到夜景视角'}
          aria-pressed={night}
          data-test-id="day-night-toggle"
        >
          {night ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>

      {hover && (
        <div className="iso-hover-card" style={{ left: Math.min(hover.clientX + 14, window.innerWidth - 260), top: Math.min(hover.clientY + 14, window.innerHeight - 140) }} role="status">
          <strong>{hover.title}</strong>
          {hover.lines.filter(Boolean).map((line) => <span key={line}>{line}</span>)}
        </div>
      )}
    </div>
  );
}
