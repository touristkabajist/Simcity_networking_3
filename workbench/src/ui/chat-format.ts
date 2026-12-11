// ABOUTME: 聊天通道模式的浏览器侧文案与格式；默认中文，业务长文案就近维护在组件中。

import type { ChannelMode } from '../contracts/simcity';

export const CHANNEL_META: Record<ChannelMode, { label: string; short: string; description: string }> = {
  a2a: {
    label: 'Agent 对 Agent',
    short: 'A2A',
    description: '默认模式：你的数字孪生体与对方孪生体自动对话，可托管推进。',
  },
  r2a: {
    label: '真人对 Agent',
    short: 'R2A',
    description: '你本人在线时手动发起，由你直接发言，对方孪生体回复。',
  },
  r2r: {
    label: '真人对真人',
    short: 'R2R',
    description: '双方本人都在线时手动发起，真人直接对话（演示环境为本地模拟回复）。',
  },
};

export function channelLabel(mode: ChannelMode): string {
  return CHANNEL_META[mode].label;
}
