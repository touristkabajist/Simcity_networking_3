// ABOUTME: 确定性自动标签引擎：按标签名与别名在画像文本中做子串匹配，不依赖外部调用。

import type { TagDto } from '../../contracts/simcity.ts';

// 别名关键字 → 标签名；标签名本身始终参与匹配
const TAG_ALIASES: Record<string, string[]> = {
  健身撸铁: ['撸铁', '健身', '举铁', '力量训练'],
  吉他弹奏: ['吉他'],
  钢琴演奏: ['钢琴'],
  听古典乐: ['古典乐', '古典音乐'],
  听摇滚乐: ['摇滚乐', '摇滚'],
  听爵士乐: ['爵士乐', '爵士'],
  音乐制作: ['编曲', '混音'],
  尤克里里: ['乌克丽丽', 'ukulele'],
  读小说: ['小说'],
  读历史书: ['历史书', '历史'],
  读科普读物: ['科普'],
  读哲学书: ['哲学'],
  水彩画: ['水彩'],
  手工陶艺: ['陶艺', '拉坯'],
  漫画创作: ['漫画'],
  风景摄影: ['风光摄影'],
  视频剪辑: ['剪辑', '剪视频'],
  家常菜烹饪: ['做菜', '做饭', '烹饪'],
  咖啡冲煮: ['咖啡', '手冲'],
  甜品制作: ['甜品', '甜点'],
  美食探店: ['探店', '打卡餐厅'],
  拼装模型: ['模型', '拼模型', '高达'],
  香薰蜡烛制作: ['香薰', '蜡烛'],
  园艺种植: ['园艺', '种花', '种菜'],
  野外观星: ['观星', '看星星', '星空'],
  电子游戏: ['游戏', '打游戏', '电竞'],
  无人机飞行: ['无人机'],
  机器人搭建: ['机器人'],
  数码测评: ['测评', '数码产品'],
  手办收藏: ['手办'],
  黑胶唱片收藏: ['黑胶', '唱片'],
  球鞋收藏: ['球鞋'],
  话剧表演: ['话剧', '舞台剧'],
  志愿者活动: ['志愿者', '公益', '义工'],
  旅行摄影: ['旅拍', '旅行拍照'],
};

function keywordsFor(tag: TagDto): string[] {
  return [tag.name, ...(TAG_ALIASES[tag.name] ?? [])];
}

// 返回命中的标签 ID 列表，保持字典顺序
export function autoTagIds(catalog: TagDto[], text: string): string[] {
  const haystack = text.toLowerCase();
  return catalog
    .filter((tag) => keywordsFor(tag).some((keyword) => haystack.includes(keyword.toLowerCase())))
    .map((tag) => tag.id);
}

// 汇总参与自动标签的画像文本
export function profileTextBlob(fields: Record<string, string | undefined>): string {
  return Object.values(fields)
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ');
}

export interface AutoTagSets {
  // 自我介绍等主动资料提取的标签
  profileIds: string[];
  // 真人聊天历史提取的标签（已剔除与资料集重合部分，资料来源优先）
  chatIds: string[];
}

// 双来源自动标签：资料集与聊天集分别命中，聊天集只保留资料集未覆盖的标签，保证同一标签来源唯一可解释
export function autoTagIdSets(catalog: TagDto[], profileBlob: string, chatBlob: string): AutoTagSets {
  const profileIds = new Set(autoTagIds(catalog, profileBlob));
  const chatIds = autoTagIds(catalog, chatBlob).filter((id) => !profileIds.has(id));
  return { profileIds: [...profileIds], chatIds };
}
