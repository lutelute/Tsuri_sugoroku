// くにづくり: ブロックの並びから、描く面（四角形）を作る。見えない面は作らず、角のかげ（AO）と明るさを頂点に入れる。
// 頂点は 9 個の数: x y z / u v 層 / 面の向きの明るさ 空の光 あかりの光。四角形は4頂点ずつ並べ、共通の順番（0 1 2 0 2 3）で描く。
import { AIR, BLOCK_BY_ID, bid, MIX_GLOW, mixKey } from '../../../game/kuni/blocks';
import type { BlockDef, TileName, MixTile } from '../../../game/kuni/blocks';
import { CHUNK } from '../../../game/kuni/light';
import type { LightMap } from '../../../game/kuni/light';
import { GLASS } from '../../../game/kuni/tanks';
import { D, H, SEA, W, idx } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import { LAYER } from './textures';

export const FLOATS = 9;

/** 伸びる頂点の入れ物 */
export class Mesh {
  data = new Float32Array(4096 * FLOATS);
  n = 0;
  /** 空の光が届く面があるか（空から見るとき、地下のまとまりを描かずにすませる） */
  sunny = false;
  reset(): void { this.n = 0; this.sunny = false; }
  get quads(): number { return this.n / (FLOATS * 4); }
  get used(): Float32Array { return this.data.subarray(0, this.n); }
  /** ほかの束を後ろにつなぐ */
  join(o: Mesh): void {
    if (this.n + o.n > this.data.length) { const bigger = new Float32Array((this.n + o.n) * 2); bigger.set(this.used); this.data = bigger; }
    this.data.set(o.used, this.n);
    this.n += o.n;
  }
  v(x: number, y: number, z: number, u: number, v: number, layer: number, shade: number, sky: number, lamp: number): void {
    if (this.n + FLOATS > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    if (sky > 0) this.sunny = true;
    const d = this.data;
    let n = this.n;
    d[n++] = x; d[n++] = y; d[n++] = z; d[n++] = u; d[n++] = v; d[n++] = layer; d[n++] = shade; d[n++] = sky; d[n++] = lamp;
    this.n = n;
  }
}

/** 6つの面: 向き・4つの角（外から見て左まわり）・面の明るさ。角ごとの絵の位置は UV の表 */
export const FACES = [
  { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.55 },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.74 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.74 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.87 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.87 },
] as const;
const UV_TOP = [[0, 0], [0, 1], [1, 1], [1, 0]] as const;
const UV_SIDE = [[0, 1], [1, 1], [1, 0], [0, 0]] as const;
const AO = [0.52, 0.7, 0.86, 1] as const;

const OPAQUE = (() => {
  const a = new Uint8Array(256);
  BLOCK_BY_ID.forEach((b, id) => { if (b?.opaque) a[id] = 1; });
  return a;
})();

/** 自分で光る絵（かげも夜も関係なく、そのままの色で出す） */
const GLOW = new Set<number>([LAYER.chochin, LAYER.todai, LAYER.yogan, LAYER.hi, LAYER.andon, LAYER.hikari_b, LAYER.hikari_kinoko, LAYER.suishou, LAYER.hoshi_ishi, LAYER.kurage]);
/** 自分の色のまま明るく見える絵（まわりの明かりの色にそまる） */
const SOFT = new Set<number>([LAYER.sun_stone, LAYER.moon_stone, LAYER.star_stone, LAYER.suishou_b, LAYER.kinoko_kasa, LAYER.fuin, LAYER.shinju_b, LAYER.kai_uchi, ...Array.from({ length: MIX_GLOW }, (_, k) => LAYER[mixKey(k) as MixTile])]);
/** 光る面の印。描画側は、あかりの光が 1.5 をこえていたら光る面とみなす */
const EMIT = 2;
const SHOJI = bid('shoji');
const MIZU = bid('mizu');
const YOGAN = bid('yogan');

const get = (w: World, x: number, y: number, z: number): number => (x < 0 || z < 0 || x >= W || z >= D || y < 0 || y >= H ? AIR : w[idx(x, y, z)]);

