// くにづくり: むげんの あな。1かいぶんの部屋と道を、種と かいの数から作る（島の地形とは別の世界。保存しない）。
// 作り方: 岩の箱の中に、部屋を順につないで掘る。さいごの部屋に つぎの かいへ落ちる穴があり、めあてを果たすまで ふういん が かぶさっている。
// 保存しないので、作り方はいつ変えてもよい（島の GEN とは関係がない）。
import { mulberry32 } from '../../utils/random';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import type { Items } from './blocks';
import type { PitKind } from './creatures';
import { D, H, SIZE, W, at, idx, posOf, raycast } from './world';
import type { World } from './world';
import { isBossFloor } from './mugen';
import type { Sea } from './umi';
import type { Ruin } from './adventure';

type V3 = [number, number, number];

/** 名前と、あかりの色・奥のかすみの色（うみの そこも同じ物を持つ） */
export interface PitLook {
  id: string;
  name: string;
  glow: V3;
  fog: V3;
}
export interface PitTheme extends PitLook {
  wall: string;
  /** 壁にまざる別の石 */
  vein: string;
  floor: string;
  patch: string;
  /** 床に立てる明かり（十字の絵か、箱） */
  lamps: readonly string[];
  /** 床のかざり */
  deco: readonly string[];
}
/** 5かいごとに変わる景色。ひとまわりしたら、壁・床・明かりの組み合わせをずらす */
export const THEMES: readonly PitTheme[] = [
  { id: 'iwa', name: 'いわの あな', wall: 'ishi', vein: 'kuroishi', floor: 'tsuchi', patch: 'kokeishi', lamps: ['hikari_kinoko', 'suishou'], deco: ['kinoko', 'kusamura'], glow: [1.12, 0.88, 0.6], fog: [0.05, 0.06, 0.09] },
  { id: 'kinoko', name: 'きのこの あな', wall: 'kokeishi', vein: 'kuroishi', floor: 'tsuchi', patch: 'kokeishi', lamps: ['hikari_kinoko', 'kinoko_kasa'], deco: ['kinoko', 'kusamura', 'ajisai'], glow: [0.5, 1.1, 0.96], fog: [0.02, 0.09, 0.09] },
  { id: 'suishou', name: 'すいしょうの あな', wall: 'mikage', vein: 'suishou_b', floor: 'mikage_m', patch: 'mikage', lamps: ['suishou', 'suishou_b'], deco: ['ajisai'], glow: [1.02, 0.74, 1.34], fog: [0.08, 0.04, 0.13] },
  { id: 'koori', name: 'こおりの あな', wall: 'koori', vein: 'iro_shiro', floor: 'yuki', patch: 'koori', lamps: ['suishou', 'hikari_b'], deco: ['susuki'], glow: [0.74, 1.0, 1.24], fog: [0.10, 0.17, 0.24] },
  { id: 'momiji', name: 'もみじの あな', wall: 'tsuchi', vein: 'momiji', floor: 'kusa', patch: 'momiji', lamps: ['andon', 'toro'], deco: ['susuki', 'hana', 'kusamura'], glow: [1.26, 0.8, 0.42], fog: [0.12, 0.05, 0.03] },
  { id: 'shiro', name: 'からくり やしき', wall: 'shirakabe', vein: 'maruta', floor: 'tatami', patch: 'ita', lamps: ['chochin', 'andon'], deco: ['hako', 'taru', 'tawara'], glow: [1.2, 0.86, 0.5], fog: [0.09, 0.06, 0.04] },
  { id: 'oni', name: 'おにの あな', wall: 'oni_ishi', vein: 'kuro_renga', floor: 'kuro_renga', patch: 'oni_ishi', lamps: ['toro', 'hikari_b'], deco: ['taru', 'hako'], glow: [1.36, 0.56, 0.28], fog: [0.13, 0.02, 0.02] },
  { id: 'hoshi', name: 'ほしの あな', wall: 'ruri_b', vein: 'iro_kuro', floor: 'kuroishi', patch: 'ruri_b', lamps: ['hikari_b', 'suishou'], deco: ['suishou'], glow: [0.86, 0.9, 1.3], fog: [0.02, 0.03, 0.12] },
];
export function themeOf(floor: number): PitTheme {
  const n = Math.floor((floor - 1) / 5);
  const t = THEMES[n % THEMES.length];
  const lap = Math.floor(n / THEMES.length);
  if (!lap) return t;
  const f = THEMES[(n + lap * 3) % THEMES.length];
  const l = THEMES[(n + lap * 5) % THEMES.length];
  return { ...t, floor: f.floor, patch: f.patch, lamps: l.lamps, deco: f.deco, glow: l.glow, fog: l.fog };
}

