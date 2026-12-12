// ABOUTME: 欢迎页三问向导：您是谁 → 理想另一半 → 数据协议签署，完成后生成画像进入城市。

import { useState, type FormEvent } from 'react';
import { Sparkles, HeartHandshake, ShieldCheck } from 'lucide-react';
import { apiPost, ApiError } from '../api';
import { text } from '../messages';
import { CONSENT_VERSION, type OnboardingWhoDto, type ProfileDto } from '../../contracts/simcity';
import { ErrorBanner, PixelButton } from './pixel';

interface OnboardingProps {
  onDone: (profile: ProfileDto) => void;
}

interface WhoForm {
  name: string;
  occupation: string;
  hobbies: string;
  diet: string;
  birthDate: string;
  birthTime: string;
  birthPlace: string;
  bioSex: string;
  psychoSex: string;
  orientation: string;
  values: string;
  worldview: string;
  lifeView: string;
  raw: string;
}

const EMPTY_FORM: WhoForm = {
  name: '', occupation: '', hobbies: '', diet: '', birthDate: '', birthTime: '', birthPlace: '', bioSex: '', psychoSex: '',
  orientation: '', values: '', worldview: '', lifeView: '', raw: '',
};

const STEP_META = [
  { icon: Sparkles, title: '第一问 · 您是谁？', subtitle: '欢迎来到 Simcity！先让你的数字孪生体认识一下主人吧～' },
  { icon: HeartHandshake, title: '第二问 · 您喜欢什么样的人？', subtitle: '描述越具体，孪生体替你社交时就越懂你的心动信号哦。' },
  { icon: ShieldCheck, title: '第三问 · 数据使用协议', subtitle: '最后一步！签署协议后，孪生体就可以进城啦。' },
];

