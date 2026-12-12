// ABOUTME: 缘分匹配：定向筛选（兴趣标签/阅读/饮食/价值观）+ 双轨报告（定向 70% + 命理 30%），支持命理画像对照分析。

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Filter, MessagesSquare, RotateCcw, ScrollText, Sparkles } from 'lucide-react';
import { apiGet, ApiError } from '../api';
import type { MatchResponseDto, MatchScoreDto, TagDto, TagOrigin } from '../../contracts/simcity';
import { EmptyHint, ErrorBanner, PixelAvatar, PixelButton, ProgressBar } from './pixel';

interface MatchPanelProps {
  onChatWith: (citizenId: string) => void;
  tags: TagDto[];
}

interface FilterState {
  tags: string[];
  interest: string;
  reading: string;
  diet: string;
  values: string;
}

const EMPTY_FILTERS: FilterState = { tags: [], interest: '', reading: '', diet: '', values: '' };

const ORIGIN_META: Record<TagOrigin, { label: string; cls: string }> = {
  chat: { label: '聊天提取', cls: 'origin-chat' },
  profile: { label: '资料提取', cls: 'origin-profile' },
  manual: { label: '手工添加', cls: 'origin-manual' },
};

const FACET_LABELS: Record<string, string> = {
  family: '原生家庭',
  innerChild: '内在小孩',
  hobby: '个人爱好',
};

