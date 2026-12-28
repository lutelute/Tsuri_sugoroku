// くにづくり: 島（ブロックの並び）の形・はじめの地形と地下の世界・保存の縮め方・視線の当たり判定。
// 島は Uint8Array 1本（番号 = ブロックの id）。x は東西、z は南北、y は高さ。y < SEA のくぼみには水のブロックが入る。
// **地形は + - * / 平方根 切り捨て だけで作る**（保存は「もとの地形とのちがい」なので、端末で 1マスでもずれると島が化ける）。
// 同じ理由で、公開したあとに地形の作り方を変えるときは GEN を増やし、前の番号の作り方も残す。
import { mulberry32 } from '../../utils/random';
import { AIR, BLOCK_BY_ID, bid } from './blocks';

export const W = 96;
export const D = 96;
export const H = 80;
/** 海面の高さ。y = SEA - 1 までが水 */
export const SEA = 40;
export const SIZE = W * D * H;
/** 地形の作り方の番号 */
export const GEN = 1;

/** 家を建てる広場のまんなか（はじめに立つ所） */
export const PLAZA = [48, 56] as const;

export type World = Uint8Array;

export const idx = (x: number, y: number, z: number): number => (x * D + z) * H + y;
export const inWorld = (x: number, y: number, z: number): boolean => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y < H;
export const at = (w: World, x: number, y: number, z: number): number => (inWorld(x, y, z) ? w[idx(x, y, z)] : AIR);
export function posOf(i: number): [number, number, number] {
  const y = i % H;
  const c = (i - y) / H;
  return [Math.floor(c / D), y, c % D];
}

/** その柱のいちばん上のブロックの高さ（何もなければ -1）。水は数えない */
export function topOf(w: World, x: number, z: number, from = H - 1): number {
  for (let y = from; y >= 0; y--) { const b = w[idx(x, y, z)]; if (b !== AIR && b !== MIZU) return y; }
  return -1;
}
const MIZU = bid('mizu');
const YOGAN = bid('yogan');

// ===== 地下の世界の場所 =====

export type ZoneId = 'doukutsu' | 'mizuumi' | 'kinoko' | 'suishou' | 'oni';
export interface Zone { id: ZoneId; name: string; x: number; z: number; /** 床の高さ（立つ所） */ floor: number; r: number; tall: number }
/** 大きな空間。上から順に深くなり、1本の道でつながる */
export const ZONE_NAMES: Record<ZoneId, string> = { doukutsu: 'ほらあな', mizuumi: 'ちていの みずうみ', kinoko: 'きのこの もり', suishou: 'すいしょうの ま', oni: 'おにの しろ' };
export const ZONES: readonly Zone[] = [
  { id: 'mizuumi', name: 'ちていの みずうみ', x: 32, z: 30, floor: 27, r: 11, tall: 9 },
  { id: 'kinoko', name: 'きのこの もり', x: 27, z: 62, floor: 19, r: 15, tall: 11 },
  { id: 'suishou', name: 'すいしょうの ま', x: 64, z: 72, floor: 13, r: 12, tall: 10 },
  { id: 'oni', name: 'おにの しろ', x: 52, z: 42, floor: 6, r: 18, tall: 12 },
];
/** たからばこの場所（x, z, さがしはじめる高さ。0 は地上）。おにの しろ の1つは別 */
const CHESTS = [[32, 30, 29], [38, 24, 30], [18, 66, 21], [36, 56, 21], [70, 78, 15], [58, 78, 15], [8, 9, 0], [68, 22, 0], [88, 9, 0]] as const;
/** ほらあなの入り口（山のふもと） */
export const CAVE_MOUTH = [58, 41] as const;
/** 入り口から おにの しろ までの道（x, 床の高さ, z） */
const PATH: readonly (readonly [number, number, number])[] = [
  [58, 42, 43], [59, 39, 36], [54, 35, 27], [44, 31, 22], [32, 27, 30], [22, 24, 42], [27, 19, 62], [42, 16, 76], [64, 13, 72], [78, 11, 58], [70, 7, 44], [52, 6, 42],
];

