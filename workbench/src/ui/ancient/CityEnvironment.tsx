// ABOUTME: 古城静态环境装饰（纯表现层，pointer-events:none 不拦截标记点击）：
// 北城墙与城门楼、南城水道与石桥、百草园园林、积木树、灯笼杆、假山花丛。
// 所有位置来自 world-layout 常量，不依赖业务数据，服务重启结果不变。

import type { CSSProperties } from 'react';
import { Cube, FlatSlab } from './IsoPrimitives.tsx';
import {
  CANAL, CITY_WALL, DISTRICT_RECT, FESTIVE_BANNERS, FLOWER_BEDS, GARDEN, GARDEN_PAVILION,
  GARDEN_POND, GATE_TOWER, LANTERN_POLES, ROCKS, STONE_BRIDGE, STONE_PATHS, TREES,
} from './world-layout.ts';

function at(x: number, y: number): CSSProperties {
  return { left: x, top: y };
}

function Tree({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <span className="env-tree" style={{ ...at(x, y), '--tree-scale': scale } as CSSProperties}>
      <Cube w={12} d={12} h={26} z={0} className="tree-trunk" />
      <Cube w={34} d={34} h={14} z={26} className="tree-leaf leaf-low" />
      <Cube w={24} d={24} h={12} z={40} className="tree-leaf leaf-high" />
    </span>
  );
}

function LanternPole({ x, y }: { x: number; y: number }) {
  return (
    <span className="env-pole" style={at(x, y)}>
      <Cube w={8} d={8} h={52} z={0} className="pole-post" />
      <span className="pole-lantern" aria-hidden="true">
        <span className="lantern-cord" />
        <span className="lantern-body" />
      </span>
    </span>
  );
}

// 百草园凉亭：四柱攒尖顶，积木化的园林小筑；锚点无自身尺寸，柱位用内联像素偏移
function GardenPavilion({ x, y, width, depth, height }: { x: number; y: number; width: number; depth: number; height: number }) {
  const pillarH = height - 14;
  const inset = 5;
  const pillarStep = width - inset - 7;
  const pillarDepth = depth - inset - 7;
  return (
    <span className="env-pavilion" style={at(x, y)}>
      <Cube w={width + 8} d={depth + 8} h={6} z={0} className="pavilion-base" />
      <Cube w={7} d={7} h={pillarH} z={6} className="pavilion-pillar" style={{ left: inset, top: inset }} />
      <Cube w={7} d={7} h={pillarH} z={6} className="pavilion-pillar" style={{ left: pillarStep, top: inset }} />
      <Cube w={7} d={7} h={pillarH} z={6} className="pavilion-pillar" style={{ left: inset, top: pillarDepth }} />
      <Cube w={7} d={7} h={pillarH} z={6} className="pavilion-pillar" style={{ left: pillarStep, top: pillarDepth }} />
      <Cube w={width + 12} d={depth + 12} h={10} z={6 + pillarH} className="pavilion-roof" style={{ left: -2, top: -2 }} />
      <Cube w={width * 0.4} d={8} h={7} z={6 + pillarH + 10} className="pavilion-ridge" style={{ left: width * 0.3, top: (depth - 8) / 2 }} />
    </span>
  );
}

export function CityEnvironment() {
  return (
    <div className="env-decor" aria-hidden="true">
      {/* 商业街区铺地 */}
      <FlatSlab
        className="env-district-paving"
        style={{ left: DISTRICT_RECT.x, top: DISTRICT_RECT.y, width: DISTRICT_RECT.width, height: DISTRICT_RECT.height }}
      />

      {/* 石板步道：中轴直街与横向街坊 */}
      {STONE_PATHS.map((path, index) => (
        <FlatSlab
          key={`path-${index}`}
          className="env-stone-path"
          style={{ ...at(path.x, path.y), width: path.width, height: path.height }}
        />
      ))}

      {/* 节庆彩旗串（季节装饰） */}
      {FESTIVE_BANNERS.map((banner, index) => (
        <FlatSlab
          key={`banner-${index}`}
          className="env-festive-banner"
          style={{ ...at(banner.x, banner.y), width: banner.width, height: 14 }}
        />
      ))}

      {/* 北城墙 + 雉堞 + 城门楼 */}
      <span className="env-wall" style={at(CITY_WALL.x, CITY_WALL.y)}>
        <Cube w={CITY_WALL.width} d={CITY_WALL.depth} h={CITY_WALL.height} z={0} className="wall-body" />
      </span>
      <span className="env-gate" style={at(GATE_TOWER.x, GATE_TOWER.y)}>
        <Cube w={GATE_TOWER.width} d={GATE_TOWER.depth} h={34} z={0} className="gate-base" />
        <Cube w={GATE_TOWER.width - 28} d={GATE_TOWER.depth - 16} h={40} z={34} className="gate-tower" />
        <Cube w={GATE_TOWER.width - 16} d={GATE_TOWER.depth - 8} h={12} z={74} className="gate-roof" />
        <Cube w={GATE_TOWER.width * 0.4} d={10} h={8} z={86} className="gate-ridge" />
      </span>

      {/* 南城水道 + 石板桥 */}
      <FlatSlab className="env-canal" style={at(CANAL.x, CANAL.y)}>
        <span className="canal-shimmer" />
      </FlatSlab>
      <span className="env-bridge" style={at(STONE_BRIDGE.x, STONE_BRIDGE.y)}>
        <Cube w={STONE_BRIDGE.width} d={STONE_BRIDGE.depth} h={STONE_BRIDGE.height} z={0} className="bridge-deck" />
      </span>

      {/* 百草园园林：池塘、假山、花丛与凉亭 */}
      <FlatSlab className="env-garden" style={at(GARDEN.x, GARDEN.y)} />
      <FlatSlab className="env-pond" style={at(GARDEN_POND.x, GARDEN_POND.y)}>
        <span className="pond-shimmer" />
      </FlatSlab>
      <GardenPavilion x={GARDEN_PAVILION.x} y={GARDEN_PAVILION.y} width={GARDEN_PAVILION.width} depth={GARDEN_PAVILION.depth} height={GARDEN_PAVILION.height} />
      {ROCKS.map((rock, index) => (
        <span key={`rock-${index}`} style={at(rock.x, rock.y)}>
          <Cube w={18 * rock.scale} d={14 * rock.scale} h={12 * rock.scale} z={0} className="env-rock" />
        </span>
      ))}
      {FLOWER_BEDS.map((bed, index) => (
        <FlatSlab key={`flower-${index}`} className="env-flower" style={{ ...at(bed.x, bed.y), '--flower-tint': bed.tint } as CSSProperties} />
      ))}

      {/* 积木树与灯笼杆 */}
      {TREES.map((tree, index) => (
        <Tree key={`tree-${index}`} x={tree.x} y={tree.y} scale={tree.scale} />
      ))}
      {LANTERN_POLES.map((pole, index) => (
        <LanternPole key={`pole-${index}`} x={pole.x} y={pole.y} />
      ))}
    </div>
  );
}
