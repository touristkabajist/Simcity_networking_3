// ABOUTME: 市民公开资料弹窗：展示 PA 公开信息与本人在线状态，头像旁提供跳转聊天界面的按钮。

import { useCallback, useEffect, useState } from 'react';
import { CircleX, MessagesSquare, Wifi, WifiOff } from 'lucide-react';
import { apiGet, ApiError } from '../api';
import type { CitizenPublicDto } from '../../contracts/simcity';
import { EmptyHint, ErrorBanner, PixelAvatar, PixelButton, TagChip } from './pixel';

interface CitizenModalProps {
  citizenId: string;
  onClose: () => void;
  onChat: (citizenId: string) => void;
}

export function CitizenModal({ citizenId, onClose, onChat }: CitizenModalProps) {
  const [citizen, setCitizen] = useState<CitizenPublicDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCitizen(await apiGet<CitizenPublicDto>(`/api/citizens/${citizenId}`));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '公开资料加载失败');
    } finally {
      setLoading(false);
    }
  }, [citizenId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="modal-backdrop" data-test-id={`citizen-modal-${citizenId}`}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="市民公开资料">
        <header className="modal-header">
          <h2>市民公开资料</h2>
          <PixelButton compact onClick={onClose} aria-label="关闭公开资料">
            <CircleX size={16} aria-hidden="true" />
          </PixelButton>
        </header>

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}
        {loading && <div className="map-loading">正在读取公开资料…</div>}

        {citizen && (
          <>
            <section className="citizen-identity">
              <div className="citizen-avatar-wrap">
                <PixelAvatar name={citizen.name} color={citizen.avatarColor} size={58} />
                <span className={`citizen-online ${citizen.ownerOnline ? 'is-online' : ''}`}>
                  {citizen.ownerOnline ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
                  {citizen.ownerOnline ? '本人在线' : '孪生体托管中'}
                </span>
              </div>
              <div className="citizen-identity-meta">
                <h3>{citizen.name}</h3>
                <p>{citizen.occupation}</p>
                <span className="citizen-status">数字孪生体 · {citizen.status === 'auto' ? '自动托管' : citizen.status}</span>
              </div>
              <PixelButton
                variant="primary"
                className="citizen-chat-btn"
                onClick={() => onChat(citizen.id)}
                aria-label={`跳转与 ${citizen.name} 的聊天界面`}
              >
                <MessagesSquare size={16} aria-hidden="true" /> 发起聊天
              </PixelButton>
            </section>

            <dl className="citizen-grid">
              <div><dt>个人简介</dt><dd>{citizen.intro || '这位市民还没有填写简介。'}</dd></div>
              <div><dt>兴趣爱好</dt><dd>{citizen.hobbies || '暂未公开'}</dd></div>
              <div><dt>饮食习惯</dt><dd>{citizen.diet || '暂未公开'}</dd></div>
              <div><dt>性取向</dt><dd>{citizen.orientation || '暂未公开'}</dd></div>
              <div><dt>价值观</dt><dd>{citizen.valuesText || '暂未公开'}</dd></div>
              <div><dt>理想另一半</dt><dd>{citizen.idealPartner || '暂未公开'}</dd></div>
              <div><dt>出生时刻</dt><dd>{citizen.birthTime || '暂未公开'}</dd></div>
              <div><dt>出生地点</dt><dd>{citizen.birthPlace || '暂未公开'}</dd></div>
            </dl>

            <section className="citizen-tags">
              <h4>公开标签</h4>
              {citizen.tags.length === 0 ? (
                <EmptyHint>暂时没有公开标签。</EmptyHint>
              ) : (
                <div className="tag-row">
                  {citizen.tags.map((tag) => <TagChip key={tag.id} name={tag.name} badge={tag.groupName} />)}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
