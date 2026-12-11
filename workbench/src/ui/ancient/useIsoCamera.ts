// ABOUTME: 等距相机控制 Hook：拖拽平移、滚轮/双指缩放、复位与自适应适配，纯浏览器侧状态。
//
// 设计取舍：相机只作用在世界外层 wrapper（translate + scale），等距旋转由世界根节点承担，
// 因此世界内部坐标与 city-sim 百分比映射保持稳定；缩放锚定光标位置，拖拽超阈值抑制点击，
// 避免平移误触发建筑/人偶的点击事件。无外部依赖，pointer events 统一鼠标与触摸。

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { computeFit, WORLD_H, WORLD_W } from './world-layout.ts';

const MIN_MULTIPLIER = 0.7;
const MAX_MULTIPLIER = 3;
const DRAG_CLICK_THRESHOLD = 8;
const PAN_MARGIN = 120;

export interface IsoCameraApi {
  cameraStyle: CSSProperties;
  viewportHandlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
  };
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  // 拖拽距离超阈值后置位，建筑/人偶点击处理器据此短路一次点击
  suppressClickRef: React.RefObject<boolean>;
  multiplier: number;
}

interface DragState {
  // 每个活跃指针的初始落点与当前落点
  start: Map<number, { x: number; y: number }>;
  current: Map<number, { x: number; y: number }>;
  startPan: { x: number; y: number };
  startDistance: number;
  startMultiplier: number;
  moved: boolean;
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function useIsoCamera(viewportRef: React.RefObject<HTMLDivElement | null>): IsoCameraApi {
  // multiplier 是相对适配倍率的缩放倍数；实际 scale = fit * multiplier
  const [fit, setFit] = useState(0.6);
  const [multiplier, setMultiplier] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const stateRef = useRef({ fit, multiplier, pan });
  stateRef.current = { fit, multiplier, pan };

  // 适配倍率：视口变化时让整个世界完整入画，初始居中（pan=0）
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const recompute = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      // 适配倍率按 rotateX(55) rotateZ(-45) 后的真实菱形外接尺寸推导，保证整城入画
      setFit(computeFit(rect.width, rect.height));
    };
    recompute();
    const observer = new ResizeObserver(recompute);
    observer.observe(element);
    return () => observer.disconnect();
  }, [viewportRef]);

  // React 合成 wheel 监听在根节点是 passive 的，preventDefault 需原生非被动监听
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY > 0 ? 0.88 : 1.14;
      zoomAt(event.clientX, event.clientY, stateRef.current.multiplier * delta);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
    // zoomAt 定义稳定（仅依赖 ref 与 setState），挂载一次即可
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewportRef]);

  const clampMultiplier = (value: number) => Math.min(MAX_MULTIPLIER, Math.max(MIN_MULTIPLIER, value));

  const clampPan = useCallback((next: { x: number; y: number }, scale: number) => {
    const element = viewportRef.current;
    const width = element?.clientWidth ?? 0;
    const height = element?.clientHeight ?? 0;
    const scaledW = WORLD_W * scale;
    const scaledH = WORLD_H * scale;
    // 世界比视口大时保留边距缓冲；比视口小时居中
    const maxX = Math.max(PAN_MARGIN, (scaledW - width) / 2 + PAN_MARGIN);
    const maxY = Math.max(PAN_MARGIN, (scaledH - height) / 2 + PAN_MARGIN);
    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }, [viewportRef]);

  const zoomAt = useCallback((clientX: number, clientY: number, nextMultiplier: number) => {
    const element = viewportRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const current = stateRef.current;
    const oldScale = current.fit * current.multiplier;
    const target = clampMultiplier(nextMultiplier);
    const newScale = current.fit * target;
    // 光标下的世界点缩放后保持不动：pan' = cursor - (cursor - pan) * (newScale / oldScale)
    const cursorX = clientX - rect.left - rect.width / 2;
    const cursorY = clientY - rect.top - rect.height / 2;
    const ratio = newScale / oldScale;
    const nextPan = {
      x: cursorX - (cursorX - current.pan.x) * ratio,
      y: cursorY - (cursorY - current.pan.y) * ratio,
    };
    setMultiplier(target);
    setPan(clampPan(nextPan, newScale));
  }, [clampPan, viewportRef]);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const element = viewportRef.current;
    if (!element) return;
    element.setPointerCapture(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    const previous = dragRef.current;
    const start = new Map(previous?.start ?? []);
    const current = new Map(previous?.current ?? []);
    start.set(event.pointerId, point);
    current.set(event.pointerId, point);
    const list = [...current.values()];
    dragRef.current = {
      start,
      current,
      startPan: stateRef.current.pan,
      startDistance: list.length >= 2 ? distance(list[0], list[1]) : 0,
      startMultiplier: stateRef.current.multiplier,
      moved: previous?.moved ?? false,
    };
  }, [viewportRef]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.current.has(event.pointerId)) return;
    drag.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const list = [...drag.current.values()];
    const scale = stateRef.current.fit * stateRef.current.multiplier;
    if (list.length >= 2) {
      // 双指捏合：按距离比缩放，锚定两指中点
      const nextDistance = distance(list[0], list[1]);
      if (drag.startDistance > 0) {
        const midX = (list[0].x + list[1].x) / 2;
        const midY = (list[0].y + list[1].y) / 2;
        zoomAt(midX, midY, drag.startMultiplier * (nextDistance / drag.startDistance));
        drag.moved = true;
        suppressClickRef.current = true;
        window.setTimeout(() => { suppressClickRef.current = false; }, 0);
      }
      return;
    }
    const startPoint = drag.start.get(event.pointerId);
    if (!startPoint) return;
    const dx = event.clientX - startPoint.x;
    const dy = event.clientY - startPoint.y;
    if (Math.abs(dx) + Math.abs(dy) > DRAG_CLICK_THRESHOLD) {
      drag.moved = true;
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    }
    setPan(clampPan({ x: drag.startPan.x + dx, y: drag.startPan.y + dy }, scale));
  }, [clampPan, viewportRef, zoomAt]);

  const endPointer = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    drag.start.delete(event.pointerId);
    drag.current.delete(event.pointerId);
    if (drag.current.size === 0) dragRef.current = null;
  }, []);

  const zoomStep = useCallback((direction: 1 | -1) => {
    const element = viewportRef.current;
    const rect = element?.getBoundingClientRect();
    zoomAt(
      rect ? rect.left + rect.width / 2 : 0,
      rect ? rect.top + rect.height / 2 : 0,
      stateRef.current.multiplier + direction * 0.25,
    );
  }, [viewportRef, zoomAt]);

  const reset = useCallback(() => {
    setMultiplier(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const scale = fit * multiplier;
  // 相机 wrapper 在 CSS 中以负 margin 居中（尺寸固定为世界大小），这里只承担平移与缩放
  const cameraStyle: CSSProperties = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
  };

  return {
    cameraStyle,
    viewportHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endPointer,
      onPointerCancel: endPointer,
    },
    zoomIn: () => zoomStep(1),
    zoomOut: () => zoomStep(-1),
    reset,
    suppressClickRef,
    multiplier,
  };
}
