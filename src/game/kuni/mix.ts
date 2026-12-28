// くにづくり: まぜまぜ。2つのブロックから、新しいブロックが生まれる（終わりがない）。
// - 決まり: ひだりの「いろ」と、みぎの「もよう」が合わさる。まぜた物どうしも、また まぜられる。
//   ときどき とくべつな もよう や ちから（ひかる・にじいろ…）が生まれ、まぜるほど めずらしい物が出る。
// - 同じ2つからは、いつも同じ物が生まれる（印の文字4つで、いろ・さしいろ・もよう・ちから を表す）。
import { MIX_FIRST, MIX_GLOW, MIX_NAMES, MIX_SLOTS } from './blocks';

/** 色: ことば・まんなかの色・明るい色・暗い色。番号は保存に使うので、足すときは後ろへ */
export const HUES: readonly (readonly [string, string, string, string])[] = [
  ['くさ', '#6f9e48', '#a3cc72', '#47702c'], ['つち', '#8a5f3e', '#b4875f', '#5c3c24'], ['すな', '#e0cb94', '#f6ebc6', '#b59c62'], ['いし', '#8d929a', '#c0c5cb', '#5d636d'],
  ['きの', '#b98a52', '#e0b880', '#7a5530'], ['はっぱ', '#4f8a3a', '#86bd62', '#2f5a24'], ['さくら', '#f2a7b8', '#ffdbe3', '#cf6f88'], ['ゆき', '#f0f5fa', '#ffffff', '#bccede'],
  ['ねんど', '#b5735a', '#dba38c', '#7e4836'], ['てつ', '#c3cad0', '#f2f5f7', '#87909a'], ['どう', '#d8834f', '#f8bc96', '#964f28'], ['きん', '#e6b93c', '#fff0a8', '#a97a1e'],
  ['るり', '#2f56c8', '#8aa8f6', '#183080'], ['ひすい', '#38b878', '#a6f0c6', '#1a7044'], ['ダイヤ', '#5fd8e0', '#dcfcfc', '#2a8c9c'], ['すいしょう', '#b48cec', '#ecdcff', '#7a50c0'],
  ['きのこ', '#c8503a', '#f8c8b0', '#842818'], ['もみじ', '#dc6a2c', '#f8b060', '#96381a'], ['こおり', '#a8dcf2', '#e8faff', '#66a8cc'], ['ひまわり', '#f4c22c', '#ffec90', '#a86a14'],
  ['あじさい', '#7f86dc', '#c4c8fa', '#4c4ea4'], ['かぼちゃ', '#ee8a2e', '#ffc27a', '#a4501a'], ['すいか', '#2f8a4a', '#92d47a', '#174f2a'], ['よる', '#2c3350', '#5e6a96', '#141828'],
  ['みかげ', '#b0a8a4', '#ddd6d0', '#746c6a'], ['ほのお', '#f0651e', '#ffd34a', '#a82a10'], ['かわら', '#5a6a80', '#90a2b8', '#36424f'], ['とうふ', '#f4ecd8', '#ffffff', '#c8b890'],
  ['とりい', '#d0402f', '#f58a6e', '#841f16'], ['れんが', '#b4503a', '#dd8a70', '#762c1e'], ['おひさま', '#ffcf66', '#fff6c0', '#dc8a2e'], ['うみ', '#24598e', '#6aa2d4', '#123252'],
  ['レモン', '#f2df4a', '#fffab0', '#b49c1c'], ['もも', '#f58aa8', '#ffc8d8', '#c04c70'], ['すみ', '#2a2622', '#5c554e', '#100e0c'], ['そら', '#7fc6e8', '#ccecfa', '#4488b4'],
  ['みかん', '#f49a2e', '#ffd088', '#b45c14'], ['ぶどう', '#7c4a9c', '#b88ad4', '#4a2464'], ['チョコ', '#6e4428', '#a4744e', '#3e2412'], ['くも', '#b8bec8', '#eceff4', '#808896'],
  ['りんご', '#d83428', '#ff9080', '#8a1610'], ['まっちゃ', '#8fae4a', '#c8dc88', '#5a7424'], ['ほし', '#ffe06a', '#fffbd8', '#d49a2a'], ['おもち', '#fbf7ee', '#ffffff', '#d8ccb8'],
];

