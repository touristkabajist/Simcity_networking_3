// ABOUTME: Business Agent 场景话题配置：场所体系下线后，对话切入点改由商家类别（category）推导。
// 与 b2p-matching 的类别关键词表保持同一语义域；纯常量与纯函数，不访问数据库或宿主能力。
// 0.10.0：hospital 机器标识保留（历史数据兼容），话题改走养生调理语义并新增 fitness 武道健身。

import type { BaCategory } from '../../contracts/business.ts';

// 七类商家各自的场景话题：承接原四大场所话题（饮食/书籍/电影/日常生活）并补齐咖啡、生活服务与武道健身
export const BA_TOPICS: Record<BaCategory, string> = {
  restaurant: '饮食',
  bookstore: '书籍',
  cinema: '电影',
  hospital: '养生调理',
  cafe: '咖啡休闲',
  life_service: '日常生活',
  fitness: '健身武道',
};

// 未知类别兜底日常生活，保证任何输入都能得到合法话题
export function baTopic(category: string): string {
  return BA_TOPICS[category as BaCategory] ?? '日常生活';
}
