// ABOUTME: Auto B2P Trade 引荐中心：授权门禁、一键自主匹配、PA↔Business Agent 沟通回放与 Step 4 全部用户确认动作。
// 硬约束：Agent 只生成推荐与预约记录，任何下单/支付/消费承诺必须由真人用户显式操作。

import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Bookmark,
  CalendarCheck,
  CircleX,
  Eye,
  Heart,
  Lock,
  MessagesSquare,
  Play,
  ShieldCheck,
  Ticket,
  UserPlus,
} from 'lucide-react';
import type { BaConversationDto, B2pOpportunityDto } from '../../contracts/business';
import type { CitizenSummaryDto } from '../../contracts/simcity';
import { apiGet, ApiError } from '../api';
import { updateCommerceSettings } from '../commerce-api';
import {
  fetchB2pStatus,
  fetchB2pConversation,
  fetchOpportunities,
  runB2p,
  runOpportunityAction,
} from '../business-api';
import { opportunityStatusLabel } from '../business-format';
import { AssetPreview } from './AssetPreview';
import { EmptyHint, ErrorBanner, PixelButton, PixelPanel, PixelSwitch, TagChip } from './pixel';

interface B2pCenterProps {
  onViewAgent: (baId: string) => void;
  reloadTick: number;
}

function errorText(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}