/** 面 f の角 k が見る 4マス（面の前・よこ・よこ・ななめ）の、ブロックからのずれ。12 個ずつ並べる */
const NEAR = (() => {
  const a = new Int8Array(6 * 4 * 12);
  FACES.forEach((face, f) => {
    const axis = f < 2 ? 1 : f < 4 ? 0 : 2;
    const t1 = axis === 0 ? 1 : 0;
    const t2 = axis === 2 ? 1 : 2;
    face.c.forEach((c, k) => {
      const o1 = [0, 0, 0];
      const o2 = [0, 0, 0];
      o1[t1] = c[t1] ? 1 : -1;
      o2[t2] = c[t2] ? 1 : -1;
      const at = (f * 4 + k) * 12;
      for (let q = 0; q < 3; q++) {
        a[at + q] = face.n[q];
        a[at + 3 + q] = face.n[q] + o1[q];
        a[at + 6 + q] = face.n[q] + o2[q];
        a[at + 9 + q] = face.n[q] + o1[q] + o2[q];
      }
    });
  });
  return a;
})();
const ao = [0, 0, 0, 0];
const skyAt = [0, 0, 0, 0];
/** 空の明かりの いちばん下（せり上がりの途中、土の中の面が まっ黒に見えないように） */
let leastSky = 0;
const lampAt = [0, 0, 0, 0];

const MADO_GLASS = BLOCK_BY_ID.find(b => b?.key === 'glass')?.id ?? 13;
/** ガラスの面: となりも ガラスなら わくを描かず、大きな1まいに見せる（すいそうの中が見える） */
function glassFace(m: Mesh, w: World, light: LightMap, x: number, y: number, z: number, f: number, layer: number): void {
  const face = FACES[f];
  const uv = f < 2 ? UV_TOP : UV_SIDE;
  const at = (u: number, v: number) => face.c[uv.findIndex(q => q[0] === u && q[1] === v)];
  const [o, a, b] = [at(0, 0), at(1, 0), at(0, 1)];
  const du = [a[0] - o[0], a[1] - o[1], a[2] - o[2]];
  const dv = [b[0] - o[0], b[1] - o[1], b[2] - o[2]];
  const [nx, ny, nz] = [x + face.n[0], y + face.n[1], z + face.n[2]];
  const inside = nx >= 0 && nz >= 0 && nx < W && nz < D && ny < H;
  const sky = Math.max(leastSky, inside ? light.sky[idx(nx, ny, nz)] / 15 : 1);
  const lamp = inside ? light.lamp[idx(nx, ny, nz)] / 15 : 0;
  const part = (u0: number, u1: number, v0: number, v1: number) => {
    for (let k = 0; k < 4; k++) {
      const [u, v] = [uv[k][0] ? u1 : u0, uv[k][1] ? v1 : v0];
      m.v(x + o[0] + du[0] * u + dv[0] * v, y + o[1] + du[1] * u + dv[1] * v, z + o[2] + du[2] * u + dv[2] * v, u, v, layer, face.shade, sky, lamp);
    }
  };
  const open = (d: readonly number[], q: number) => get(w, x + d[0] * q, y + d[1] * q, z + d[2] * q) !== MADO_GLASS;
  const e = 1 / 16;
  if (open(du, -1)) part(0, e, 0, 1);
  if (open(du, 1)) part(1 - e, 1, 0, 1);
  if (open(dv, -1)) part(0, 1, 0, e);
  if (open(dv, 1)) part(0, 1, 1 - e, 1);
  // ひかりの すじは、ところどころにだけ
  if ((x * 7 + y * 13 + z * 5 + f) % 6 === 0) part(3 * e, 13 * e, 3 * e, 13 * e);
}

