// くにづくり: うみの そこ。もぐって探検する海を、種と ふかさの数から作る（島の地形とは別の世界。保存しない）。
// - 形は むげんの あな（Pit）と同じ入れ物。ストアと画面は、sea が付いているかで見分ける。
// - マスの空気が「水」。泳いで動くので、行けない所ができないように作り、できあがりを swimmable で確かめる。
// - しんじゅがいを ぜんぶ ひらくと うずしおが まわり、つぎの ふかさへ行ける。3つごとに ぬし がいて、3かい さわると なかよくなる。
// 保存しないので、作り方はいつ変えてもよい（島の GEN とは関係がない）。
import { mulberry32 } from '../../utils/random';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import type { Items } from './blocks';
import { GLOWS, KIND_BY_ID, TOP_LEVEL } from './fishArt';
import { PER_TEN, floorScale, p10, power } from './mugen';
import type { Pit, PitLook } from './pit';
import { glowWeights } from './tsuri';
import { ryuguju } from './umiWorks';
import { D, SIZE, W, at, idx, posOf } from './world';
import type { World } from './world';

type V3 = [number, number, number];

export interface SeaTheme extends PitLook {
  /** 底のすな・まだら・いわ・いわのもよう */
  sand: string;
  patch: string;
  rock: string;
  vein: string;
  /** 底に生える物 */
  deco: readonly string[];
  /** 底や いわに付く明かり */
  lamps: readonly string[];
  /** せの高い かいそうの数 */
  kelp: number;
  /** 上のほうの水の色と、日の光のとどき方（0〜1） */
  up: V3;
  sun: number;
  /** むれで泳ぐ魚・1ぴきでいる魚・ぬし */
  school: readonly string[];
  lone: readonly string[];
  nushi: string;
  /** 目じるしの大きな物 */
  mark: 'sango' | 'mori' | 'fune' | 'yami' | 'ryugu' | 'koori' | 'hi';
}
/** 3つごとに変わる海。ひとまわりしたら、底と明かりの組み合わせをずらす */
export const SEAS: readonly SeaTheme[] = [
  { id: 'u_sango', name: 'さんごの うみ', mark: 'sango', sand: 'suna', patch: 'sango_b', rock: 'sango_b', vein: 'iro_momo', deco: ['sango', 'sango_ao', 'kaisou', 'sango'], lamps: ['kurage'], kelp: 5, glow: [1, 0.96, 0.8], fog: [0.10, 0.47, 0.62], up: [0.50, 0.88, 0.94], sun: 1,
    school: ['chocho', 'kuma', 'hagi', 'aji'], lone: ['tatsu', 'umigame', 'mendako', 'manta', 'tai', 'fugu'], nushi: 'jinbe' },
  { id: 'u_mori', name: 'こんぶの もり', mark: 'mori', sand: 'suna', patch: 'kokeishi', rock: 'kokeishi', vein: 'ishi', deco: ['kaisou', 'kaisou', 'sango_ao'], lamps: ['kurage', 'hikari_kinoko'], kelp: 70, glow: [0.94, 1.04, 0.72], fog: [0.05, 0.33, 0.35], up: [0.42, 0.80, 0.62], sun: 0.82,
    school: ['kamasu', 'aji', 'iwashi', 'saba'], lone: ['tatsu', 'utsubo', 'oumu', 'tako', 'umigame', 'buri'], nushi: 'sennen' },
  { id: 'u_fune', name: 'しずんだ ふねの うみ', mark: 'fune', sand: 'suna', patch: 'ishi', rock: 'ishi', vein: 'mikage', deco: ['kaisou', 'sango', 'taru', 'hako'], lamps: ['kurage', 'andon'], kelp: 14, glow: [1.1, 0.92, 0.66], fog: [0.05, 0.23, 0.39], up: [0.24, 0.55, 0.74], sun: 0.62,
    school: ['saba', 'kamasu', 'ishidai'], lone: ['utsubo', 'nokogiri', 'manta', 'maguro', 'oumu', 'manbou'], nushi: 'daiou' },
  { id: 'u_yami', name: 'くらやみの うみ', mark: 'yami', sand: 'kuroishi', patch: 'mikage', rock: 'kuroishi', vein: 'suishou_b', deco: ['hikari_kinoko', 'suishou'], lamps: ['kurage', 'suishou_b'], kelp: 0, glow: [0.56, 0.9, 1.3], fog: [0.018, 0.052, 0.135], up: [0.035, 0.10, 0.27], sun: 0.08,
    school: ['hotaru', 'kurione', 'kinme'], lone: ['ankou', 'mendako', 'kaguya', 'yokurage', 'oumu', 'tsuki'], nushi: 'ryugu' },
  { id: 'u_ryugu', name: 'りゅうぐう', mark: 'ryugu', sand: 'suna', patch: 'iro_momo', rock: 'mikage', vein: 'sango_b', deco: ['sango', 'sango_ao', 'kaisou', 'suishou'], lamps: ['kurage', 'shinju_b'], kelp: 10, glow: [1.14, 0.9, 0.86], fog: [0.10, 0.27, 0.49], up: [0.60, 0.66, 0.92], sun: 0.76,
    school: ['chocho', 'sakuradai', 'kinme', 'hagi'], lone: ['otohime', 'kaguya', 'nishiki', 'tatsu', 'suitatsu', 'manta'], nushi: 'ryujin' },
  { id: 'u_koori', name: 'こおりの うみ', mark: 'koori', sand: 'yuki', patch: 'koori', rock: 'koori', vein: 'iro_shiro', deco: ['suishou'], lamps: ['kurage', 'suishou_b'], kelp: 0, glow: [0.82, 1, 1.2], fog: [0.25, 0.53, 0.72], up: [0.56, 0.78, 0.93], sun: 0.9,
    school: ['kurione', 'wakasagi', 'koori'], lone: ['sake', 'kaguya', 'iruka', 'nokogiri', 'kesshou', 'manbou'], nushi: 'kujira' },
  { id: 'u_hi', name: 'ひの うみ', mark: 'hi', sand: 'kuroishi', patch: 'magma', rock: 'kuro_renga', vein: 'magma', deco: ['suishou'], lamps: ['magma', 'hikari_b'], kelp: 0, glow: [1.36, 0.7, 0.4], fog: [0.27, 0.085, 0.075], up: [0.62, 0.25, 0.13], sun: 0.3,
    school: ['maguma', 'kinme', 'hinoko'], lone: ['yougani', 'higoi', 'utsubo', 'coela', 'ankou', 'nokogiri'], nushi: 'enryu' },
];
/** 1つの海が つづく ふかさ */
export const PER_SEA = 3;
export function seaOf(depth: number): SeaTheme {
  const n = Math.floor((depth - 1) / PER_SEA);
  const t = SEAS[n % SEAS.length];
  const lap = Math.floor(n / SEAS.length);
  if (!lap) return t;
  const f = SEAS[(n + lap * 3) % SEAS.length];
  return { ...t, sand: f.sand, patch: f.patch, deco: f.deco, glow: f.glow, fog: f.fog, up: f.up, sun: f.sun };
}
export const isNushiDepth = (depth: number): boolean => depth % PER_SEA === 0;
/** ぬしと なかよくなるのに さわる数 */
export const TOUCHES = 3;
/** はじめられる ふかさ: 1と、着いたことのある海の はじめ */
export function startDepths(deep: number): number[] {
  const out = [1];
  for (let d = 1 + PER_SEA; d <= deep; d += PER_SEA) out.push(d);
  return out;
}

