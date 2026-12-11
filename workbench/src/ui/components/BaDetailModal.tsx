// ABOUTME: Business Agent 详情弹窗：商家全量资料、目录/优惠券、收藏、领券、预约报名与场景对话入口。

import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  CircleX,
  Clock,
  Heart,
  MapPin,
  MessageSquareText,
  Phone,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import type { BusinessAgentDetailDto, ShopPresenceDto } from '../../contracts/business';
import { BA_BEHAVIOR_KEYS } from '../../contracts/business';
import { ApiError } from '../api';
import {
  claimCoupon,
  createBooking,
  favoriteAgent,
  fetchAgentDetail,
  fetchShopPresence,
  logAgentView,
  unfavoriteAgent,
} from '../business-api';
import { baCategoryLabel, baPresenceLabel, baPresenceTone, behaviorLabel, couponKindLabel, locationDisplay, priceRangeLabel, shopPresenceStateLabel } from '../business-format';
import { shortDate } from '../commerce-format';
import { AssetPreview } from './AssetPreview';
import { EmptyHint, ErrorBanner, PixelAvatar, PixelButton, PixelPanel, TagChip } from './pixel';

// 店内实况轮询节奏：presence-sim 以 45 秒时间桶洗牌，15 秒轮询可在一个桶内完成刷新且不产生闪烁
const PRESENCE_POLL_MS = 15_000;

interface BaDetailModalProps {
  baId: string;
  onClose: () => void;
  onChat: (agent: BusinessAgentDetailDto) => void;
  onChanged: () => void;
  // 点击店内市民头像：交给根组件打开市民公开资料弹窗，并可继续发起聊天
  onSelectCitizen: (citizenId: string) => void;
}

function errorText(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}