/** めあて: ようかいを ぜんぶ おいはらう / ほしいしを ぜんぶ ほる / ぬし に かつ。うみの そこ: しんじゅがいを ぜんぶ ひらく / ぬし に さわる */
export type PitGoal = 'foes' | 'stones' | 'boss' | 'shells' | 'nushi' | 'relic';
export interface Foe { kind: PitKind; x: number; y: number; z: number; /** 大きくて強い */ big: boolean }
export interface Pit {
  /** かい（うみの そこでは ふかさ） */
  floor: number;
  theme: PitLook;
  goal: PitGoal;
  world: World;
  start: V3;
  /** 穴のまんなか（床の高さ）と、ふういんのマス */
  exit: V3;
  seal: number[];
  foes: Foe[];
  stones: number[];
  /** うみの そこ なら、その海（umi.ts） */
  sea?: Sea;
  /** 島ごとの遺跡。出口は穴ではなく、宝箱 */
  ruin?: Ruin;
  /** むげんの あなの、ひびの奥の宝箱 */
  cache?: number;
}

/** 部屋を置く箱の広さ */
const X0 = 24;
const X1 = 71;
const Z0 = 24;
const Z1 = 71;
/** 床の高さのまんなか */
const BASE = 14;
/** 穴の底。ここまで落ちたら つぎの かい */
export const PIT_DROP = 7;

const COMMON: readonly PitKind[] = ['kasa', 'chochin', 'hitodama', 'kappa', 'oni', 'oni_ao', 'nurikabe'];
/** その かいに出る ようかい（深くなるほど種類がふえ、そのあとは5かいごとに顔ぶれが変わる） */
export function foesOf(floor: number): PitKind[] {
  if (floor < 3) return ['kasa'];
  if (floor < 6) return ['kasa', 'chochin'];
  if (floor < 11) return ['kasa', 'chochin', 'hitodama'];
  if (floor < 16) return ['chochin', 'hitodama', 'kappa'];
  if (floor < 21) return ['kappa', 'oni', 'nurikabe'];
  const n = Math.floor((floor - 1) / 5);
  return [0, 2, 5].map(k => COMMON[(n + k) % COMMON.length]);
}
export const bossOf = (floor: number): PitKind => (floor % 10 === 0 ? 'gasha' : 'ooni');
export const goalOf = (floor: number, yokai: boolean): PitGoal => (!yokai ? 'stones' : isBossFloor(floor) ? 'boss' : floor % 3 === 0 ? 'stones' : 'foes');

interface Room { x: number; z: number; y: number; r: number; tall: number }

const HOSHI = bid('hoshi_ishi');
const FUIN = bid('fuin');
const ORES = ['ko_sekitan', 'ko_dou', 'ko_tetsu', 'ko_ruri', 'ko_hi', 'ko_kin', 'ko_hisui', 'ko_kongou'] as const;

