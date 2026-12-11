// ABOUTME: 像素风加载屏：方块跳动动画与耐心等待提示。

import { text } from '../messages';

export function LoadingScreen({ hint }: { hint?: string }) {
  return (
    <div className="loading-screen" data-test-id="simcity-loading" role="status" aria-live="polite">
      <div className="loading-blocks" aria-hidden="true">
        <span className="loading-block loading-block-grass" />
        <span className="loading-block loading-block-dirt" />
        <span className="loading-block loading-block-stone" />
        <span className="loading-block loading-block-gold" />
      </div>
      <p className="loading-title">Simcity 正在生成世界</p>
      <p className="loading-hint">{hint ?? text('loading')}</p>
    </div>
  );
}