/** 泳いでいる魚の ひとまとまり */
export interface Shoal { k: string; g: number; n: number; cm: number; x: number; y: number; z: number }
export interface Sea {
  look: SeaTheme;
  /** あわの わきでる所（ここで いきが もどる） */
  vents: V3[];
  /** しんじゅがい・たからばこ のマス */
  shells: number[];
  chest: number;
  nushi: { k: string; cm: number } | null;
  /** サメと、しびれくらげ（ようかいを出さない くにでは いない） */
  sharks: V3[];
  jellies: V3[];
  shoals: Shoal[];
  /** 柱ごとの、いちばん高い かたい所（魚が よける） */
  tops: Uint8Array;
}
export interface Dive extends Pit { sea: Sea }

/** 泳げる広さと高さ */
const X0 = 12;
const X1 = 83;
export const SEA_LID = 46;
const BASE = 9;
/** うずしおの広さ */
export const WHIRL_R = 2.4;

// ===== いき =====

const TIER_AIR = [0, 1, 2, 4, 8] as const;
/** いきが つづく秒数。かぶとの つよさと 海の ふかさの比で決まる（どちらも同じ割合で増える） */
export function airOf(depth: number, tier: number, plus: number): number {
  if (tier < 1) return 0;
  const s = Math.log10(TIER_AIR[Math.min(4, tier)]) + (Math.log10(power(plus)) - Math.log10(floorScale(depth))) * (PER_TEN / 5);
  return Math.max(6, Math.min(240, 80 * 10 ** (0.4 * s)));
}
/** あわで もどる速さ（1秒に、ぜんぶの何分の1か） */
export const VENT_RATE = 0.55;
/** サメ・しびれくらげに ぶつかると へる いき（ぜんぶの何分の1か） */
export const BUMP = { shark: 0.14, jelly: 0.07, calm: 0.4 } as const;
/** 泳ぐ速さと、あみの とどく所 */
export const swimSpeed = (swift: boolean): number => (swift ? 7.2 : 5.8);
export const NET = { reach: 7, wide: 9 } as const;

