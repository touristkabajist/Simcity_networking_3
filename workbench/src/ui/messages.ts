// ABOUTME: 通用按钮/状态文案；业务长文案就近维护在组件中，默认语言中文。

const messages = {
  'zh-CN': {
    loading: '正在加载中，请耐心等待…',
    failure: '暂时无法加载',
    retry: '重试',
    save: '保存',
    saving: '保存中…',
    cancel: '取消',
    confirm: '确认',
    next: '下一步',
    back: '上一步',
    submit: '签署并进入 Simcity',
    sending: '正在生成你的数字画像…',
  },
  en: {
    loading: 'Loading, please wait…',
    failure: 'Unable to load',
    retry: 'Retry',
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    confirm: 'Confirm',
    next: 'Next',
    back: 'Back',
    submit: 'Agree & enter Simcity',
    sending: 'Generating your digital portrait…',
  },
} as const;

export type MessageKey = keyof typeof messages['zh-CN'];

export function text(key: MessageKey): string {
  const locale = document.documentElement.lang.startsWith('zh') ? 'zh-CN' : 'en';
  return messages[locale][key];
}