export function BaDetailModal({ baId, onClose, onChat, onChanged, onSelectCitizen }: BaDetailModalProps) {
  const [agent, setAgent] = useState<BusinessAgentDetailDto | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [bookingSubject, setBookingSubject] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [bookingCouponId, setBookingCouponId] = useState('');
  // 店内实况：懒加载 + 定时轮询，失败静默降级为无访客提示，不阻塞商家档案主功能
  const [presence, setPresence] = useState<ShopPresenceDto | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await fetchAgentDetail(baId);
      setAgent(result.agent);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, [baId]);

  useEffect(() => {
    void load();
    // 浏览事件只用于经营统计，失败不阻塞页面
    void logAgentView(baId).catch(() => undefined);
  }, [load, baId]);

  // 店内实况轮询：挂载即拉一次，随后按固定节奏刷新；组件卸载后停止定时器
  useEffect(() => {
    let disposed = false;
    const refresh = async () => {
      try {
        const result = await fetchShopPresence(baId);
        if (!disposed) setPresence(result.presence);
      } catch {
        if (!disposed) setPresence(null);
      }
    };
    void refresh();
    const timer = setInterval(() => { void refresh(); }, PRESENCE_POLL_MS);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [baId]);

  const runAction = useCallback(async (action: () => Promise<unknown>, successText?: string) => {
    setBusy(true);
    setActionError('');
    try {
      await action();
      if (successText) setNotice(successText);
      await load();
      onChanged();
    } catch (cause) {
      setActionError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }, [load, onChanged]);

  const submitBooking = useCallback(async () => {
    const subject = bookingSubject.trim();
    if (!subject || !agent) return;
    await runAction(
      () => createBooking(agent.id, {
        subject,
        contactNote: bookingNote.trim(),
        couponId: bookingCouponId,
      }),
      '预约已提交，商家确认后可在经营台查看状态',
    );
    setBookingSubject('');
    setBookingNote('');
  }, [agent, bookingSubject, bookingNote, bookingCouponId, runAction]);

  if (error && !agent) {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" role="dialog" aria-modal="true" aria-label="商家详情">
          <ErrorBanner message={error} onRetry={() => void load()} />
          <PixelButton compact onClick={onClose}>关闭</PixelButton>
        </div>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="modal-backdrop">
        <div className="modal-card"><p className="match-loading" role="status">正在读取商家档案…</p></div>
      </div>
    );
  }

  const activeCoupons = agent.coupons.filter((coupon) => coupon.status === 'active');
  // 离线商家禁用场景对话与预约，提示与 BusinessPanel 卡片置灰语义一致
  const agentOffline = agent.presenceMode === 'offline';

  return (
    <div className="modal-backdrop" data-test-id={`ba-detail-${agent.id}`}>
      <div className="modal-card ba-detail-card" role="dialog" aria-modal="true" aria-label={`商家详情：${agent.name}`}>
        <header className="modal-header">
          <div className="chat-header-identity">
            <AssetPreview color={agent.logoColor} pattern={agent.logoPattern} label={agent.name} size={48} />
            <div>
              <h2>{agent.name}</h2>
              <p className="panel-hint">{agent.brand || '独立店铺'} · {baCategoryLabel(agent.category)}</p>
            </div>
          </div>
          <PixelButton compact onClick={onClose} aria-label="关闭商家详情">
            <CircleX size={16} aria-hidden="true" />
          </PixelButton>
        </header>

        {actionError && <ErrorBanner message={actionError} onRetry={() => setActionError('')} />}
        {notice && <div className="success-banner" role="status">{notice}</div>}

        <div className="ba-detail-actions">
          {agent.status === 'paused' && <TagChip name="暂停营业" tone="stone" />}
          {agent.status !== 'paused' && (
            <TagChip name={baPresenceLabel(agent.presenceMode)} tone={baPresenceTone(agent.presenceMode)} />
          )}
          <PixelButton
            compact
            variant={agent.isFavorited ? 'gold' : 'stone'}
            disabled={busy}
            onClick={() => void runAction(() => agent.isFavorited ? unfavoriteAgent(agent.id) : favoriteAgent(agent.id))}
          >
            <Heart size={14} aria-hidden="true" /> {agent.isFavorited ? '已收藏' : '收藏商家'}
          </PixelButton>
          <PixelButton
            compact
            variant="primary"
            disabled={busy || agent.status === 'paused' || agentOffline}
            title={agentOffline ? '商家当前离线，暂时无法对话' : undefined}
            onClick={() => onChat(agent)}
          >
            <MessageSquareText size={14} aria-hidden="true" /> 进入场景对话
          </PixelButton>
        </div>
        {agentOffline && (
          <p className="limit-hint" role="status">商家当前离线：场景对话与预约暂时不可用，商家恢复在线后可继续操作。</p>
        )}

        <PixelPanel title="店内实况" icon={<Users size={15} aria-hidden="true" />}>
          <p className="panel-hint">城市里的 Personal Agent 会自动走进商业街区店铺：入座停留或与 Business Agent 对话，状态随时间轮换。点击市民头像可查看公开资料并发起聊天。</p>
          {!presence || presence.visitors.length === 0 ? (
            <EmptyHint>当前没有市民在店内，PA 们正在城市里游走，稍后再来看看。</EmptyHint>
          ) : (
            <div className="ba-visitor-list">
              {presence.visitors.map((visitor) => (
                <button
                  key={visitor.citizenId}
                  type="button"
                  className="ba-visitor-chip"
                  onClick={() => onSelectCitizen(visitor.citizenId)}
                  aria-label={`查看 ${visitor.name} 的公开资料，当前${shopPresenceStateLabel(visitor.state)}`}
                  data-test-id={`ba-visitor-${visitor.citizenId}`}
                >
                  <span className="ba-visitor-avatar">
                    <PixelAvatar name={visitor.name} color={visitor.avatarColor} size={36} />
                    <span className={`ba-visitor-dot ba-visitor-dot-${visitor.state}`} aria-hidden="true" />
                  </span>
                  <span className="ba-visitor-meta">
                    <strong>{visitor.name}</strong>
                    <span>{visitor.occupation || '城市居民'}</span>
                    <em className={`ba-visitor-state ba-visitor-state-${visitor.state}`}>
                      {shopPresenceStateLabel(visitor.state)}
                    </em>
                  </span>
                </button>
              ))}
            </div>
          )}
        </PixelPanel>

        <PixelPanel title="店铺介绍" icon={<MapPin size={15} aria-hidden="true" />}>
          <p className="portrait-text">{agent.intro || '商家暂未填写介绍。'}</p>
          <div className="ba-meta-grid">
            <span><MapPin size={13} aria-hidden="true" /> {locationDisplay(agent.location) || '位置待补充'}</span>
            <span><Clock size={13} aria-hidden="true" /> {agent.businessHours || '营业时间待补充'}</span>
            <span><Tag size={13} aria-hidden="true" /> {priceRangeLabel(agent.priceMin, agent.priceMax, agent.currency)}</span>
            <span><Phone size={13} aria-hidden="true" /> {agent.contact || '联系方式待补充'}</span>
          </div>
          {agent.bookingMethods.length > 0 && (
            <div className="ba-chip-row">
              <span className="ba-field-label">预约方式</span>
              {agent.bookingMethods.map((method) => <TagChip key={method} name={method} tone="grass" />)}
            </div>
          )}
          {agent.targetCustomers.length > 0 && (
            <div className="ba-chip-row">
              <span className="ba-field-label">目标客群</span>
              {agent.targetCustomers.map((target) => <TagChip key={target} name={target} tone="gold" />)}
            </div>
          )}
          {agent.promotion && <p className="ba-promotion">促销：{agent.promotion}</p>}
        </PixelPanel>

        {agent.photoCards.length > 0 && (
          <PixelPanel title="店铺照片">
            <div className="ba-photo-grid">
              {agent.photoCards.map((photo, index) => (
                <figure className="ba-photo" key={`${photo.caption}-${index}`}>
                  <AssetPreview color={photo.color} pattern={photo.pattern} label={photo.caption} size={96} />
                  <figcaption>{photo.caption}</figcaption>
                </figure>
              ))}
            </div>
          </PixelPanel>
        )}

        <PixelPanel title="商品和服务目录">
          {agent.catalog.length === 0 ? (
            <EmptyHint>商家暂未上架商品或服务。</EmptyHint>
          ) : (
            <div className="ba-catalog-list">
              {agent.catalog.map((item) => (
                <div className="ba-catalog-row" key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <span className="ba-catalog-desc">{item.description || '暂无描述'}</span>
                  </div>
                  <span className="ba-catalog-price">
                    {item.priceMinor === 0 ? '免费/到店议价' : priceRangeLabel(item.priceMinor, item.priceMinor, item.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </PixelPanel>

        <PixelPanel title="优惠券和活动" icon={<Ticket size={15} aria-hidden="true" />}>
          {agent.coupons.length === 0 ? (
            <EmptyHint>暂时没有可领取的优惠券或活动。</EmptyHint>
          ) : (
            <div className="ba-coupon-list">
              {agent.coupons.map((coupon) => (
                <article className={`ba-coupon ${coupon.status !== 'active' ? 'ba-coupon-inactive' : ''}`} key={coupon.id}>
                  <div>
                    <div className="ba-coupon-head">
                      <TagChip name={couponKindLabel(coupon.kind)} tone={coupon.kind === 'event' ? 'gold' : 'grass'} />
                      <strong>{coupon.title}</strong>
                    </div>
                    <p className="ba-catalog-desc">{coupon.description}</p>
                    <p className="ba-coupon-meta">
                      {coupon.discountText}
                      {coupon.eventStartAt && ` · ${shortDate(coupon.eventStartAt)}${coupon.eventEndAt ? ` 至 ${shortDate(coupon.eventEndAt)}` : ''}`}
                      {coupon.capacity !== null && ` · 名额 ${coupon.claimedCount}/${coupon.capacity}`}
                    </p>
                  </div>
                  <PixelButton
                    compact
                    variant="gold"
                    disabled={busy || coupon.claimed || coupon.status !== 'active'}
                    onClick={() => void runAction(() => claimCoupon(coupon.id), '领取成功，可在预约时使用或到店出示')}
                  >
                    {coupon.claimed ? '已领取' : coupon.status === 'active' ? '领取' : '已结束'}
                  </PixelButton>
                </article>
              ))}
            </div>
          )}
        </PixelPanel>

        <PixelPanel title="预约和活动报名" icon={<CalendarCheck size={15} aria-hidden="true" />}>
          <p className="panel-hint">预约只登记名额与联系方式，不生成订单、不触发支付；任何消费均由你本人到店确认后完成。</p>
          <div className="form-grid">
            <label>
              预约事项 *
              <input
                className="pixel-input"
                value={bookingSubject}
                maxLength={100}
                placeholder="例如：周末辣味品鉴会两人席位"
                onChange={(event) => setBookingSubject(event.target.value)}
              />
            </label>
            <label>
              关联优惠券/活动（可选）
              <select value={bookingCouponId} onChange={(event) => setBookingCouponId(event.target.value)}>
                <option value="">不关联</option>
                {activeCoupons.map((coupon) => (
                  <option key={coupon.id} value={coupon.id}>{coupon.title}</option>
                ))}
              </select>
            </label>
            <label className="form-grid-wide">
              联系方式与备注
              <input
                className="pixel-input"
                value={bookingNote}
                maxLength={300}
                placeholder="到店昵称、手机号或其他联系信息"
                onChange={(event) => setBookingNote(event.target.value)}
              />
            </label>
          </div>
          <div className="checkout-buttons">
            <PixelButton
              compact
              variant="primary"
              disabled={busy || !bookingSubject.trim() || agentOffline}
              title={agentOffline ? '商家当前离线，暂时无法预约' : undefined}
              onClick={() => void submitBooking()}
            >
              提交预约
            </PixelButton>
          </div>
        </PixelPanel>

        <PixelPanel title="Business Agent 行为配置">
          <div className="ba-chip-row">
            {BA_BEHAVIOR_KEYS.filter((key) => agent.behavior[key]).map((key) => (
              <TagChip key={key} name={behaviorLabel(key)} tone="stone" />
            ))}
          </div>
        </PixelPanel>
      </div>
    </div>
  );
}
