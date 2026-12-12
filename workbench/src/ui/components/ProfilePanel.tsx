// ABOUTME: 我的画像：资料无限次编辑、隐私开关、在线状态、托管模式、模型偏好与自动标签墙。

import { useState, type FormEvent } from 'react';
import { Bot, Cpu, Save, ShieldCheck, UserRound } from 'lucide-react';
import { apiPut, ApiError } from '../api';
import {
  ACTION_MODES,
  DEFAULT_MODEL_ID,
  PROFILE_STATUSES,
  type ActionMode,
  type ModelsDto,
  type ProfileDto,
  type ProfileStatus,
  type ProfileTagDto,
  type TagDto,
} from '../../contracts/simcity';
import { ErrorBanner, PixelButton, PixelPanel, PixelSwitch, Segmented, TagChip } from './pixel';

interface ProfilePanelProps {
  profile: ProfileDto;
  tags: TagDto[];
  models: ModelsDto;
  onUpdated: (profile: ProfileDto) => void;
}

const STATUS_LABELS: Record<ProfileStatus, string> = {
  online: '在线',
  auto: '自动托管',
  offline: '离线',
};

const MODE_LABELS: Record<ActionMode, string> = {
  agent: 'Agent 托管社交',
  human: '真人接管社交',
};

const PRIVACY_LABELS: Array<{ key: 'basic' | 'hobbies' | 'ideal' | 'values'; label: string }> = [
  { key: 'basic', label: '基础信息（姓名 / 职业 / 生日等）' },
  { key: 'hobbies', label: '爱好与自动标签' },
  { key: 'ideal', label: '理想中的另一半' },
  { key: 'values', label: '价值观 / 世界观 / 人生观' },
];

