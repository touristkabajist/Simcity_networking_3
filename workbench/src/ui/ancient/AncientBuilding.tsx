// ABOUTME: 古风积木商铺建筑（preserve-3d 真实几何体）：台基、墙身、黛瓦飞檐、红灯笼、木招牌与类别装饰。
//
// 渲染取舍：建筑由「顶面 + 四侧面」的 CSS 立方体拼合，遮挡关系交给 3D 深度缓冲；招牌与人偶一样做
// 逆变换直立 sprite 保证楷体店名始终可读；灯笼摇摆、蒸汽、附魔书悬浮等动效全部 CSS keyframes。
// 建筑落点仍由 business-sim.baMapPosition 百分比坐标映射，本组件只负责表现层。

import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { Apple, BookOpen, Clapperboard, CookingPot, Dumbbell, Store, type LucideIcon } from 'lucide-react';
import type { BaPresenceMode } from '../../contracts/business.ts';
import type { BuildingDecor, BuildingEmblem, BuildingStyle } from './architecture.ts';
import { BUILDING_FOOTPRINT } from './world-layout.ts';
import { Cube } from './IsoPrimitives.tsx';

const EMBLEM_ICONS: Record<BuildingEmblem, LucideIcon> = {
  wok: CookingPot,
  book: BookOpen,
  apple: Apple,
  film: Clapperboard,
  dumbbell: Dumbbell,
  shop: Store,
};

export interface BuildingHoverInfo {
  kind: 'business';
  id: string;
  name: string;
  detail: string;
  clientX: number;
  clientY: number;
}

interface AncientBuildingProps {
  id: string;
  name: string;
  position: { x: number; y: number };
  style: BuildingStyle;
  presence: BaPresenceMode;
  presenceLabel: string;
  ariaLabel: string;
  testId: string;
  onClick: () => void;
  onHover: (info: BuildingHoverInfo | null, event?: ReactMouseEvent) => void;
  hoverDetail: string;
}

export function AncientBuilding({
  id, name, position, style, presence, presenceLabel, ariaLabel, testId, onClick, onHover, hoverDetail,
}: AncientBuildingProps) {
  const { width: FW, depth: FD } = BUILDING_FOOTPRINT;
  const anchorStyle: CSSProperties = {
    left: position.x - FW / 2,
    top: position.y - FD / 2,
    width: FW,
    height: FD,
  };
  const Emblem = EMBLEM_ICONS[style.emblem];
  const wallVars = {
    '--bld-wall': style.wall,
    '--bld-wall-dark': style.wallDark,
    '--bld-pillar': style.pillar,
    '--bld-roof': style.roof,
    '--bld-roof-dark': style.roofDark,
    '--bld-ridge': style.ridge,
    '--bld-glow': style.glow,
    '--bld-h': `${style.height + 22}px`,
    '--bld-sign-bg': style.signBg,
    '--bld-sign-text': style.signText,
  } as CSSProperties;

  const handleEnter = (event: ReactMouseEvent) => {
    onHover({ kind: 'business', id, name, detail: hoverDetail, clientX: event.clientX, clientY: event.clientY }, event);
  };

  return (
    <button
      type="button"
      className={`bld-anchor bld-presence-${presence}`}
      style={{ ...anchorStyle, ...wallVars }}
      aria-label={ariaLabel}
      data-test-id={testId}
      onClick={onClick}
      onMouseEnter={handleEnter}
      onMouseMove={handleEnter}
      onMouseLeave={() => onHover(null)}
    >
      <span className="bld-shadow" aria-hidden="true" />

      {/* 石台基 */}
      <Cube w={FW + 18} d={FD + 14} h={10} z={0} className="bld-platform" />
      {/* 主墙身 */}
      <Cube w={FW} d={FD} h={style.height} z={10} className="bld-wall"
        topColor={style.wall} southColor={style.wall} eastColor={style.wallDark} />
      {/* 黛瓦屋顶（出檐）+ 屋脊 + 四角飞檐 */}
      <Cube w={FW + 26} d={FD + 22} h={12} z={10 + style.height} className="bld-roof"
        topColor={style.roof} southColor={style.roofDark} eastColor={style.roofDark} />
      <Cube w={FW * 0.52} d={12} h={10} z={10 + style.height + 12} className="bld-ridge"
        topColor={style.ridge} southColor={style.ridge} eastColor={style.ridge} />
      <span className="eave eave-fl" aria-hidden="true" />
      <span className="eave eave-fr" aria-hidden="true" />
      <span className="eave eave-bl" aria-hidden="true" />
      <span className="eave eave-br" aria-hidden="true" />

      {/* 红灯笼：悬于前檐，摇摆 + 暖光 */}
      {Array.from({ length: style.lanterns }, (_, index) => (
        <span key={index} className="bld-lantern" style={{ left: `${18 + index * (64 / Math.max(1, style.lanterns - 1))}%` }} aria-hidden="true">
          <span className="lantern-cord" />
          <span className="lantern-body" />
        </span>
      ))}

      {/* 木招牌：逆变换直立 sprite，楷体店名 + 徽记 + 在场状态点 */}
      <span className="bld-signboard" aria-hidden="true">
        <span className="bld-sign-emblem"><Emblem size={13} strokeWidth={2.4} /></span>
        <span className="bld-sign-name">{name}</span>
        <span className={`bld-sign-dot bld-dot-${presence}`} title={presenceLabel} />
      </span>

      <BuildingDecorPieces decor={style.decor} glow={style.glow} />
    </button>
  );
}