/** その場所へ向かうとき、つぎに目ざす所（道の折れ目を順にたどる） */
export function wayTo(pos: readonly [number, number, number], goal: ZoneId): [number, number, number] {
  const q = ZONES.find(v => v.id === goal);
  const end = goal === 'doukutsu' ? 1 : PATH.findIndex(p => p[0] === q!.x && p[2] === q!.z);
  // 地上にいる間は、ほらあなの入り口へ
  if (pos[1] >= SEA && (goal === 'doukutsu' || len(pos[0] - PATH[0][0], pos[2] - PATH[0][2]) > 5)) return [...PATH[0]];
  let near = 0;
  let best = Infinity;
  PATH.forEach((p, i) => {
    const d = len(len(pos[0] - p[0], pos[2] - p[2]), (pos[1] - p[1]) * 2);
    if (d < best) { best = d; near = i; }
  });
  const step = near < end ? 1 : near > end ? -1 : 0;
  // 折れ目の手前なら まずそこへ、着いていれば つぎへ
  const next = best > 5 || step === 0 ? near : near + step;
  return [...PATH[next]];
}

/** いまいる所の名前（地上なら null） */
export function zoneAt(w: World, x: number, y: number, z: number): ZoneId | null {
  if (y >= SEA - 1) return null;
  for (const q of ZONES) {
    const d = len(x - q.x, z - q.z);
    if (d <= q.r && y >= q.floor - 3 && y <= q.floor + q.tall) return q.id;
  }
  // 上が土や石でふさがっていれば、ほらあなの中
  for (let k = Math.floor(y) + 2; k < H; k++) if (BLOCK_BY_ID[at(w, Math.floor(x), k, Math.floor(z))]?.opaque) return 'doukutsu';
  return null;
}

// ===== はじめの島 =====

export const len = (a: number, b: number): number => Math.sqrt(a * a + b * b);
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** 場所と種で決まる数（0〜1） */
export function hash2(seed: number, x: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** なめらかな値の雑音（0〜1） */
export function makeNoise(seed: number): (x: number, z: number) => number {
  const hash = (x: number, z: number) => hash2(seed, x, z);
  return (x, z) => {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const fx = smooth(x - x0);
    const fz = smooth(z - z0);
    const a = hash(x0, z0) + (hash(x0 + 1, z0) - hash(x0, z0)) * fx;
    const b = hash(x0, z0 + 1) + (hash(x0 + 1, z0 + 1) - hash(x0, z0 + 1)) * fx;
    return a + (b - a) * fz;
  };
}

/** 島ぜんぶの、立体の雑音（格子の間をなめらかにつなぐ）。step はその向きの格子の広さ */
function makeField(seed: number, sx: number, sy: number, sz: number): (x: number, y: number, z: number) => number {
  const nx = Math.ceil(W / sx) + 2;
  const ny = Math.ceil(H / sy) + 2;
  const nz = Math.ceil(D / sz) + 2;
  const g = new Float64Array(nx * ny * nz);
  const rnd = mulberry32(seed);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y, z) => {
    const px = x / sx;
    const py = y / sy;
    const pz = z / sz;
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const z0 = Math.floor(pz);
    const fx = smooth(px - x0);
    const fy = smooth(py - y0);
    const fz = smooth(pz - z0);
    const at3 = (a: number, b: number, c: number) => g[(a * ny + b) * nz + c];
    const row = (b: number, c: number) => { const p = at3(x0, b, c); return p + (at3(x0 + 1, b, c) - p) * fx; };
    const lay = (c: number) => { const p = row(y0, c); return p + (row(y0 + 1, c) - p) * fy; };
    const p = lay(z0);
    return p + (lay(z0 + 1) - p) * fz;
  };
}

/** 小島（まんなかの島のほかに、橋をかける先になる） */
const ISLETS = [
  { x: 9, z: 86, r: 5.4, kind: 'sakura' },
  { x: 87, z: 87, r: 5, kind: 'take' },
  { x: 8, z: 9, r: 4.6, kind: 'ishi' },
  { x: 88, z: 9, r: 4.8, kind: 'himawari' },
] as const;
/** 山の頂上 */
export const PEAK = { x: 68, z: 22 } as const;