export function MatchPanel({ onChatWith, tags }: MatchPanelProps) {
  const [draft, setDraft] = useState<FilterState>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<FilterState>(EMPTY_FILTERS);
  const [response, setResponse] = useState<MatchResponseDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const hobbyTags = useMemo(() => tags.filter((tag) => tag.category === 'hobby'), [tags]);
  const originByName = useMemo(() => {
    const map = new Map<string, TagOrigin>();
    for (const item of response?.myTagOrigins ?? []) map.set(item.name, item.origin);
    return map;
  }, [response]);

  const load = useCallback(async (filters: FilterState) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filters.tags.length > 0) params.set('tags', filters.tags.join(','));
      if (filters.interest.trim()) params.set('interest', filters.interest.trim());
      if (filters.reading.trim()) params.set('reading', filters.reading.trim());
      if (filters.diet.trim()) params.set('diet', filters.diet.trim());
      if (filters.values.trim()) params.set('values', filters.values.trim());
      const query = params.toString();
      const result = await apiGet<MatchResponseDto>(`/api/matches${query ? `?${query}` : ''}`);
      setResponse(result);
      setApplied(filters);
      setExpanded(new Set());
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '匹配结果加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(EMPTY_FILTERS);
  }, [load]);

  const toggleTag = (tagId: string) => {
    setDraft((current) => ({
      ...current,
      tags: current.tags.includes(tagId)
        ? current.tags.filter((id) => id !== tagId)
        : [...current.tags, tagId],
    }));
  };

  const hasActiveFilter = (filters: FilterState): boolean =>
    filters.tags.length > 0 || Boolean(filters.interest || filters.reading || filters.diet || filters.values);

  const toggleReport = (citizenId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(citizenId)) next.delete(citizenId);
      else next.add(citizenId);
      return next;
    });
  };

  if (loading) {
    return <div className="match-loading" data-test-id="simcity-match-loading"><Sparkles size={20} aria-hidden="true" /> 正在推演缘分轨迹…</div>;
  }
  if (error) {
    return <ErrorBanner message={error} onRetry={() => void load(applied)} />;
  }
  if (!response) {
    return <EmptyHint>暂时没有可匹配的市民，先去完善你的画像吧。</EmptyHint>;
  }

  return (
    <div className="match-stack" data-test-id="simcity-match">
      <p className="panel-hint">
        双轨匹配哲学：显式定向匹配 70%（标签 + 兴趣/阅读/饮食/价值观四维）+ 隐式命理匹配 30%（八字 · 星盘 · 简化紫微）；命理信息缺失时权重自动并入定向轨道，自我介绍的明确说明永远优先于命理推演。
      </p>

      <section className="match-filter" data-test-id="simcity-match-filter">
        <header className="match-filter-title">
          <Filter size={16} aria-hidden="true" />
          <h2>定向搜索</h2>
        </header>

        <div className="match-filter-row">
          <span className="match-filter-label">兴趣标签</span>
          <div className="match-tag-picker">
            {hobbyTags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                className={`match-tag-option ${draft.tags.includes(tag.id) ? 'is-active' : ''}`}
                aria-pressed={draft.tags.includes(tag.id)}
                onClick={() => toggleTag(tag.id)}
              >
                {tag.name}
              </button>
            ))}
          </div>
        </div>

        <div className="match-filter-grid">
          <label>兴趣关键词
            <input
              value={draft.interest}
              maxLength={32}
              placeholder="如：摄影、露营"
              onChange={(event) => setDraft((current) => ({ ...current, interest: event.target.value }))}
            />
          </label>
          <label>阅读偏好
            <input
              value={draft.reading}
              maxLength={32}
              placeholder="如：小说、哲学"
              onChange={(event) => setDraft((current) => ({ ...current, reading: event.target.value }))}
            />
          </label>
          <label>饮食契合
            <select
              value={draft.diet}
              onChange={(event) => setDraft((current) => ({ ...current, diet: event.target.value }))}
            >
              <option value="">不限</option>
              {response.availableDiets.map((diet) => <option key={diet} value={diet}>{diet}</option>)}
            </select>
          </label>
          <label>价值观关键词
            <input
              value={draft.values}
              maxLength={32}
              placeholder="如：真诚、自律"
              onChange={(event) => setDraft((current) => ({ ...current, values: event.target.value }))}
            />
          </label>
        </div>

        <footer className="match-filter-actions">
          <PixelButton variant="primary" compact onClick={() => void load(draft)}>
            <Filter size={14} aria-hidden="true" /> 定向搜索
          </PixelButton>
          <PixelButton compact onClick={() => { setDraft(EMPTY_FILTERS); void load(EMPTY_FILTERS); }}>
            <RotateCcw size={14} aria-hidden="true" /> 重置
          </PixelButton>
          {hasActiveFilter(applied) && (
            <span className="match-filter-summary">
              已应用 {response.matches.length} 项定向结果 · 条件：
              {[
                applied.tags.length > 0 ? `${applied.tags.length} 个标签` : '',
                applied.interest && `兴趣「${applied.interest}」`,
                applied.reading && `阅读「${applied.reading}」`,
                applied.diet && `饮食「${applied.diet}」`,
                applied.values && `价值观「${applied.values}」`,
              ].filter(Boolean).join('、')}
            </span>
          )}
        </footer>
      </section>

      {response.matches.length === 0 ? (
        <EmptyHint>
          没有满足全部定向条件的市民，试试放宽筛选条件。
          <PixelButton compact className="match-empty-reset" onClick={() => { setDraft(EMPTY_FILTERS); void load(EMPTY_FILTERS); }}>
            <RotateCcw size={14} aria-hidden="true" /> 清空条件
          </PixelButton>
        </EmptyHint>
      ) : response.matches.map((match, index) => (
        <MatchCard
          key={match.citizenId}
          match={match}
          rank={index + 1}
          expanded={expanded.has(match.citizenId)}
          originByName={originByName}
          onToggleReport={() => toggleReport(match.citizenId)}
          onChatWith={onChatWith}
        />
      ))}
    </div>
  );
}

interface MatchCardProps {
  match: MatchScoreDto;
  rank: number;
  expanded: boolean;
  originByName: Map<string, TagOrigin>;
  onToggleReport: () => void;
  onChatWith: (citizenId: string) => void;
}

