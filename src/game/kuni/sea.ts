// くにづくり: うみの ちず（島の ならび・見つける・つなぐ・よその国）と、国の大きさの決まり。画面や描画には依存しない。
// - 海図は、1マスが島1つの箱（96×96）。家の島が (0, 0) で、どの方向へも きりが無い。
// - 数の大きさは mugen.ts と同じ割合で増やす（島が16つ ふえるごとに 10倍）。だから、いくつ見つけても「もうすこしで つぎの島」が続く。
import { floorScale, p10 } from './mugen';
import { BLOCK_BY_ID, bid } from './blocks';
import type { Items } from './blocks';
import type { Change } from './blueprints';
import { D, H, SEA, W, hash2, idx } from './world';
import type { World } from './world';
import { ISLES, ISLE_GEN, ISLE_KINDS, isIsleKind } from './isles';
import type { IsleKind } from './isles';
import { FOOD } from './nation';
import type { Census } from './nation';

export const HOME = 'home';
/** この段（むら）になるか、この章まで進むと、海へ出られる */
export const SEA_RANK = 1;
export const SEA_CHAPTER = 3;

/** 島ごとに覚えておく調べ（その島を開いていない間も、国ぜんぶの数に足す） */
export interface Tally { homes: number; tanbo: number; ikesu: number; lamps: number; noren: number; ishigaki: number; kinB: number; flag: number; dai: boolean; kama: boolean; area: number; tank: number; /** 使っている まぜブロックの番号の所 */ mix: number[] }
export const NO_TALLY: Tally = { homes: 0, tanbo: 0, ikesu: 0, lamps: 0, noren: 0, ishigaki: 0, kinB: 0, flag: 0, dai: false, kama: false, area: 0, tank: 0, mix: [] };

export interface Land {
  id: string;
  gx: number;
  gz: number;
  /** 'home' は家の島と同じ作り方（家の島・家族の くに） */
  kind: IsleKind | 'home';
  seed: number;
  gen: number;
  /** 何番目に見つけたか（かかる かけらの もと） */
  no: number;
  /** ひろげた数・まちの だん */
  size: number;
  town: number;
  /** よその国なら、その種類。asks は かなえた おねがいの数（FRIEND_ASKS で なかよし） */
  folk: FolkKind | '';
  asks: number;
  /** 島の中身の印。中身を書きかえて保存するたびに変わる（この端末・クラウドの どちらが いまの中身かを見分ける） */
  tag: string;
  sum: Tally;
  /** 家族の くに（同じ端末でログインしている別のアカウント）。中身は、その人の保存から読む */
  uid?: string;
  name?: string;
  flag?: string;
}

/** つながり: 1 はし・2 しんかんせん。名前は「西か北の島のマス + 向き」 */
export type Links = Record<string, number>;
/** 向き: 東・南・西・北 */
export type Side = 0 | 1 | 2 | 3;
export const SIDES: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const back = (s: Side): Side => ((s + 2) % 4) as Side;
export function linkKey(gx: number, gz: number, side: Side): string {
  const [x, z] = side === 2 ? [gx - 1, gz] : side === 3 ? [gx, gz - 1] : [gx, gz];
  return `${x},${z},${side % 2 ? 'z' : 'x'}`;
}
export const LINK_NAMES = ['ふね', 'おおはし', 'しんかんせん'] as const;

export const landAt = (lands: readonly Land[], gx: number, gz: number): Land | undefined => lands.find(l => l.gx === gx && l.gz === gz);
export const homeLand = (seed: number): Land => ({ id: HOME, gx: 0, gz: 0, kind: 'home', seed, gen: 1, no: 0, size: 0, town: 0, folk: '', asks: 0, tag: '', sum: NO_TALLY });
/** まだ雲の中のマス（見つけた島のとなり） */
export function clouds(lands: readonly Land[]): [number, number][] {
  const out = new Map<string, [number, number]>();
  for (const l of lands) for (const [dx, dz] of SIDES) { const [x, z] = [l.gx + dx, l.gz + dz]; if (!landAt(lands, x, z)) out.set(`${x},${z}`, [x, z]); }
  return [...out.values()];
}