export type TreeKind = 'ki' | 'sakura' | 'momiji';
const LEAF: Record<TreeKind, string> = { ki: 'happa', sakura: 'sakura', momiji: 'momiji' };
/** 木を1本（幹と葉）。枝葉は空気の所にだけ置く */
export function treeCells(x: number, y: number, z: number, tall: number, kind: TreeKind): { x: number; y: number; z: number; b: number }[] {
  const leaf = bid(LEAF[kind]);
  const log = bid('maruta');
  const out: { x: number; y: number; z: number; b: number }[] = [];
  const top = y + tall;
  // 幹が先（空いた所にだけ置くので、先に書いたほうが残る）。葉は幹のてっぺんの 1つ下から 2つ上まで
  for (let k = 0; k < tall; k++) out.push({ x, y: y + k, z, b: log });
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy >= 0 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.abs(dx) === r && Math.abs(dz) === r && (dy >= 0 || (dx + dz + dy) % 2 === 0)) continue;
      out.push({ x: x + dx, y: top + dy, z: z + dz, b: leaf });
    }
  }
  return out;
}

/** 鉱石のかたまり: 名前・数・出る高さ・1つの大きさ */
const VEINS = [
  ['ko_sekitan', 900, 18, 64, 7], ['ko_dou', 360, 18, 48, 6], ['ko_tetsu', 640, 8, 56, 5], ['ko_kin', 220, 3, 24, 4],
  ['ko_ruri', 180, 4, 28, 5], ['ko_hi', 140, 2, 14, 5], ['ko_hisui', 80, 2, 15, 2], ['ko_kongou', 95, 2, 13, 3],
] as const;