function MatchCard({ match, rank, expanded, originByName, onToggleReport, onChatWith }: MatchCardProps) {
  return (
    <article className="match-card">
      <header className="match-card-header">
        <span className="match-rank">#{rank}</span>
        <PixelAvatar name={match.citizenName} color={match.avatarColor} size={42} />
        <div className="match-identity">
          <strong>{match.citizenName}</strong>
          <span>缘分总分 <em>{match.total}</em></span>
        </div>
      </header>

      <div className="track-grid">
        <div className="track-item">
          <span>定向匹配 · 70%</span>
          <ProgressBar value={match.priorityScore} tone="grass" />
          <em>{match.priorityScore}</em>
        </div>
        <div className="track-item">
          <span>隐式命理 · 30%</span>
          {match.destinyScore === null
            ? <span className="score-null">补全生日后解锁</span>
            : <ProgressBar value={match.destinyScore} tone="gold" />}
          <em>{match.destinyScore ?? '—'}</em>
        </div>
      </div>

      <div className="dimension-grid">
        {match.dimensions.map((dimension) => (
          <div className="dimension-item" key={dimension.key} title={dimension.note}>
            <span>{dimension.label}</span>
            <ProgressBar value={dimension.score} tone="diamond" />
            <em>{dimension.score}</em>
          </div>
        ))}
      </div>

      {match.sharedTags.length > 0 && (
        <div className="match-shared-tags">
          {match.sharedTags.map((name) => {
            const origin = originByName.get(name);
            const meta = origin ? ORIGIN_META[origin] : null;
            return (
              <span key={name} className="match-shared-tag">
                {meta && <i className={`origin-dot ${meta.cls}`} title={meta.label} aria-hidden="true" />}
                {name}
                {meta && <em className="origin-badge">{meta.label}</em>}
              </span>
            );
          })}
        </div>
      )}

      <ul className="match-reasons">
        {match.reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>

      <footer className="match-footer">
        <PixelButton compact onClick={onToggleReport} aria-expanded={expanded}>
          <ScrollText size={14} aria-hidden="true" />
          匹配分析报告
          {expanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        </PixelButton>
        <PixelButton variant="gold" compact onClick={() => onChatWith(match.citizenId)}>
          <MessagesSquare size={14} aria-hidden="true" /> 找 TA 聊聊
        </PixelButton>
      </footer>

      {expanded && (
        <section className="destiny-report" data-test-id={`simcity-destiny-report-${match.citizenId}`}>
          <h3>隐式命理分析（内部参考，不覆盖本人说明）</h3>
          <div className="destiny-score-rows">
            <div>
              <span>四柱八字</span>
              {match.destiny.baziScore === null
                ? <em className="score-null">补全生日后解锁</em>
                : <><ProgressBar value={match.destiny.baziScore} tone="gold" /><em>{match.destiny.baziScore}</em></>}
            </div>
            <div>
              <span>星盘元素</span>
              {match.destiny.astrologyScore === null
                ? <em className="score-null">补全生日后解锁</em>
                : <><ProgressBar value={match.destiny.astrologyScore} tone="diamond" /><em>{match.destiny.astrologyScore}</em></>}
            </div>
            <div>
              <span>简化紫微</span>
              {match.destiny.ziweiScore === null
                ? <em className="score-null">补全出生时刻后解锁</em>
                : <><ProgressBar value={match.destiny.ziweiScore} tone="grass" /><em>{match.destiny.ziweiScore}</em></>}
            </div>
          </div>
          {[match.destiny.baziReason, match.destiny.astrologyReason, match.destiny.ziweiReason].filter(Boolean).map((reason) => (
            <p key={reason} className="destiny-reason">{reason}</p>
          ))}

          <h4>命理画像对照</h4>
          <table className="facet-table">
            <thead>
              <tr><th>维度</th><th>我的画像</th><th>TA 的画像</th></tr>
            </thead>
            <tbody>
              {match.destiny.myFacets.map((facet) => {
                const theirs = match.destiny.theirFacets.find((item) => item.key === facet.key);
                return (
                  <tr key={facet.key}>
                    <th>{FACET_LABELS[facet.key] ?? facet.label}</th>
                    <td>
                      {facet.selfText
                        ? <><span className="facet-chip facet-self">本人说明</span><p>{facet.selfText}</p></>
                        : <><span className="facet-chip facet-destiny">命理推演</span><p>{facet.destinyText}</p></>}
                    </td>
                    <td>
                      {theirs?.selfText
                        ? <><span className="facet-chip facet-self">本人说明</span><p>{theirs.selfText}</p></>
                        : <><span className="facet-chip facet-destiny">命理推演</span><p>{theirs?.destinyText ?? ''}</p></>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </article>
  );
}