function cubeFaces(m: Mesh, w: World, light: LightMap, def: BlockDef, x: number, y: number, z: number): void {
  // 障子は、うら側（部屋の中）のあかりを通す
  let through = 0;
  if (def.id === SHOJI) for (const f of FACES) {
    const [ax, ay, az] = [x + f.n[0], y + f.n[1], z + f.n[2]];
    if (ax >= 0 && az >= 0 && ax < W && az < D && ay >= 0 && ay < H) through = Math.max(through, light.lamp[idx(ax, ay, az)] / 15);
  }
  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const nx = x + face.n[0];
    const ny = y + face.n[1];
    const nz = z + face.n[2];
    if (ny < 0) continue;
    // 島の箱の外側の壁は海の底。海の上に出ている所だけ描く
    if (y < SEA && (nx < 0 || nz < 0 || nx >= W || nz >= D)) continue;
    const nb = get(w, nx, ny, nz);
    if (OPAQUE[nb] || (nb === def.id && !def.opaque)) continue;
    const layer = LAYER[f === 0 ? def.top : f === 1 ? def.bottom : def.side];
    if (def.id === MADO_GLASS) { glassFace(m, w, light, x, y, z, f, layer); continue; }
    const uv = f < 2 ? UV_TOP : UV_SIDE;
    for (let k = 0; k < 4; k++) {
      const o = (f * 4 + k) * 12;
      const s1 = OPAQUE[get(w, x + NEAR[o + 3], y + NEAR[o + 4], z + NEAR[o + 5])];
      const s2 = OPAQUE[get(w, x + NEAR[o + 6], y + NEAR[o + 7], z + NEAR[o + 8])];
      const s3 = OPAQUE[get(w, x + NEAR[o + 9], y + NEAR[o + 10], z + NEAR[o + 11])];
      ao[k] = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
      let cnt = 0;
      let sky = 0;
      let lamp = 0;
      for (let q = 0; q < 4; q++) {
        if ((q === 1 && s1) || (q === 2 && s2) || (q === 3 && (s3 || (s1 && s2)))) continue;
        const cx = x + NEAR[o + q * 3];
        const cy = y + NEAR[o + q * 3 + 1];
        const cz = z + NEAR[o + q * 3 + 2];
        cnt++;
        if (cx < 0 || cz < 0 || cx >= W || cz >= D || cy < 0 || cy >= H) { sky += 15; continue; }
        const i = idx(cx, cy, cz);
        sky += light.sky[i];
        lamp += light.lamp[i];
      }
      skyAt[k] = Math.max(leastSky, sky / (cnt * 15));
      lampAt[k] = lamp / (cnt * 15);
    }
    // かげの出方がななめに割れないように、明るい対角で折る
    const start = ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0;
    const glow = GLOW.has(layer);
    const soft = SOFT.has(layer) ? 0.72 : 0;
    for (let j = 0; j < 4; j++) {
      const k = (j + start) % 4;
      const c = face.c[k];
      m.v(x + c[0], y + c[1], z + c[2], uv[k][0], uv[k][1], layer, face.shade * AO[ao[k]], skyAt[k], glow ? EMIT : Math.max(lampAt[k], soft, f < 2 ? 0 : through));
    }
  }
}

/** 水とようがん。いちばん上のマスは、すこし低い面にする。海の水面は別に描くので、ここでは作らない */
function liquidFaces(m: Mesh, w: World, light: LightMap, def: BlockDef, x: number, y: number, z: number): void {
  const layer = LAYER[def.top];
  const top = get(w, x, y + 1, z) === def.id ? 1 : 0.875;
  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const nx = x + face.n[0];
    const ny = y + face.n[1];
    const nz = z + face.n[2];
    if (nx < 0 || nz < 0 || nx >= W || nz >= D || ny < 0 || ny >= H) continue;
    const nb = w[idx(nx, ny, nz)];
    if (nb === def.id || (f !== 0 && OPAQUE[nb]) || (f === 0 && (top === 1 || (def.id === MIZU && y === SEA - 1)))) continue;
    const i = idx(nx, ny, nz);
    const uv = f < 2 ? UV_TOP : UV_SIDE;
    // ガラスの むこうの水は、中が見えるように うすく（面の明るさ +2 が その印）
    const thin = def.id === MIZU && f > 1 && GLASS.has(nb) ? 2 : 0;
    for (let k = 0; k < 4; k++) {
      const c = face.c[k];
      m.v(x + c[0], y + (c[1] ? top : 0), z + c[2], uv[k][0], uv[k][1], layer, face.shade + thin, light.sky[i] / 15, GLOW.has(layer) ? EMIT : light.lamp[i] / 15);
    }
  }
}