export function createWorld(seed: number): World {
  const w = new Uint8Array(SIZE);
  const n1 = makeNoise(seed);
  const n2 = makeNoise(seed + 77);
  const rnd = mulberry32(seed);
  const B = Object.fromEntries(['kusa', 'tsuchi', 'suna', 'ishi', 'yuki', 'koori', 'iwa', 'ko_nendo', 'hana', 'take', 'kuroishi', 'mikage', 'kokeishi', 'suishou', 'suishou_b', 'kinoko', 'hikari_kinoko', 'kinoko_kasa', 'kinoko_jiku', 'oni_ishi', 'taimatsu', 'takara', 'ko_sekitan', 'ko_tetsu', 'ko_kin', 'himawari', 'ajisai', 'susuki', 'kusamura', 'kabocha', 'suika', 'maruta', 'chochin', 'kin_b', 'trophy'].map(k => [k, bid(k)])) as Record<string, number>;
  const height = new Int16Array(W * D);
  const rockA = makeField(seed + 301, 9, 7, 9);
  const caveA = makeField(seed + 401, 12, 9, 12);
  const caveB = makeField(seed + 501, 12, 9, 12);

  // ----- 地上の形 -----
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    const wob = (n1(x / 8, z / 8) - 0.5) * 0.4 + (n2(x / 3, z / 3) - 0.5) * 0.12;
    // まんなかの島（少し横長）
    const main = 1 - len((x - 48) / 39, (z - 48.5) / 37) + wob * 0.5;
    let land = main * 16;
    for (const s of ISLETS) land = Math.max(land, (1 - len(x - s.x, z - s.z) / s.r + wob * 0.4) * 4);
    let h: number;
    if (land > 0) {
      const plaza = len(x - PLAZA[0], z - PLAZA[1]);
      // 平らな土地を広くとる（家を建てやすいように、なだらかな段だけ）。広場から離れると、丘になる
      const hill = Math.max(0, n1(x / 13 + 9, z / 13) - 0.42) * Math.min(1, Math.max(0, (plaza - 15) / 9)) * 11;
      h = SEA + Math.min(2, Math.floor(land * 0.8)) + (land > 2 ? Math.floor(hill) : 0);
      const m = 1 - len(x - PEAK.x, z - PEAK.z) / 23;
      if (m > 0) h += Math.floor(m * m * 27 + m * n2(x / 3.5, z / 3.5) * 5);
    } else {
      h = SEA - 1 - Math.min(9, Math.floor(-land * 0.9 + 0.4));
    }
    // 島の端は必ず深い海（海の絵とつながる）
    const edge = Math.min(x, z, W - 1 - x, D - 1 - z);
    if (edge < 2) h = Math.min(h, SEA - 7);
    height[x * D + z] = h;

    const c = (x * D + z) * H;
    for (let y = 0; y < h; y++) {
      const depth = h - 1 - y;
      let b: number;
      if (y === 0) b = B.iwa;
      else if (h <= SEA) b = depth < 3 ? B.suna : B.ishi;
      else if (h >= SEA + 19) b = depth === 0 ? (n1(x / 3 + 60, z / 3) > 0.66 ? B.koori : B.yuki) : B.ishi;
      else if (h >= SEA + 10) b = depth === 0 && n1(x / 2, z / 2) > 0.45 ? B.kusa : B.ishi;
      else if (h === SEA + 1 && land < 1.3) b = depth < 3 ? B.suna : B.ishi;
      else b = depth === 0 ? B.kusa : depth < 4 ? B.tsuchi : B.ishi;
      if (b === B.ishi) {
        // 深い所は くろい いし。ところどころに みかげいし
        const q = rockA(x, y, z);
        if (y < 11 + q * 6) b = B.kuroishi;
        else if (q > 0.7) b = B.mikage;
      } else if (b === B.suna && n2(x / 2.6 + 40, z / 2.6) > 0.74) b = B.ko_nendo; // 浜べと浅い海の底のねんど
      w[c + y] = b;
    }
    for (let y = h; y < SEA; y++) w[c + y] = MIZU;
  }
  const surface = (x: number, z: number) => height[x * D + z];

  // ----- 鉱石 -----
  const stone = new Set([B.ishi, B.kuroishi, B.mikage]);
  for (const [key, count, lo, hi, size] of VEINS) {
    const ore = bid(key);
    for (let k = 0; k < count; k++) {
      let x = 3 + Math.floor(rnd() * (W - 6));
      let y = lo + Math.floor(rnd() * (hi - lo));
      let z = 3 + Math.floor(rnd() * (D - 6));
      for (let q = 0; q < size; q++) {
        if (inWorld(x, y, z) && stone.has(w[idx(x, y, z)])) w[idx(x, y, z)] = ore;
        const step = Math.floor(rnd() * 6);
        if (step < 2) x += step * 2 - 1; else if (step < 4) y += (step - 2) * 2 - 1; else z += (step - 4) * 2 - 1;
      }
    }
  }

  // ----- ほらあな（くねくねした細い道）。海の底と地面の近くは、くずれないように残す -----
  for (let x = 2; x < W - 2; x++) for (let z = 2; z < D - 2; z++) {
    const h = surface(x, z);
    // 広場の下は、かならず屋根を残す（はじめに立つ所に穴があくと、落ちてしまう）
    const open = n2(x / 6 + 70, z / 6) > 0.8 && len(x - PLAZA[0], z - PLAZA[1]) > 16;
    const roof = h > SEA ? h - (open ? 0 : 5) : h - 6;
    for (let y = 2; y < roof; y++) {
      const a = caveA(x, y, z) - 0.5;
      if (a > 0.055 || a < -0.055) continue;
      const b = caveB(x, y, z) - 0.5;
      if (b > 0.07 || b < -0.07) continue;
      w[idx(x, y, z)] = y < 4 ? YOGAN : AIR;
    }
  }

  // ----- 大きな空間 -----
  const carve = (x: number, y: number, z: number, to = AIR) => { if (x > 1 && z > 1 && x < W - 2 && z < D - 2 && y > 0 && y < H) w[idx(x, y, z)] = to; };
  for (const q of ZONES) {
    for (let x = q.x - q.r - 2; x <= q.x + q.r + 2; x++) for (let z = q.z - q.r - 2; z <= q.z + q.r + 2; z++) {
      const d = len(x - q.x, z - q.z) / (q.r * (0.86 + n1(x / 4 + 30, z / 4) * 0.28));
      if (d >= 1) continue;
      const tall = Math.floor(Math.sqrt(1 - d * d) * q.tall * (0.8 + n2(x / 3, z / 3 + 50) * 0.35)) + 1;
      for (let y = q.floor; y < q.floor + tall && y < surface(x, z) - 4; y++) carve(x, y, z);
      const ground = q.id === 'kinoko' ? B.kokeishi : q.id === 'suishou' ? B.mikage : q.id === 'oni' ? B.kuroishi : B.ishi;
      carve(x, q.floor - 1, z, ground);
      carve(x, q.floor - 2, z, ground);
      if (q.id === 'mizuumi' && d < 0.72) { carve(x, q.floor - 1, z, MIZU); carve(x, q.floor - 2, z, MIZU); carve(x, q.floor - 3, z, d < 0.45 ? MIZU : ground); carve(x, q.floor - 4, z, ground); }
      if (q.id === 'oni' && d > 0.55 && d < 0.94) { carve(x, q.floor - 1, z, YOGAN); carve(x, q.floor - 2, z, YOGAN); carve(x, q.floor - 3, z, ground); }
    }
  }

  // ----- 道（入り口から おにの しろ まで、歩いて下りられる） -----
  const lamps: [number, number, number][] = [];
  /** 足もと。掘り終えてから置く（掘りながら置くと、つぎの段が前の段をけずって、のぼれなくなる） */
  const treads: [number, number, number][] = [];
  let since = 0;
  for (let k = 0; k + 1 < PATH.length; k++) {
    const [ax, ay, az] = PATH[k];
    const [bx, by, bz] = PATH[k + 1];
    const steps = Math.ceil(len(bx - ax, bz - az) * 2);
    for (let q = 0; q <= steps; q++) {
      const t = q / steps;
      const bend = (n1(t * 5 + k * 9, k * 3.3) - 0.5) * 5 * t * (1 - t) * 4;
      const cx = ax + (bx - ax) * t + bend * ((bz - az) / (steps / 2));
      const cz = az + (bz - az) * t - bend * ((bx - ax) / (steps / 2));
      const fy = Math.floor(ay + (by - ay) * t);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (dx * dx + dz * dz > 5) continue;
        const x = Math.floor(cx) + dx;
        const z = Math.floor(cz) + dz;
        if (dx * dx + dz * dz <= 2) treads.push([x, fy - 1, z]);
        for (let y = fy; y < fy + (dx * dx + dz * dz > 3 ? 3 : 4); y++) carve(x, y, z);
      }
      if (++since > 17 && fy > ZONES[1].floor) { since = 0; lamps.push([Math.floor(cx), fy, Math.floor(cz)]); }
    }
  }
  // 穴・水・ようがんの上には橋をかける
  for (const [x, y, z] of treads) {
    const low = w[idx(x, y, z)];
    if (low === AIR || low === MIZU || low === YOGAN) carve(x, y, z, low === YOGAN ? B.kuroishi : B.ishi);
  }
  // だれかが のこした たいまつ（きのこの もり まで。壁ぎわに寄せる）
  for (const [x, y, z] of lamps) {
    for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [0, 0]]) {
      const i = idx(x + dx, y, z + dz);
      if (w[i] === AIR && stone.has(w[i - 1])) { w[i] = B.taimatsu; break; }
    }
  }
  /** 床の上の空いた所に置く */
  const onFloor = (x: number, z: number, from: number, b: number): boolean => {
    if (!inWorld(x, from, z)) return false;
    let y = from;
    while (y > 1 && w[idx(x, y - 1, z)] === AIR) y--;
    const under = w[idx(x, y - 1, z)];
    if (w[idx(x, y, z)] !== AIR || under === MIZU || under === YOGAN || !BLOCK_BY_ID[under]?.opaque) return false;
    w[idx(x, y, z)] = b;
    return true;
  };

  // ----- きのこの もり -----
  {
    const q = ZONES[1];
    const caps: [number, number][] = [];
    for (let k = 0; k < 160 && caps.length < 15; k++) {
      const x = q.x - 11 + Math.floor(rnd() * 23);
      const z = q.z - 11 + Math.floor(rnd() * 23);
      const tall = 3 + Math.floor(rnd() * 4);
      if (len(x - q.x, z - q.z) > 11 || len(x - q.x, z - q.z) < 3 || w[idx(x, q.floor, z)] !== AIR || w[idx(x, q.floor + tall + 1, z)] !== AIR) continue;
      // 道の上には はやさない（かさで頭がつかえて、もどれなくなる）
      if (caps.some(([a, b]) => len(a - x, b - z) < 4.2) || treads.some(([a, , b]) => Math.abs(a - x) < 4 && Math.abs(b - z) < 4) || CHESTS.some(([a, b]) => Math.abs(a - x) < 2 && Math.abs(b - z) < 2)) continue;
      caps.push([x, z]);
      for (let y = 0; y < tall; y++) carve(x, q.floor + y, z, B.kinoko_jiku);
      const r = tall > 4 ? 2 : 1;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const rim = Math.abs(dx) === r || Math.abs(dz) === r;
        if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
        if (w[idx(x + dx, q.floor + tall, z + dz)] === AIR) carve(x + dx, q.floor + tall, z + dz, B.kinoko_kasa);
        if (rim && r > 1 && w[idx(x + dx, q.floor + tall - 1, z + dz)] === AIR) carve(x + dx, q.floor + tall - 1, z + dz, B.kinoko_kasa);
      }
    }
    for (let k = 0; k < 90; k++) onFloor(q.x - 13 + Math.floor(rnd() * 27), q.z - 13 + Math.floor(rnd() * 27), q.floor + 1, rnd() < 0.42 ? B.hikari_kinoko : B.kinoko);
  }
  // ----- すいしょうの ま -----
  {
    const q = ZONES[2];
    for (let k = 0; k < 70; k++) {
      const x = q.x - 11 + Math.floor(rnd() * 23);
      const z = q.z - 11 + Math.floor(rnd() * 23);
      if (rnd() < 0.3) {
        const n = 1 + Math.floor(rnd() * 3);
        for (let y = 0; y < n; y++) if (!onFloor(x, z, q.floor + n, B.suishou_b)) break;
      }
      onFloor(x, z, q.floor + 5, B.suishou);
    }
    // 天井から下がる すいしょう
    for (let k = 0; k < 26; k++) {
      const x = q.x - 9 + Math.floor(rnd() * 19);
      const z = q.z - 9 + Math.floor(rnd() * 19);
      let y = q.floor + 3;
      while (y < q.floor + 14 && w[idx(x, y, z)] === AIR) y++;
      const n = 1 + Math.floor(rnd() * 2);
      for (let j = 1; j <= n; j++) if (w[idx(x, y - j, z)] === AIR && y - j > q.floor + 2) w[idx(x, y - j, z)] = B.suishou_b;
    }
  }
  // ほらあなの あちこちに、ひかる きのこ と すいしょう（まっくらで迷わないように）
  for (let k = 0; k < 1500; k++) {
    const x = 6 + Math.floor(rnd() * (W - 12));
    const z = 6 + Math.floor(rnd() * (D - 12));
    const y = 5 + Math.floor(rnd() * 30);
    if (w[idx(x, y, z)] === AIR && surface(x, z) > y + 3) onFloor(x, z, y, y > 16 ? (rnd() < 0.5 ? B.hikari_kinoko : B.kinoko) : B.suishou);
  }

  // ----- おにの しろ -----
  {
    const q = ZONES[3];
    const [cx, fy, cz] = [q.x, q.floor, q.z];
    for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) {
      carve(cx + dx, fy - 1, cz + dz, B.oni_ishi);
      const wall = Math.abs(dx) === 5 || Math.abs(dz) === 5;
      const post = Math.abs(dx) === 5 && Math.abs(dz) === 5;
      for (let y = 0; y < 7; y++) carve(cx + dx, fy + y, cz + dz, post || (wall && (y < 4 || (y === 4 && (dx + dz) % 2 === 0))) ? B.oni_ishi : AIR);
      if (post) carve(cx + dx, fy + 7, cz + dz, B.chochin);
    }
    // 入り口は道の来るほう（東）と、その反対
    for (const s of [5, -5]) for (let y = 0; y < 3; y++) for (let d = -1; d <= 1; d++) carve(cx + s, fy + y, cz + d);
    // おくの宝の台
    for (let dz = -2; dz <= 2; dz++) carve(cx - 3, fy, cz + dz, B.oni_ishi);
    carve(cx - 3, fy + 1, cz, B.takara);
    for (const dz of [-2, 2]) carve(cx - 3, fy + 1, cz + dz, B.kin_b);
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) carve(cx + dx, fy, cz + dz, B.chochin);
  }

  // ----- たからばこ（場所は決まっていて、いちどだけ開く） -----
  for (const [x, z, from] of CHESTS) {
    if (from === 0) { const y = surface(x, z); w[idx(x, y, z)] = B.takara; continue; }
    const i = idx(x, from - 2, z);
    if (w[idx(x, from - 3, z)] === MIZU || w[i - 1] === MIZU) for (let y = from - 6; y < from - 1; y++) w[idx(x, y, z)] = B.ishi; // みずうみの まんなかの 島
    // その所と まわりの きのこや すいしょうを どける（箱がかならず置けて、見えて、押せるように）
    const soft = [B.kinoko, B.hikari_kinoko, B.kinoko_jiku, B.suishou, B.suishou_b];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = from - 5; y <= from + 1; y++) {
      const j = idx(x + dx, y, z + dz);
      if (soft.includes(w[j])) w[j] = AIR;
    }
    let y = from;
    while (y > 1 && w[idx(x, y - 1, z)] === AIR) y--;
    if (w[idx(x, y - 1, z)] === MIZU) w[idx(x, y - 1, z)] = B.ishi;
    w[idx(x, y, z)] = B.takara;
  }

  // ----- 地上の草木 -----
  const put = (x: number, y: number, z: number, b: number) => {
    if (inWorld(x, y, z) && w[idx(x, y, z)] === AIR) w[idx(x, y, z)] = b;
  };
  const grassAt = (x: number, z: number) => inWorld(x, 0, z) && w[idx(x, surface(x, z) - 1, z)] === B.kusa && w[idx(x, surface(x, z), z)] === AIR;
  const tree = (x: number, z: number, kind: TreeKind) => {
    const y = surface(x, z);
    w[idx(x, y - 1, z)] = B.tsuchi;
    for (const c of treeCells(x, y, z, 4 + Math.floor(rnd() * 2), kind)) put(c.x, c.y, c.z, c.b);
  };
  const bamboo = (cx: number, cz: number, n: number, spread: number) => {
    for (let k = 0; k < n; k++) {
      const x = cx + Math.floor((rnd() - 0.5) * spread * 2);
      const z = cz + Math.floor((rnd() - 0.5) * spread * 2);
      if (!inWorld(x, 0, z) || surface(x, z) <= SEA || !BLOCK_BY_ID[w[idx(x, surface(x, z) - 1, z)]]?.opaque) continue;
      const t = 4 + Math.floor(rnd() * 4);
      for (let q = 0; q < t; q++) put(x, surface(x, z) + q, z, B.take);
    }
  };
  for (const s of ISLETS) {
    if (s.kind === 'sakura') tree(s.x, s.z, 'sakura');
    else if (s.kind === 'take') bamboo(s.x, s.z, 9, 2);
    else if (s.kind === 'ishi') {
      for (const [dx, dz, t, b] of [[1, 0, 2, B.ko_tetsu], [0, 1, 3, B.ko_sekitan], [-1, 0, 1, B.ko_tetsu], [0, -1, 2, B.ko_kin]]) for (let k = 0; k < t; k++) put(s.x + dx, surface(s.x + dx, s.z + dz) + k, s.z + dz, b);
    } else for (let k = 0; k < 9; k++) { const x = s.x - 2 + Math.floor(rnd() * 5); const z = s.z - 2 + Math.floor(rnd() * 5); if (surface(x, z) > SEA) put(x, surface(x, z), z, B.himawari); }
  }
  bamboo(22, 74, 46, 6);
  // 森: 西はさくら、東はもみじ。広場は家を建てるために空ける
  const trees: [number, number][] = [];
  for (let k = 0; k < 5000 && trees.length < 104; k++) {
    const x = 4 + Math.floor(rnd() * (W - 8));
    const z = 4 + Math.floor(rnd() * (D - 8));
    const y = surface(x, z);
    if (!grassAt(x, z) || y > SEA + 12) continue;
    if (len(x - PLAZA[0], z - PLAZA[1]) < 13 || len(x - CAVE_MOUTH[0], z - CAVE_MOUTH[1]) < 6) continue;
    if (trees.some(([tx, tz]) => len(tx - x, tz - z) < 3.7)) continue;
    trees.push([x, z]);
    tree(x, z, len(x - 20, z - 36) < 13 ? 'sakura' : x > 68 && z > 44 ? 'momiji' : rnd() < 0.05 ? 'sakura' : 'ki');
  }
  const scatter = (b: number, n: number, ok: (x: number, z: number) => boolean) => {
    for (let k = 0, f = 0; k < n * 40 && f < n; k++) {
      const x = Math.floor(rnd() * W);
      const z = Math.floor(rnd() * D);
      if (!grassAt(x, z) || !ok(x, z)) continue;
      w[idx(x, surface(x, z), z)] = b;
      f++;
    }
  };
  scatter(B.kusamura, 210, () => true);
  scatter(B.hana, 70, () => true);
  scatter(B.susuki, 40, x => x > 66);
  scatter(B.ajisai, 26, (x, z) => x < 40 && z > 50);
  scatter(B.himawari, 24, (x, z) => len(x - 62, z - 74) < 9);
  scatter(B.kabocha, 7, (x, z) => x > 60 && z > 50);
  scatter(B.suika, 7, (_, z) => z > 66);
  return w;
}