/** もよう: ことば。絵は、4つの色（0 まんなか・1 さしいろ・2 明るい・3 暗い）を点ごとに選ぶ式 */
export const PATTERNS: readonly (readonly [string, (x: number, y: number) => number])[] = [
  ['ブロック', (x, y) => (x === 0 || y === 0 ? 2 : x === 15 || y === 15 ? 3 : 0)],
  ['いたかべ', (x, y) => (y % 4 === 3 ? 3 : (x + (y >> 2) * 5) % 11 === 4 ? 1 : y % 4 === 0 ? 2 : 0)],
  ['れんが', (x, y) => (y % 4 === 3 || (x + ((y >> 2) % 2) * 4) % 8 === 7 ? 3 : ((x + ((y >> 2) % 2) * 4) >> 3) % 2 === (y >> 2) % 2 ? 1 : y % 4 === 0 ? 2 : 0)],
  ['うろこ', (x, y) => { const r = y >> 2; const u = (x + (r % 2) * 4) % 8; const d = Math.hypot(u - 3.5, (y % 4) - 0); return d > 3.6 ? 3 : d > 2.6 ? 2 : r % 2 ? 1 : 0; }],
  ['いしがき', (x, y) => { const c = [[2, 2], [8, 1], [13, 4], [4, 7], [10, 8], [1, 12], [7, 13], [13, 12], [17, 9], [16, 1]]; const d = c.map(([a, b]) => Math.hypot(x - a, (y - b) * 1.15)).sort((a, b) => a - b); const k = c.findIndex(([a, b]) => Math.hypot(x - a, (y - b) * 1.15) === d[0]); return d[1] - d[0] < 0.9 ? 3 : d[0] < 1.6 ? 2 : k % 3 === 0 ? 1 : 0; }],
  ['しましま', (x, y) => ((x + y) % 8 < 4 ? ((x + y) % 8 === 0 ? 2 : 0) : (x + y) % 8 === 7 ? 3 : 1)],
  ['いちまつ', (x, y) => ((x >> 2) + (y >> 2)) % 2 ? (x % 4 === 3 || y % 4 === 3 ? 3 : 1) : x % 4 === 0 || y % 4 === 0 ? 2 : 0],
  ['みずたま', (x, y) => { const d = Math.min(...[[3.5, 3.5], [11.5, 3.5], [7.5, 11.5], [15.5, 11.5], [-0.5, 11.5]].map(([a, b]) => Math.hypot(x - a, y - b))); return d < 1.2 ? 2 : d < 2.9 ? 1 : (x * 5 + y * 3) % 17 === 0 ? 3 : 0; }],
  ['はなもよう', (x, y) => { for (const [a, b] of [[4, 4], [12, 11]]) { const [u, v] = [x - a, y - b]; const d = Math.hypot(u, v); if (d < 1.2) return 2; if (d < 3.9 && Math.cos(Math.atan2(v, u) * 5) > -0.25) return 1; } return (x + y * 3) % 13 === 0 ? 3 : 0; }],
  ['あさのは', (x, y) => { const [u, v] = [x % 8, y % 8]; return u === v || u === 7 - v ? 1 : u === 0 || v === 0 ? 3 : (u + v) % 7 === 3 ? 2 : 0; }],
  ['ほうせき', (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? 3 : d > 5 && d < 6 ? 1 : x + y < 12 && x + y > 9 && d < 5 ? 2 : 0; }],
  ['こうし', (x, y) => (x % 5 === 0 && y % 5 === 0 ? 2 : x % 5 === 0 || y % 5 === 0 ? 1 : x % 5 === 1 || y % 5 === 1 ? 3 : 0)],
  ['なみ', (x, y) => { const v = (y + Math.round(Math.sin((x / 16) * Math.PI * 4) * 1.6) + 16) % 6; return v === 0 ? 2 : v === 1 ? 1 : v === 5 ? 3 : 0; }],
  ['きのめ', (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 7 ? 3 : Math.floor(d) % 2 ? 1 : d < 1 ? 2 : 0; }],
  ['やがすり', (x, y) => { const u = x % 8; const v = (y + Math.abs(u - 4)) % 8; return u === 4 ? 3 : v < 4 ? (v === 0 ? 2 : 0) : 1; }],
  ['ひしがた', (x, y) => { const d = Math.abs((x % 8) - 3.5) + Math.abs((y % 8) - 3.5); return d < 1.5 ? 2 : d < 3.5 ? 1 : d > 6.5 ? 3 : 0; }],
  ['もこもこ', (x, y) => { const d = Math.min(...[[3, 5], [8, 3], [13, 5], [2, 12], [8, 10], [14, 12]].map(([a, b]) => Math.hypot(x - a, y - b))); return d < 1.6 ? 2 : d < 3 ? 0 : d < 3.9 ? 1 : 3; }],
  // ここから下は、まぜたときにだけ ひらめく もよう
  ['うずまき', (x, y) => { const [u, v] = [x - 7.5, y - 7.5]; const t = (Math.hypot(u, v) * 1.05 - (Math.atan2(v, u) / Math.PI) * 2 + 16) % 4; return Math.hypot(u, v) > 8.6 ? 3 : t < 1.8 ? 1 : t < 2.6 ? 2 : 0; }],
  ['ほしぞら', (x, y) => ([[3, 3], [11, 5], [6, 11], [13, 13]].some(([a, b]) => (x === a && Math.abs(y - b) < 2) || (y === b && Math.abs(x - a) < 2)) ? 2 : (x * 7 + y * 11) % 29 === 0 ? 1 : y > 11 ? 0 : (x + y) % 9 === 0 ? 3 : 0)],
  ['おさかな', stamp(['................', '................', '......1111......', '..1..111111.....', '..11111111211...', '...1111111111...', '..11111111111...', '..1..111111.....', '......1111......', '................', '.........22.....', '...2....2..2....', '..2.2....22.....', '...2............', '................', '................'])],
  ['ハート', stamp(['................', '...11....11.....', '..1221..1111....', '.12211111111....', '.12111111113....', '.11111111113....', '..111111113.....', '...1111113......', '....11113.......', '.....113........', '......3.........', '...........2.2..', '..........22222.', '...........222..', '............2...', '................'])],
  ['にこにこ', stamp(['................', '................', '...33......33...', '..3333....3333..', '..3223....3223..', '..3333....3333..', '...33......33...', '................', '.11..........11.', '.11.3......3.11.', '....33....33....', '.....333333.....', '......3333......', '................', '................', '................'])],
  ['にくきゅう', stamp(['................', '....11....11....', '...1121..1121...', '...1111..1111...', '.1..11....11..1.', '111....11....111', '121..111111..121', '.1..11211111..1.', '....11111111....', '...1111111111...', '...1111111113...', '....11111113....', '.....33..33.....', '................', '................', '................'])],
  ['おしろ', stamp(['................', '.......22.......', '......1111......', '.....111111.....', '....3.0220.3....', '......2332......', '....11111111....', '...1111111111...', '..3..022220..3..', '.....233332.....', '...1111111111...', '..111111111111..', '.3..02222220..3.', '....23322332....', '....23322332....', '33333333333333333'])],
  ['かみなり', stamp(['................', '........1111....', '.......1121.....', '......1121......', '.....1121.......', '....112111......', '...1122211......', '....111121......', '......1121......', '.....1121.......', '.....121........', '....113.........', '....13..........', '...13...........', '................', '................'])],
  ['おめでとう', (x, y) => { const k = (x * 13 + y * 7) % 23; return k === 0 ? 1 : k === 5 ? 2 : k === 11 ? 3 : (x + y) % 16 === 15 ? 1 : 0; }],
];
/** まぜたときにだけ出る もよう の はじめ */
export const RARE_PATTERN = 17;
function stamp(rows: string[]): (x: number, y: number) => number {
  return (x, y) => { const c = rows[y]?.[x]; return c === undefined || c === '.' ? 0 : Number(c); };
}

