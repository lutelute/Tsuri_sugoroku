// くにづくり: すいそう。ガラスに ふれている、かこまれた水を見つける（せっけいずで建てた物も、自分で ガラスと水で作った物も同じ）。
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import { D, H, SEA, SIZE, W, idx, posOf } from './world';
import type { World } from './world';

export interface Tank {
  /** 水のマス */
  cells: number[];
  /** はし（それぞれ マスの番号。大きいほうも中に入る） */
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  /** 上が空いている（魚が はねる） */
  open: boolean;
  /** 入れる魚の数 */
  room: number;
}
/** これより大きい水は、海か池とみなす */
export const TANK_MAX = 5000;
/** 横の面の この分の1は ガラスであること（まどに ふれただけの池は、すいそうに しない） */
const GLASS_PART = 12;
const MIZU = bid('mizu');
export const GLASS: ReadonlySet<number> = new Set(['glass', 'glass_aka', 'glass_ao', 'glass_ki', 'glass_midori', 'mado'].map(bid));
const IS_GLASS = (() => { const a = new Uint8Array(256); for (const g of GLASS) a[g] = 1; return a; })();
const STEPS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]] as const;

export const roomOf = (cells: number): number => (cells < 2 ? 0 : Math.max(1, Math.min(26, Math.round(cells / 5))));

export function findTanks(w: World): Tank[] {
  const out: Tank[] = [];
  let seen: Uint8Array | null = null;
  for (let i = 0; i < SIZE; i++) {
    if (!IS_GLASS[w[i]]) continue;
    const [gx, gy, gz] = posOf(i);
    for (const [dx, dy, dz] of STEPS) {
      const [x, y, z] = [gx + dx, gy + dy, gz + dz];
      if (x < 0 || z < 0 || y < 0 || x >= W || z >= D || y >= H) continue;
      const from = idx(x, y, z);
      if (w[from] !== MIZU || seen?.[from]) continue;
      seen ??= new Uint8Array(SIZE);
      const t = fill(w, seen, from);
      if (t) out.push(t);
    }
  }
  return out.sort((a, b) => b.cells.length - a.cells.length);
}

function fill(w: World, seen: Uint8Array, from: number): Tank | null {
  const cells = [from];
  seen[from] = 1;
  const t: Tank = { cells, x0: W, x1: 0, y0: H, y1: 0, z0: D, z1: 0, open: false, room: 0 };
  let sea = false;
  /** 横の面のうち、ガラス・なにも無い所・ぜんぶ */
  let [glass, bare, sides] = [0, 0, 0];
  for (let k = 0; k < cells.length; k++) {
    const [x, y, z] = posOf(cells[k]);
    t.x0 = Math.min(t.x0, x); t.x1 = Math.max(t.x1, x); t.y0 = Math.min(t.y0, y); t.y1 = Math.max(t.y1, y); t.z0 = Math.min(t.z0, z); t.z1 = Math.max(t.z1, z);
    if (x === 0 || z === 0 || x === W - 1 || z === D - 1) sea = true;
    if (y + 1 < H && w[idx(x, y + 1, z)] === AIR) t.open = true;
    if (cells.length > TANK_MAX) { sea = true; break; }
    for (const [dx, dy, dz] of STEPS) {
      const [a, b, c] = [x + dx, y + dy, z + dz];
      if (a < 0 || c < 0 || b < 0 || a >= W || c >= D || b >= H) continue;
      const q = idx(a, b, c);
      if (w[q] !== MIZU) { if (IS_GLASS[w[q]]) glass++; if (dy === 0) { sides++; if (w[q] === AIR) bare++; } continue; }
      if (seen[q]) continue;
      seen[q] = 1;
      cells.push(q);
    }
  }
  if (sea || cells.length < 2 || glass * GLASS_PART < sides || bare * 2 > sides) return null;
  t.room = roomOf(cells.length);
  return t;
}
/** 海面より上に、水の高さより低い 空きが となりにあっても こぼれない（この世界の水は流れない）ので、囲いは調べない */
export const tankRoom = (tanks: readonly Tank[]): number => tanks.reduce((s, t) => s + t.room, 0);
/** すいそうの 水草が生える床か */
export const weedAt = (w: World, i: number): boolean => { const y = i % H; return y > 0 && !!BLOCK_BY_ID[w[i - 1]]?.opaque && y >= SEA; };
