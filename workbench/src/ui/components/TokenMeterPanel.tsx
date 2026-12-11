// ABOUTME: 钱包 Token 计量面板：年月日筛选、汇总统计、单条/多选/全选删除，所有删除均经确认弹窗二次确认。

import { useCallback, useEffect, useState } from 'react';
import { Gauge, RotateCcw, Search, Trash2 } from 'lucide-react';
import type {
  TokenUsageFilterDto,
  TokenUsagePageDto,
  TokenUsageRecordDto,
} from '../../contracts/monetization';
import { deleteTokenUsage, fetchTokenUsage, readApiError } from '../commerce-api';
import {
  formatTokenCount,
  meterSourceLabel,
  shortDate,
  tokenFeatureLabel,
  tokenFilterText,
} from '../commerce-format';
import { EmptyHint, ErrorBanner, PixelButton, PixelPanel } from './pixel';

interface DateDraft {
  year: string;
  month: string;
  day: string;
}

const EMPTY_DRAFT: DateDraft = { year: '', month: '', day: '' };
const EMPTY_FILTER: TokenUsageFilterDto = { year: null, month: null, day: null };

interface ConfirmState {
  ids: string[];
  title: string;
  detail: string;
}

function toFilter(draft: DateDraft): TokenUsageFilterDto {
  return {
    year: draft.year ? Number(draft.year) : null,
    month: draft.month ? Number(draft.month) : null,
    day: draft.day ? Number(draft.day) : null,
  };
}