export function Onboarding({ onDone }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [who, setWho] = useState<WhoForm>(EMPTY_FORM);
  const [ideal, setIdeal] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (key: keyof WhoForm) => (event: { target: { value: string } }) =>
    setWho((current) => ({ ...current, [key]: event.target.value }));

  const stepOneValid = who.name.trim().length > 0 || who.raw.trim().length > 0;
  const stepTwoValid = ideal.trim().length > 0;
  const meta = STEP_META[step];
  const StepIcon = meta.icon;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payloadWho: OnboardingWhoDto = { ...who };
      const profile = await apiPost<ProfileDto>('/api/onboarding', {
        who: payloadWho,
        ideal: ideal.trim(),
        consent: true,
      });
      onDone(profile);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : '入驻失败，请稍后重试');
      setSubmitting(false);
    }
  }

  return (
    <div className="onboarding-shell" data-test-id="simcity-onboarding">
      <form className="onboarding-card" onSubmit={submit}>
        <header className="onboarding-header">
          <div className="onboarding-logo" aria-hidden="true"><span /><span /><span /></div>
          <h1>Simcity · 让 Agent 先替你认识彼此</h1>
          <div className="step-blocks" aria-label={`第 ${step + 1} 问，共 3 问`}>
            {STEP_META.map((item, index) => (
              <span key={item.title} className={`step-block ${index < step ? 'is-done' : ''} ${index === step ? 'is-current' : ''}`} />
            ))}
          </div>
        </header>

        <div className="onboarding-question">
          <StepIcon size={22} aria-hidden="true" />
          <div>
            <h2>{meta.title}</h2>
            <p>{meta.subtitle}</p>
          </div>
        </div>

        {error && <ErrorBanner message={error} />}

        {step === 0 && (
          <div className="form-grid">
            <label>姓名 / 昵称
              <input value={who.name} onChange={patch('name')} placeholder="怎么称呼你呀？" maxLength={40} />
            </label>
            <label>职业
              <input value={who.occupation} onChange={patch('occupation')} placeholder="例如：产品经理 / 学生" maxLength={60} />
            </label>
            <label>爱好
              <input value={who.hobbies} onChange={patch('hobbies')} placeholder="例如：游泳、读小说、烘焙" maxLength={120} />
            </label>
            <label>饮食习惯
              <input value={who.diet} onChange={patch('diet')} placeholder="例如：无辣不欢 / 素食 / 清淡" maxLength={60} />
            </label>
            <label>出生年月日
              <input type="date" value={who.birthDate} onChange={patch('birthDate')} />
            </label>
            <label>出生时刻（选填，命理推演用）
              <input type="time" value={who.birthTime} onChange={patch('birthTime')} />
            </label>
            <label>出生地点（选填，真太阳时校正用）
              <input value={who.birthPlace} onChange={patch('birthPlace')} maxLength={40} placeholder="如：杭州、成都" />
            </label>
            <label>生理性别
              <select value={who.bioSex} onChange={patch('bioSex')}>
                <option value="">请选择</option>
                <option value="女">女</option>
                <option value="男">男</option>
                <option value="其他">其他</option>
              </select>
            </label>
            <label>心理性别
              <select value={who.psychoSex} onChange={patch('psychoSex')}>
                <option value="">请选择</option>
                <option value="女性">女性</option>
                <option value="男性">男性</option>
                <option value="非二元">非二元</option>
              </select>
            </label>
            <label>性取向
              <select value={who.orientation} onChange={patch('orientation')}>
                <option value="">请选择</option>
                <option value="异性恋">异性恋</option>
                <option value="同性恋">同性恋</option>
                <option value="双性恋">双性恋</option>
                <option value="其他">其他</option>
              </select>
            </label>
            <label>价值观
              <input value={who.values} onChange={patch('values')} placeholder="你最看重什么？" maxLength={120} />
            </label>
            <label>世界观
              <input value={who.worldview} onChange={patch('worldview')} placeholder="你怎么看这个世界？" maxLength={120} />
            </label>
            <label>人生观
              <input value={who.lifeView} onChange={patch('lifeView')} placeholder="你想过怎样的一生？" maxLength={120} />
            </label>
            <label className="form-grid-wide">自由介绍
              <textarea value={who.raw} onChange={patch('raw')} rows={3} placeholder="任何想让孪生体知道的事，都可以写在这里～" maxLength={500} />
            </label>
          </div>
        )}

        {step === 1 && (
          <div className="form-grid">
            <label className="form-grid-wide">理想中的另一半
              <textarea
                value={ideal}
                onChange={(event) => setIdeal(event.target.value)}
                rows={6}
                placeholder="性格、爱好、饮食习惯、生活节奏……大胆描述你的心动选手吧！"
                maxLength={800}
              />
            </label>
            <p className="form-hint">小贴士：You are what you read, and you are what you eat. 能聊到一起、吃到一起的人，更容易走到一起哦。</p>
          </div>
        )}

        {step === 2 && (
          <div className="agreement-box">
            <h3>Simcity 数据使用协议（{CONSENT_VERSION}）</h3>
            <ol>
              <li>工作台将在本机保存你填写的画像资料、标签与在 Simcity 内产生的聊天记录，用于数字孪生社交与匹配计算。</li>
              <li>自动生成的标签默认仅你自己可见，你可以在「我的画像」中管理各模块的公开 / 隐藏状态。</li>
              <li>Agent 托管对话会经由宿主模型服务生成内容，模型调用遵循 Floatboat 宿主的账号与计费规则。</li>
              <li>最终解释权归开发者所有；不同意协议将无法进入 Simcity。</li>
            </ol>
            <label className="agreement-check">
              <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
              <span>我已阅读并同意上述协议，允许工作台保持并使用我上传的数据。</span>
            </label>
          </div>
        )}

        <footer className="onboarding-actions">
          {step > 0 && (
            <PixelButton type="button" onClick={() => setStep((value) => value - 1)} disabled={submitting}>
              {text('back')}
            </PixelButton>
          )}
          {step < 2 ? (
            <PixelButton
              variant="primary"
              onClick={() => setStep((value) => value + 1)}
              disabled={(step === 0 && !stepOneValid) || (step === 1 && !stepTwoValid)}
            >
              {text('next')}
            </PixelButton>
          ) : (
            <PixelButton variant="gold" type="submit" disabled={!agreed || submitting}>
              {submitting ? text('sending') : text('submit')}
            </PixelButton>
          )}
        </footer>
      </form>
    </div>
  );
}