function BuildingDecorPieces({ decor, glow }: { decor: BuildingDecor; glow: string }) {
  return (
    <span className="bld-decor" style={{ '--decor-glow': glow } as CSSProperties} aria-hidden="true">
      {decor === 'kitchen' && (
        <>
          <Cube w={34} d={26} h={16} z={0} className="decor-stove" topColor="#5a2c1e" southColor="#7a3b28" eastColor="#5a2c1e" />
          <span className="steam steam-1" /><span className="steam steam-2" /><span className="steam steam-3" />
          <Cube w={26} d={20} h={8} z={0} className="decor-table" topColor="#8b5a2b" southColor="#66401d" eastColor="#4e2f16" />
          <Cube w={10} d={10} h={8} z={0} className="decor-stool" topColor="#a8743f" southColor="#7d542b" eastColor="#5e3d20" />
        </>
      )}
      {decor === 'floatingBooks' && (
        <>
          <span className="float-book book-1" /><span className="float-book book-2" /><span className="float-book book-3" />
          <Cube w={30} d={22} h={14} z={0} className="decor-planter" topColor="#66401d" southColor="#4e2f16" eastColor="#3a2410" />
        </>
      )}
      {decor === 'herbs' && (
        <>
          <Cube w={34} d={24} h={12} z={0} className="decor-planter" topColor="#c9c0a8" southColor="#a89f88" eastColor="#8a826e" />
          <span className="herb herb-1" /><span className="herb herb-2" /><span className="herb herb-3" />
          <Cube w={22} d={18} h={16} z={0} className="decor-stone" topColor="#e8e2d2" southColor="#c9c0a8" eastColor="#a89f88" />
        </>
      )}
      {decor === 'redstoneLamp' && (
        <>
          <Cube w={12} d={12} h={26} z={0} className="decor-lamp-post" topColor="#3a2f4a" southColor="#2a2238" eastColor="#241c30" />
          <span className="redstone-lamp lamp-1" /><span className="redstone-lamp lamp-2" />
          <span className="poster poster-1" /><span className="poster poster-2" />
        </>
      )}
      {decor === 'trainingYard' && (
        <>
          <Cube w={40} d={30} h={8} z={0} className="decor-platform" topColor="#8b5a2b" southColor="#66401d" eastColor="#4e2f16" />
          <Cube w={10} d={10} h={34} z={8} className="decor-dummy" topColor="#7a3b28" southColor="#5e241a" eastColor="#4a1c14" />
          <span className="dummy-arm arm-top" /><span className="dummy-arm arm-mid" />
          <Cube w={16} d={12} h={10} z={0} className="decor-stone-lock" topColor="#9aa3ab" southColor="#737c84" eastColor="#5a6269" />
          <span className="stone-lock-handle" />
        </>
      )}
      {decor === 'generic' && (
        <>
          <Cube w={22} d={18} h={14} z={0} className="decor-crate" topColor="#a8743f" southColor="#7d542b" eastColor="#5e3d20" />
          <Cube w={18} d={16} h={10} z={0} className="decor-crate crate-small" topColor="#8b5a2b" southColor="#66401d" eastColor="#4e2f16" />
        </>
      )}
    </span>
  );
}