/** ちから: ことば・めずらしさ（★の数）・光るか */
export const POWERS: readonly { name: string; stars: number; glow?: boolean }[] = [
  { name: '', stars: 0 },
  { name: 'つやつや', stars: 1 }, { name: 'きらきら', stars: 1 }, { name: 'ふわふわ', stars: 1 },
  { name: 'きんぶちの', stars: 2 }, { name: 'ひかる', stars: 2, glow: true }, { name: 'こおった', stars: 2 },
  { name: 'にじいろ', stars: 3 }, { name: 'もえる', stars: 3, glow: true }, { name: 'ほしくずの', stars: 3, glow: true },
  { name: 'おうさまの', stars: 4 }, { name: 'まぼろしの', stars: 4, glow: true },
  { name: 'でんせつの', stars: 5, glow: true },
];
export const MIX_STARS = 5;

/** まぜる元: いろ・さしいろ・もよう・ちから */
export interface Mix { c: number; d: number; p: number; e: number }

// ----- 印（文字4つ） -----
const AZ = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const codeOf = (m: Mix): string => AZ[m.c] + AZ[m.d] + AZ[m.p] + AZ[m.e];
export function mixOf(code: string): Mix | null {
  if (typeof code !== 'string' || code.length !== 4) return null;
  const [c, d, p, e] = [...code].map(ch => AZ.indexOf(ch));
  return c >= 0 && d >= 0 && p >= 0 && e >= 0 && c < HUES.length && d < HUES.length && p < PATTERNS.length && e < POWERS.length ? { c, d, p, e } : null;
}
export function mixName(code: string): string {
  const m = mixOf(code);
  if (!m) return '';
  const hue = m.c === m.d ? HUES[m.c][0] : `${HUES[m.c][0]}と ${HUES[m.d][0]}`;
  // 「きの」は、もう「の」で終わっている
  const of = hue.endsWith('きの') ? hue : `${hue}の`;
  return `${POWERS[m.e].name ? `${POWERS[m.e].name} ` : ''}${of} ${PATTERNS[m.p][0]}`;
}
export const starsOfMix = (code: string): number => POWERS[mixOf(code)?.e ?? 0].stars;