// ===== よその国 =====

export type FolkKind = 'neko' | 'pengin' | 'tanuki' | 'usagi' | 'kappa' | 'kani';
export interface Folk {
  name: string;
  kind: IsleKind;
  /** 体の色（textures.PAL の番号）と顔の絵 */
  fur: number;
  face: 'face_cat' | 'face_pengin' | 'face_tanuki' | 'face_usagi' | 'face_kappa' | 'face_kani';
  /** ことばの おわり */
  end: string;
  asks: readonly { key: string; n: number }[];
  gift: Items;
}
export const FOLKS: Record<FolkKind, Folk> = {
  neko: { name: 'ねこの くに', kind: 'sakura', fur: 7, face: 'face_cat', end: 'ニャ', asks: [{ key: 'sakana', n: 3 }, { key: 'kami', n: 6 }, { key: 'yakizakana', n: 4 }], gift: { sakana: 12, sakura_nae: 6, kin: 2 } },
  pengin: { name: 'ペンギンの くに', kind: 'yuki', fur: 3, face: 'face_pengin', end: 'ペン', asks: [{ key: 'sakana', n: 5 }, { key: 'ishi', n: 20 }, { key: 'nuno', n: 6 }], gift: { koori: 24, ruri: 8, kin: 3 } },
  tanuki: { name: 'たぬきの くに', kind: 'momiji', fur: 30, face: 'face_tanuki', end: 'ポン', asks: [{ key: 'happa', n: 12 }, { key: 'onigiri', n: 5 }, { key: 'dango', n: 4 }], gift: { momiji_nae: 8, kinoko: 12, kin: 4 } },
  usagi: { name: 'うさぎの くに', kind: 'okashi', fur: 31, face: 'face_usagi', end: 'ピョン', asks: [{ key: 'hana', n: 8 }, { key: 'kome', n: 10 }, { key: 'dango', n: 6 }], gift: { konpeito: 20, choko: 20, kin: 4 } },
  kappa: { name: 'かっぱの くに', kind: 'minami', fur: 19, face: 'face_kappa', end: 'カッパ', asks: [{ key: 'suika', n: 3 }, { key: 'take', n: 12 }, { key: 'sakana', n: 8 }], gift: { sango: 12, hisui: 3, kin: 4 } },
  kani: { name: 'かにの くに', kind: 'sabaku', fur: 23, face: 'face_kani', end: 'カニ', asks: [{ key: 'suna', n: 30 }, { key: 'ishi', n: 30 }, { key: 'yakizakana', n: 5 }], gift: { sagan: 30, kin: 8, ruri: 6 } },
};
const FOLK_KINDS = Object.keys(FOLKS) as FolkKind[];
export const FRIEND_ASKS = 3;
export const isFriend = (l: Land): boolean => !l.folk || l.asks >= FRIEND_ASKS;
/** その国の いまの おねがい（何周めでも、すこしずつ多くなる） */
export function folkAsk(l: Land): { key: string; n: number } | null {
  if (!l.folk || l.asks >= FRIEND_ASKS) return null;
  const a = FOLKS[l.folk].asks[l.asks];
  return { key: a.key, n: a.n + Math.floor(l.no / 9) * 2 };
}
/** 自由に ほったり建てたりできる島か */
export const canBuild = (l: Land | undefined): boolean => !!l && !l.uid && isFriend(l);

