// ABOUTME: 等距世界共享 3D 图元：CSS preserve-3d 立方体与平面贴片，建筑与环境装饰共用。
// 所有图元都是纯表现层组件，不持有业务状态；背面面片依赖深度缓冲自然遮挡。

import type { CSSProperties } from 'react';

export interface CubeProps {
  w: number;
  d: number;
  h: number;
  z?: number;
  className?: string;
  topColor?: string;
  southColor?: string;
  eastColor?: string;
  style?: CSSProperties;
}

// 通用积木立方体：顶面 + 四侧面（南/东为可见面，北/西防穿帮兜底）
export function Cube({ w, d, h, z = 0, className = '', topColor, southColor, eastColor, style }: CubeProps) {
  const vars = { '--w': `${w}px`, '--d': `${d}px`, '--h': `${h}px`, ...style } as CSSProperties;
  return (
    <span className={`cube ${className}`} style={{ ...vars, transform: `translateZ(${z}px)` }} aria-hidden="true">
      <span className="cube-face face-top" style={topColor ? { background: topColor } : undefined} />
      <span className="cube-face face-south" style={southColor ? { background: southColor } : undefined} />
      <span className="cube-face face-east" style={eastColor ? { background: eastColor } : undefined} />
      <span className="cube-face face-north" style={southColor ? { background: southColor } : undefined} />
      <span className="cube-face face-west" style={eastColor ? { background: eastColor } : undefined} />
    </span>
  );
}

// 平面贴片：留在世界平面内（无挤出），用于铺地、水面、海报等
export function FlatSlab({ className = '', style, children }: { className?: string; style?: CSSProperties; children?: React.ReactNode }) {
  return (
    <span className={`flat-slab ${className}`} style={style} aria-hidden="true">
      {children}
    </span>
  );
}