// ----- もとのブロック → いろ と もよう -----
const hue = (w: string) => HUES.findIndex(h => h[0] === w);
const pat = (w: string) => PATTERNS.findIndex(p => p[0] === w);
const FROM: Record<string, [string, string]> = {
  kusa: ['くさ', 'もこもこ'], tsuchi: ['つち', 'ブロック'], suna: ['すな', 'なみ'], ishi: ['いし', 'いしがき'], maruta: ['きの', 'きのめ'], happa: ['はっぱ', 'もこもこ'], yuki: ['ゆき', 'みずたま'],
  hana: ['もも', 'はなもよう'], take: ['まっちゃ', 'やがすり'], sakura: ['さくら', 'はなもよう'], momiji: ['もみじ', 'はなもよう'], kuroishi: ['よる', 'いしがき'], kokeishi: ['まっちゃ', 'いしがき'], mikage: ['みかげ', 'ブロック'],
  suishou: ['すいしょう', 'ほうせき'], suishou_b: ['すいしょう', 'ほうせき'], kinoko: ['きのこ', 'みずたま'], hikari_kinoko: ['そら', 'みずたま'], kinoko_kasa: ['きのこ', 'みずたま'], koori: ['こおり', 'ほうせき'], himawari: ['ひまわり', 'はなもよう'], ajisai: ['あじさい', 'はなもよう'],
  kabocha: ['かぼちゃ', 'しましま'], suika: ['すいか', 'しましま'], ita: ['きの', 'いたかべ'], ishigaki: ['いし', 'いしがき'], ishidatami: ['いし', 'こうし'], kawara: ['かわら', 'うろこ'], shirakabe: ['とうふ', 'ブロック'], shoji: ['とうふ', 'こうし'],
  glass: ['そら', 'こうし'], renga: ['れんが', 'れんが'], shuiro: ['とりい', 'ブロック'], tetsu_b: ['てつ', 'ほうせき'], kin_b: ['きん', 'ほうせき'], takeita: ['まっちゃ', 'いたかべ'], ishi_renga: ['いし', 'れんが'], kuro_renga: ['よる', 'れんが'], namako: ['かわら', 'ひしがた'],
  hinoki: ['きの', 'いたかべ'], kuroita: ['すみ', 'いたかべ'], mikage_m: ['みかげ', 'いちまつ'], dou_b: ['どう', 'ほうせき'], dou_yane: ['ひすい', 'うろこ'], akagawara: ['とりい', 'うろこ'], aogawara: ['うみ', 'うろこ'], kayabuki: ['すな', 'やがすり'], hashira: ['きの', 'しましま'],
  tatami: ['まっちゃ', 'やがすり'], chochin: ['おひさま', 'しましま'], andon: ['おひさま', 'こうし'], hikari_b: ['おひさま', 'ひしがた'], byobu: ['きん', 'なみ'], mochi: ['おもち', 'もこもこ'], hanabi: ['よる', 'みずたま'], hako: ['きの', 'こうし'], taru: ['チョコ', 'しましま'],
  ruri_b: ['るり', 'ほうせき'], hisui_b: ['ひすい', 'ほうせき'], kongou_b: ['ダイヤ', 'ほうせき'], ko_nendo: ['ねんど', 'ブロック'],
  iro_aka: ['りんご', 'いちまつ'], iro_ao: ['うみ', 'なみ'], iro_ki: ['レモン', 'いちまつ'], iro_midori: ['まっちゃ', 'あさのは'], iro_momo: ['もも', 'いちまつ'], iro_kuro: ['すみ', 'いちまつ'], iro_shiro: ['ゆき', 'ブロック'], iro_mizu: ['そら', 'なみ'], iro_daidai: ['みかん', 'あさのは'], iro_murasaki: ['ぶどう', 'あさのは'], iro_cha: ['チョコ', 'ブロック'], iro_hai: ['くも', 'もこもこ'],
  // 素材と、かけら
  nendo: ['ねんど', 'ブロック'], sekitan: ['すみ', 'いしがき'], dou: ['どう', 'ほうせき'], tetsu: ['てつ', 'ほうせき'], kin: ['きん', 'ほうせき'], ruri: ['るり', 'ほうせき'], hisui: ['ひすい', 'ほうせき'], kongou: ['ダイヤ', 'ほうせき'], hikari: ['ほのお', 'みずたま'], nuno: ['うみ', 'やがすり'], kami: ['とうふ', 'こうし'], kakera: ['ほし', 'ひしがた'],
};
/** まぜる元にできる物 */
export const MIX_BASES: readonly string[] = Object.keys(FROM);
const BASE: ReadonlyMap<string, Mix> = new Map(Object.entries(FROM).map(([k, [c, p]]) => [k, { c: hue(c), d: hue(c), p: pat(p), e: 0 }]));

