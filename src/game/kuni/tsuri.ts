// くにづくりの釣り: 何が釣れるか・引き合い・大きさ・ずかん の決まり。画面や描画には依存しない。
// - ここの魚は くにの中だけの物。すごろくの図鑑・点数・すむ人（nation.fish）には数えない。
// - 小さな子が遊ぶので、逃げられた魚は まだ近くにいる（つぎに同じ魚がかかる）。にじの魚を なくして終わりにしない。
// - めずらしい魚は つりざおの段と きょうか・えさ で出やすくなり、つづけて出ないときは だんだん出やすくなる（fate）。
import { FISH_KINDS, GLOWS, GLOW_COUNT, KIND_BY_ID, TOP_LEVEL } from './fishArt';
import type { FishKind, PlaceId } from './fishArt';
import type { Items } from './blocks';
import type { IsleKind } from './isles';
import { floorScale, hasPerk, reachOf } from './mugen';
import type { Reach } from './mugen';

/** 釣った魚 1ぴき。g は GLOWS の番号 */
export interface Fish { k: string; g: number; cm: number }

/** くにの保存に入る分 */
export interface Tsuri {
  /** しゅるいごとの [釣った数, いちばん大きい cm, 見つけた かがやきの印（GLOWS の番号のビット）] */
  book: Record<string, [number, number, number]>;
  /** 釣った数の合計 */
  n: number;
  /** オーラより上が出ていない数・にじより上が出ていない数 */
  dry: number;
  dull: number;
  /** すいそうに見せる魚（'aji.10' の形）。空なら おまかせ */
  show: string[];
  /** 受け取った ずかんの ごほうび（BOOK_STEPS の数） */
  got: number;
}
export const newTsuri = (): Tsuri => ({ book: {}, n: 0, dry: 0, dull: 0, show: [], got: 0 });
export const SHOW_MAX = 24;

export function cleanTsuri(v: unknown): Tsuri {
  const t = newTsuri();
  if (!v || typeof v !== 'object') return t;
  const o = v as Record<string, unknown>;
  const int = (n: unknown, max = 1e9) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
  if (o.book && typeof o.book === 'object') for (const [k, r] of Object.entries(o.book)) {
    if (!KIND_BY_ID.has(k) || !Array.isArray(r)) continue;
    const row: [number, number, number] = [int(r[0]), typeof r[1] === 'number' && r[1] > 0 ? r[1] : 0, int(r[2], 2 ** GLOW_COUNT - 1)];
    if (row[0] && row[2]) t.book[k] = row;
  }
  t.n = int(o.n);
  t.dry = int(o.dry);
  t.dull = int(o.dull);
  t.show = Array.isArray(o.show) ? o.show.filter((s): s is string => typeof s === 'string' && owns(t, s)).slice(0, SHOW_MAX) : [];
  t.got = int(o.got);
  return t;
}

// ===== 魚の名前と印 =====

export const fishKey = (f: Pick<Fish, 'k' | 'g'>): string => `${f.k}.${f.g}`;
export function readKey(key: string): { k: string; g: number } | null {
  const [k, g] = key.split('.');
  const n = Number(g);
  return KIND_BY_ID.has(k) && Number.isInteger(n) && n >= 0 && n < GLOW_COUNT ? { k, g: n } : null;
}
export const hasGlow = (t: Tsuri, k: string, g: number): boolean => ((t.book[k]?.[2] ?? 0) & (1 << g)) !== 0;
const owns = (t: Tsuri, key: string): boolean => { const f = readKey(key); return !!f && hasGlow(t, f.k, f.g); };
/** にじいろの マグロ */
export const fishName = (f: Pick<Fish, 'k' | 'g'>): string => [GLOWS[f.g]?.title, KIND_BY_ID.get(f.k)?.name].filter(Boolean).join(' ');

export const kindsOf = (t: Tsuri): number => Object.keys(t.book).length;
const bits = (n: number): number => { let c = 0; for (let v = n; v; v &= v - 1) c++; return c; };
/** 見つけた しゅるいと かがやきの組の数 */
export const pairsOf = (t: Tsuri): number => Object.values(t.book).reduce((s, r) => s + bits(r[2]), 0);
export const PAIR_MAX = FISH_KINDS.length * GLOW_COUNT;

// ===== どこで釣れるか =====

