// ABOUTME: 古风积木人偶（相机直立 sprite）：确定性外观 + 待机动画 + 行走动画。
//
// 渲染取舍：等距世界整体做 rotateX/rotateZ 变换，人偶用逆变换 counter-rotation 保持直立面向镜头，
// 地面阴影留在世界平面内（不参与逆变换），形成「脚踩实地」的空间感；外观完全由 character-style
// 纯函数派生，身份数据仍在既有 citizens/profile 模型中，本组件不持有任何业务状态。

import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { characterStyleFor, type Accessory, type FaceStyle, type HairStyle, type RobeStyle } from './character-style.ts';
import { FIGURE_LIFT_Z } from './world-layout.ts';

export interface FigureHoverInfo {
  kind: 'citizen' | 'self';
  id: string;
  name: string;
  detail: string;
  clientX: number;
  clientY: number;
}

interface BrickFigureProps {
  id: string;
  name: string;
  x: number;
  y: number;
  walking: boolean;
  offline: boolean;
  isSelf?: boolean;
  // 玩家本人标记为非交互 sprite（role=img），不渲染无功能按钮
  nonInteractive?: boolean;
  // 市民：对方本人是否在线；本人：自身状态文案由父级组织
  online?: boolean;
  statusLabel?: string;
  ariaLabel: string;
  testId: string;
  onClick: () => void;
  onHover: (info: FigureHoverInfo | null, event?: ReactMouseEvent) => void;
  hoverDetail: string;
}

export function BrickFigure({
  id, name, x, y, walking, offline, isSelf = false, nonInteractive = false, online = false, statusLabel,
  ariaLabel, testId, onClick, onHover, hoverDetail,
}: BrickFigureProps) {
  const style = characterStyleFor(id);
  const anchorStyle: CSSProperties = { left: x, top: y };

  const handleEnter = (event: ReactMouseEvent) => {
    onHover({ kind: isSelf ? 'self' : 'citizen', id, name, detail: hoverDetail, clientX: event.clientX, clientY: event.clientY }, event);
  };

  const sharedProps = {
    className: `fig-anchor ${isSelf ? 'is-self' : ''} ${offline ? 'is-offline' : ''}`,
    style: anchorStyle,
    'aria-label': ariaLabel,
    'data-test-id': testId,
    onMouseEnter: handleEnter,
    onMouseMove: handleEnter,
    onMouseLeave: () => onHover(null),
  };
  const sprite = (
    <>
      {/* 地面阴影：留在世界平面，不参与人偶逆变换 */}
      <span className="fig-shadow" aria-hidden="true" />
      {/* 直立 sprite：逆世界旋转，始终面向镜头 */}
      <span
        className={`fig-sprite fig-hair-${style.hairStyle} fig-robe-${style.robeStyle} fig-face-${style.face} ${walking ? 'is-walking' : 'is-idle'}`}
        style={{ '--fig-lift': `${FIGURE_LIFT_Z}px` } as CSSProperties}
        aria-hidden="true"
      >
        <span className="fig-pivot">
        <span className="fig-legs">
          <span className="leg leg-l" />
          <span className="leg leg-r" />
        </span>
        <span className="fig-body" style={{ '--robe': style.robe, '--robe-dark': style.robeDark, '--sash': style.sash } as CSSProperties}>
          <span className="robe-collar" />
          <span className="robe-sash" />
          <span className="arm arm-l" />
          <span className="arm arm-r" />
          <FigureAccessory accessory={style.accessory} />
        </span>
        <span className="fig-head" style={{ '--skin': style.skin } as CSSProperties}>
          <span className="face-eyes"><span className="eye eye-l" /><span className="eye eye-r" /></span>
          <span className="face-blush blush-l" />
          <span className="face-blush blush-r" />
          <span className="face-mouth" />
        </span>
        <span className="fig-hair" style={{ '--hair': style.hairColor } as CSSProperties}>
          <span className="hair-cap" />
          <span className="hair-extra" />
        </span>
        {isSelf && <span className="fig-self-badge">我</span>}
        </span>
        <span className="fig-nameplate">
          {!isSelf && <span className={`fig-status-dot ${online ? 'is-online' : 'is-twin'}`} />}
          <span className="fig-name">{isSelf ? `${name}（我）` : name}</span>
          {statusLabel && <span className="fig-status-text">{statusLabel}</span>}
        </span>
      </span>
    </>
  );

  if (nonInteractive) {
    return (
      <div role="img" {...sharedProps}>
        {sprite}
      </div>
    );
  }

  return (
    <button type="button" {...sharedProps} onClick={onClick}>
      {sprite}
    </button>
  );
}

function FigureAccessory({ accessory }: { accessory: Accessory }) {
  if (accessory === 'none') return null;
  return <span className={`fig-accessory acc-${accessory}`} />;
}

// 导出类型供场景层组合 hover 文案与行走判定
export type { HairStyle, RobeStyle, FaceStyle };