export function ProfilePanel({ profile, tags, models, onUpdated }: ProfilePanelProps) {
  const [form, setForm] = useState({
    name: profile.name,
    occupation: profile.occupation,
    hobbies: profile.hobbies,
    diet: profile.diet,
    birthDate: profile.birthDate,
    birthTime: profile.birthTime,
    birthPlace: profile.birthPlace,
    bioSex: profile.bioSex,
    psychoSex: profile.psychoSex,
    orientation: profile.orientation,
    valuesText: profile.valuesText,
    worldview: profile.worldview,
    lifeView: profile.lifeView,
    idealPartner: profile.idealPartner,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [modelId, setModelId] = useState(profile.modelId || '');

  const patch = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  async function runUpdate(path: string, body: unknown, successText: string) {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await apiPut<ProfileDto>(path, body);
      onUpdated(updated);
      setMessage({ kind: 'ok', text: successText });
    } catch (cause) {
      setMessage({ kind: 'error', text: cause instanceof ApiError ? cause.message : '保存失败，请重试' });
    } finally {
      setSaving(false);
    }
  }

  function saveProfile(event: FormEvent) {
    event.preventDefault();
    void runUpdate('/api/profile', form, '画像已更新，自动标签已重新计算');
  }

  const groupedTags = new Map<string, ProfileTagDto[]>();
  for (const tag of profile.tags) {
    const list = groupedTags.get(tag.groupName) ?? [];
    list.push(tag);
    groupedTags.set(tag.groupName, list);
  }

  const modelOptions = models.available && models.models.length > 0
    ? models.models
    : [{ id: DEFAULT_MODEL_ID, source: 'platform' }];

  return (
    <div className="profile-stack" data-test-id="simcity-profile">
      {message && (message.kind === 'error'
        ? <ErrorBanner message={message.text} />
        : <div className="success-banner" role="status">{message.text}</div>)}

      <PixelPanel title="数字孪生画像" icon={<Bot size={18} aria-hidden="true" />}>
        <p className="portrait-text">{profile.portrait || '画像生成中，完善资料后将自动更新。'}</p>
        <p className="panel-hint">入驻时间 {new Date(profile.createdAt).toLocaleString('zh-CN')} · 协议 {profile.consentedAt ? '已签署' : '未签署'}</p>
      </PixelPanel>

      <PixelPanel title="在线状态与行动设置" icon={<UserRound size={18} aria-hidden="true" />}>
        <div className="setting-row">
          <span>在线状态</span>
          <Segmented<ProfileStatus>
            value={profile.status}
            options={PROFILE_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
            onChange={(status) => void runUpdate('/api/profile/status', { status }, '在线状态已更新')}
            disabled={saving}
          />
        </div>
        <div className="setting-row">
          <span>社交模式</span>
          <Segmented<ActionMode>
            value={profile.actionMode}
            options={ACTION_MODES.map((value) => ({ value, label: MODE_LABELS[value] }))}
            onChange={(actionMode) => void runUpdate('/api/profile/action-mode', { actionMode }, '社交模式已切换')}
            disabled={saving}
          />
        </div>
      </PixelPanel>

      <PixelPanel title="隐私与权限管理" icon={<ShieldCheck size={18} aria-hidden="true" />}>
        <p className="panel-hint">开关打开表示该模块对其他数字孪生公开；关闭则完全隐藏。自动标签默认仅自己可见。</p>
        {PRIVACY_LABELS.map((item) => (
          <PixelSwitch
            key={item.key}
            label={item.label}
            checked={profile.privacy[item.key]}
            disabled={saving}
            onChange={(flag) => void runUpdate('/api/profile/privacy', { privacy: { [item.key]: flag } }, '隐私设置已保存')}
          />
        ))}
      </PixelPanel>

      <PixelPanel title="对话模型偏好" icon={<Cpu size={18} aria-hidden="true" />}>
        <p className="panel-hint">默认 {DEFAULT_MODEL_ID}，可切换为宿主目录中的其他文本模型；调用失败时自动降级本地演示引擎。</p>
        <div className="model-row">
          <select value={modelId} onChange={(event) => setModelId(event.target.value)} disabled={saving}>
            <option value="">默认（{DEFAULT_MODEL_ID}）</option>
            {modelOptions.map((model) => (
              <option key={model.id} value={model.id}>{model.id} · {model.source}</option>
            ))}
          </select>
          <PixelButton variant="primary" compact disabled={saving} onClick={() => void runUpdate('/api/profile/model', { modelId: modelId || DEFAULT_MODEL_ID }, '模型偏好已保存')}>
            <Save size={14} aria-hidden="true" /> 保存
          </PixelButton>
        </div>
        {!models.available && <p className="panel-hint warning">宿主模型目录暂时不可用，对话将使用本地演示引擎。</p>}
      </PixelPanel>

      <PixelPanel title="我的标签（自动生成 · 默认仅自己可见）">
        {profile.tags.length === 0 ? (
          <p className="panel-hint">还没有标签，完善爱好与自我介绍后会自动生成。</p>
        ) : (
          <div className="tag-groups">
            {[...groupedTags.entries()].map(([groupName, groupTags]) => (
              <div key={groupName} className="tag-group">
                <h3>{groupName}</h3>
                <div className="tag-row">
                  {groupTags.map((tag) => (
                    <TagChip
                      key={tag.id}
                      name={tag.name}
                      badge={tag.origin === 'manual' ? '手工' : tag.origin === 'chat' ? '自动·聊天' : '自动·资料'}
                      tone={tag.category === 'education' ? 'gold' : 'grass'}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </PixelPanel>

      <PixelPanel title="资料编辑（可无限次修改）">
        <form className="form-grid" onSubmit={saveProfile}>
          <label>姓名 / 昵称
            <input value={form.name} onChange={patch('name')} maxLength={40} />
          </label>
          <label>职业
            <input value={form.occupation} onChange={patch('occupation')} maxLength={60} />
          </label>
          <label>爱好
            <input value={form.hobbies} onChange={patch('hobbies')} maxLength={120} />
          </label>
          <label>饮食习惯
            <input value={form.diet} onChange={patch('diet')} maxLength={60} />
          </label>
          <label>出生年月日
            <input type="date" value={form.birthDate} onChange={patch('birthDate')} />
          </label>
          <label>出生时刻（命理推演用）
            <input type="time" value={form.birthTime} onChange={patch('birthTime')} />
          </label>
          <label>出生地点（真太阳时校正用）
            <input
              value={form.birthPlace}
              onChange={patch('birthPlace')}
              maxLength={40}
              list="simcity-birth-places"
              placeholder="如：杭州、成都"
            />
            <datalist id="simcity-birth-places">
              {['北京', '上海', '广州', '深圳', '杭州', '成都', '西安', '武汉', '南京', '重庆', '天津', '苏州', '昆明', '长沙', '郑州', '青岛', '厦门', '沈阳', '哈尔滨', '香港'].map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </label>
          <label>生理性别
            <select value={form.bioSex} onChange={patch('bioSex')}>
              <option value="">未填写</option>
              <option value="女">女</option>
              <option value="男">男</option>
              <option value="其他">其他</option>
            </select>
          </label>
          <label>心理性别
            <select value={form.psychoSex} onChange={patch('psychoSex')}>
              <option value="">未填写</option>
              <option value="女性">女性</option>
              <option value="男性">男性</option>
              <option value="非二元">非二元</option>
            </select>
          </label>
          <label>性取向
            <select value={form.orientation} onChange={patch('orientation')}>
              <option value="">未填写</option>
              <option value="异性恋">异性恋</option>
              <option value="同性恋">同性恋</option>
              <option value="双性恋">双性恋</option>
              <option value="其他">其他</option>
            </select>
          </label>
          <label>价值观
            <input value={form.valuesText} onChange={patch('valuesText')} maxLength={120} />
          </label>
          <label>世界观
            <input value={form.worldview} onChange={patch('worldview')} maxLength={120} />
          </label>
          <label>人生观
            <input value={form.lifeView} onChange={patch('lifeView')} maxLength={120} />
          </label>
          <label className="form-grid-wide">理想中的另一半
            <textarea rows={3} value={form.idealPartner} onChange={patch('idealPartner')} maxLength={800} />
          </label>
          <div className="form-actions">
            <PixelButton variant="primary" type="submit" disabled={saving}>
              <Save size={15} aria-hidden="true" /> {saving ? '保存中…' : '保存修改'}
            </PixelButton>
          </div>
        </form>
      </PixelPanel>
    </div>
  );
}
