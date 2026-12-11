// ABOUTME: 纯 CSS 像素风商品预览块：依据商品配色与图案枚举渲染，无外部图片或字体资源。

import type { CSSProperties } from 'react';

interface AssetPreviewProps {
  color: string;
  pattern: string;
  label: string;
  size?: number;
}

function patternImage(pattern: string): string {
  switch (pattern) {
    case 'stripes':
      return 'repeating-linear-gradient(45deg, rgba(0,0,0,0.22) 0 8px, transparent 8px 16px)';
    case 'star':
      return [
        'radial-gradient(circle at 28% 30%, rgba(255,255,255,0.85) 0 5px, transparent 6px)',
        'radial-gradient(circle at 68% 62%, rgba(0,0,0,0.28) 0 5px, transparent 6px)',
        'radial-gradient(circle at 60% 24%, rgba(255,255,255,0.45) 0 3px, transparent 4px)',
      ].join(', ');
    case 'bubble':
      return 'radial-gradient(circle at 50% 36%, rgba(255,255,255,0.6) 0 10px, rgba(0,0,0,0.18) 11px 13px, transparent 14px)';
    case 'roof':
      return 'repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0 10px, transparent 10px 20px)';
    case 'badge':
      return 'radial-gradient(circle at 50% 44%, rgba(0,0,0,0.2) 0 12px, transparent 13px)';
    case 'blocks':
    default:
      return [
        'repeating-linear-gradient(0deg, rgba(0,0,0,0.2) 0 6px, transparent 6px 12px)',
        'repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 6px, transparent 6px 12px)',
      ].join(', ');
  }
}

export function AssetPreview({ color, pattern, label, size = 64 }: AssetPreviewProps) {
  const style: CSSProperties = {
    width: size,
    height: size,
    backgroundColor: color,
    backgroundImage: patternImage(pattern),
  };
  const isBadge = pattern === 'badge';
  return (
    <span
      className={`asset-preview ${isBadge ? 'asset-preview-badge' : ''}`}
      style={style}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}