export function B2pCenter({ onViewAgent, reloadTick }: B2pCenterProps) {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [opportunities, setOpportunities] = useState<B2pOpportunityDto[] | null>(null);
  const [citizens, setCitizens] = useState<CitizenSummaryDto[]>([]);
  const [running, setRunning] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [transcript, setTranscript] = useState<BaConversationDto | null>(null);
  const [bookingDraft, setBookingDraft] = useState<Record<string, string>>({});
  const [inviteDraft, setInviteDraft] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const [status, list] = await Promise.all([fetchB2pStatus(), fetchOpportunities()]);
      setAuthorized(status.authorized);
      setOpportunities(list.opportunities);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  useEffect(() => {
    apiGet<{ citizens: CitizenSummaryDto[] }>('/api/citizens')
      .then((result) => setCitizens(result.citizens))
      .catch(() => setCitizens([]));
  }, []);

  const toggleAuthorization = useCallback(async (checked: boolean) => {
    setError('');
    try {
      await updateCommerceSettings({ personalizedRecommendations: checked });
      setAuthorized(checked);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, []);

  const run = useCallback(async () => {
    if (running) return;
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const result = await runB2p();
      await load();
      setNotice(`已完成 ${result.opportunity.baName} 的自主匹配与 Agent 沟通，等待你确认。`);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setRunning(false);
    }
  }, [running, load]);

  const act = useCallback(async (opportunity: B2pOpportunityDto, action: string, extra: Record<string, string> = {}) => {
    setBusyId(opportunity.id);
    setError('');
    try {
      const result = await runOpportunityAction(opportunity.id, action, extra);
      if (result.notice) setNotice(result.notice);
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusyId('');
    }
  }, [load]);

  const openTranscript = useCallback(async (conversationId: string) => {
    setError('');
    try {
      const result = await fetchB2pConversation(conversationId);
      setTranscript(result.conversation);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, []);

  return (
    <div className="commerce-shell" data-test-id="simcity-b2p-ready">
      <PixelPanel title="Auto B2P Trade · Personal Agent meets Business Agent" icon={<ShieldCheck size={16} aria-hidden="true" />}>
        <p className="portrait-text">
          你的 Personal Agent 基于授权的兴趣标签与画像识别需求，自主匹配合适的 Business Agent 并进行有限轮次沟通，
          再把活动推荐交给你本人确认。Agent 不会自动下单、支付或承诺消费。
        </p>
        <div className="wallet-settings">
          <PixelSwitch
            checked={authorized === true}
            onChange={(checked) => void toggleAuthorization(checked)}
            disabled={authorized === null}
            label="授权 Personal Agent 与 Business Agent 自主沟通（个性化商业推荐）"
          />
          <p className="panel-hint">
            <Lock size={13} aria-hidden="true" />
            关闭后无法发起新的自主匹配；商业画像与社交匹配画像权限隔离，屏蔽的商家不会再进入推荐。
          </p>
        </div>
        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {notice && <div className="success-banner" role="status">{notice}</div>}
        <div className="checkout-buttons">
          <PixelButton variant="primary" disabled={!authorized || running} onClick={() => void run()}>
            <Play size={15} aria-hidden="true" /> {running ? 'Agent 自主沟通中…' : '开始 Auto B2P 匹配'}
          </PixelButton>
        </div>
        <p className="panel-hint">当前离线的内置商家会自动跳过，不进入本轮自主匹配；商家在线状态随时间轮换，稍后可再次匹配。</p>
      </PixelPanel>

      <PixelPanel title="待你确认的推荐" icon={<Bookmark size={16} aria-hidden="true" />}>
        {!opportunities && <p className="match-loading" role="status">正在整理商机推荐…</p>}
        {opportunities && opportunities.length === 0 && (
          <EmptyHint>还没有推荐记录。开启授权后点击上方按钮，让两个 Agent 先替你聊一轮。</EmptyHint>
        )}
        {opportunities && opportunities.map((item) => {
          const locked = item.status === 'ignored' || item.status === 'blocked';
          return (
            <article className={`b2p-card b2p-card-${item.status}`} key={item.id}>
              <div className="b2p-card-head">
                <AssetPreview color={item.logoColor} pattern={item.logoPattern} label={item.baName} size={44} />
                <div className="b2p-card-title">
                  <strong>{item.title}</strong>
                  <span className="panel-hint">{item.baName} · {item.brand || '独立店铺'}</span>
                </div>
                <TagChip name={opportunityStatusLabel(item.status)} tone={locked ? 'stone' : 'gold'} />
              </div>
              <p className="b2p-summary">{item.summary}</p>
              <div className="ba-chip-row">
                <TagChip name={`匹配分 ${item.matchScore}`} tone="grass" />
                {item.reasons.map((reason) => <TagChip key={reason} name={reason} tone="stone" />)}
                {item.couponTitle && <TagChip name={`关联：${item.couponTitle}`} tone="gold" />}
                {item.inviteCitizenId && <TagChip name={`已邀请市民 ${item.inviteCitizenId} 共同参加`} tone="grass" />}
              </div>

              {!locked && (
                <div className="b2p-actions">
                  <PixelButton compact onClick={() => void act(item, 'view').then(() => onViewAgent(item.baId))} disabled={busyId === item.id}>
                    <Eye size={14} aria-hidden="true" /> 查看详情
                  </PixelButton>
                  <PixelButton compact variant="gold" disabled={busyId === item.id} onClick={() => void act(item, 'favorite')}>
                    <Heart size={14} aria-hidden="true" /> 收藏商家
                  </PixelButton>
                  {item.couponId && (
                    <PixelButton compact variant="gold" disabled={busyId === item.id || item.status === 'coupon_claimed' || item.status === 'booked'} onClick={() => void act(item, 'claim_coupon')}>
                      <Ticket size={14} aria-hidden="true" /> 领取优惠券
                    </PixelButton>
                  )}
                  <PixelButton compact variant="primary" disabled={busyId === item.id} onClick={() => void act(item, 'ignore')}>
                    <Ban size={14} aria-hidden="true" /> 忽略
                  </PixelButton>
                  <PixelButton compact variant="danger" disabled={busyId === item.id} onClick={() => void act(item, 'block')}>
                    <Ban size={14} aria-hidden="true" /> 屏蔽商家
                  </PixelButton>
                </div>
              )}

              {!locked && (
                <div className="b2p-extra">
                  <div className="b2p-booking">
                    <input
                      className="pixel-input"
                      aria-label="预约事项"
                      placeholder="预约事项，例如：咖啡与文学主题沙龙两人席位"
                      value={bookingDraft[item.id] ?? ''}
                      maxLength={100}
                      onChange={(event) => setBookingDraft((draft) => ({ ...draft, [item.id]: event.target.value }))}
                    />
                    <PixelButton
                      compact
                      variant="primary"
                      disabled={busyId === item.id || !(bookingDraft[item.id] ?? '').trim()}
                      onClick={() => void act(item, 'book', { subject: (bookingDraft[item.id] ?? '').trim() }).then(() => setBookingDraft((draft) => ({ ...draft, [item.id]: '' })))}
                    >
                      <CalendarCheck size={14} aria-hidden="true" /> 预约活动
                    </PixelButton>
                  </div>
                  <div className="b2p-invite">
                    <select
                      aria-label="选择邀请的匹配对象"
                      value={inviteDraft[item.id] ?? ''}
                      onChange={(event) => setInviteDraft((draft) => ({ ...draft, [item.id]: event.target.value }))}
                    >
                      <option value="">邀请匹配对象共同参加…</option>
                      {citizens.map((citizen) => (
                        <option key={citizen.id} value={citizen.id}>{citizen.name} · {citizen.occupation}</option>
                      ))}
                    </select>
                    <PixelButton
                      compact
                      disabled={busyId === item.id || !(inviteDraft[item.id] ?? '')}
                      onClick={() => void act(item, 'invite', { citizenId: inviteDraft[item.id] ?? '' })}
                    >
                      <UserPlus size={14} aria-hidden="true" /> 发送邀请
                    </PixelButton>
                  </div>
                </div>
              )}

              <div className="b2p-transcript-link">
                <PixelButton compact onClick={() => void openTranscript(item.conversationId)}>
                  <MessagesSquare size={14} aria-hidden="true" /> 查看 PA ↔ Business Agent 沟通记录
                </PixelButton>
              </div>
            </article>
          );
        })}
      </PixelPanel>

      {transcript && (
        <div className="modal-backdrop" data-test-id="b2p-transcript">
          <div className="modal-card" role="dialog" aria-modal="true" aria-label="Auto B2P 沟通记录">
            <header className="modal-header">
              <div>
                <h2>PA ↔ Business Agent 自主沟通记录</h2>
                <p className="panel-hint">
                  {transcript.baName} · {transcript.rounds} 条消息 · 引擎：{transcript.engine === 'llm' ? '智能模型' : '本地演示引擎'}
                </p>
              </div>
              <PixelButton compact aria-label="关闭沟通记录" onClick={() => setTranscript(null)}>
                <CircleX size={16} aria-hidden="true" />
              </PixelButton>
            </header>
            <div className="mock-notice" role="note">
              <Lock size={15} aria-hidden="true" />
              <span>沟通内容仅用于生成推荐，Agent 无权下单或支付；任何交易须你本人确认后按商家方式完成。</span>
            </div>
            <div className="message-list">
              {transcript.messages.map((message) => (
                <div key={message.id} className={`message-row message-ba-${message.senderKind}`}>
                  <div className="message-bubble">
                    <span className="message-speaker">{message.speakerName}</span>
                    <p>{message.content}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
