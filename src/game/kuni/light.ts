// くにづくり: 明るさ（空の光と、ちょうちんの光）。どちらも 0〜15 で、1マス離れるごとに 1 暗くなる。
// 家の中の暗さと「あかりがある家」の判定（nation.ts）は、同じ計算を使う。
import { BLOCK_BY_ID } from './blocks';
import { D, H, SIZE, W } from './world';
import type { World } from './world';

export interface LightMap {
  sky: Uint8Array;
  lamp: Uint8Array;
}

/** 木の葉（光をすこし通す・屋根には数えない・木と一緒に取れる） */
export const LEAF_KEYS: ReadonlySet<string> = new Set(['happa', 'sakura', 'momiji', 'yashi', 'yuki_happa']);

/** 光の通りにくさ（15 は通さない。葉と水はすこし通す） */
const BLOCKING = (() => {
  const a = new Uint8Array(256);
  BLOCK_BY_ID.forEach((b, id) => {
    if (b?.opaque) a[id] = LEAF_KEYS.has(b.key) ? 3 : 15;
    else if (b?.key === 'mizu') a[id] = 1;
  });
  return a;
})();
const EMIT = (() => {
  const a = new Uint8Array(256);
  BLOCK_BY_ID.forEach((b, id) => { if (b) a[id] = b.light; });
  return a;
})();

const queue = new Int32Array(SIZE * 2);

function spread(w: World, light: Uint8Array, tail: number): void {
  let head = 0;
  while (head < tail) {
    const i = queue[head++];
    const l = light[i];
    if (l <= 1) continue;
    const y = i % H;
    const c = (i - y) / H;
    const z = c % D;
    const x = (c - z) / D;
    for (let f = 0; f < 6; f++) {
      let j: number;
      if (f === 0) { if (x === 0) continue; j = i - D * H; }
      else if (f === 1) { if (x === W - 1) continue; j = i + D * H; }
      else if (f === 2) { if (z === 0) continue; j = i - H; }
      else if (f === 3) { if (z === D - 1) continue; j = i + H; }
      else if (f === 4) { if (y === 0) continue; j = i - 1; }
      else { if (y === H - 1) continue; j = i + 1; }
      const block = BLOCKING[w[j]];
      if (block === 15) continue;
      const n = l - 1 - block;
      if (n > light[j] && tail < queue.length) {
        light[j] = n;
        queue[tail++] = j;
      }
    }
  }
}

/** 柱1本の、空からまっすぐ下りる光。戻り値はその柱で光をさえぎる、いちばん上の高さ */
function column(w: World, sky: Uint8Array, c: number): number {
  let y = H - 1;
  while (y >= 0 && BLOCKING[w[c * H + y]] === 0) { sky[c * H + y] = 15; y--; }
  const top = y;
  let l = 15;
  for (; y >= 0; y--) {
    l -= BLOCKING[w[c * H + y]];
    if (l <= 0) break;
    sky[c * H + y] = l;
  }
  return top;
}

const shade = new Int16Array(W * D);
/** 柱 x0..x1, z0..z1 の空の光を入れ直し、となりの柱より低い所（横へ広がる所）だけ列に並べる */
function sunlight(w: World, sky: Uint8Array, x0: number, x1: number, z0: number, z1: number, from: number): number {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) shade[x * D + z] = column(w, sky, x * D + z);
  let tail = from;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const c = x * D + z;
    let hi = shade[c];
    if (x > x0) hi = Math.max(hi, shade[c - D]);
    if (x < x1) hi = Math.max(hi, shade[c + D]);
    if (z > z0) hi = Math.max(hi, shade[c - 1]);
    if (z < z1) hi = Math.max(hi, shade[c + 1]);
    for (let y = Math.min(H - 1, hi); y >= 0; y--) if (sky[c * H + y] > 1) queue[tail++] = c * H + y;
  }
  return tail;
}

