// ABOUTME: Business Agent 场景对话弹窗：Business Agent 建场即主动开场，支持托管自动推进与真人发言，服务端强制 30 轮上限。

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, CircleX, MessagesSquare, Play, Send, Square, UserRound } from 'lucide-react';
import type { BaConversationDto, BusinessAgentDto } from '../../contracts/business';
import { ApiError } from '../api';
import { advanceBaRound, fetchBaConversations, sendBaMessage, startSceneConversation } from '../business-api';
import { baPresenceLabel } from '../business-format';
import { AssetPreview } from './AssetPreview';
import { EmptyHint, ErrorBanner, PixelButton } from './pixel';

interface BaSceneChatModalProps {
  agent: BusinessAgentDto;
  onClose: () => void;
}

type SceneMode = 'auto' | 'human';

const MODE_CARDS: Array<{ mode: SceneMode; label: string; description: string }> = [
  { mode: 'auto', label: 'Agent 自动托管', description: '你的孪生体与 Business Agent 自动对话，Business Agent 主动开场。' },
  { mode: 'human', label: '真人对 Business Agent', description: '你本人直接发言，Business Agent 实时回应。' },
];

// 在场模式门禁（与服务端 BA_OFFLINE / BA_PRESENCE_MODE_MISMATCH 同源）：离线全部禁用，
// 真人在线只开放真人通道，自动托管只开放托管通道；返回空串表示当前可发起
function modeGateReason(presence: BusinessAgentDto['presenceMode'], mode: SceneMode): string {
  if (presence === 'offline') return '商家当前离线，暂时无法发起新对话';
  if (presence === 'human' && mode === 'auto') return '店主当前真人在线，请使用真人对话';
  if (presence === 'auto' && mode === 'human') return '商家当前由 Business Agent 自动托管，请使用托管对话';
  return '';
}

function errorText(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '网络异常，请稍后重试';
}