// ===== もらえる物 =====

/** 貝1つ・海を ぬけたとき・たからばこ の かけら。あなより すこし少ない（けがを しないので） */
export const shellKakera = (depth: number): number => Math.ceil(1.4 * floorScale(depth));
export const seaKakera = (depth: number): number => Math.ceil((isNushiDepth(depth) ? 9 : 3) * floorScale(depth));
export const chestKakera = (depth: number): number => Math.ceil(2.5 * floorScale(depth));
/** 貝から出る しんじゅ */
export const pearls = (depth: number): number => 1 + Math.min(3, Math.floor(depth / 6));
export function seaLoot(depth: number, rnd: () => number): Items {
  const all: Items[] = [{ shinju: 2, tetsu: 3 }, { shinju: 3, sango_ao: 4 }, { shinju: 3, ruri: 5 }, { shinju: 4, kin: 3 }, { shinju: 4, hisui: 2 }, { shinju: 5, kongou: 2 }];
  return all[Math.min(all.length - 1, Math.floor(rnd() * 2) + Math.floor(depth / 4))];
}

/** その ふかさに いる ぬしの魚（いなければ null） */
export const nushiOf = (depth: number): string | null => (isNushiDepth(depth) ? seaOf(depth).nushi : null);

/** ふねで ひろう ながれもの。拾うたびに、どれか1つ */
export const DRIFTS = [
  { id: 'taru', name: 'ながれた たる', loot: [{ ita: 8 }, { nuno: 2, take: 4 }, { kome: 4 }] },
  { id: 'hako', name: 'ながれた はこ', loot: [{ ishi: 12 }, { sekitan: 5 }, { tetsu: 2 }, { glass: 4 }] },
  { id: 'bin', name: 'てがみの びん', loot: [{ kakera: 1, kami: 2 }, { kakera: 2 }, { shinju: 1 }] },
] as const satisfies readonly { id: string; name: string; loot: readonly Items[] }[];
export type DriftId = (typeof DRIFTS)[number]['id'];
/** かけらだけは、海の深さ（mugen.deep）に合わせて ふえる */
export function driftLoot(id: DriftId, deep: number, rnd: () => number = Math.random): Items {
  const all: readonly Items[] = DRIFTS.find(d => d.id === id)!.loot;
  const got = { ...all[Math.floor(rnd() * all.length)] };
  if (got.kakera) got.kakera = Math.ceil(got.kakera * floorScale(Math.max(1, deep)));
  return got;
}

// ===== 魚 =====

const cmOf = (k: string, rnd: () => number): number => { const q = rnd(); return Math.max(1, Math.round(KIND_BY_ID.get(k)!.cm * (0.7 + q * q * 0.9))); };
/** その海の魚。むれは ふつうの色、1ぴきでいる魚は ときどき かがやく */
function shoalsOf(t: SeaTheme, luck: number, rnd: () => number, spot: () => V3): Shoal[] {
  const out: Shoal[] = [];
  const add = (k: string, g: number, n: number) => { const [x, y, z] = spot(); out.push({ k, g, n, cm: cmOf(k, rnd), x, y, z }); };
  for (let i = 0; i < 5; i++) add(t.school[(i + Math.floor(rnd() * t.school.length)) % t.school.length], 0, 4 + Math.floor(rnd() * 3));
  const w = glowWeights(luck);
  const total = w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 11; i++) {
    const pool = t.lone.map(k => ({ k, w: 6 - KIND_BY_ID.get(k)!.rank }));
    let r = rnd() * pool.reduce((s, q) => s + q.w, 0);
    const k = pool.find(q => (r -= q.w) <= 0)?.k ?? t.lone[0];
    let q = rnd() * total;
    let lv = 0;
    while (lv < TOP_LEVEL && (q -= w[lv]) > 0) lv++;
    const list = GLOWS.map((g, n) => [g.level, n]).filter(v => v[0] === lv);
    add(k, list[Math.floor(rnd() * list.length)][1], 1);
  }
  return out;
}

// ===== 地形 =====