/** no 番目に見つかる島（1 から）。2つめ・5つめ・8つめ…は、だれかが すんでいる国 */
export function nextIsle(no: number, seed: number, gx: number, gz: number): Pick<Land, 'kind' | 'folk' | 'seed' | 'gen'> {
  const own = 1 + Math.floor(hash2(seed, gx * 7 + 3, gz * 13 + 5) * 1e9);
  if (no % 3 === 2) { const folk = FOLK_KINDS[(Math.floor(no / 3) + (seed % FOLK_KINDS.length)) % FOLK_KINDS.length]; return { kind: FOLKS[folk].kind, folk, seed: own, gen: ISLE_GEN }; }
  // 12しゅるいを ひとまわりするまでは、同じ島が出ない
  const k = no - Math.floor((no + 1) / 3) - 1;
  return { kind: ISLE_KINDS[(k * 5 + (seed % ISLE_KINDS.length)) % ISLE_KINDS.length], folk: '', seed: own, gen: ISLE_GEN };
}
/** 島の名前。同じ名前が前にあれば 2・3… を付ける */
export function landName(l: Land, lands: readonly Land[], home: string): string {
  if (l.id === HOME) return home;
  if (l.name) return l.name;
  const base = l.folk ? FOLKS[l.folk].name : l.kind === 'home' ? home : ISLES[l.kind].name;
  const same = lands.filter(q => !q.name && q.id !== HOME && q.no < l.no && q.kind === l.kind && q.folk === l.folk).length;
  return same ? `${base} ${same + 1}` : base;
}

// ===== かかる かけら =====

/** 16島ごとに 10倍（mugen.PER_TEN と同じ比率） */
export const ISLE_PER_TEN = 16;
const scale = (no: number): number => p10(no / ISLE_PER_TEN);
/** no 番目の島を見つける */
export const exploreCost = (no: number): number => Math.ceil(8 * scale(no - 1));
export const growCost = (l: Land): number => Math.ceil((8 + l.size * 6) * scale(l.no) * (l.id === HOME ? 2 : 1));
export const townCost = (l: Land): number => Math.ceil((6 + l.town * 2.5) * scale(l.no));
/** つなぐ（to は 1 はし・2 しんかんせん） */
export const linkCost = (a: Land, b: Land, to: number): number => Math.ceil((to > 1 ? 40 : 12) * scale(Math.max(a.no, b.no)));

// ===== 国の大きさ =====

/** 自分の国に入っている島（家・見つけた島・なかよしの国・つないだ家族の くに） */
export const joined = (lands: readonly Land[]): Land[] => lands.filter(isFriend);
const TITLES = [[1, 'ひとつの しま'], [2, 'ふたごの しま'], [3, 'しまぐに'], [5, 'れっとう'], [8, 'ぐんとう'], [12, 'かいようこく'], [18, 'だいかいようこく'], [27, 'うみの おうこく'], [40, 'せかいの くに'], [60, 'ほしの くに'], [100, 'むげんの くに']] as const;
export const seaTitle = (n: number): string => [...TITLES].reverse().find(t => n >= t[0])?.[1] ?? TITLES[0][1];
export const nextTitle = (n: number): { at: number; name: string } | null => { const t = TITLES.find(q => q[0] > n); return t ? { at: t[0], name: t[1] } : null; };
export const territory = (lands: readonly Land[]): number => joined(lands).reduce((s, l) => s + l.sum.area, 0);

/** その島から出ている つながりの、いちばん良い段 */
export function linkOf(l: Land, links: Links): number {
  return Math.max(0, ...([0, 1, 2, 3] as const).map(s => links[linkKey(l.gx, l.gz, s)] ?? 0));
}
/** 1日ごとに、島じまから とどく物。まちが そだつほど・つながりが良いほど多い */
export function seaIncome(lands: readonly Land[], links: Links, best: number): { items: Items; kakera: number } {
  const items: Items = {};
  let kakera = 0;
  for (const l of joined(lands)) {
    if (l.uid || l.id === HOME) continue;
    const by = 1 + linkOf(l, links);
    kakera += (1 + l.town + l.size) * by;
    if (l.kind === 'home' || l.town < 1) continue;
    for (const [k, n] of Object.entries(ISLES[l.kind].gift)) items[k] = (items[k] ?? 0) + n * by * Math.min(20, 1 + Math.floor(l.town / 3));
  }
  return { items, kakera: Math.ceil(kakera * 0.5 * floorScale(Math.max(1, best))) };
}
/** るすばんの間に とどく回数（20分で 1回、12回まで） */
export const awayDays = (seen: number, now: number): number => (seen > 0 && now > seen ? Math.min(12, Math.floor((now - seen) / 1200000)) : 0);