export function computeLight(w: World): LightMap {
  const sky = new Uint8Array(SIZE);
  const lamp = new Uint8Array(SIZE);
  spread(w, sky, sunlight(w, sky, 0, W - 1, 0, D - 1, 0));
  let tail = 0;
  for (let i = 0; i < SIZE; i++) {
    const e = EMIT[w[i]];
    if (e > 0) { lamp[i] = e; queue[tail++] = i; }
  }
  spread(w, lamp, tail);
  return { sky, lamp };
}

/** 描画のまとまり（16 立方）の数 */
export const CHUNK = 16;
export const CX = Math.ceil(W / CHUNK);
export const CY = Math.ceil(H / CHUNK);
export const CZ = Math.ceil(D / CHUNK);
export const chunkOf = (x: number, y: number, z: number): number => ((x >> 4) * CZ + (z >> 4)) * CY + (y >> 4);
/** そのマスの見え方が変わるまとまり（角の光とかげは、となりのマスも見るので 1マス広げる） */
export function touchChunks(out: Set<number>, x: number, y: number, z: number): void {
  for (let a = x - 1; a <= x + 1; a += 2) for (let b = y - 1; b <= y + 1; b += 2) for (let c = z - 1; c <= z + 1; c += 2) {
    if (a >= 0 && b >= 0 && c >= 0 && a < W && b < H && c < D) out.add(chunkOf(a, b, c));
  }
}

const REACH = 15;
/**
 * 島の一部が変わったあとの光を、そのまわりだけ計算し直す（light をその場で書きかえる）。
 * 光は 15 マスより先へは届かないので、その外側の値はそのまま使える。戻り値は、光の変わった描画のまとまり。
 */
export function relight(w: World, light: LightMap, cells: readonly number[]): Set<number> {
  const dirty = new Set<number>();
  if (!cells.length) return dirty;
  let [x0, x1, z0, z1] = [W, 0, D, 0];
  for (const i of cells) {
    const c = (i - (i % H)) / H;
    const z = c % D;
    const x = (c - z) / D;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  x0 = Math.max(0, x0 - REACH); x1 = Math.min(W - 1, x1 + REACH); z0 = Math.max(0, z0 - REACH); z1 = Math.min(D - 1, z1 + REACH);
  const deep = (z1 - z0 + 1) * H;
  const oldSky = new Uint8Array((x1 - x0 + 1) * deep);
  const oldLamp = new Uint8Array(oldSky.length);
  const { sky, lamp } = light;
  for (let x = x0; x <= x1; x++) {
    const a = (x * D + z0) * H;
    oldSky.set(sky.subarray(a, a + deep), (x - x0) * deep);
    oldLamp.set(lamp.subarray(a, a + deep), (x - x0) * deep);
    sky.fill(0, a, a + deep);
    lamp.fill(0, a, a + deep);
  }
  // 外側のとなりから入ってくる光
  const rim = (map: Uint8Array, from: number): number => {
    let tail = from;
    const col = (x: number, z: number) => { for (let i = (x * D + z) * H, e = i + H; i < e; i++) if (map[i] > 1) queue[tail++] = i; };
    for (let z = z0; z <= z1; z++) { if (x0 > 0) col(x0 - 1, z); if (x1 < W - 1) col(x1 + 1, z); }
    for (let x = x0; x <= x1; x++) { if (z0 > 0) col(x, z0 - 1); if (z1 < D - 1) col(x, z1 + 1); }
    return tail;
  };
  spread(w, sky, rim(sky, sunlight(w, sky, x0, x1, z0, z1, 0)));
  let tail = rim(lamp, 0);
  for (let x = x0; x <= x1; x++) for (let i = (x * D + z0) * H, e = i + deep; i < e; i++) {
    const v = EMIT[w[i]];
    if (v > 0) { lamp[i] = v; queue[tail++] = i; }
  }
  spread(w, lamp, tail);
  for (let x = x0; x <= x1; x++) {
    const a = (x * D + z0) * H;
    const o = (x - x0) * deep;
    for (let k = 0; k < deep; k++) if (sky[a + k] !== oldSky[o + k] || lamp[a + k] !== oldLamp[o + k]) touchChunks(dirty, x, k % H, z0 + Math.floor(k / H));
  }
  return dirty;
}
