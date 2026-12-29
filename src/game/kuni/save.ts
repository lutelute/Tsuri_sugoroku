// くにづくり: 保存の形と、2つの くに（この端末・クラウド）がずれたときの選び方。
// 保存は「本体」（名前・持ち物・家の島・島の一覧）と、「島の中身」（ほかの島 1つずつ）に分かれる。
// 島の中身には印（Land.tag）が付いていて、本体の一覧の印と同じ物だけが、いまの中身。
import { BLOCK_BY_KEY, FOOD_BY_KEY, isItemKey } from './blocks';
import type { Items } from './blocks';
import { GEN, createWorld, decodeDiff, decodeWorld, encodeDiff, encodeWorld } from './world';
import type { World } from './world';
import { TOP_RANK } from './nation';
import { cleanFlag } from './basics';
import { KAKERA_MAX, cleanMugen, newMugen } from './mugen';
import type { Mugen } from './mugen';
import { cleanTsuri, newTsuri } from './tsuri';
import type { Tsuri } from './tsuri';
import { HOME, cleanLands, cleanLinks, homeLand } from './sea';
import type { Land, Links } from './sea';
import { ISLE_GEN, createIsle } from './isles';
import { TOWN_PLANS } from './crew';

export const DEFAULT_NAME = 'さかなの くに';
export const NAME_MAX = 10;
/** 手もとに並べる数 */
export const BAR = 9;
/** 二重に受け取らないように覚えておく、ポイントの引きかえの印の数 */
const TOKENS = 60;
/** 保存の形の番号。これより大きい番号の保存は、この版では開かない（知らない中身を消さないため）。4 から、章の順と すみたい ひと、5 から、くにの釣りの ずかん が入った */
export const SAVE_V = 5;

export interface Nation {
  name: string;
  flag: string;
  seed: number;
  /** nation.RANKS の番号 */
  rank: number;
  items: Items;
  /** いまいる島の中身 */
  world: World;
  /** 見つけた島（先頭は家の島）・島どうしの つながり・いまいる島 */
  lands: Land[];
  links: Links;
  at: string;
  /** むげんの くら（くに になったら選べる。置いても減らない） */
  free: boolean;
  /** 拾った素材の合計・置いた数 */
  gathered: number;
  placed: number;
  /** ストーリー: いまの章（story.CHAPTERS の番号）・その章で かなえた おねがい */
  chapter: number;
  done: string[];
  /** ひらめき と、はつめいした物 */
  idea: number;
  known: string[];
  /** したことの数（story.did） */
  log: Record<string, number>;
  /** 手もとに並べた物（空きは ''） */
  bar: string[];
  /** ねる所（めをさます所）と、その島。決めていなければ広場 */
  bed: [number, number, number] | null;
  bedAt: string;
  /** じぶんの いえが ある島 */
  homeOn: string;
  /** ようかいを出すか */
  yokai: boolean;
  /** 受け取り済みの、ポイントの引きかえの印 */
  tokens: string[];
  /** どうぐの きょうか・じぶんの いえ・むげんの あな・まぜまぜ */
  mugen: Mugen;
  /** いままでに釣った さかなの しゅるい（ずかんの数。へらない） */
  fish: number;
  /** さかなの数に かかわらず すむ ひと（v6.2 までの くにに いた人数。-1 は まだ数えていない） */
  base: number;
  /** まちづくりで建てたことのある物（crew.TOWN_PLANS の名前） */
  plans: string[];
  /** v6.2 までの章の順で進んでいる（story.chaptersOf） */
  old: boolean;
  /** くにの釣りの ずかん（すごろくの図鑑とは べつ） */
  tsuri: Tsuri;
  /** ほかの端末のすごろくで拾って、アカウントの袋（累計）から受け取り済みの数 */
  got: Items;
}

/** はじめに持っている物: 木を2本切れば、はっぱの テントが建つ。いえは まだ建たない（かわら・だいくさんが要る。kuni.test.ts で確かめる） */
export const STARTER: Items = { maruta: 2, happa: 4, nuno: 2, sekitan: 2, sakana: 1, onigiri: 3 };

export function createNation(seed: number, name: string, flag: string): Nation {
  return { ...createNationShell(name, flag, seed), items: { ...STARTER }, world: createWorld(seed), bar: ['maruta', 'onigiri', ...Array<string>(BAR - 2).fill('')] };
}