const HOLLOW = (w: World, x: number, y: number, z: number): boolean => (BLOCK_BY_ID[at(w, x, y, z)]?.solid ?? 0) === 0;

export interface DiveOpt { yokai?: boolean; /** めずらしい魚の出やすさ（tsuri.luckOf） */ luck?: number }
/** その種・その ふかさの海。泳いで行けない物ができた並びは使わず、つぎの並びで作り直す */
export function createDive(depth: number, seed: number, o: DiveOpt = {}): Dive {
  for (let t = 0; ; t++) {
    const p = sink(depth, seed + t * 7717, o);
    if (t > 20 || swimmable(p)) return p;
  }
}
/** はじめの所から、体（1マス）で泳いで行ける所 */
export function swimField(w: World, from: readonly [number, number, number]): Uint8Array {
  const seen = new Uint8Array(SIZE);
  const queue = [idx(from[0], from[1], from[2])];
  seen[queue[0]] = 1;
  for (let k = 0; k < queue.length; k++) {
    const [x, y, z] = posOf(queue[k]);
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const [p, q, r] = [x + a, y + b, z + c];
      if (p < X0 || p > X1 || r < X0 || r > X1 || q < 1 || q >= SEA_LID || seen[idx(p, q, r)] || !HOLLOW(w, p, q, r)) continue;
      seen[idx(p, q, r)] = 1;
      queue.push(idx(p, q, r));
    }
  }
  return seen;
}
function swimmable(p: Dive): boolean {
  const far = swimField(p.world, p.start);
  const near = ([x, y, z]: V3) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => far[idx(x + a, y + b, z + c)] > 0);
  return near(p.exit) && p.sea.shells.every(i => near(posOf(i))) && near(posOf(p.sea.chest)) && p.sea.vents.every(near);
}