export function TokenMeterPanel() {
  const [page, setPage] = useState<TokenUsagePageDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<DateDraft>(EMPTY_DRAFT);
  const [applied, setApplied] = useState<TokenUsageFilterDto>(EMPTY_FILTER);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (filter: TokenUsageFilterDto) => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchTokenUsage(filter);
      setPage(result.page);
    } catch (cause) {
      setError(readApiError(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(applied);
  }, [applied, load]);

  // 每次筛选结果变化后清空选择，避免删除对象与当前列表错位
  useEffect(() => {
    setSelected(new Set());
  }, [page]);

  const records = page?.records ?? [];
  const summary = page?.summary;
  const allChecked = records.length > 0 && records.every((record) => selected.has(record.id));
  const someChecked = records.some((record) => selected.has(record.id));
  const yearOptions = page?.options.years ?? [];
  const monthOptions = draft.year ? (page?.options.monthsByYear[draft.year] ?? []) : [];

  const changeYear = (year: string) => setDraft({ year, month: '', day: '' });
  const changeMonth = (month: string) => setDraft((current) => ({ ...current, month, day: '' }));
  const changeDay = (day: string) => setDraft((current) => ({ ...current, day }));

  const toggleOne = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? new Set(records.map((record) => record.id)) : new Set());
  };

  const requestSingleDelete = (record: TokenUsageRecordDto) => {
    setConfirm({
      ids: [record.id],
      title: '确认删除该条 Token 消耗记录？',
      detail: `${shortDate(record.createdAt)} · ${tokenFeatureLabel(record.feature)} · 合计 ${formatTokenCount(record.totalTokens)} Tokens，删除后不可恢复。`,
    });
  };

  const requestBatchDelete = () => {
    if (selected.size === 0) return;
    setConfirm({
      ids: [...selected],
      title: `确认删除选中的 ${selected.size} 条 Token 消耗记录？`,
      detail: `筛选范围：${tokenFilterText(applied)}；删除后不可恢复。`,
    });
  };

  const confirmDelete = useCallback(async () => {
    if (!confirm) return;
    setDeleting(true);
    setError('');
    try {
      const result = await deleteTokenUsage(confirm.ids);
      if (result.deleted !== confirm.ids.length) {
        setError(`部分记录未找到或已被删除（实际删除 ${result.deleted} 条），列表已刷新`);
      }
      setConfirm(null);
      await load(applied);
    } catch (cause) {
      setError(readApiError(cause));
    } finally {
      setDeleting(false);
    }
  }, [confirm, applied, load]);

  return (
    <PixelPanel title="Token 计量" icon={<Gauge size={16} aria-hidden="true" />}>
      <div data-test-id="simcity-token-meter-ready">
        {error && <ErrorBanner message={error} onRetry={() => void load(applied)} />}

        <div className="token-filters" role="search" aria-label="按年月日筛选 Token 消耗记录">
          <label className="token-filter">
            年
            <select value={draft.year} onChange={(event) => changeYear(event.target.value)} disabled={loading}>
              <option value="">全部年份</option>
              {yearOptions.map((year) => <option key={year} value={year}>{year} 年</option>)}
            </select>
          </label>
          <label className="token-filter">
            月
            <select
              value={draft.month}
              onChange={(event) => changeMonth(event.target.value)}
              disabled={loading || !draft.year}
            >
              <option value="">全部月份</option>
              {monthOptions.map((month) => <option key={month} value={month}>{String(month).padStart(2, '0')} 月</option>)}
            </select>
          </label>
          <label className="token-filter">
            日
            <select
              value={draft.day}
              onChange={(event) => changeDay(event.target.value)}
              disabled={loading || !draft.month}
            >
              <option value="">全部日期</option>
              {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                <option key={day} value={day}>{String(day).padStart(2, '0')} 日</option>
              ))}
            </select>
          </label>
          <PixelButton variant="primary" compact onClick={() => setApplied(toFilter(draft))} disabled={loading}>
            <Search size={14} aria-hidden="true" /> 查询
          </PixelButton>
          <PixelButton
            compact
            onClick={() => { setDraft(EMPTY_DRAFT); setApplied(EMPTY_FILTER); }}
            disabled={loading}
          >
            <RotateCcw size={14} aria-hidden="true" /> 重置
          </PixelButton>
        </div>

        {summary && (
          <div className="wallet-stats" aria-label="当前筛选汇总">
            <div className="wallet-stat"><span>记录条数</span><strong>{formatTokenCount(summary.count)} 条</strong></div>
            <div className="wallet-stat"><span>输入 Tokens</span><strong>{formatTokenCount(summary.inputTokens)}</strong></div>
            <div className="wallet-stat"><span>输出 Tokens</span><strong>{formatTokenCount(summary.outputTokens)}</strong></div>
            <div className="wallet-stat"><span>合计 Tokens</span><strong>{formatTokenCount(summary.totalTokens)}</strong></div>
          </div>
        )}

        <div className="token-batch-bar">
          <span className="token-selected-hint">
            {selected.size > 0 ? `已选 ${selected.size} 条记录` : '勾选记录后可批量删除'}
          </span>
          <PixelButton
            variant="danger"
            compact
            disabled={selected.size === 0 || loading || deleting}
            onClick={requestBatchDelete}
          >
            <Trash2 size={14} aria-hidden="true" /> 删除所选（{selected.size}）
          </PixelButton>
        </div>

        {loading ? (
          <p className="match-loading" role="status">正在统计 Token 消耗…</p>
        ) : records.length === 0 ? (
          <EmptyHint>当前筛选条件下没有 Token 消耗记录，试试调整年月日或重置筛选。</EmptyHint>
        ) : (
          <div className="token-table-scroll">
            <table className="token-table">
              <thead>
                <tr>
                  <th className="token-col-check">
                    <input
                      type="checkbox"
                      className="token-checkbox"
                      aria-label="全选当前筛选结果"
                      checked={allChecked}
                      ref={(el) => { if (el) el.indeterminate = !allChecked && someChecked; }}
                      onChange={(event) => toggleAll(event.target.checked)}
                    />
                  </th>
                  <th>日期时间</th>
                  <th>场景</th>
                  <th>模型</th>
                  <th>计量来源</th>
                  <th className="token-col-num">输入</th>
                  <th className="token-col-num">输出</th>
                  <th className="token-col-num">合计</th>
                  <th>备注</th>
                  <th className="token-col-action">操作</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id} className={selected.has(record.id) ? 'is-selected' : ''}>
                    <td className="token-col-check">
                      <input
                        type="checkbox"
                        className="token-checkbox"
                        aria-label={`选择 ${shortDate(record.createdAt)} 的记录`}
                        checked={selected.has(record.id)}
                        onChange={() => toggleOne(record.id)}
                      />
                    </td>
                    <td className="token-cell-date">{shortDate(record.createdAt)}</td>
                    <td>{tokenFeatureLabel(record.feature)}</td>
                    <td className="token-cell-model" title={record.modelId}>{record.modelId || '—'}</td>
                    <td>
                      <span className={`token-source token-source-${record.meterSource}`}>
                        {meterSourceLabel(record.meterSource)}
                      </span>
                    </td>
                    <td className="token-col-num">{formatTokenCount(record.inputTokens)}</td>
                    <td className="token-col-num">{formatTokenCount(record.outputTokens)}</td>
                    <td className="token-col-num token-total">{formatTokenCount(record.totalTokens)}</td>
                    <td className="token-cell-note" title={record.note}>{record.note || '—'}</td>
                    <td className="token-col-action">
                      <PixelButton
                        variant="danger"
                        compact
                        disabled={deleting}
                        onClick={() => requestSingleDelete(record)}
                        aria-label={`删除 ${shortDate(record.createdAt)} 的 Token 记录`}
                      >
                        <Trash2 size={13} aria-hidden="true" /> 删除
                      </PixelButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirm && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="删除确认">
          <div className="modal-card token-confirm-card">
            <div className="modal-header">
              <div>
                <h2>{confirm.title}</h2>
                <p>{confirm.detail}</p>
              </div>
            </div>
            <div className="token-confirm-actions">
              <PixelButton variant="danger" disabled={deleting} onClick={() => void confirmDelete()}>
                <Trash2 size={15} aria-hidden="true" /> {deleting ? '删除中…' : '确认删除'}
              </PixelButton>
              <PixelButton disabled={deleting} onClick={() => setConfirm(null)}>取消</PixelButton>
            </div>
          </div>
        </div>
      )}
    </PixelPanel>
  );
}
