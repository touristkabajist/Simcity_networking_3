// ABOUTME: VIP 终身会员方案与权益矩阵的静态配置；权益只描述增值体验，不削弱免费用户的基础社交资格。
import type { VipBenefitDto, VipPlanDto } from '../../contracts/monetization.ts';
import { DEFAULT_CURRENCY, VIP_LIFETIME_PLAN_ID } from '../../contracts/monetization.ts';

// 终身会员一次性定价（单位：分）。一次性数字商品，与 Waffo CNY 一次性产品模型对齐。
export const LIFETIME_VIP_PRICE_MINOR = 19800;

export const VIP_BENEFITS: VipBenefitDto[] = [
  {
    group: '定向匹配',
    title: '定向条件搜索',
    detail: '按阅读、饮食、价值观等自定义条件定向筛选匹配对象。',
  },
  {
    group: '定向匹配',
    title: '精细兴趣筛选',
    detail: '兴趣标签支持更细颗粒度组合，优先推荐高契合度对象。',
  },
  {
    group: '定向匹配',
    title: '匹配分析报告',
    detail: '查看标签重合度、契合维度与相处建议的完整分析报告。',
  },
  {
    group: '社交增强',
    title: '高级 Agent 社交分析',
    detail: '解锁 Agent 对话深度分析与关系图谱，理解每次互动的信号。',
  },
  {
    group: '社交增强',
    title: '高级关系图谱',
    detail: '可视化你与其他市民的连接网络与互动历史。',
  },
  {
    group: '社交增强',
    title: '更多社交场景',
    detail: '优先进入限定主题活动与专属社交房间。',
  },
  {
    group: '线下活动',
    title: '合作商家优惠券',
    detail: '领取城市合作商家的专属优惠券，线下活动自动抵扣。',
  },
  {
    group: '线下活动',
    title: '活动优先报名',
    detail: '线下活动报名通道提前开放，名额紧张时优先确认。',
  },
  {
    group: '线下活动',
    title: '主题聚会资格',
    detail: '参与仅对会员开放的主题聚会与兴趣沙龙。',
  },
  {
    group: '身份权益',
    title: '专属身份标识',
    detail: '名字旁展示终身会员金色标识，城市内随处可见。',
  },
  {
    group: '身份权益',
    title: '专属数字资产',
    detail: '会员专属装扮与背景，随会员资格永久生效。',
  },
  {
    group: '身份权益',
    title: '资源管理边界',
    detail: '会员权益为永久虚拟权益，不承诺无限量高成本 AI 调用，配额规则另行公示。',
  },
];

export function getLifetimeVipPlan(): VipPlanDto {
  return {
    planId: VIP_LIFETIME_PLAN_ID,
    name: 'Simcity 终身会员',
    priceMinor: LIFETIME_VIP_PRICE_MINOR,
    currency: DEFAULT_CURRENCY,
    billing: 'lifetime',
    benefits: VIP_BENEFITS,
  };
}

export function benefitsByGroup(benefits: VipBenefitDto[]): Array<{ group: string; items: VipBenefitDto[] }> {
  const groups: Array<{ group: string; items: VipBenefitDto[] }> = [];
  for (const benefit of benefits) {
    const existing = groups.find((entry) => entry.group === benefit.group);
    if (existing) {
      existing.items.push(benefit);
    } else {
      groups.push({ group: benefit.group, items: [benefit] });
    }
  }
  return groups;
}
