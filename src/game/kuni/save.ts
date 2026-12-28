// くにづくり: 島1つ分の保存の形と、2つの島（この端末・クラウド）がずれたときの選び方。
import { BLOCK_BY_KEY, FOOD_BY_KEY, isItemKey } from './blocks';
import type { Items } from './blocks';
import { GEN, createWorld, decodeWorld, encodeWorld } from './world';
import type { World } from './world';
import { TOP_RANK } from './nation';
import { cleanFlag } from './basics';

export const DEFAULT_NAME = 'さかなの くに';
export const NAME_MAX = 10;
/** 手もとに並べる数 */
export const BAR = 9;
/** 二重に受け取らないように覚えておく、ポイントの引きかえの印の数 */
const TOKENS = 60;

export interface Nation {
  name: string;
  flag: string;
  seed: number;
  /** nation.RANKS の番号 */
  rank: number;
  items: Items;
  world: World;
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
  /** ねる所（めをさます所）。決めていなければ広場 */
  bed: [number, number, number] | null;
  /** ようかいを出すか */
  yokai: boolean;
  /** 受け取り済みの、ポイントの引きかえの印 */
  tokens: string[];
}

/** はじめに持っている物: 木を2本ほど切れば、ちいさな いえ と たんぼ が建つ（足りないのは丸太だけ。kuni.test.ts で確かめる） */
export const STARTER: Items = { maruta: 9, nendo: 26, suna: 16, kami: 4, nuno: 3, sekitan: 3, tsuchi: 12, happa: 6, ishi: 3, sakana: 2, onigiri: 3 };

export function createNation(seed: number, name: string, flag: string): Nation {
  return { ...createNationShell(name, flag, seed), items: { ...STARTER }, world: createWorld(seed), bar: ['maruta', 'onigiri', ...Array<string>(BAR - 2).fill('')] };
}

export function cleanName(name: string): string {
  const t = [...name.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('');
  return t || DEFAULT_NAME;
}

export function packNation(n: Nation): string {
  return JSON.stringify({ v: 2, gen: GEN, ...n, tokens: n.tokens.slice(-TOKENS), world: encodeWorld(n.world, n.seed) });
}

export function unpackNation(text: string | null): Nation | null {
  if (!text) return null;
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const items: Items = {};
    if (o.items && typeof o.items === 'object') {
      for (const [k, n] of Object.entries(o.items)) if (isItemKey(k) && num(n) > 0) items[k] = Math.floor(num(n));
    }
    const seed = num(o.seed, 1);
    const base = createNationShell(typeof o.name === 'string' ? o.name : '', o.flag, seed);
    // 作りかけのころの小さな島（v1）は、名前・旗・持ち物だけを持って、広い島で始める
    if (o.v === 1) return { ...base, items: { ...STARTER, ...items }, world: createWorld(seed) };
    if (o.gen !== GEN || typeof o.world !== 'string') return null;
    const world = decodeWorld(o.world, seed);
    if (!world) return null;
    const log: Record<string, number> = {};
    if (o.log && typeof o.log === 'object') for (const [k, n] of Object.entries(o.log)) if (num(n) > 0) log[k] = num(n);
    const bar = strs(o.bar).slice(0, BAR).map(k => (BLOCK_BY_KEY.has(k) || FOOD_BY_KEY.has(k) ? k : ''));
    const bed = Array.isArray(o.bed) && o.bed.length === 3 && o.bed.every(v => typeof v === 'number') ? (o.bed as [number, number, number]) : null;
    return {
      ...base, items, world, log, bed,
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
    };
  } catch {
    return null;
  }
}
function createNationShell(name: string, flag: unknown, seed: number): Omit<Nation, 'world'> {
  return { ...EMPTY, name: cleanName(name), flag: cleanFlag(flag), seed };
}
const EMPTY: Nation = {
  name: '', flag: '', seed: 1, rank: 0, items: {}, world: new Uint8Array(0), free: false, gathered: 0, placed: 0,
  chapter: 0, done: [], idea: 0, known: [], log: {}, bar: Array<string>(BAR).fill(''), bed: null, yokai: true, tokens: [],
};

/** この端末に残す控え。rev はもとにしたクラウドの番号、dirty はまだクラウドへ送れていない変更があるか */
export interface LocalSave {
  rev: number;
  dirty: boolean;
  data: string;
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

