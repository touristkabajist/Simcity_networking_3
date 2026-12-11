// ABOUTME: 古风积木人偶的确定性外观配置（纯函数，浏览器侧专用，不访问数据库或宿主能力）。
//
// 设计取舍：人偶身份（姓名、职业、画像）完全保留在既有数据模型中，本模块只负责「穿什么、长什么样」
// 的视觉派生——以角色 ID 为种子做哈希，稳定生成肤色、发型、发色、汉服袍式、腰带、配饰与表情，
// 服务重启结果不变；小地图尺度下靠剪影（发冠/帽式）、主色与配饰三层差异保证一眼可辨。
// 远程真实用户接入后只需替换数据源，视觉契约（CharacterStyle）不变。

export type HairStyle =
  | 'topknot'      // 男子发髻
  | 'bun'          // 女子盘髻
  | 'long'         // 长发垂背
  | 'twin'         // 双丫髻
  | 'scholarCap'   // 书生方巾
  | 'martialBand'  // 武人抹额
  | 'ponytail';    // 高马尾

export type RobeStyle = 'hanfu' | 'scholar' | 'martial' | 'apron' | 'casual';

export type Accessory = 'hairpin' | 'fan' | 'book' | 'headband' | 'earring' | 'none';

export type FaceStyle = 'round' | 'almond' | 'smile' | 'focus';

export interface CharacterStyle {
  skin: string;
  hairStyle: HairStyle;
  hairColor: string;
  robeStyle: RobeStyle;
  robe: string;
  robeDark: string;
  sash: string;
  accessory: Accessory;
  face: FaceStyle;
}

// 调色板：饱和度适中的积木玩具色，互相之间明度与色相错开
export const SKIN_TONES = ['#f6d2b4', '#f2c19b', '#e8b58a', '#d9a074'] as const;
export const HAIR_COLORS = ['#2b2320', '#4a3527', '#6b4a2f', '#23283a', '#5a3a3a'] as const;
const ROBE_PALETTE: ReadonlyArray<{ robe: string; dark: string; sash: string }> = [
  { robe: '#c94f4f', dark: '#963434', sash: '#f2c14e' }, // 朱红
  { robe: '#3f6f8f', dark: '#2c4f66', sash: '#e8d8b0' }, // 黛蓝
  { robe: '#7a5fa8', dark: '#58427c', sash: '#f2c14e' }, // 紫檀
  { robe: '#4f8f5e', dark: '#37663f', sash: '#f6e3b0' }, // 竹青
  { robe: '#d98a3d', dark: '#a3622a', sash: '#2b2320' }, // 赭橙
  { robe: '#d96a9e', dark: '#a34a76', sash: '#f6e3b0' }, // 桃粉
  { robe: '#46d3d4', dark: '#2a9a9b', sash: '#2b2320' }, // 钻石青（本人专属高亮）
  { robe: '#8a8f98', dark: '#62686f', sash: '#f2c14e' }, // 石灰
];
export const HAIR_STYLES: readonly HairStyle[] = ['topknot', 'bun', 'long', 'twin', 'scholarCap', 'martialBand', 'ponytail'];
export const ROBE_STYLES: readonly RobeStyle[] = ['hanfu', 'scholar', 'martial', 'apron', 'casual'];
export const ACCESSORIES: readonly Accessory[] = ['hairpin', 'fan', 'book', 'headband', 'earring', 'none'];
export const FACES: readonly FaceStyle[] = ['round', 'almond', 'smile', 'focus'];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(values: readonly T[], rand: () => number): T {
  return values[Math.floor(rand() * values.length)];
}

// 角色 ID → 稳定外观：同一 ID 任意时刻得到同一配置，服务重启与浏览器本地降级结果一致
export function characterStyleFor(id: string): CharacterStyle {
  const rand = mulberry32(hashString(`ancient-figure:${id}`));
  const palette = pick(ROBE_PALETTE, rand);
  return {
    skin: pick(SKIN_TONES, rand),
    hairStyle: pick(HAIR_STYLES, rand),
    hairColor: pick(HAIR_COLORS, rand),
    robeStyle: pick(ROBE_STYLES, rand),
    robe: palette.robe,
    robeDark: palette.dark,
    sash: palette.sash,
    accessory: pick(ACCESSORIES, rand),
    face: pick(FACES, rand),
  };
}

// 外观签名：测试用，校验同批角色在剪影/主色/配饰层面具备可区分度
export function styleSignature(style: CharacterStyle): string {
  return `${style.hairStyle}|${style.robe}|${style.robeStyle}|${style.accessory}`;
}