export function cleanName(name: string): string {
  const t = [...name.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('');
  return t || DEFAULT_NAME;
}

/** 本体の文字。home は家の島の中身（いまいる島が家の島なら n.world と同じ） */
export function packNation(n: Nation, home: World = n.world): string {
  return JSON.stringify({ v: SAVE_V, gen: GEN, ...n, tokens: n.tokens.slice(-TOKENS), world: encodeWorld(home, n.seed) });
}
/** もっと新しい版で作った保存か（開かずに、ページの読み直しを頼む） */
export function isNewer(text: string | null | undefined): boolean {
  try {
    const o = JSON.parse(text ?? 'null') as { v?: unknown; gen?: unknown } | null;
    return !!o && ((typeof o.v === 'number' && o.v > SAVE_V) || (typeof o.gen === 'number' && o.gen > GEN));
  } catch {
    return false;
  }
}

/** 島の中身の文字と、その印 */
export interface IsleText { tag: string; data: string }
const bases = new Map<string, World>();
/** もとの地形（読むだけ）。続けて使うので、さいごの2つだけ持っておく */
function isleBase(l: Pick<Land, 'kind' | 'seed'>): World {
  const key = `${l.kind}:${l.seed}`;
  let b = bases.get(key);
  if (!b) {
    b = l.kind === 'home' ? createWorld(l.seed) : createIsle(l.kind, l.seed);
    if (bases.size > 1) bases.delete(bases.keys().next().value!);
    bases.set(key, b);
  }
  return b;
}
export const freshIsle = (l: Pick<Land, 'kind' | 'seed'>): World => isleBase(l).slice();
export const packIsle = (l: Land, w: World): IsleText => ({ tag: l.tag, data: encodeDiff(w, isleBase(l)) });
export const unpackIsle = (l: Land, data: string): World | null => (l.gen === ISLE_GEN ? decodeDiff(data, isleBase(l)) : null);
export function asIsleText(v: unknown): IsleText | null {
  const o = v as Partial<IsleText> | null;
  return o && typeof o === 'object' && typeof o.tag === 'string' && typeof o.data === 'string' ? { tag: o.tag, data: o.data } : null;
}
let tags = 0;
/** 新しい印。別の端末の印とも重ならない */
export const newTag = (): string => `${Date.now().toString(36)}${(++tags).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export function unpackNation(text: string | null): Nation | null {
  if (!text) return null;
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const items: Items = {};
    if (o.items && typeof o.items === 'object') {
      for (const [k, n] of Object.entries(o.items)) if (isItemKey(k) && num(n) > 0) items[k] = Math.min(KAKERA_MAX, Math.floor(num(n)));
    }
    const seed = num(o.seed, 1);
    const base = createNationShell(typeof o.name === 'string' ? o.name : '', o.flag, seed);
    // 作りかけのころの小さな島（v1）は、名前・旗・持ち物だけを持って、広い島で始める
    if (o.v === 1) return { ...base, items: { ...STARTER, ...items }, world: createWorld(seed) };
    if (o.gen !== GEN || typeof o.world !== 'string' || num(o.v) > SAVE_V) return null;
    const world = decodeWorld(o.world, seed);
    if (!world) return null;
    const counts = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter((e): e is [string, number] => num(e[1]) > 0));
    const log = counts(o.log);
    const bar = strs(o.bar).slice(0, BAR).map(k => (BLOCK_BY_KEY.has(k) || FOOD_BY_KEY.has(k) ? k : ''));
    const bed = Array.isArray(o.bed) && o.bed.length === 3 && o.bed.every(v => typeof v === 'number') ? (o.bed as [number, number, number]) : null;
    const lands = cleanLands(o.lands, seed);
    const landId = (v: unknown) => (typeof v === 'string' && lands.some(l => l.id === v) ? v : HOME);
    return {
      ...base, items, world, log, bed, lands, links: cleanLinks(o.links), at: landId(o.at), bedAt: landId(o.bedAt), homeOn: landId(o.homeOn),
      rank: Math.max(0, Math.min(TOP_RANK, Math.floor(num(o.rank)))),
      free: o.free === true,
      gathered: num(o.gathered),
      placed: num(o.placed),
      chapter: Math.max(0, Math.floor(num(o.chapter))),
      done: strs(o.done),
      idea: Math.max(0, Math.floor(num(o.idea))),
      known: strs(o.known),
      bar: [...bar, ...Array<string>(BAR - bar.length).fill('')],
      yokai: o.yokai !== false,
      tokens: strs(o.tokens),
      mugen: cleanMugen(o.mugen),
      got: counts(o.got),
      tsuri: cleanTsuri(o.tsuri),
      fish: Math.floor(num(o.fish)),
      base: num(o.v) < 4 ? -1 : Math.floor(num(o.base)),
      plans: strs(o.plans).filter(k => k in TOWN_PLANS),
      old: num(o.v) < 4 ? num(o.chapter) === 1 || num(o.chapter) === 2 : o.old === true,
    };
  } catch {
    return null;
  }
}
function createNationShell(name: string, flag: unknown, seed: number): Omit<Nation, 'world'> {
  return { ...EMPTY, mugen: newMugen(), tsuri: newTsuri(), name: cleanName(name), flag: cleanFlag(flag), seed, lands: [homeLand(seed)] };
}
const EMPTY: Nation = {
  name: '', flag: '', seed: 1, rank: 0, items: {}, world: new Uint8Array(0), free: false, gathered: 0, placed: 0,
  chapter: 0, done: [], idea: 0, known: [], log: {}, bar: Array<string>(BAR).fill(''), bed: null, bedAt: HOME, homeOn: HOME, yokai: true, tokens: [], mugen: newMugen(), got: {}, fish: 0, base: 0, plans: [], old: false, tsuri: newTsuri(),
  lands: [], links: {}, at: HOME,
};

/** この端末に残す控え。rev はもとにしたクラウドの番号、dirty はまだクラウドへ送れていない変更があるか */
export interface LocalSave {
  rev: number;
  dirty: boolean;
  data: string;
  /** クラウドにある島の中身の印（島の id ごと） */
  sent?: Record<string, string>;
}

export type SyncPick = 'local' | 'cloud' | 'conflict';

/**
 * この端末の島とクラウドの島のどちらで続けるか。
 * - クラウドが進んでいなければ、この端末の島（送れていない変更もここにある）
 * - クラウドだけ進んでいれば、クラウドの島
 * - 両方で別々に作っていたら conflict（クラウドで続け、この端末の分は控えに残して、あとで選べるようにする）
 */
export function pickSave(local: LocalSave | null, cloudRev: number | null): SyncPick {
  if (cloudRev === null) return 'local';
  if (!local) return 'cloud';
  if (cloudRev === local.rev) return 'local';
  return local.dirty ? 'conflict' : 'cloud';
}