export interface Water {
  /** 水か ようがんか */
  lava: boolean;
  /** 水の深さ（マス） */
  depth: number;
  /** 地下の みずうみ */
  under: boolean;
  night: boolean;
  /** いる島 */
  isle: IsleKind | 'home';
}
export const DEEP = 5;
/** そこで釣れる場所の名前（上から順に、その場所らしい所） */
export function placesOf(w: Water): PlaceId[] {
  if (w.lava) return ['yogan'];
  if (w.under) return ['mizuumi'];
  const out: PlaceId[] = [];
  if (w.isle !== 'home') out.push(w.isle);
  if (w.night) out.push('yoru');
  out.push(w.depth >= DEEP ? 'oki' : 'asase');
  return out;
}
/** 島だけの魚・夜の魚は、いつもの海の魚より よく かかる */
const NEAR: Partial<Record<PlaceId, number>> = { asase: 1, oki: 1, yoru: 2.4 };
const RANK_WEIGHT = [0, 60, 30, 11, 3.2, 0.9] as const;

/** つりざおの うで: めずらしい物の出やすさ（1 から。ゆるやかに どこまでも） */
export const luckOf = (tier: number, plus: number): number => 1 + 0.12 * Math.max(0, tier - 1) + 0.1 * Math.log2(1 + plus / 3);

export type BaitId = 'none' | 'hikari' | 'niji';
export interface Bait { id: BaitId; item: string; name: string; desc: string; luck: number; /** かがやきの いちばん下の段 */ least: number }
export const BAITS: readonly Bait[] = [
  { id: 'none', item: '', name: 'なし', desc: '', luck: 1, least: 0 },
  { id: 'hikari', item: 'esa_hikari', name: 'ひかる えさ', desc: 'ひかる さかなが よく くる', luck: 1.25, least: 1 },
  { id: 'niji', item: 'esa_niji', name: 'にじの えさ', desc: 'オーラか にじの さかなが くる', luck: 1.5, least: 3 },
];
export const baitOf = (id: BaitId): Bait => BAITS.find(b => b.id === id) ?? BAITS[0];

/** かがやきの段ごとの もとの出やすさ（段が上がるほど、うでの効きが大きい） */
const LEVEL_WEIGHT = [70, 15, 8, 6, 2, 1.5, 0.4, 0.12] as const;
/** はじめのうちに かならず見られる物: 3びきめは ひかる、6ぴきめは オーラ、12ひきめは にじ */
const FIRSTS: Readonly<Record<number, number>> = { 3: 2, 6: 3, 12: 5 };
/** これだけ つづけて出なければ、つぎは かならず（オーラより上・にじより上） */
const SURE = { aura: 14, rainbow: 45 } as const;

export function glowWeights(luck: number, least = 0): number[] {
  return LEVEL_WEIGHT.map((v, lv) => (lv < least ? 0 : v * luck ** lv));
}
/** どの段が出るか。t は、いままでの出かた（運の かたよりを ならす） */
export function rollLevel(luck: number, least: number, t: Pick<Tsuri, 'n' | 'dry' | 'dull'>, rnd: () => number): number {
  let from = Math.max(least, FIRSTS[t.n + 1] ?? 0);
  if (t.dry >= SURE.aura) from = Math.max(from, 3);
  if (t.dull >= SURE.rainbow) from = Math.max(from, 5);
  const w = glowWeights(luck, from);
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let lv = 0; lv <= TOP_LEVEL; lv++) if ((r -= w[lv]) <= 0 && w[lv] > 0) return lv;
  return from;
}

/** 大きさの倍: つりざおを きょうかするほど、どこまでも大きくなる */
export const sizeMul = (plus: number): number => 1 + plus / 25;

/** この つぎに かかる魚を決める */
export function rollFish(w: Water, tier: number, plus: number, bait: BaitId, t: Tsuri, rnd: () => number = Math.random): Fish {
  const b = baitOf(bait);
  const luck = luckOf(tier, plus) * b.luck;
  const places = placesOf(w);
  const pool = FISH_KINDS.filter(f => places.includes(f.at));
  const weight = (f: FishKind): number => RANK_WEIGHT[f.rank] * luck ** ((f.rank - 1) * 0.8) * (NEAR[f.at] ?? 3) * (t.book[f.id] ? 1 : 1.7);
  let r = rnd() * pool.reduce((s, f) => s + weight(f), 0);
  const kind = pool.find(f => (r -= weight(f)) <= 0) ?? pool[pool.length - 1];
  const shiny = luck * (hasPerk('sao', plus, 'shine') ? 1.08 : 1) * (hasPerk('sao', plus, 'aura') ? 1.08 : 1);
  const lv = rollLevel(shiny, b.least, t, rnd);
  const list = GLOWS.map((g, i) => [g.level, i]).filter(q => q[0] === lv);
  const g = list[Math.min(list.length - 1, Math.floor(rnd() * list.length))][1];
  const q = rnd();
  return { k: kind.id, g, cm: Math.max(1, Math.round(kind.cm * (0.7 + q * q * 0.95) * sizeMul(plus))) };
}