/** 持ち物の名前 → まぜる元。slots は、いまの島の まぜブロックの印 */
export function ingredient(key: string, slots: readonly string[]): Mix | null {
  if (key.startsWith('mix')) return mixOf(slots[Number(key.slice(3))] ?? '');
  return BASE.get(key) ?? null;
}

function hash(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) { h ^= v + 1; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  return (h >>> 0) % 1000;
}

/** a（ひだり: いろ）と b（みぎ: もよう）をまぜる */
export function mix(a: Mix, b: Mix): Mix {
  const h = hash(a.c, a.d, a.p, a.e, b.c, b.d, b.p, b.e);
  const g = hash(b.p, a.c, b.c, a.p, 77, h);
  // もよう: ふつうは みぎの物。ときどき、とくべつな もよう が ひらめく（まぜた物どうしは出やすい）
  const made = (a.c !== a.d || a.e > 0 ? 1 : 0) + (b.c !== b.d || b.e > 0 ? 1 : 0);
  const p = h % 100 < 12 + made * 9 ? RARE_PATTERN + (g % (PATTERNS.length - RARE_PATTERN)) : b.p;
  // ちから: 強いほうを受けつぎ、ときどき ひとつ上へ
  const top = POWERS[a.e].stars >= POWERS[b.e].stars ? a.e : b.e;
  const s = POWERS[top].stars;
  const luck = g % 100;
  const up = luck < [34, 30, 22, 15, 9, 0][s] ? s + 1 : s;
  let e = top;
  if (up > s || (s > 0 && luck > 78)) {
    const list = POWERS.map((q, i) => ({ ...q, i })).filter(q => q.stars === up);
    e = list[h % list.length].i;
  }
  return { c: a.c, d: b.c, p, e };
}

/** 2つの持ち物をまぜて、できる物の印（まぜられなければ null） */
export function mixItems(a: string, b: string, slots: readonly string[]): string | null {
  const [p, q] = [ingredient(a, slots), ingredient(b, slots)];
  return p && q ? codeOf(mix(p, q)) : null;
}

/**
 * その印のブロックを入れる番号の所。もう入っていればそこ、空きがあれば空き、
 * 無ければ、島にも持ち物にも残っていない所を使い回す。どこも使っていたら null。
 */
export function slotFor(code: string, slots: readonly string[], used: (slot: number) => boolean): number | null {
  const was = slots.indexOf(code);
  if (was >= 0) return was;
  const m = mixOf(code);
  if (!m) return null;
  const [lo, hi] = POWERS[m.e].glow ? [0, MIX_GLOW] : [MIX_GLOW, MIX_SLOTS];
  for (let k = lo; k < hi; k++) if (!slots[k]) return k;
  for (let k = lo; k < hi; k++) if (!used(k)) return k;
  return null;
}
/** 島と持ち物で使っている番号の所 */
export function usedSlots(world: Uint8Array, items: Readonly<Record<string, number>>): Set<number> {
  const out = new Set<number>();
  for (const b of world) if (b >= MIX_FIRST) out.add(b - MIX_FIRST);
  for (const k of Object.keys(items)) if (k.startsWith('mix')) out.add(Number(k.slice(3)));
  return out;
}
/** 島を開いたとき・ふえたとき: 名前の表をいまの島の物にする */
export function nameMixes(slots: readonly string[]): void {
  for (let k = 0; k < MIX_SLOTS; k++) MIX_NAMES[k] = mixName(slots[k] ?? '');
}
/** 置ける物のうち、まぜられる物の数（ずかんの説明に使う） */
export const MIX_COUNT = HUES.length * HUES.length * PATTERNS.length * POWERS.length;