export function tallyOf(c: Census, area: number, mix: number[]): Tally {
  return { homes: c.homes, tanbo: c.tanbo, ikesu: c.ikesu, lamps: c.lamps, noren: c.noren, ishigaki: c.ishigaki, kinB: c.kinB, flag: c.flag, dai: c.dai, kama: c.kama, area, tank: c.tank, mix };
}
/** いまいる島の調べ here に、ほかの島の分を足した、国ぜんぶの調べ。場所（homeAt など）は、いまいる島の分だけ。wish は すみたい ひとの数 */
export function wholeCensus(here: Census, lands: readonly Land[], at: string, wish = Infinity): Census {
  const c: Census = { ...here, wish };
  for (const l of joined(lands)) {
    if (l.id === at || l.uid) continue;
    const s = l.sum;
    c.homes += s.homes; c.futon += s.homes; c.tanbo += s.tanbo; c.ikesu += s.ikesu; c.lamps += s.lamps; c.noren += s.noren; c.ishigaki += s.ishigaki; c.kinB += s.kinB; c.tank += s.tank;
    c.flag = Math.max(c.flag, s.flag);
    c.dai ||= s.dai;
    c.kama ||= s.kama;
  }
  c.food = c.tanbo * FOOD.tanbo + c.ikesu * FOOD.ikesu;
  c.people = Math.min(c.homes, c.food, wish);
  return c;
}

// ===== はし =====

const BR = Object.fromEntries(['hinoki', 'saku_aka', 'shuiro', 'andon', 'senro', 'ishi', 'mizu'].map(k => [k, bid(k)])) as Record<string, number>;
/** 橋の線（東西は z = 48、南北は x = 48）と、はばの半分 */
export const LINE = 48;
const HALF = 2;
/** 橋げたの高さ（この上を歩く） */
export const DECK = SEA;

/** 線の上の u 番目（箱の端から 0,1,2…と内へ）・横へ v ずれた柱の場所 */
export function onLine(side: Side, u: number, v: number): [number, number] {
  return side === 0 ? [W - 1 - u, LINE + v] : side === 2 ? [u, LINE + v] : side === 1 ? [LINE + v, D - 1 - u] : [LINE + v, u];
}
/** 陸に着くまでの長さ（橋げたの数）。陸が無ければ、まんなかまで */
export function reach(w: World, side: Side): number {
  for (let u = 0; u < W / 2 - 2; u++) {
    const dry = [0, 1].every(k => { const [x, z] = onLine(side, u + k, 0); const b = BLOCK_BY_ID[w[idx(x, SEA - 1, z)]]; return !!b?.opaque && b.id !== BR.ishi; });
    if (dry) return u + 1;
  }
  return W / 2 - 3;
}
/**
 * となりへ つなぐ橋の、こちら側の半分（箱の端から陸まで）。to = 2 なら 線路も しく。
 * 建てた物のある所は よけて、空きと水と草花だけを書きかえる。
 */