// ===== 待つ・引き合い =====

/** かかるまでの秒数 */
export const waitTime = (tier: number, rnd: () => number = Math.random): number => (1.7 + rnd() * 2.1) * (1 - 0.1 * Math.max(0, tier - 1));
/** 「いまだ！」の長さ。おさなくても まにあう */
export const BITE_S = 2.2;

export interface Fight {
  /** 糸の のこり（1 → 0 で つれる） */
  left: number;
  /** 糸の はり（1 で切れる） */
  tense: number;
  /** あばれているか・つぎに かわるまで */
  wild: boolean;
  turn: number;
  /** 強さ 0〜1 と、ひく速さ */
  strong: number;
  speed: number;
  t: number;
}
/** さおの力に対する、魚の強さ（0〜1）。どんな魚でも 釣れるように、上は止める */
export function toughness(f: Fish, tier: number, plus: number): number {
  const kind = KIND_BY_ID.get(f.k)!;
  const need = (kind.rank - 1) * 0.16 + (GLOWS[f.g]?.level ?? 0) * 0.07;
  return Math.max(0.05, Math.min(1, need + 0.18 - 0.09 * (tier - 1) - Math.min(0.35, plus * 0.012)));
}
export function newFight(f: Fish, tier: number, plus: number): Fight {
  const strong = toughness(f, tier, plus);
  return { left: 1, tense: 0.12, wild: false, turn: 1.1, strong, speed: 0.46 - 0.3 * strong, t: 0 };
}
/** 1コマ。pull は、まいている（押している）間 true。out は 'got' か 'cut' になったら終わり */
export function fightStep(s: Fight, pull: boolean, dt: number, rnd: () => number = Math.random): { s: Fight; out: 'got' | 'cut' | null } {
  let { left, tense, wild, turn } = s;
  turn -= dt;
  if (turn <= 0) {
    wild = !wild;
    turn = wild ? 0.7 + s.strong * 1.1 * (0.6 + rnd() * 0.8) : 1.5 - s.strong * 0.6 + rnd() * 0.8;
  }
  if (pull) {
    left -= s.speed * (wild ? 0.3 : 1) * dt;
    tense += (wild ? 0.34 + 0.62 * s.strong : -0.12) * dt;
  } else {
    left += (wild ? 0.05 : 0.015) * s.strong * dt;
    tense -= 0.95 * dt;
  }
  tense = Math.max(0, tense);
  const next = { ...s, left: Math.max(0, Math.min(1, left)), tense: Math.min(1, tense), wild, turn, t: s.t + dt };
  return { s: next, out: next.left <= 0 ? 'got' : tense >= 1 ? 'cut' : null };
}

// ===== つれたとき =====

const RANK_KAKERA = [0, 0.3, 0.5, 0.8, 1.4, 2.7] as const;
const LEVEL_KAKERA = [1, 1.5, 2, 3.5, 6, 9, 15, 30] as const;
/** 魚1ぴきで もらえる かけら（あなの深さに合わせて ふえる） */
export const fishKakera = (f: Pick<Fish, 'k' | 'g'>, m: Reach): number =>
  Math.ceil(RANK_KAKERA[KIND_BY_ID.get(f.k)?.rank ?? 1] * LEVEL_KAKERA[GLOWS[f.g]?.level ?? 0] * floorScale(reachOf(m)));

/** ずかんの ごほうび: しゅるいの数ごとに、せっけいず（bp）か ひらめき */
export interface BookStep { at: number; bp?: string; idea?: number }
export const BOOK_STEPS: readonly BookStep[] = [
  { at: 3, bp: 'suisou' }, { at: 5, idea: 2 }, { at: 8, bp: 'suizokukan' }, { at: 11, idea: 2 }, { at: 14, bp: 'tonneru' }, { at: 17, idea: 2 }, { at: 20, bp: 'pool' }, { at: 24, idea: 2 },
  { at: 28, bp: 'oosuisou' }, { at: 34, idea: 3 }, { at: 40, bp: 'kinfun' }, { at: 48, idea: 3 }, { at: 56, idea: 4 }, { at: 65, idea: 8 },
  // うみの そこの 魚が ふえた分（v6.5）
  { at: 72, idea: 4 }, { at: FISH_KINDS.length, idea: 8 },
];
export const stepFor = (bp: string): number | undefined => BOOK_STEPS.find(s => s.bp === bp)?.at;
export const nextStep = (t: Tsuri): BookStep | undefined => BOOK_STEPS.find(s => s.at > kindsOf(t));