export function BaSceneChatModal({ agent, onClose }: BaSceneChatModalProps) {
  const [conversations, setConversations] = useState<BaConversationDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [autoPlay, setAutoPlay] = useState(false);
  const autoPlayRef = useRef(false);

  const active = conversations.find((item) => item.id === activeId) ?? null;

  const refresh = useCallback(async () => {
    try {
      const result = await fetchBaConversations();
      const list = result.conversations
        .filter((item) => item.kind === 'scene' && item.baId === agent.id)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setConversations(list);
      setError('');
    } catch (cause) {
      setError(errorText(cause));
    }
  }, [agent.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  useEffect(() => () => {
    autoPlayRef.current = false;
  }, []);

  const start = useCallback(async (mode: SceneMode) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const created = await startSceneConversation(agent.id, mode);
      await refresh();
      // 服务端返回 { conversation } 信封，取内层 DTO 的 id 激活当前对话视图
      setActiveId(created.conversation.id);
      setAutoPlay(mode === 'auto');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }, [agent.id, busy, refresh]);

  // 真人对 Business Agent：优先直接打开当前未结束的真人对话，不重复建场；没有进行中的对话时才新建一场
  const startHuman = useCallback(async () => {
    if (busy) return;
    const current = conversations.find((item) => item.mode === 'human' && item.status === 'active');
    if (current) {
      setActiveId(current.id);
      setAutoPlay(false);
      return;
    }
    await start('human');
  }, [busy, conversations, start]);

  const advance = useCallback(async () => {
    if (!activeId) return;
    setBusy(true);
    setError('');
    try {
      await advanceBaRound(activeId);
      await refresh();
    } catch (cause) {
      setAutoPlay(false);
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }, [activeId, refresh]);

  const send = useCallback(async () => {
    const content = draft.trim();
    if (!content || !activeId || busy) return;
    setBusy(true);
    setError('');
    try {
      await sendBaMessage(activeId, content);
      setDraft('');
      await refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }, [activeId, busy, draft, refresh]);

  // 自动播放：每 2 秒推进一轮，结束或出错即停
  useEffect(() => {
    if (!autoPlay || !active || active.status === 'completed') return;
    const timer = setInterval(() => {
      if (!autoPlayRef.current || busy) return;
      void advance();
    }, 2000);
    return () => clearInterval(timer);
  }, [autoPlay, active, busy, advance]);

  const completed = active?.status === 'completed';

  return (
    <div className="modal-backdrop" data-test-id={`ba-chat-${agent.id}`}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label={`与 ${agent.name} 的 Business Agent 对话`}>
        <header className="modal-header">
          <div className="chat-header-identity">
            <AssetPreview color={agent.logoColor} pattern={agent.logoPattern} label={agent.name} size={42} />
            <div>
              <h2>{agent.name} · Business Agent</h2>
              <p className="panel-hint">进入场景后 Business Agent 主动开场，单场最多 30 轮，话题围绕店铺经营场景展开</p>
            </div>
          </div>
          <PixelButton compact onClick={onClose} aria-label="关闭对话界面">
            <CircleX size={16} aria-hidden="true" />
          </PixelButton>
        </header>

        {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}

        <p className="ba-presence-hint" role="status">
          当前在场模式：<strong>{baPresenceLabel(agent.presenceMode)}</strong>
          {agent.presenceMode === 'offline' && ' · 新对话暂时不可用，历史对话仍可查看'}
          {agent.presenceMode === 'human' && ' · 店主真人在线，本时段仅开放真人对话'}
          {agent.presenceMode === 'auto' && ' · 本时段由 Business Agent 自动托管'}
        </p>

        <section className="mode-launcher" aria-label="选择对话模式">
          {MODE_CARDS.map((option) => {
            const gateReason = modeGateReason(agent.presenceMode, option.mode);
            const disabled = busy || gateReason.length > 0;
            return (
              <button
                key={option.mode}
                type="button"
                className={`mode-card ${option.mode === 'auto' ? 'mode-card-a2a' : 'mode-card-r2a'} ${disabled ? 'is-disabled' : ''}`}
                disabled={disabled}
                title={gateReason || undefined}
                onClick={() => void (option.mode === 'human' ? startHuman() : start(option.mode))}
                data-test-id={`ba-start-${option.mode}`}
              >
                <span className="mode-card-head">
                  {option.mode === 'auto' ? <Bot size={18} aria-hidden="true" /> : <UserRound size={18} aria-hidden="true" />}
                  <strong>{option.label}</strong>
                </span>
                <span className="mode-card-desc">
                  {gateReason || option.description}
                </span>
              </button>
            );
          })}
        </section>

        {conversations.length > 0 && (
          <div className="conversation-history">
            <span className="conversation-history-label">
              <MessagesSquare size={14} aria-hidden="true" /> 与 {agent.name} 的历史对话（{conversations.length} 场）
            </span>
            {conversations.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`conversation-tab ${item.id === activeId ? 'is-active' : ''}`}
                onClick={() => { setActiveId(item.id); setAutoPlay(false); }}
              >
                {item.mode === 'auto' ? '托管对话' : '真人发言'} · {item.rounds}/{item.maxRounds} 轮
              </button>
            ))}
          </div>
        )}

        {!active && (
          <EmptyHint>还没有与 {agent.name} 的场景对话。选择上方模式进入场景，Business Agent 会立刻向你打招呼。</EmptyHint>
        )}

        {active && (
          <div className="conversation-view" data-test-id="ba-conversation-view">
            <div className="conversation-meta">
              <span>与 <strong>{active.baName}</strong> 的场景对话</span>
              <span className={`engine-badge engine-badge-${active.engine}`}>
                {active.engine === 'llm' ? '智能模型驱动' : '本地演示引擎'}
              </span>
              <span className="round-badge">{active.rounds}/{active.maxRounds} 轮{completed ? ' · 已结束' : ''}</span>
            </div>

            <div className="message-list">
              {active.messages.map((message) => (
                <div key={message.id} className={`message-row message-ba-${message.senderKind}`}>
                  <div className="message-bubble">
                    <span className="message-speaker">{message.speakerName}</span>
                    <p>{message.content}</p>
                  </div>
                </div>
              ))}
            </div>

            {active.rounds < active.maxRounds && (
              <div className="conversation-toolbar">
                {active.mode === 'auto' ? (
                  <>
                    <PixelButton variant="primary" disabled={busy} onClick={() => void advance()}>
                      <Play size={15} aria-hidden="true" /> 推进一轮
                    </PixelButton>
                    <PixelButton variant={autoPlay ? 'danger' : 'stone'} onClick={() => setAutoPlay((value) => !value)}>
                      {autoPlay ? <Square size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                      {autoPlay ? '停止自动播放' : '自动播放'}
                    </PixelButton>
                  </>
                ) : (
                  <>
                    <input
                      className="pixel-input"
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => { if (event.key === 'Enter') void send(); }}
                      placeholder="以真人身份对 Business Agent 说点什么…"
                      disabled={busy}
                      maxLength={500}
                      aria-label="聊天消息输入框"
                    />
                    <PixelButton variant="primary" disabled={busy || !draft.trim()} onClick={() => void send()}>
                      <Send size={15} aria-hidden="true" /> 发送
                    </PixelButton>
                  </>
                )}
              </div>
            )}
            {completed && <p className="limit-hint">单场最多 30 轮，本场对话已圆满结束，可重新发起一场。</p>}
          </div>
        )}
      </div>
    </div>
  );
}
