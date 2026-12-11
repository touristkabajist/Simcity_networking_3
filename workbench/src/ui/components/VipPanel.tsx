// ABOUTME: VIP 终身会员中心：会员状态、权益矩阵与模拟支付开通；明确免费用户基础社交体验不削减。

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Crown, Gem, ShieldCheck } from 'lucide-react';
import {
  VIP_LIFETIME_PLAN_ID,
  type MembershipDto,
  type VipBenefitDto,
  type VipPlanDto,
} from '../../contracts/monetization';
import { fetchVipStatus, readApiError } from '../commerce-api';
import { formatMoney, shortDate } from '../commerce-format';
import { CheckoutModal } from './CheckoutModal';
import { ErrorBanner, PixelButton, PixelPanel, TagChip } from './pixel';

interface VipData {
  membership: MembershipDto;
  plan: VipPlanDto;
}

export function VipPanel() {
  const [data, setData] = useState<VipData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const load = useCallback(() => {
    let disposed = false;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const result = await fetchVipStatus();
        if (!disposed) setData({ membership: result.membership, plan: result.plan });
      } catch (cause) {
        if (!disposed) setError(readApiError(cause));
      } finally {
        if (!disposed) setLoading(false);
      }
    })();
    return () => { disposed = true; };
  }, []);

  useEffect(load, [load, reloadTick]);

  const benefitGroups = useMemo(() => {
    const groups: Array<{ group: string; items: VipBenefitDto[] }> = [];
    for (const benefit of data?.plan.benefits ?? []) {
      const existing = groups.find((entry) => entry.group === benefit.group);
      if (existing) existing.items.push(benefit);
      else groups.push({ group: benefit.group, items: [benefit] });
    }
    return groups;
  }, [data]);

  const isVip = data?.membership.isVip ?? false;

  return (
    <div className="commerce-shell" data-test-id={data ? 'simcity-vip-ready' : undefined}>
      <PixelPanel title="城市专属会所 · 终身会员" icon={<Crown size={16} aria-hidden="true" />}>
        {loading && <p className="match-loading" role="status">正在打开会所大门…</p>}
        {!loading && error && <ErrorBanner message={error} onRetry={() => setReloadTick((tick) => tick + 1)} />}
        {!loading && !error && data && (
          <div className="vip-stack">
            <div className={`vip-status ${isVip ? 'vip-status-active' : ''}`}>
              <div className="vip-status-head">
                <Gem size={20} aria-hidden="true" />
                <strong>{isVip ? '终身会员已激活' : '当前为免费用户'}</strong>
                {isVip
                  ? <TagChip name="永久有效" tone="gold" />
                  : <TagChip name="Free" tone="stone" />}
              </div>
              <p className="panel-hint">
                {isVip
                  ? `激活时间：${shortDate(data.membership.activatedAt)}，会员权益长期有效。`
                  : '免费用户可完整使用入驻、城市地图、Agent 自动社交与基础匹配；VIP 只提供增值效率与身份权益，不设付费门槛。'}
              </p>
            </div>

            <div className="vip-plan-card">
              <div className="vip-plan-head">
                <div>
                  <h3>{data.plan.name}</h3>
                  <p className="panel-hint">一次性付费 · 终身有效 · 月/年订阅模式预留未开放</p>
                </div>
                <strong className="vip-price">{formatMoney(data.plan.priceMinor, data.plan.currency)}</strong>
              </div>
              <div className="vip-benefit-groups">
                {benefitGroups.map((group) => (
                  <section className="vip-benefit-group" key={group.group}>
                    <h4>{group.group}</h4>
                    <ul>
                      {group.items.map((benefit) => (
                        <li key={benefit.title}>
                          <ShieldCheck size={14} aria-hidden="true" />
                          <span>
                            <strong>{benefit.title}</strong>
                            <em>{benefit.detail}</em>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              <div className="vip-actions">
                {isVip ? (
                  <TagChip name="已开通 · 无需重复购买" tone="gold" />
                ) : (
                  <PixelButton variant="gold" onClick={() => setCheckoutOpen(true)}>
                    <Crown size={15} aria-hidden="true" /> 开通终身会员（模拟支付）
                  </PixelButton>
                )}
              </div>
              <p className="panel-hint warning">
                会员权益为永久虚拟权益，不承诺无限量高成本 AI 调用，配额规则将在正式运营前公示；当前支付为本地 Mock 通道，不产生真实扣款。
              </p>
            </div>
          </div>
        )}
      </PixelPanel>

      {checkoutOpen && data && (
        <CheckoutModal
          orderType="vip_purchase"
          subjectId={VIP_LIFETIME_PLAN_ID}
          title={data.plan.name}
          onClose={() => setCheckoutOpen(false)}
          onSettled={() => {
            setCheckoutOpen(false);
            setReloadTick((tick) => tick + 1);
          }}
        />
      )}
    </div>
  );
}