/** 1/16 単位の箱を1つ。cull(面) が true の面は作らない */
export function boxFaces(
  m: Mesh, ox: number, oy: number, oz: number, b: readonly [number, number, number, number, number, number],
  top: number, side: number, sky: number, lamp: number, cull?: (f: number) => boolean,
): void {
  for (let f = 0; f < 6; f++) {
    if (cull?.(f)) continue;
    const face = FACES[f];
    const layer = f < 2 ? top : side;
    for (let k = 0; k < 4; k++) {
      const c = face.c[k];
      const px = c[0] ? b[3] : b[0];
      const py = c[1] ? b[4] : b[1];
      const pz = c[2] ? b[5] : b[2];
      const u = f < 2 ? px : f === 2 ? 16 - pz : f === 3 ? pz : f === 4 ? px : 16 - px;
      const v = f < 2 ? pz : 16 - py;
      m.v(ox + px / 16, oy + py / 16, oz + pz / 16, u / 16, v / 16, layer, face.shade, sky, GLOW.has(layer) ? EMIT : lamp);
    }
  }
}

function crossFaces(m: Mesh, x: number, y: number, z: number, tile: TileName, y0: number, h: number, sky: number, lamp0: number): void {
  const layer = LAYER[tile];
  const lamp = GLOW.has(layer) ? EMIT : lamp0;
  const a = 0.1;
  const b = 0.9;
  const lo = y + y0 / 16;
  const hi = lo + h / 16;
  for (const [x0, z0, x1, z1] of [[a, a, b, b], [b, b, a, a], [a, b, b, a], [b, a, a, b]]) {
    m.v(x + x0, lo, z + z0, 0, 1, layer, 0.95, sky, lamp);
    m.v(x + x1, lo, z + z1, 1, 1, layer, 0.95, sky, lamp);
    m.v(x + x1, hi, z + z1, 1, 0, layer, 1, sky, lamp);
    m.v(x + x0, hi, z + z0, 0, 0, layer, 1, sky, lamp);
  }
}

/** 壁に付く物（たいまつ・はしご）の向き: 0〜3 = 壁が +z・+x・-z・-x。-1 は壁に付いていない */
const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
function wallOf(w: World, x: number, y: number, z: number): number {
  return SIDES.findIndex(([dx, dz]) => OPAQUE[get(w, x + dx, y, z + dz)] === 1);
}
/** 箱を、たての軸で 90度ずつ回す（0 は +z 向きのまま） */
function spin(b: readonly number[], q: number): readonly [number, number, number, number, number, number] {
  if (q === 0) return [b[0], b[1], b[2], b[3], b[4], b[5]];
  if (q === 1) return [b[2], b[1], 16 - b[3], b[5], b[4], 16 - b[0]];
  if (q === 2) return [16 - b[3], b[1], 16 - b[5], 16 - b[0], b[4], 16 - b[2]];
  return [16 - b[5], b[1], b[0], 16 - b[2], b[4], b[3]];
}

/** のれんの向き: 左右の壁より前後の壁のほうが多ければ、90度回す */
function turned(w: World, x: number, y: number, z: number): boolean {
  const wall = (dx: number, dz: number) => (get(w, x + dx, y, z + dz) !== AIR ? 1 : 0);
  return wall(0, 1) + wall(0, -1) > wall(1, 0) + wall(-1, 0);
}