export function bridgeCells(w: World, side: Side, to: number): Change[] {
  const out = new Map<number, Change>();
  const put = (x: number, y: number, z: number, b: number, hard = false) => {
    if (y < 1 || y >= H) return;
    const i = idx(x, y, z);
    const was = BLOCK_BY_ID[w[i]];
    if (!hard && was && was.shape !== 'cross' && was.shape !== 'liquid') return;
    if (w[i] !== b) out.set(i, { i, from: w[i], to: b });
  };
  const n = reach(w, side);
  for (let u = 0; u < n; u++) {
    for (let v = -HALF; v <= HALF; v++) {
      const [x, z] = onLine(side, u, v);
      put(x, DECK, z, BR.hinoki);
      if (Math.abs(v) === HALF && u < n - 1) put(x, DECK + 1, z, u % 12 === 6 ? BR.shuiro : BR.saku_aka);
      if (Math.abs(v) === HALF && u < n - 1 && u % 12 === 6) put(x, DECK + 2, z, BR.andon);
      // 橋げたの足
      if (Math.abs(v) === 1 && u % 8 === 3) for (let y = DECK - 1; y > 1; y--) { const b = BLOCK_BY_ID[w[idx(x, y, z)]]; if (b && b.shape !== 'liquid' && b.shape !== 'cross') break; put(x, y, z, BR.ishi); }
    }
    // くにざかいの 赤い門
    if (u === 1) {
      for (const v of [-HALF, HALF]) { const [x, z] = onLine(side, u, v); for (let y = DECK - 1; y <= DECK + 7; y++) put(x, y, z, BR.shuiro, y === DECK + 1); }
      for (let v = -HALF - 1; v <= HALF + 1; v++) { const [x, z] = onLine(side, u, v); put(x, DECK + 8, z, BR.shuiro); if (Math.abs(v) < HALF) put(x, DECK + 6, z, BR.shuiro); }
    }
  }
  if (to > 1) for (let u = 0; u < n + 4; u++) {
    const [x, z] = onLine(side, u, 0);
    const under = out.get(idx(x, DECK, z))?.to ?? w[idx(x, DECK, z)];
    if (BLOCK_BY_ID[under]?.opaque) put(x, DECK + 1, z, BR.senro);
  }
  return [...out.values()];
}
/** しんかんせんが とまる所（箱の端からの長さ） */
export const stationOf = (w: World, side: Side): number => reach(w, side) + 1;

// ===== 保存の読み戻し =====

export function cleanTally(v: unknown): Tally {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const mix = Array.isArray(o.mix) ? o.mix.filter((n): n is number => typeof n === 'number') : [];
  return { ...Object.fromEntries(Object.entries(NO_TALLY).map(([k, d]) => [k, typeof d === 'boolean' ? o[k] === true : typeof o[k] === 'number' && Number.isFinite(o[k]) ? Math.max(0, o[k] as number) : 0])), mix } as unknown as Tally;
}
/** 島の一覧。家の島は かならず先頭に1つ。読めない物・マスの重なる物は捨てる */
export function cleanLands(v: unknown, seed: number): Land[] {
  const out: Land[] = [homeLand(seed)];
  for (const q of Array.isArray(v) ? v : []) {
    if (!q || typeof q !== 'object') continue;
    const o = q as Record<string, unknown>;
    const int = (k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? Math.floor(o[k] as number) : 0);
    const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '');
    const land: Land = {
      id: str('id'), gx: int('gx'), gz: int('gz'), kind: isIsleKind(o.kind) ? o.kind : 'home', seed: int('seed'), gen: int('gen'), no: Math.max(0, int('no')),
      size: Math.max(0, int('size')), town: Math.max(0, int('town')), folk: str('folk') in FOLKS ? (str('folk') as FolkKind) : '', asks: Math.max(0, int('asks')), tag: str('tag'), sum: cleanTally(o.sum),
      ...(str('uid') ? { uid: str('uid'), name: str('name'), flag: str('flag') } : {}),
    };
    if (land.id === HOME) { out[0] = { ...out[0], size: land.size, town: land.town, sum: land.sum }; continue; }
    // 作り方の番号が知らない島は、化けないように開かない（一覧には残す）
    if (!/^[a-z0-9]{1,24}$/i.test(land.id) || (land.kind === 'home' && !land.uid) || out.some(l => l.id === land.id || (l.gx === land.gx && l.gz === land.gz))) continue;
    out.push(land);
  }
  return out;
}
export function cleanLinks(v: unknown): Links {
  const out: Links = {};
  for (const [k, n] of Object.entries(v && typeof v === 'object' ? v : {})) if (/^-?\d+,-?\d+,[xz]$/.test(k) && (n === 1 || n === 2)) out[k] = n;
  return out;
}