/** その種・その かい の部屋。歩いて行けない所ができた並びは使わず、つぎの並びで作り直す */
export function createPit(floor: number, seed: number, yokai = true): Pit {
  for (let t = 0; ; t++) {
    const p = dig(floor, seed + t * 7717, yokai);
    if (finishFloor(p, seed) || t > 30) return p;
  }
}
function finishFloor(p: Pit, seed: number): boolean {
  // 行きも帰りも歩ける所だけで数える（1段ずつ）
  const far = pitField(p.world, p.start, 1);
  const near = (x: number, y: number, z: number) => far[idx(x, y, z)] > 0 || STEPS.some(([a, b]) => far[idx(x + a, y, z + b)] > 0);
  if (!near(...p.exit) || !p.foes.every(f => near(f.x, f.y, f.z)) || !p.stones.every(i => near(...posOf(i)))) return false;
  // 既存の一本道や落とし穴を壊さずに、歩ける壁の先に宝物庫を掘る。
  const rnd = mulberry32(seed ^ Math.imul(353, p.floor));
  const sign = rnd() < 0.5 ? -1 : 1;
  const dirs = [...STEPS].sort((a,b) => sign * (a[0] - b[0]));
  const w = p.world;
  const wall = bid((p.theme as PitTheme).wall);
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 46*46; k++) {
    const cell = ((seed >>> 0) + k*79) % (46*46);
    const x = X0 + 1 + Math.floor(cell/46), z = Z0 + 1 + cell%46;
    for (let y = BASE-2; y <= BASE+3; y++) {
      if (far[idx(x,y,z)] < (pass ? 1 : 10)) continue;
      for (const [dx,dz] of dirs) {
        const at = (a: number, h: number, f: number) => idx(x + dx*f - dz*a, y+h, z + dz*f + dx*a);
        if (w[at(0,0,1)] !== wall || x+dx*6 <= X0 || x+dx*6 >= X1 || z+dz*6 <= Z0 || z+dz*6 >= Z1 ||
          x <= X0+2 || x >= X1-2 || z <= Z0+2 || z >= Z1-2) continue;
        let ok = true;
        for (let f = 1; f <= 5 && ok; f++) for (let a = -1; a <= 1; a++) for (let h = -1; h <= 3; h++) {
          const b = w[at(a,h,f)];
          if (!b || b === FUIN || b === HOSHI || b === bid('takara') || !BLOCK_BY_ID[b]?.solid) ok = false;
        }
        if (!ok) continue;
        for (let f = 2; f <= 5; f++) for (let a = -1; a <= 1; a++) for (let h = 0; h < 3; h++) w[at(a,h,f)] = AIR;
        for (let h = 0; h < 2; h++) w[at(0,h,1)] = bid('cracked');
        w[at(0,2,1)] = bid('hikari_b');
        for (const a of [-1,1]) w[at(a,1,5)] = bid(p.floor % 2 ? 'ko_kin' : 'ko_ruri');
        p.cache = at(0,0,4);
        w[p.cache] = bid('takara');
        return true;
      }
    }
  }
  return false;
}
function dig(floor: number, seed: number, yokai: boolean): Pit {
  const rnd = mulberry32((Math.imul(seed, 7919) ^ Math.imul(floor, 104729)) >>> 0);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  const theme = themeOf(floor);
  const goal = goalOf(floor, yokai);
  const boss = isBossFloor(floor);
  const w: World = new Uint8Array(SIZE);
  const [WALL, VEIN, FLOOR, PATCH] = [bid(theme.wall), bid(theme.vein), bid(theme.floor), bid(theme.patch)];

  // ===== 部屋の場所: はじめの部屋から、重ならない所へ順に =====
  const rooms: Room[] = [];
  const want = boss ? 3 : 5 + Math.min(3, Math.floor(floor / 8));
  const fits = (r: Room) => r.x - r.r > X0 + 2 && r.x + r.r < X1 - 2 && r.z - r.r > Z0 + 2 && r.z + r.r < Z1 - 2 && rooms.every(q => Math.hypot(q.x - r.x, q.z - r.z) > q.r + r.r + 2);
  for (let t = 0; t < 900 && rooms.length < want; t++) {
    const last = boss && rooms.length === want - 1;
    const r: Room = { x: int(X0 + 6, X1 - 6), z: int(Z0 + 6, Z1 - 6), y: BASE + (last ? 0 : int(-2, 3)), r: last ? 10 : int(4, 6), tall: last ? 10 : int(5, 7) };
    // 広い ぬし の部屋は、まんなかの近くに取る
    if (last) { r.x = int(X0 + 13, X1 - 13); r.z = int(Z0 + 13, Z1 - 13); }
    if (fits(r)) rooms.push(r);
    else if (last && t > 500) { rooms.length = 0; t = 0; } // 置けなければ、はじめから
  }
  // 近い順にたどる（道が長く重ならない）
  const line: Room[] = [rooms[0]];
  const rest = boss ? rooms.slice(1, -1) : rooms.slice(1);
  while (rest.length) {
    const a = line[line.length - 1];
    rest.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
    line.push(rest.shift()!);
  }
  if (boss) line.push(rooms[rooms.length - 1]);
  // となりの部屋とは、2段までのちがいにする（道が急にならない）
  for (let k = 1; k < line.length; k++) line[k].y = Math.max(BASE - 2, Math.min(BASE + 3, line[k - 1].y + int(-2, 2)));

  // ===== 岩の箱をつめて、掘る =====
  for (let x = X0; x <= X1; x++) for (let z = Z0; z <= Z1; z++) {
    const c = idx(x, 0, z);
    for (let y = PIT_DROP - 3; y <= BASE + 16; y++) w[c + y] = WALL;
  }
  const inside = (x: number, z: number) => x > X0 && x < X1 && z > Z0 && z < Z1;
  /** 床の高さを y にして、上を tall だけ空ける */
  const open = (x: number, y: number, z: number, tall: number) => {
    if (!inside(x, z)) return;
    const c = idx(x, 0, z);
    w[c + y - 1] = rnd() < 0.16 ? PATCH : FLOOR;
    for (let k = 0; k < tall; k++) w[c + y + k] = AIR;
  };
  for (const r of line) {
    const [a, b, n] = [rnd() * 6.28, rnd() * 6.28, r.r > 8 ? 0.6 : 1.1];
    for (let x = r.x - r.r - 1; x <= r.x + r.r + 1; x++) for (let z = r.z - r.r - 1; z <= r.z + r.r + 1; z++) {
      const q = Math.atan2(z - r.z, x - r.x);
      const d = Math.hypot(x - r.x, z - r.z) / (r.r + (Math.sin(q * 3 + a) + Math.sin(q * 5 + b)) * 0.5 * n);
      if (d < 1) open(x, r.y, z, Math.max(3, Math.round(r.tall * (1 - d * d * 0.55))));
    }
  }
  // 道: はば3・高さ3。高さのちがう部屋へは、1段ずつの坂でつなぐ
  const road = (a: Room, b: Room) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2);
    const bend = (rnd() - 0.5) * 7;
    const far = Math.hypot(b.x - a.x, b.z - a.z);
    const [t0, t1] = [(0.72 * a.r) / far, 1 - (0.72 * b.r) / far];
    const [nx, nz] = [-(b.z - a.z) / (n / 2), (b.x - a.x) / (n / 2)];
    const done = new Map<number, number>();
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const s = Math.sin(t * Math.PI) * bend;
      const [x, z] = [Math.round(a.x + (b.x - a.x) * t + nx * s), Math.round(a.z + (b.z - a.z) * t + nz * s)];
      const y = Math.round(a.y + (b.y - a.y) * Math.max(0, Math.min(1, (t - t0) / (t1 - t0))));
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const c = (x + dx) * D + z + dz;
        // 部屋の床は、部屋の高さのまま残す
        if (done.has(c) || !inside(x + dx, z + dz) || line.some(r => Math.hypot(x + dx - r.x, z + dz - r.z) < r.r * 0.72)) continue;
        done.set(c, y);
      }
    }
    for (const [c, y] of done) {
      const [x, z] = [Math.floor(c / D), c % D];
      open(x, y, z, 4);
    }
  };
  for (let k = 1; k < line.length; k++) road(line[k - 1], line[k]);
  if (!boss && line.length > 4) road(line[0], line[2]);

  // ===== 壁の もよう・こうせき =====
  const face = (x: number, y: number, z: number) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => at(w, x + a, y + b, z + c) === AIR);
  for (let k = 0; k < 90; k++) {
    const [x, y, z] = [int(X0 + 2, X1 - 2), int(BASE - 2, BASE + 9), int(Z0 + 2, Z1 - 2)];
    for (let q = 0; q < 9; q++) { const i = idx(x + int(-1, 1), y + int(-1, 1), z + int(-1, 1)); if (w[i] === WALL) w[i] = VEIN; }
  }
  const rich = Math.min(ORES.length - 1, 1 + Math.floor(floor / 3));
  for (let k = 0, n = 0; k < 4000 && n < 16; k++) {
    const [x, y, z] = [int(X0 + 2, X1 - 2), int(BASE, BASE + 4), int(Z0 + 2, Z1 - 2)];
    const i = idx(x, y, z);
    if ((w[i] !== WALL && w[i] !== VEIN) || !face(x, y, z) || at(w, x, y - 1, z) === AIR) continue;
    w[i] = bid(ORES[int(Math.max(0, rich - 3), rich)]);
    n++;
  }

  // ===== 部屋の中: 明かり・かざり・めあての物・たからばこ・穴 =====
  const last = line[line.length - 1];
  const exit: V3 = [last.x, last.y, last.z];
  const seal: number[] = [];
  const ring = bid('ishi_renga');
  // ぬし の部屋では、まんなかで たたかうので、穴を奥へずらす
  if (boss) {
    const p = line[line.length - 2];
    const l = Math.hypot(last.x - p.x, last.z - p.z) || 1;
    exit[0] = Math.round(last.x + ((last.x - p.x) / l) * 6);
    exit[2] = Math.round(last.z + ((last.z - p.z) / l) * 6);
  }
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    const c = idx(exit[0] + dx, 0, exit[2] + dz);
    const hole = Math.abs(dx) < 2 && Math.abs(dz) < 2;
    for (let y = PIT_DROP - 2; y < exit[1]; y++) w[c + y] = hole ? AIR : y === exit[1] - 1 ? ring : WALL;
    for (let k = 0; k < 4; k++) w[c + exit[1] + k] = AIR;
    if (hole) { w[c + exit[1] - 1] = FUIN; seal.push(c + exit[1] - 1); }
    if (Math.abs(dx) === 2 && Math.abs(dz) === 2) w[c + exit[1]] = bid('toro');
  }
  const taken = new Set<number>();
  /** 部屋の中の、空いている床のマス。edge は壁ぎわ */
  const free = (r: Room, near: number, far: number, edge = false): V3 | null => {
    for (let t = 0; t < 80; t++) {
      const q = rnd() * 6.28;
      const d = (near + rnd() * (far - near)) * r.r;
      const [x, z] = [Math.round(r.x + Math.cos(q) * d), Math.round(r.z + Math.sin(q) * d)];
      const i = idx(x, r.y, z);
      if (w[i] !== AIR || w[i + 1] !== AIR || taken.has(i) || BLOCK_BY_ID[w[i - 1]]?.solid !== 1 || w[i - 1] === FUIN) continue;
      if (Math.hypot(x - exit[0], z - exit[2]) < 3.6) continue;
      if (edge && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => at(w, x + a, r.y, z + b) !== AIR)) continue;
      taken.add(i);
      return [x, r.y, z];
    }
    return null;
  };
  for (const r of line) {
    for (let k = 0; k < (r.r > 8 ? 7 : 3); k++) { const p = free(r, 0.6, 1, k < 2); if (p) w[idx(...p)] = bid(pick(theme.lamps)); }
    for (let k = 0; k < r.r - 1; k++) { const p = free(r, 0.4, 1); if (p) w[idx(...p)] = bid(pick(theme.deco)); }
  }
  // 道の途中にも、壁に明かりをうめこむ
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]];
    const [mx, mz] = [Math.round((a.x + b.x) / 2), Math.round((a.z + b.z) / 2)];
    let set = false;
    for (let t = 0; t < 60 && !set; t++) {
      const [x, y, z] = [mx + int(-4, 4), int(Math.min(a.y, b.y) + 1, Math.max(a.y, b.y) + 2), mz + int(-4, 4)];
      if (inside(x, z) && w[idx(x, y, z)] === WALL && face(x, y, z)) { w[idx(x, y, z)] = bid('hikari_b'); set = true; }
    }
  }

  const stones: number[] = [];
  const nStones = goal === 'stones' ? 3 + Math.min(3, Math.floor(floor / 9)) : 1 + int(0, 1);
  for (let k = 0; k < nStones; k++) {
    const p = free(line[1 + (k % (line.length - 1))], 0.5, 0.95) ?? free(line[line.length - 1], 0.4, 0.95) ?? free(line[1], 0.2, 1);
    if (p) { const i = idx(...p); w[i] = HOSHI; stones.push(i); }
  }
  if (boss || rnd() < 0.45) { const p = free(line[Math.min(2, line.length - 1)], 0.5, 0.95, true) ?? free(line[1], 0.4, 1); if (p) w[idx(...p)] = bid('takara'); }

  const foes: Foe[] = [];
  if (yokai) {
    const kinds = foesOf(floor);
    if (goal === 'boss') foes.push({ kind: bossOf(floor), x: last.x, y: last.y, z: last.z, big: true });
    const n = goal === 'boss' ? 2 : (goal === 'stones' ? 2 : 3) + Math.min(5, Math.floor(floor / 4));
    for (let k = 0; k < n; k++) {
      const p = free(line[goal === 'boss' ? 1 : 1 + (k % (line.length - 1))], 0, 0.8);
      if (p) foes.push({ kind: pick(kinds), x: p[0], y: p[1], z: p[2], big: floor > 3 && k === 0 && goal !== 'boss' });
    }
  }
  return { floor, theme, goal, world: w, start: [line[0].x, line[0].y, line[0].z], exit, seal, foes, stones };
}

