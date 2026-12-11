// ABOUTME: 缘分匹配：标签/八字/星盘三维分数排行，支持跳转场所发起对话。

import { useCallback, useEffect, useState } from 'react';
import { Heart, MessagesSquare, Sparkles } from 'lucide-react';
import { apiGet, ApiError } from '../api';
import type { MatchScoreDto } from '../../contracts/simcity';
import { EmptyHint, ErrorBanner, PixelAvatar, PixelButton, ProgressBar } from './pixel';

interface MatchPanelProps {
  onChatWith: (citizenId: string) => void;
}

interface MatchResponse {
  matches: MatchScoreDto[];
  generatedAt: string;
}

export function MatchPanel({ onChatWith }: MatchPanelProps) {
  const [matches, setMatches] = useState<MatchScoreDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiGet<MatchResponse>('/api/matches');
      setMatches(result.matches);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '匹配结果加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return <div className="match-loading" data-test-id="simcity-match-loading"><Sparkles size={20} aria-hidden="true" /> 正在推演缘分轨迹…</div>;
  }
  if (error) {
    return <ErrorBanner message={error} onRetry={() => void load()} />;
  }
  if (!matches || matches.length === 0) {
    return <EmptyHint>暂时没有可匹配的市民，先去完善你的画像吧。</EmptyHint>;
  }

  return (
    <div className="match-stack" data-test-id="simcity-match">
      <p className="panel-hint">匹配哲学：You are what you read, and you are what you eat. 总分 = 标签 50% + 八字 25% + 星盘 25%（生日缺失时权重并入标签）。</p>
      {matches.map((match, index) => (
        <article key={match.citizenId} className="match-card">
          <header className="match-card-header">
            <span className="match-rank">#{index + 1}</span>
            <PixelAvatar name={match.citizenName} color={match.avatarColor} size={42} />
            <div className="match-identity">
              <strong>{match.citizenName}</strong>
              <span>缘分总分 <em>{match.total}</em></span>
            </div>
            <Heart size={18} className="match-heart" aria-hidden="true" />
          </header>

          <div className="score-grid">
            <div className="score-item">
              <span>标签匹配</span>
              <ProgressBar value={match.tagScore} tone="grass" />
              <em>{match.tagScore}</em>
            </div>
            <div className="score-item">
              <span>八字匹配</span>
              {match.baziScore === null
                ? <span className="score-null">补全生日后解锁</span>
                : <ProgressBar value={match.baziScore} tone="gold" />}
              <em>{match.baziScore ?? '—'}</em>
            </div>
            <div className="score-item">
              <span>星盘匹配</span>
              {match.astrologyScore === null
                ? <span className="score-null">补全生日后解锁</span>
                : <ProgressBar value={match.astrologyScore} tone="diamond" />}
              <em>{match.astrologyScore ?? '—'}</em>
            </div>
          </div>

          <ul className="match-reasons">
            {match.reasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>

          <footer className="match-footer">
            <PixelButton variant="gold" compact onClick={() => onChatWith(match.citizenId)}>
              <MessagesSquare size={14} aria-hidden="true" /> 找 TA 聊聊
            </PixelButton>
          </footer>
        </article>
      ))}
    </div>
  );
}
