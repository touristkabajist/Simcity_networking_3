// ABOUTME: 市民聊天面板：与指定 PA 的历史对话线程、三种对话模式门禁发起、托管推进与真人发言。

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CircleX,
  Lock,
  MessagesSquare,
  Play,
  Send,
  Square,
  UserRound,
  UsersRound,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { apiGet, apiPost, ApiError } from '../api';
import type { ChannelMode, CitizenChatThreadDto, ConversationDto } from '../../contracts/simcity';
import { CHANNEL_META, channelLabel } from '../chat-format';
import { EmptyHint, ErrorBanner, PixelAvatar, PixelButton } from './pixel';

const MODE_ICONS: Record<ChannelMode, LucideIcon> = {
  a2a: Bot,
  r2a: UserRound,
  r2r: UsersRound,
};

interface CitizenChatPanelProps {
  citizenId: string;
  onClose: () => void;
  onGoProfile: () => void;
}

export function CitizenChatPanel({ citizenId, onClose, onGoProfile }: CitizenChatPanelProps) {
  const [thread, setThread] = useState<CitizenChatThreadDto | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [autoPlay, setAutoPlay] = useState(false);
  const autoPlayRef = useRef(false);

  const active = thread?.conversations.find((item) => item.id === activeId) ?? null;

  const refresh = useCallback(async () => {
    try {
      const next = await apiGet<CitizenChatThreadDto>(`/api/citizens/${citizenId}/chat`);
      setThread(next);
      setError(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '聊天线程加载失败');
    }
  }, [citizenId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  useEffect(() => () => {
    autoPlayRef.current = false;
  }, []);

  const startConversation = useCallback(async (mode: ChannelMode) => {
    const option = thread?.modes.find((item) => item.mode === mode);
    if (!option || !option.enabled || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await apiPost<ConversationDto>(`/api/citizens/${citizenId}/conversations`, { channelMode: mode });
      await refresh();
      setActiveId(created.id);
      setAutoPlay(mode === 'a2a');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '对话开启失败，请重试');
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [busy, citizenId, refresh, thread]);

  const advanceRound = useCallback(async () => {
    if (!activeId) return;
    setBusy(true);
    setError(null);
    try {
      await apiPost<ConversationDto>(`/api/conversations/${activeId}/round`, {});
      await refresh();
    } catch (cause) {
      setAutoPlay(false);
      setError(cause instanceof ApiError ? cause.message : '轮次推进失败，请重试');
    } finally {
      setBusy(false);
    }
  }, [activeId, refresh]);

  const sendMessage = useCallback(async () => {
    const content = draft.trim();
    if (!content || !activeId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiPost<ConversationDto>(`/api/conversations/${activeId}/messages`, { content });
      setDraft('');
      await refresh();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '消息发送失败，请重试');
    } finally {
      setBusy(false);
    }
  }, [activeId, busy, draft, refresh]);

  // 自动播放：每 2 秒推进一轮，结束或出错即停
  useEffect(() => {
    if (!autoPlay || !active || active.mode !== 'auto' || active.status === 'completed') return;
    const timer = setInterval(() => {
      if (!autoPlayRef.current || busy) return;
      void advanceRound();
    }, 2000);
    return () => clearInterval(timer);
  }, [autoPlay, active, busy, advanceRound]);

  const completed = active?.status === 'completed';

  return (
    <div className="modal-backdrop" data-test-id={`citizen-chat-${citizenId}`}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="市民聊天界面">
        <header className="modal-header">
          {thread && (
            <div className="chat-header-identity">
              <PixelAvatar name={thread.citizen.name} color={thread.citizen.avatarColor} size={42} />
              <div>
                <h2>{thread.citizen.name}</h2>
                <p className={`chat-online ${thread.citizen.ownerOnline ? 'is-online' : ''}`}>
                  {thread.citizen.ownerOnline ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
                  {thread.citizen.ownerOnline ? '对方本人在线' : '对方孪生体在线 · 本人离线'}
                </p>
              </div>
            </div>
          )}
          <PixelButton compact onClick={onClose} aria-label="关闭聊天界面">
            <CircleX size={16} aria-hidden="true" />
          </PixelButton>
        </header>

        {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

        {thread && !thread.selfOnline && (
          <div className="self-offline-banner" role="status">
            <span>你当前不是在线状态：真人对 Agent、真人对真人模式需要本人在线后手动发起。</span>
            <PixelButton compact variant="gold" onClick={onGoProfile}>去切换在线状态</PixelButton>
          </div>
        )}

        {thread && (
          <section className="mode-launcher" aria-label="选择对话模式">
            {thread.modes.map((option) => {
              const Icon = MODE_ICONS[option.mode];
              const meta = CHANNEL_META[option.mode];
              return (
                <button
                  key={option.mode}
                  type="button"
                  className={`mode-card mode-card-${option.mode} ${option.enabled ? '' : 'is-disabled'}`}
                  disabled={!option.enabled || busy}
                  onClick={() => void startConversation(option.mode)}
                  aria-disabled={!option.enabled}
                  data-test-id={`start-channel-${option.mode}`}
                >
                  <span className="mode-card-head">
                    <Icon size={18} aria-hidden="true" />
                    <strong>{meta.label}</strong>
                    {option.mode === 'a2a' && <em className="mode-default">默认</em>}
                    {!option.enabled && <Lock size={14} aria-hidden="true" />}
                  </span>
                  <span className="mode-card-desc">{option.enabled ? meta.description : option.reason}</span>
                </button>
              );
            })}
          </section>
        )}

        {thread && thread.conversations.length > 0 && (
          <div className="conversation-history">
            <span className="conversation-history-label">
              <MessagesSquare size={14} aria-hidden="true" /> 与 {thread.citizen.name} 的历史聊天（{thread.conversations.length} 场）
            </span>
            {thread.conversations.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`conversation-tab ${item.id === activeId ? 'is-active' : ''}`}
                onClick={() => { setActiveId(item.id); setAutoPlay(false); }}
              >
                {channelLabel(item.channelMode)} · {item.rounds}/{item.maxRounds} 轮
              </button>
            ))}
          </div>
        )}

        {!thread && !error && <div className="map-loading">正在加载聊天线程…</div>}

        {thread && !active && (
          <EmptyHint>还没有与 {thread.citizen.name} 的对话记录。选择上方一种模式发起新对话吧。</EmptyHint>
        )}

        {active && thread && (
          <div className="conversation-view" data-test-id="conversation-view">
            <div className="conversation-meta">
              <span>与 <strong>{active.citizenName}</strong> 的{channelLabel(active.channelMode)}对话</span>
              <span className={`engine-badge engine-badge-${active.engine}`}>
                {active.engine === 'llm' ? '智能模型驱动' : active.channelMode === 'r2r' ? '本地模拟真人' : '本地演示引擎'}
              </span>
              <span className="round-badge">{active.rounds}/{active.maxRounds} 轮{completed ? ' · 已结束' : ''}</span>
            </div>

            {active.channelMode === 'r2r' && (
              <div className="mock-notice" role="note">
                <Lock size={15} aria-hidden="true" />
                <span>种子市民为虚构居民，真人对真人回复由本地模拟引擎生成，不代表真实用户发言，也不会产生真实消息送达。</span>
              </div>
            )}

            <div className="message-list">
              {active.messages.length === 0 ? (
                <p className="message-empty">对话已接通，发出你的第一句话吧。</p>
              ) : (
                active.messages.map((message) => (
                  <div key={message.id} className={`message-row message-${message.senderKind}`}>
                    {message.senderKind === 'citizen' && (
                      <PixelAvatar name={message.speakerName} color={thread.citizen.avatarColor} size={30} />
                    )}
                    <div className="message-bubble">
                      <span className="message-speaker">{message.speakerName}</span>
                      <p>{message.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {active.mode === 'auto' ? (
              <div className="conversation-toolbar">
                <PixelButton variant="primary" disabled={busy || completed} onClick={() => void advanceRound()}>
                  <Play size={15} aria-hidden="true" /> 推进一轮
                </PixelButton>
                <PixelButton variant={autoPlay ? 'danger' : 'stone'} disabled={completed} onClick={() => setAutoPlay((value) => !value)}>
                  {autoPlay ? <Square size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                  {autoPlay ? '停止自动播放' : '自动播放'}
                </PixelButton>
                {completed && <span className="limit-hint">单场最多 30 轮，本场对话已圆满结束</span>}
              </div>
            ) : (
              <div className="conversation-toolbar">
                <input
                  className="pixel-input"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') void sendMessage(); }}
                  placeholder={completed ? '本场对话已结束' : active.channelMode === 'r2r' ? '以真人身份对 TA 本人说点什么…' : '以真人身份对 TA 的孪生体说点什么…'}
                  disabled={completed || busy}
                  maxLength={500}
                  aria-label="聊天消息输入框"
                />
                <PixelButton variant="primary" disabled={busy || completed || !draft.trim()} onClick={() => void sendMessage()}>
                  <Send size={15} aria-hidden="true" /> 发送
                </PixelButton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