function sink(depth: number, seed: number, { yokai = true, luck = 1 }: DiveOpt): Dive {
  const rnd = mulberry32((Math.imul(seed, 6271) ^ Math.imul(depth, 99991)) >>> 0);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  const t = seaOf(depth);
  const w: World = new Uint8Array(SIZE);
  const [SAND, PATCH, ROCK, VEIN] = [t.sand, t.patch, t.rock, t.vein].map(bid);

  // ===== 底の高さ: なだらかな おか と、まわりの がけ =====
  const lattice = (step: number) => {
    const n = Math.ceil(W / step) + 2;
    const v = Array.from({ length: n * n }, rnd);
    return (x: number, z: number): number => {
      const [i, j] = [Math.floor(x / step), Math.floor(z / step)];
      const [p, q] = [x / step - i, z / step - j].map(f => f * f * (3 - 2 * f));
      const g = (a: number, b: number) => v[a * n + b];
      return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q;
    };
  };
  const [big, small, spot] = [lattice(17), lattice(7), lattice(5)];
  const land = new Uint8Array(W * D);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    const edge = Math.min(x - X0, X1 - x, z - X0, X1 - z) + (small(x, z) - 0.5) * 7;
    let h = BASE + big(x, z) * 9 + small(x, z) * 3;
    // はしは がけになって、泳げる広さを かこむ
    if (edge < 8) h += (8 - edge) ** 2 * 0.62;
    if (x <= X0 || x >= X1 || z <= X0 || z >= X1) h = SEA_LID + 3;
    land[x * D + z] = Math.max(4, Math.min(SEA_LID + 3, Math.round(h)));
  }
  const ground = (x: number, z: number): number => land[x * D + z];
  const inside = (x: number, z: number) => x > X0 + 1 && x < X1 - 1 && z > X0 + 1 && z < X1 - 1;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    const h = ground(x, z);
    const c = idx(x, 0, z);
    const steep = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (x + a < 0 || z + b < 0 || x + a >= W || z + b >= D ? 0 : h - ground(x + a, z + b)))) > 2;
    for (let y = 0; y < h; y++) w[c + y] = !steep && y >= h - 2 ? (spot(x, z) > 0.72 ? PATCH : SAND) : spot((x + y * 3) % W, z) > 0.74 ? VEIN : ROCK;
  }
  // 貝・あわ・うずしお・はじめの所の上は、あとから何も置かない（上から何マスまで あけるか）
  const keep = new Uint8Array(W * D);
  const guard = (x: number, z: number, rad: number, tall: number) => { for (let a = -Math.ceil(rad); a <= rad; a++) for (let c = -Math.ceil(rad); c <= rad; c++) if (Math.hypot(a, c) <= rad) keep[(x + a) * D + z + c] = tall; };
  const open = (x: number, y: number, z: number): boolean => y >= ground(x, z) + keep[x * D + z] || !keep[x * D + z];
  /** かたい物を置く（水の中だけ。すでにある物は そのまま） */
  const put = (x: number, y: number, z: number, b: number) => { if (inside(x, z) && y > 1 && y < SEA_LID && w[idx(x, y, z)] === AIR && open(x, y, z)) w[idx(x, y, z)] = b; };
  const blob = (x: number, y: number, z: number, r: number, b: number, flat = 1) => {
    for (let a = -Math.ceil(r); a <= r; a++) for (let c = -Math.ceil(r); c <= r; c++) for (let q = -Math.ceil(r); q <= r; q++) if (a * a + c * c + (q / flat) ** 2 <= r * r * (0.86 + rnd() * 0.22)) put(x + a, y + q, z + c, b);
  };

  // ===== 場所を決める: はじめ・うずしお・目じるし・貝・あわ =====
  const taken: { x: number; z: number; r: number }[] = [];
  const clear = (x: number, z: number, r: number) => taken.every(q => Math.hypot(q.x - x, q.z - z) > q.r + r);
  /** 空いている所を さがす。near があれば その近く */
  const free = (r: number, from = 12, near?: readonly [number, number, number]): [number, number] => {
    let last: [number, number] = [48, 48];
    for (let k = 0; k < 400; k++) {
      const q = rnd() * 6.28;
      const d = near ? near[2] * (0.35 + rnd() * 0.65) : 0;
      const [x, z] = near ? [Math.round(near[0] + Math.cos(q) * d), Math.round(near[1] + Math.sin(q) * d)] : [int(X0 + from, X1 - from), int(X0 + from, X1 - from)];
      if (x < X0 + from || x > X1 - from || z < X0 + from || z > X1 - from) continue;
      last = [x, z];
      if (clear(x, z, r * (1 - k / 500))) break;
    }
    taken.push({ x: last[0], z: last[1], r });
    return last;
  };
  /** まわりを平らにする（すこし うもれないように、高いほうに合わせる） */
  const flat = (x: number, z: number, rx: number, rz = rx, by?: number): number => {
    let y = by ?? 0;
    if (!by) for (let a = -rx; a <= rx; a++) for (let c = -rz; c <= rz; c++) y = Math.max(y, Math.min(BASE + 12, ground(x + a, z + c)));
    for (let a = -rx; a <= rx; a++) for (let c = -rz; c <= rz; c++) if (inside(x + a, z + c)) {
      const i = idx(x + a, 0, z + c);
      for (let q = 1; q < SEA_LID; q++) w[i + q] = q < y - 1 ? w[i + q] || ROCK : q < y ? SAND : AIR;
      land[(x + a) * D + z + c] = y;
    }
    return y;
  };
  const side = int(0, 3);
  const spin = (a: number, b: number): [number, number] => (side === 0 ? [a, b] : side === 1 ? [95 - b, a] : side === 2 ? [95 - a, 95 - b] : [b, 95 - a]);
  const [sx, sz] = spin(int(40, 55), X1 - 14);
  const [ex, ez] = spin(int(30, 65), X0 + 15);
  taken.push({ x: sx, z: sz, r: 5 }, { x: ex, z: ez, r: 6 });
  const start: V3 = [sx, Math.min(SEA_LID - 6, ground(sx, sz) + 9), sz];

  const nushi = isNushiDepth(depth);
  // 目じるしの大きな物。ぬしの まわる まんなかは、あけておく
  const [mx, mz] = t.mark === 'ryugu' || t.mark === 'fune' ? spin(int(44, 52), int(42, 48)) : free(9, 20);
  if (t.mark === 'ryugu' || t.mark === 'fune') taken.push({ x: mx, z: mz, r: t.mark === 'ryugu' ? 12 : 14 });
  let chest = -1;

  // ----- しずんだ ふね。どの海にも 1せき（ふねの うみでは 大きい） -----
  const wreck = (cx: number, cz: number, long: number, wide: number, tall: number) => {
    const turn = rnd() < 0.5;
    const span = Math.ceil(long / 2) + 1;
    const y0 = flat(cx, cz, turn ? wide : span, turn ? span : wide) - 1;
    const [HULL, DECK, BEAM] = ['kuroita', 'ita', 'maruta'].map(bid);
    const cell = (a: number, y: number, b: number, id: number, over = true) => { const [x, z] = turn ? [cx + b, cz + a] : [cx + a, cz + b]; if (inside(x, z) && y > 1 && y < SEA_LID && (over || w[idx(x, y, z)] === AIR)) w[idx(x, y, z)] = id; };
    for (let a = -Math.floor(long / 2); a <= Math.floor(long / 2); a++) {
      // へさき（a の大きいほう）は細く、ともは広い
      const u = a / (long / 2);
      const hw = wide * (u > 0.35 ? Math.sqrt(Math.max(0, 1 - ((u - 0.35) / 0.68) ** 2)) : 1 - Math.max(0, -u - 0.75) * 0.6);
      const rise = u > 0.6 ? 1 : 0;
      for (let q = 0; q <= tall + rise; q++) {
        const hq = Math.max(0, Math.round(hw * (0.55 + (0.45 * q) / tall)));
        for (let b = -hq; b <= hq; b++) {
          const wall = Math.abs(b) >= hq - (q === 0 ? 9 : 0) || q === 0 || Math.abs(a) === Math.floor(long / 2);
          const deck = q === tall - 1;
          if (wall) cell(a, y0 + q, b, (a + q) % 7 === 0 ? BEAM : HULL); else if (deck) cell(a, y0 + q, b, rnd() < 0.2 ? AIR : DECK); else cell(a, y0 + q, b, AIR);
        }
      }
    }
    // やぶれた穴: 左右の よこ腹と、かんぱん
    for (const s of [-1, 1]) { const a = Math.round(long * 0.12) * s; for (let p = -1; p <= 1; p++) for (let q = 1; q <= tall - 1; q++) for (let b = 1; b <= wide + 1; b++) cell(a + p, y0 + q, b * s, AIR); }
    for (let p = -1; p <= 1; p++) for (let b = -1; b <= 1; b++) cell(-Math.round(long * 0.2) + p, y0 + tall - 1, b, AIR);
    // おれた ほばしら
    const m = Math.round(long * 0.16);
    for (let q = tall; q < tall + (long > 20 ? 12 : 6); q++) cell(m, y0 + q, 0, BEAM);
    if (long > 20) { for (let b = -4; b <= 4; b++) { cell(m, y0 + tall + 9, b, BEAM); if (b % 3) for (let q = 5; q < 9; q++) if (rnd() < 0.7) cell(m, y0 + tall + q, b, bid('iro_shiro')); } }
    // へさきの あかりと、ともの たからばこ
    cell(Math.floor(long / 2) - 1, y0 + tall + 2, 0, bid('kurage'), false);
    const back = -Math.floor(long / 2) + 2;
    cell(back, y0 + 1, 0, bid('takara'));
    for (const b of [-1, 1]) if (rnd() < 0.7) cell(back, y0 + 1, b, bid(pick(['taru', 'hako'])));
    cell(back + 1, y0 + tall - 2, 0, bid('kurage'), false);
    const [px, pz] = turn ? [cx, cz + back] : [cx + back, cz];
    chest = idx(px, y0 + 1, pz);
    for (let q = 1; q <= 2; q++) for (const b of [0]) cell(back + 1, y0 + q, b, q === tall - 2 ? w[idx(turn ? cx + b : cx + back + 1, y0 + q, turn ? cz + back + 1 : cz + b)] : AIR);
  };
  if (t.mark === 'fune') wreck(mx, mz, 27, 5, 6);
  else { const [x, z] = free(8, 16); wreck(x, z, 13, 3, 4); }
  if (t.mark === 'ryugu') {
    // りゅうぐうじょう（せっけいずと同じ形）。はじめの所へ 正面を向ける
    const y = flat(mx, mz, 10, 10);
    const turn = [0, 3, 2, 1][side];
    for (const c of ryuguju()) {
      const [x, z] = turn === 1 ? [c.z, -c.x] : turn === 2 ? [-c.x, -c.z] : turn === 3 ? [-c.z, c.x] : [c.x, c.z];
      if (inside(mx + x, mz + z) && y + c.y < SEA_LID) w[idx(mx + x, y + c.y, mz + z)] = c.b;
    }
  }

  // うずしお: まるい いしの わ
  const ey = flat(ex, ez, 4);
  const exit: V3 = [ex, ey, ez];
  for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) {
    const d = Math.hypot(a, c);
    if (d < 4.4) w[idx(ex + a, ey - 1, ez + c)] = bid(d < 2.6 ? 'ruri_b' : 'mikage_m');
    if (d >= 3.3 && d < 4.4 && (a + c) % 2 === 0) w[idx(ex + a, ey, ez + c)] = bid('ishi_renga');
  }
  for (const [a, c] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) { w[idx(ex + a, ey, ez + c)] = bid('ishi_renga'); w[idx(ex + a, ey + 1, ez + c)] = bid('kurage'); }

  guard(ex, ez, 5, 60);
  guard(sx, sz, 3, 60);
  // しんじゅがい: ちらばった 所に
  const nShells = nushi ? 0 : 3 + Math.min(3, Math.floor(depth / 4));
  const shells: number[] = [];
  const homes: V3[] = [];
  for (let k = 0; k < nShells; k++) {
    const [x, z] = free(6, 13);
    const y = flat(x, z, 1);
    shells.push(idx(x, y, z));
    homes.push([x, y, z]);
    w[idx(x, y, z)] = bid('kai');
    for (const [a, c] of [[-2, 0], [2, 1], [0, -2]]) { const g = ground(x + a, z + c); if (rnd() < 0.8) put(x + a, g, z + c, bid('sango')); }
    guard(x, z, 1.5, 7);
  }
  // あわの わく所: はじめ・うずしおの そばと、貝の そば
  const vents: V3[] = [];
  const vent = (x: number, z: number) => {
    const y = flat(x, z, 1);
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) w[idx(x + a, y, z + c)] = a || c ? bid('sagan') : AIR;
    vents.push([x, y, z]);
    guard(x, z, 1.5, 9);
  };
  vent(...free(3, 12, [sx, sz, 9]));
  vent(...free(3, 12, [ex, ez, 11]));
  for (let k = 0; k < 3; k++) { const h = homes[(k * 2 + 1) % Math.max(1, homes.length)]; vent(...(h ? free(3, 12, [h[0], h[2], 11]) : free(3, 14))); }

  // ===== けしき =====
  if (t.mark === 'sango' || t.mark === 'ryugu') {
    const tones = ['iro_momo', 'iro_daidai', 'iro_ki', 'iro_murasaki', 'iro_aka', 'sango_b'].map(bid);
    for (let k = 0; k < 24; k++) {
      const [x, z] = free(2.4, 9);
      const y = ground(x, z);
      const c = pick(tones);
      const kind = k % 4;
      if (kind === 0) { // えだの さんご
        for (let q = 0; q < 3; q++) put(x, y + q, z, c);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rnd() < 0.85) { const h = int(1, 2); put(x + a, y + h, z + b, c); const up = int(1, 3); for (let q = 1; q <= up; q++) put(x + a * 2, y + h + q - 1, z + b * 2, c); }
      } else if (kind === 1) { // テーブルの さんご
        const h = int(2, 4);
        for (let q = 0; q < h; q++) put(x, y + q, z, bid('sango_b'));
        for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) < 2.5) put(x + a, y + h, z + b, c);
      } else if (kind === 2) blob(x, y, z, 1.6 + rnd() * 0.9, c, 0.9);
      else for (let q = 0; q < 5; q++) { const [a, b] = [int(-1, 1), int(-1, 1)]; const h = int(2, 5); for (let v = 0; v < h; v++) put(x + a, y + v, z + b, c); }
    }
    if (t.mark === 'ryugu') for (let k = 0; k < 3; k++) { // 赤い とりい
      const [x, z] = free(5, 14);
      const y = flat(x, z, 3, 1);
      const R = bid('shuiro');
      for (const a of [-3, 3]) for (let q = 0; q < 6; q++) put(x + a, y + q, z, R);
      for (let a = -4; a <= 4; a++) put(x + a, y + 6, z, R);
      for (let a = -5; a <= 5; a++) put(x + a, y + 7, z, bid('ryu_kawara'));
      for (let a = -2; a <= 2; a++) put(x + a, y + 4, z, R);
    }
  } else if (t.mark === 'yami' || t.mark === 'hi') {
    for (let k = 0; k < 13; k++) { // とがった いわの とう
      const [x, z] = free(3.4, 10);
      const y = ground(x, z);
      const h = int(9, 22);
      for (let q = 0; q < h; q++) { const r = 2.7 * (1 - q / h) + 0.4; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) <= r + rnd() * 0.4) put(x + a, y + q, z + b, rnd() < 0.09 ? VEIN : ROCK); }
      if (t.mark === 'hi') { for (let q = 0; q < 2; q++) if (y + h - q < SEA_LID && open(x, y + h - q, z)) w[idx(x, y + h - q, z)] = bid('magma'); } else put(x, y + h, z, bid('kurage'));
    }
  } else if (t.mark === 'koori') {
    for (let k = 0; k < 16; k++) { // こおりの はしらと、上から下がる つらら
      const [x, z] = free(2.6, 9);
      const hang = k % 2 === 0;
      const h = int(7, hang ? 16 : 13);
      const y = hang ? SEA_LID - 1 : ground(x, z);
      // つららは、水面に うかぶ こおりの板から 下がる
      if (hang) { const r = 3.2 + rnd() * 2; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if (Math.hypot(a, b) <= r + rnd() * 0.5) put(x + a, y, z + b, ROCK); }
      for (let q = 0; q < h; q++) { const r = 2.3 * (1 - q / h) + 0.3; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) <= r) put(x + a, hang ? y - q : y + q, z + b, rnd() < 0.2 ? VEIN : ROCK); }
    }
  } else {
    for (let k = 0; k < (t.mark === 'mori' ? 9 : 6); k++) { // こけの いわ
      const [x, z] = free(3.5, 10);
      const r = 2 + rnd() * 1.8;
      blob(x, ground(x, z) + 1, z, r, ROCK, 1.2);
    }
  }
  // どの海にも、くぐれる いわの門を1つ
  {
    const [x, z] = free(6, 16);
    const y = ground(x, z);
    const turn = rnd() < 0.5;
    for (let q = 0; q <= 32; q++) { const v = (q / 32) * Math.PI; blob(x + (turn ? 0 : Math.round(Math.cos(v) * 6)), y + Math.round(Math.sin(v) * 8), z + (turn ? Math.round(Math.cos(v) * 6) : 0), 1.4, ROCK); }
  }
  // せの高い かいそう
  const KAISOU = bid('kaisou');
  for (let k = 0; k < t.kelp; k++) {
    const [x, z] = [int(X0 + 8, X1 - 8), int(X0 + 8, X1 - 8)];
    if (!clear(x, z, 0.6)) continue;
    const y = ground(x, z);
    if (w[idx(x, y, z)] !== AIR || !open(x, y, z) || !BLOCK_BY_ID[w[idx(x, y - 1, z)]]?.opaque) continue;
    const h = t.mark === 'mori' ? int(9, 24) : int(3, 8);
    for (let q = 0; q < h && y + q < SEA_LID - 3 && w[idx(x, y + q, z)] === AIR; q++) w[idx(x, y + q, z)] = KAISOU;
  }
  // 底の かざりと 明かり
  const lampAt = (n: number, keys: readonly string[], rate: number) => {
    for (let k = 0; k < n; k++) {
      const [x, z] = [int(X0 + 5, X1 - 5), int(X0 + 5, X1 - 5)];
      const y = ground(x, z);
      if (y > BASE + 20 || w[idx(x, y, z)] !== AIR || !open(x, y, z) || !BLOCK_BY_ID[w[idx(x, y - 1, z)]]?.opaque || rnd() > rate) continue;
      w[idx(x, y, z)] = bid(pick(keys));
    }
  };
  lampAt(430, t.deco, 0.8);
  lampAt(t.sun < 0.3 ? 46 : 16, t.lamps, 1);

  const tops = new Uint8Array(W * D);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) for (let y = SEA_LID + 3; y >= 0; y--) if (!HOLLOW(w, x, y, z) && !(t.mark === 'koori' && y > SEA_LID - 18 && HOLLOW(w, x, y - 1, z))) { tops[x * D + z] = Math.min(SEA_LID, y + 1); break; }
  const water = (): V3 => {
    for (let k = 0; k < 60; k++) {
      const [x, z] = [int(X0 + 10, X1 - 10), int(X0 + 10, X1 - 10)];
      const y = tops[x * D + z] + int(1, 9);
      if (y < SEA_LID - 4 && HOLLOW(w, x, y, z)) return [x, y, z];
    }
    return [48, 34, 48];
  };
  const far = (): V3 => { for (let k = 0; k < 40; k++) { const p = water(); if (Math.hypot(p[0] - sx, p[2] - sz) > 22) return p; } return [ex, 30, ez]; };
  const danger = yokai && depth >= 3 && !nushi;
  const sharks = danger ? Array.from({ length: Math.min(3, 1 + Math.floor(depth / 8)) }, far) : [];
  const jellies = danger && depth >= 5 ? Array.from({ length: Math.min(6, 2 + Math.floor(depth / 5)) }, far) : [];
  const sea: Sea = { look: t, vents, shells, chest, nushi: nushi ? { k: t.nushi, cm: Math.round(cmOf(t.nushi, rnd) * p10(Math.floor((depth - 1) / (PER_SEA * SEAS.length)) * 0.3)) } : null, sharks, jellies, shoals: shoalsOf(t, luck, rnd, water), tops };
  return { floor: depth, theme: t, goal: nushi ? 'nushi' : 'shells', world: w, start, exit, seal: [], foes: [], stones: shells, sea };
}
