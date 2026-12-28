// くにづくり: 遠くの島の、かるい形（2×2×2 を1つにまとめた箱）と、海の底の深さの表。
// 近くまで行くと、本物の細かい形（engine の near）に入れかわる。
import { BLOCK_BY_ID, bid } from '../../../game/kuni/blocks';
import { D, H, SEA, W, idx } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import type { LightMap } from '../../../game/kuni/light';
import { LAYER } from './textures';
import type { Mesh } from './mesher';

const [HW, HD, HH] = [W >> 1, D >> 1, H >> 1];
/** 描きはじめる高さ（浅い海の底まで） */
const LOW = (SEA - 6) >> 1;
const CUBE = BLOCK_BY_ID.map(b => !!b && b.shape === 'cube');
const LIT = BLOCK_BY_ID.map(b => !!b && (b.light ?? 0) >= 9);

const cells = new Uint8Array(HW * HD * HH);
const tall = new Uint8Array(HW * HD * HH);
const at = (x: number, y: number, z: number) => (x * HD + z) * HH + y;

/** 遠くの島の形を m に作る */
export function meshFar(m: Mesh, w: World): void {
  m.reset();
  cells.fill(0);
  tall.fill(0);
  for (let x = 0; x < HW; x++) for (let z = 0; z < HD; z++) for (let y = LOW; y < HH; y++) {
    let pick = 0;
    let n = 0;
    let up = false;
    for (let dy = 1; dy >= 0; dy--) for (let k = 0; k < 4; k++) {
      const b = w[idx(x * 2 + (k & 1), y * 2 + dy, z * 2 + (k >> 1))];
      if (!b) continue;
      if (LIT[b]) { pick = b; n += 2; if (dy) up = true; continue; }
      if (!CUBE[b]) continue;
      n++;
      if (dy) up = true;
      if (!pick) pick = b;
    }
    if (n < 2) continue;
    cells[at(x, y, z)] = pick;
    tall[at(x, y, z)] = up ? 2 : 1;
  }
  const tallAt = (x: number, y: number, z: number) => (x < 0 || z < 0 || x >= HW || z >= HD || y >= HH ? 0 : y < LOW ? 2 : tall[at(x, y, z)]);
  for (let x = 0; x < HW; x++) for (let z = 0; z < HD; z++) for (let y = LOW; y < HH; y++) {
    const i = at(x, y, z);
    const h = tall[i];
    if (!h) continue;
    const def = BLOCK_BY_ID[cells[i]]!;
    const lamp = LIT[cells[i]] ? 2 : 0;
    const [x0, y0, z0] = [x * 2, y * 2, z * 2];
    const [x1, y1, z1] = [x0 + 2, y0 + h, z0 + 2];
    const side = LAYER[def.side];
    if (h < 2 || !tallAt(x, y + 1, z)) {
      const t = LAYER[def.top];
      m.v(x0, y1, z0, 0, 0, t, 1, 1, lamp); m.v(x0, y1, z1, 0, 2, t, 1, 1, lamp); m.v(x1, y1, z1, 2, 2, t, 1, 1, lamp); m.v(x1, y1, z0, 2, 0, t, 1, 1, lamp);
    }
    if (y > LOW && !tallAt(x, y - 1, z)) {
      const t = LAYER[def.bottom];
      m.v(x0, y0, z0, 0, 0, t, 0.55, 1, lamp); m.v(x1, y0, z0, 2, 0, t, 0.55, 1, lamp); m.v(x1, y0, z1, 2, 2, t, 0.55, 1, lamp); m.v(x0, y0, z1, 0, 2, t, 0.55, 1, lamp);
    }
    if (tallAt(x + 1, y, z) < h) { m.v(x1, y0, z1, 0, h, side, 0.74, 1, lamp); m.v(x1, y0, z0, 2, h, side, 0.74, 1, lamp); m.v(x1, y1, z0, 2, 0, side, 0.74, 1, lamp); m.v(x1, y1, z1, 0, 0, side, 0.74, 1, lamp); }
    if (tallAt(x - 1, y, z) < h) { m.v(x0, y0, z0, 0, h, side, 0.74, 1, lamp); m.v(x0, y0, z1, 2, h, side, 0.74, 1, lamp); m.v(x0, y1, z1, 2, 0, side, 0.74, 1, lamp); m.v(x0, y1, z0, 0, 0, side, 0.74, 1, lamp); }
    if (tallAt(x, y, z + 1) < h) { m.v(x0, y0, z1, 0, h, side, 0.87, 1, lamp); m.v(x1, y0, z1, 2, h, side, 0.87, 1, lamp); m.v(x1, y1, z1, 2, 0, side, 0.87, 1, lamp); m.v(x0, y1, z1, 0, 0, side, 0.87, 1, lamp); }
    if (tallAt(x, y, z - 1) < h) { m.v(x1, y0, z0, 0, h, side, 0.87, 1, lamp); m.v(x0, y0, z0, 2, h, side, 0.87, 1, lamp); m.v(x0, y1, z0, 2, 0, side, 0.87, 1, lamp); m.v(x1, y1, z0, 0, 0, side, 0.87, 1, lamp); }
  }
}

const WET = bid('mizu');
/** 海の底の深さ（r）・水の上のあかり（g）・水があるか（b） */
export function floorOf(w: World, light: LightMap | null): Uint8Array {
  const a = new Uint8Array(W * D * 4);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    let y = SEA - 1;
    while (y >= 0 && !BLOCK_BY_ID[w[idx(x, y, z)]]?.opaque) y--;
    const o = (z * W + x) * 4;
    a[o] = Math.round((Math.min(7, SEA - 1 - y) / 7) * 255);
    a[o + 1] = light ? Math.round((light.lamp[idx(x, SEA, z)] / 15) * 255) : 0;
    a[o + 2] = w[idx(x, SEA - 1, z)] === WET ? 255 : 0;
  }
  return a;
}