export function blockFaces(m: Mesh, water: Mesh, w: World, light: LightMap, x: number, y: number, z: number): void {
  const i = idx(x, y, z);
  const def = BLOCK_BY_ID[w[i]];
  if (!def) return;
  if (def.shape === 'cube') { cubeFaces(m, w, light, def, x, y, z); return; }
  if (def.shape === 'liquid') { liquidFaces(def.id === YOGAN ? m : water, w, light, def, x, y, z); return; }
  const sky = light.sky[i] / 15;
  const lamp = light.lamp[i] / 15;
  if (def.shape === 'cross') { crossFaces(m, x, y, z, def.top, 0, 16, sky, lamp); return; }
  const turn = def.autoAxis && turned(w, x, y, z);
  let lean = -1;
  if (def.wall) {
    lean = wallOf(w, x, y, z);
    // 壁のない はしごは、下か上の はしごと同じ向き
    if (def.climb) for (let k = 1; k < 8 && lean < 0; k++) for (const s of [-1, 1]) if (lean < 0 && w[i + s] === def.id && y + s * k > 0 && w[i + s * k] === def.id) lean = wallOf(w, x, y + s * k, z);
    // 床に立つ たいまつは、まっすぐ
    if (!def.climb && (BLOCK_BY_ID[get(w, x, y - 1, z)]?.solid ?? 0) >= 0.5) lean = -1;
  }
  for (const p of def.parts ?? []) {
    const b = turn ? ([p.box[2], p.box[1], p.box[0], p.box[5], p.box[4], p.box[3]] as const) : lean >= 0 ? spin(def.climb ? p.box : [p.box[0], p.box[1] + 3, p.box[2] + 5, p.box[3], p.box[4] + 3, p.box[5] + 5], lean) : p.box;
    boxFaces(m, x, y, z, b, LAYER[p.top], LAYER[p.side], sky, lamp, f => {
      const n = FACES[f].n;
      const flush = f === 0 ? b[4] === 16 : f === 1 ? b[1] === 0 : f === 2 ? b[3] === 16 : f === 3 ? b[0] === 0 : f === 4 ? b[5] === 16 : b[2] === 0;
      return flush && OPAQUE[get(w, x + n[0], y + n[1], z + n[2])] === 1;
    });
  }
  if (def.shape === 'fence') {
    const layer = LAYER[def.side];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nb = get(w, x + dx, y, z + dz);
      if (nb !== def.id && !OPAQUE[nb]) continue;
      for (const [lo, hi] of [[5, 8], [11, 14]]) {
        const b = dx ? ([dx > 0 ? 10 : 0, lo, 7, dx > 0 ? 16 : 6, hi, 9] as const) : ([7, lo, dz > 0 ? 10 : 0, 9, hi, dz > 0 ? 16 : 6] as const);
        boxFaces(m, x, y, z, b, layer, layer, sky, lamp);
      }
    }
  }
  if (def.plant) crossFaces(m, x, y, z, def.plant.tile, def.plant.y, def.plant.h, sky, lamp);
}

/** 16 立方のまとまりを1つ作る。水だけは、透かして描くので別の束へ */
export function meshChunk(m: Mesh, water: Mesh, w: World, light: LightMap, cx: number, cy: number, cz: number, least = 0): void {
  leastSky = least;
  m.reset();
  water.reset();
  const y1 = Math.min(H, (cy + 1) * CHUNK);
  for (let x = cx * CHUNK; x < Math.min(W, (cx + 1) * CHUNK); x++) for (let z = cz * CHUNK; z < Math.min(D, (cz + 1) * CHUNK); z++) {
    const base = idx(x, 0, z);
    for (let y = cy * CHUNK; y < y1; y++) if (w[base + y] !== AIR) blockFaces(m, water, w, light, x, y, z);
  }
}

const FULL_LIGHT: LightMap = { sky: new Uint8Array(W * D * H).fill(15), lamp: new Uint8Array(W * D * H) };
/** 置く前の見本（せっけいず）。cells だけの島を作って、同じ描き方で面にする */
export function meshGhost(m: Mesh, cells: readonly { x: number; y: number; z: number; b: number }[]): void {
  leastSky = 0;
  m.reset();
  const w = new Uint8Array(W * D * H);
  const inside = cells.filter(c => c.b !== AIR && c.x >= 0 && c.x < W && c.z >= 0 && c.z < D && c.y >= 0 && c.y < H);
  for (const c of inside) w[idx(c.x, c.y, c.z)] = c.b;
  for (const c of inside) blockFaces(m, m, w, FULL_LIGHT, c.x, c.y, c.z);
}