const bases = new Map<number, World>();
/** もとの地形（読むだけ）。保存と読み戻しに使うので、1つだけ持っておく */
function baseOf(seed: number): World {
  let b = bases.get(seed);
  if (!b) { bases.clear(); b = createWorld(seed); bases.set(seed, b); }
  return b;
}

// ===== 保存の形（もとの地形とちがう所を「とばす数・番号・長さ」で書いて、base64 に） =====

export const encodeWorld = (w: World, seed: number): string => encodeDiff(w, baseOf(seed));
export const decodeWorld = (text: string, seed: number): World | null => decodeDiff(text, baseOf(seed));

export function encodeDiff(w: World, base: World): string {
  const out: number[] = [];
  const num = (n: number) => { for (; n >= 128; n = Math.floor(n / 128)) out.push((n % 128) | 128); out.push(n); };
  let last = 0;
  for (let i = 0; i < SIZE; i++) {
    if (w[i] === base[i]) continue;
    const b = w[i];
    let n = 1;
    while (i + n < SIZE && w[i + n] === b && base[i + n] !== b) n++;
    num(i - last);
    out.push(b);
    num(n);
    i += n - 1;
    last = i + 1;
  }
  let s = '';
  for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.slice(i, i + 4096));
  return btoa(s);
}

/** 読み戻す。壊れていたら null（知らない番号は空気にする） */
export function decodeDiff(text: string, base: World): World | null {
  try {
    const s = atob(text);
    const w = base.slice();
    let p = 0;
    const num = (): number => {
      let n = 0;
      let mul = 1;
      let c: number;
      do {
        if (p >= s.length) throw new Error('short');
        c = s.charCodeAt(p++);
        n += (c & 127) * mul;
        mul *= 128;
      } while (c & 128);
      return n;
    };
    let i = 0;
    while (p < s.length) {
      i += num();
      if (p >= s.length) return null;
      const b = s.charCodeAt(p++);
      const n = num();
      if (i + n > SIZE) return null;
      w.fill(BLOCK_BY_ID[b] ? b : AIR, i, i + n);
      i += n;
    }
    return w;
  } catch {
    return null;
  }
}