export interface Landed {
  t: Tsuri;
  items: Items;
  idea: number;
  /** はじめての しゅるい・はじめての かがやき・大きさの新記録 */
  fresh: boolean;
  shine: boolean;
  record: boolean;
  /** いま ひらいた ごほうび */
  steps: BookStep[];
}
/** あみで すくった魚の かけらは、つった魚の 4ぶんの1（つぎつぎ すくえるので） */
export const NET_SHARE = 0.25;
/** 魚を ずかんに入れて、もらえる物を数える。n は つれた数（2ひき つれることがある）。net は あみで すくったとき */
export function landFish(t: Tsuri, f: Fish, m: Reach, n = 1, net = false): Landed {
  const old = t.book[f.k];
  const fresh = !old;
  const shine = !hasGlow(t, f.k, f.g);
  const record = !!old && f.cm > old[1];
  const level = GLOWS[f.g].level;
  const book = { ...t.book, [f.k]: [(old?.[0] ?? 0) + n, Math.max(old?.[1] ?? 0, f.cm), (old?.[2] ?? 0) | (1 << f.g)] as [number, number, number] };
  // つづけて出ないときの おぎない（dry・dull）は、つりざおだけの物
  const next: Tsuri = net ? { ...t, book } : { ...t, book, n: t.n + 1, dry: level >= 3 ? 0 : t.dry + 1, dull: level >= 5 ? 0 : t.dull + 1 };
  const kinds = kindsOf(next);
  const steps = BOOK_STEPS.filter((s, i) => i >= t.got && s.at <= kinds);
  next.got = t.got + steps.length;
  const kakera = Math.ceil(fishKakera(f, m) * n * (shine ? 2 : 1) * (net ? NET_SHARE : 1));
  return { t: next, items: { sakana: n * (f.cm >= 100 ? 2 : 1), kakera }, idea: steps.reduce((s, q) => s + (q.idea ?? 0), 0), fresh, shine, record, steps };
}

/** 大きさの読み方 */
export function cmText(cm: number): string {
  if (cm < 100) return `${Math.round(cm)}センチ`;
  if (cm < 100000) { const m = cm / 100; return `${m < 10 ? Math.round(m * 10) / 10 : Math.round(m)}メートル`; }
  return `${Math.round(cm / 10000) / 10}キロメートル`;
}

// ===== すいそうに見せる魚 =====

const worth = (f: { k: string; g: number }): number => GLOWS[f.g].level * 10 + (KIND_BY_ID.get(f.k)?.rank ?? 1) * 4;
/** すいそうに入れる順の魚: えらんだ魚が先、のこりは めずらしい順。同じ しゅるいばかりに ならないように まぜる */
export function display(t: Tsuri, max: number): { k: string; g: number }[] {
  const picks = t.show.map(readKey).filter((f): f is { k: string; g: number } => !!f && hasGlow(t, f.k, f.g));
  const seen = new Set(picks.map(fishKey));
  const rest = Object.entries(t.book).flatMap(([k, r]) => {
    const mine = GLOWS.map((_, g) => ({ k, g })).filter(f => (r[2] & (1 << f.g)) && !seen.has(fishKey(f))).sort((a, b) => worth(b) - worth(a));
    // しゅるいごとに、いちばん めずらしい物から。2ひきめからは 後ろへ
    return mine.map((f, i) => ({ f, w: worth(f) - i * 45 }));
  });
  rest.sort((a, b) => b.w - a.w || (a.f.k < b.f.k ? -1 : 1));
  return [...picks, ...rest.map(q => q.f)].slice(0, max);
}
/** 朝に来る おきゃくさんの数。room は、すいそう ぜんぶに入る魚の数 */
export function visitors(t: Tsuri, room: number): number {
  if (room <= 0) return 0;
  return Math.min(60, display(t, Math.min(room, SHOW_MAX * 2)).reduce((s, f) => s + 1 + Math.floor(GLOWS[f.g].level / 2), 0));
}
/** おきゃくさんが 置いていく かけら */
export const visitKakera = (people: number, m: Reach): number => (people <= 0 ? 0 : Math.ceil(people * 0.35 * floorScale(reachOf(m))));