// ===== 道しるべ =====

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** 歩いて行ける所を goal からたどった表（値は歩数+1。0 は行けない）。1段のぼり・3段までおりる */
export function pitField(w: World, goal: readonly [number, number, number], drop = 3, mine = false): Uint16Array {
  // 遺跡の道案内では、ひびの入った岩を掘った先までたどる
  const ignore = mine ? bid('cracked') : AIR;
  const solid = (x: number, y: number, z: number) => {
    const id = at(w, x, y, z);
    return id === ignore ? 0 : (BLOCK_BY_ID[id]?.solid ?? 0);
  };
  const far = new Uint16Array(W * D * H);
  const start = idx(goal[0], goal[1], goal[2]);
  far[start] = 1;
  const queue = [start];
  for (let k = 0; k < queue.length; k++) {
    const [x, y, z] = posOf(queue[k]);
    for (const [dx, dz] of STEPS) for (const dy of [0, -1, 1, 2, 3]) {
      if (dy > drop) break;
      // 逆向きにたどる: となりから見て、のぼりは1段・おりは3段まで
      const [a, b, c] = [x + dx, y + dy, z + dz];
      if (a < 1 || a >= W - 1 || c < 1 || c >= D - 1 || b < 1 || b >= H - 1 || far[idx(a, b, c)]) continue;
      if (solid(a, b, c) > 0.5 || solid(a, b + 1, c) > 0 || solid(a, b - 1, c) < 0.5) continue;
      if (dy === -1 && solid(a, b + 2, c) > 0) continue;
      if (dy > 0) { let clear = true; for (let q = y; q <= b + 1; q++) clear &&= solid(x, q, z) <= 0.5; if (!clear) continue; }
      far[idx(a, b, c)] = Math.min(65535, far[queue[k]] + 1);
      queue.push(idx(a, b, c));
    }
  }
  return far;
}
/** いる所から field をたどって、ahead 歩先のマス。世界を渡すと、曲がり角や掘る壁でいったん止める */
export function pitStep(field: Uint16Array, from: readonly [number, number, number], ahead: number, sight?: World): V3 | null {
  let [x, y, z] = [Math.floor(from[0]), Math.floor(from[1] + 0.1), Math.floor(from[2])];
  // とんでいる間・段の途中は、下の床から
  for (let k = 0; k < 5 && !field[idx(x, y, z)] && y > 1; k++) y--;
  if (!field[idx(x, y, z)]) return null;
  for (let n = 0; n < ahead && field[idx(x, y, z)] > 1; n++) {
    let best = field[idx(x, y, z)];
    let to: V3 | null = null;
    for (const [dx, dz] of STEPS) for (const dy of [0, 1, -1, -2, -3]) {
      const v = field[idx(x + dx, y + dy, z + dz)];
      if (v && v < best) { best = v; to = [x + dx, y + dy, z + dz]; }
    }
    if (!to) break;
    if (sight && n > 0) {
      const dx = to[0] + 0.5 - from[0], dy = to[1] - from[1], dz = to[2] + 0.5 - from[2];
      const hit = raycast(sight, from[0], from[1] + 1.3, from[2], dx, dy, dz, 1);
      if (hit && BLOCK_BY_ID[hit.b]?.solid) break;
    }
    [x, y, z] = to;
  }
  return [x, y, z];
}

/** あなの たからばこ: めずらしい素材（かけらは別に数える） */
export function pitLoot(floor: number, rnd: () => number): Items {
  const all: Items[] = [{ tetsu: 4, sekitan: 4 }, { kin: 3, kami: 4 }, { ruri: 6, nuno: 3 }, { hikari: 4, glass: 6 }, { kongou: 1, tetsu: 3 }, { hisui: 2, kin: 3 }, { kongou: 2, hikari: 3 }];
  const top = Math.min(all.length - 1, 1 + Math.floor(floor / 3));
  return all[Math.max(0, top - Math.floor(rnd() * 3))];
}