// ===== 視線の当たり判定 =====

export interface Hit {
  x: number; y: number; z: number;
  /** 当たった面の向き（となりのマスは x+nx, y+ny, z+nz） */
  nx: number; ny: number; nz: number;
  b: number;
  dist: number;
}

/** 目の位置から向きへたどって、はじめに当たるブロック。水とようがんは、wet のときだけ当たる */
export function raycast(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, wet = false): Hit | null {
  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const sz = Math.sign(dz);
  const inv = (d: number) => (d === 0 ? Infinity : Math.abs(1 / d));
  const tdx = inv(dx);
  const tdy = inv(dy);
  const tdz = inv(dz);
  const first = (o: number, c: number, s: number, t: number) => (s === 0 ? Infinity : (s > 0 ? c + 1 - o : o - c) * t);
  let tx = first(ox, x, sx, tdx);
  let ty = first(oy, y, sy, tdy);
  let tz = first(oz, z, sz, tdz);
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;
  for (let k = 0; k < 600 && t <= max; k++) {
    const b = at(w, x, y, z);
    if (b !== AIR && k > 0 && (wet || (b !== MIZU && b !== YOGAN))) return { x, y, z, nx, ny, nz, b, dist: t };
    if (tx <= ty && tx <= tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty <= tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}
