// ABOUTME: 商家经营台：Business Agent 互动与转化统计、预约确认/取消、自建商家的编辑与暂停/恢复。

import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CalendarCheck, Pencil, PauseCircle, PlayCircle, Store } from 'lucide-react';
import type { BaBookingDto, BaStatsDto, BusinessAgentDto } from '../../contracts/business';
import { ApiError } from '../api';
import {
  cancelBooking,
  confirmBooking,
  fetchAgents,
  fetchBaStats,
  fetchBookings,
  pauseAgent,
  resumeAgent,
} from '../business-api';
import { bookingStatusLabel, priceRangeLabel } from '../business-format';
import { shortDate } from '../commerce-format';
import { EmptyHint, ErrorBanner, PixelButton, PixelPanel, TagChip } from './pixel';

interface MerchantConsoleProps {
  reloadTick: number;
  onEditAgent: (baId: string) => void;
  onChanged: () => void;
}

function errorText(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}

const STAT_ITEMS: Array<{ key: keyof BaStatsDto; label: string }> = [
  { key: 'interactionCount', label: '互动总数' },
  { key: 'conversationCount', label: '场景对话' },
  { key: 'b2pCount', label: 'B2P 匹配' },
  { key: 'viewCount', label: '详情浏览' },
  { key: 'favoriteCount', label: '收藏' },
  { key: 'couponClaimCount', label: '领券' },
  { key: 'bookingCount', label: '预约' },
  { key: 'blockedCount', label: '被屏蔽' },
];

export function MerchantConsole({ reloadTick, onEditAgent, onChanged }: MerchantConsoleProps) {
  const [stats, setStats] = useState<BaStatsDto[] | null>(null);
  const [bookings, setBookings] = useState<BaBookingDto[] | null>(null);
  const [agents, setAgents] = useState<BusinessAgentDto[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [statsResult, bookingResult, agentResult] = await Promise.all([
        fetchBaStats(),
        fetchBookings(),
        fetchAgents(),
      ]);
      setStats(statsResult.stats);
      setBookings(bookingResult.bookings);
      setAgents(agentResult.agents);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const runBooking = useCallback(async (bookingId: string, action: (id: string) => Promise<unknown>) => {
    setBusyId(bookingId);
    setError('');
    try {
      await action(bookingId);
      await load();
      onChanged();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusyId('');
    }
  }, [load, onChanged]);

  const runAgentAction = useCallback(async (baId: string, action: (id: string) => Promise<unknown>) => {
    setBusyId(baId);
    setError('');
    try {
      await action(baId);
      await load();
      onChanged();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusyId('');
    }
  }, [load, onChanged]);

  const agentName = useCallback((baId: string) => agents.find((agent) => agent.id === baId)?.name ?? baId, [agents]);
  const merchantAgents = agents.filter((agent) => agent.ownerType === 'merchant');

  return (
    <div className="commerce-shell" data-test-id="simcity-console-ready">
      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      <PixelPanel title="客户互动与转化统计" icon={<BarChart3 size={16} aria-hidden="true" />}>
        {!stats && <p className="match-loading" role="status">正在汇总经营数据…</p>}
        {stats && stats.length === 0 && <EmptyHint>还没有商家数据。</EmptyHint>}
        {stats && (
          <div className="ba-stats-grid">
            {stats.map((item) => {
              const agent = agents.find((entry) => entry.id === item.baId);
              return (
                <article className="ba-stats-card" key={item.baId}>
                  <div className="ba-stats-head">
                    <strong>{agentName(item.baId)}</strong>
                    <TagChip name={`转化率 ${item.conversionRate}%`} tone={item.conversionRate > 0 ? 'grass' : 'stone'} />
                  </div>
                  <div className="ba-stats-metrics">
                    {STAT_ITEMS.map((metric) => (
                      <div className="ba-stat" key={metric.key}>
                        <span>{metric.label}</span>
                        <strong>{item[metric.key]}</strong>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </PixelPanel>

      <PixelPanel title="预约与活动报名处理" icon={<CalendarCheck size={16} aria-hidden="true" />}>
        {!bookings && <p className="match-loading" role="status">正在读取预约队列…</p>}
        {bookings && bookings.length === 0 && <EmptyHint>暂无预约记录，用户在商家详情或 B2P 推荐中提交后会出现在这里。</EmptyHint>}
        {bookings && (
          <div className="ba-booking-list">
            {bookings.map((booking) => (
              <div className="ba-booking-row" key={booking.id}>
                <div className="ba-booking-meta">
                  <strong>{booking.subject}</strong>
                  <span className="panel-hint">
                    {agentName(booking.baId)} · {shortDate(booking.createdAt)}
                    {booking.contactNote ? ` · 备注：${booking.contactNote}` : ''}
                  </span>
                </div>
                <TagChip name={bookingStatusLabel(booking.status)} tone={booking.status === 'confirmed' ? 'grass' : booking.status === 'cancelled' ? 'stone' : 'gold'} />
                <div className="ba-booking-actions">
                  {booking.status === 'requested' && (
                    <PixelButton compact variant="primary" disabled={busyId === booking.id} onClick={() => void runBooking(booking.id, confirmBooking)}>
                      确认
                    </PixelButton>
                  )}
                  {booking.status !== 'cancelled' && (
                    <PixelButton compact variant="danger" disabled={busyId === booking.id} onClick={() => void runBooking(booking.id, cancelBooking)}>
                      取消
                    </PixelButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </PixelPanel>

      <PixelPanel title="我创建的商家" icon={<Store size={16} aria-hidden="true" />}>
        {merchantAgents.length === 0 ? (
          <EmptyHint>还没有自建商家。回到「城市商家」点击「入驻新商家」创建你的 Business Agent。</EmptyHint>
        ) : (
          <div className="ba-manage-list">
            {merchantAgents.map((agent) => (
              <div className="ba-manage-row" key={agent.id}>
                <div className="ba-booking-meta">
                  <strong>{agent.name}</strong>
                  <span className="panel-hint">
                    {priceRangeLabel(agent.priceMin, agent.priceMax, agent.currency)}
                    {agent.status === 'paused' && ' · 暂停营业中'}
                  </span>
                </div>
                <div className="ba-booking-actions">
                  <PixelButton compact disabled={busyId === agent.id} onClick={() => onEditAgent(agent.id)}>
                    <Pencil size={14} aria-hidden="true" /> 编辑
                  </PixelButton>
                  {agent.status === 'active' ? (
                    <PixelButton compact variant="danger" disabled={busyId === agent.id} onClick={() => void runAgentAction(agent.id, pauseAgent)}>
                      <PauseCircle size={14} aria-hidden="true" /> 暂停
                    </PixelButton>
                  ) : (
                    <PixelButton compact variant="primary" disabled={busyId === agent.id} onClick={() => void runAgentAction(agent.id, resumeAgent)}>
                      <PlayCircle size={14} aria-hidden="true" /> 恢复
                    </PixelButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </PixelPanel>
    </div>
  );
}
