// くにづくり: ブロックを どこに 置くか。押した所のとなりが だめなとき（足もと・宙）は、すぐ そばの 置ける所を さがす。
// 島は書きかえない（置くのは useKuniStore の place）。描画の わく（置かれる所の印）も、同じ答えを使う。
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY } from './blocks';
import { H, at, inWorld } from './world';
import type { Hit, World } from './world';

/** 置けないわけ。me = 体に ぶつかる、ground = 下に じめんが いる、wall = かべか ゆかが いる、full = もう なにか ある・島の外 */
export type PutNo = 'me' | 'ground' | 'wall' | 'full';
/** そのマスに置けるか（持っている数は見ない） */
export function putCheck(w: World, x: number, y: number, z: number, key: string): 'ok' | Exclude<PutNo, 'me'> {
  const def = BLOCK_BY_KEY.get(key);
  if (!def || def.hidden || !inWorld(x, y, z) || y >= H - 1) return 'full';
  const old = BLOCK_BY_ID[at(w, x, y, z)];
  if (old && old.shape !== 'cross' && old.shape !== 'liquid') return 'full';
  const under = BLOCK_BY_ID[at(w, x, y - 1, z)];
  if (def.needsGround && (!under || (under.solid < 0.5 && under.key !== key))) return 'ground';
  if (def.wall) {
    // たいまつ・はしご: 床か、よこの壁に付ける（はしごは、はしごの続きにも）
    const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => BLOCK_BY_ID[at(w, x + dx, y, z + dz)]?.opaque);
    const chain = def.climb && [y - 1, y + 1].some(k => BLOCK_BY_ID[at(w, x, k, z)]?.climb);
    if (!side && !chain && !(under && under.solid >= 0.5)) return 'wall';
  }
  return 'ok';
}

/** 立っている人（足もとの場所・はば・せの高さ・向き）。空から見ているときは null */
export interface Stander { x: number; y: number; z: number; half: number; tall: number; yaw: number }
export interface PutSpot { x: number; y: number; z: number; no: PutNo | null }

const touches = (b: Stander, x: number, y: number, z: number): boolean =>
  x < b.x + b.half && x + 1 > b.x - b.half && z < b.z + b.half && z + 1 > b.z - b.half && y < b.y + b.tall && y + 1 > b.y;

/** 押した所（h）に key を置くと、どのマスに入るか */
export function putSpot(w: World, h: Hit, key: string, who: Stander | null): PutSpot {
  const def = BLOCK_BY_KEY.get(key);
  const hit = BLOCK_BY_ID[h.b];
  const [x, y, z] = hit?.shape === 'cross' || hit?.shape === 'liquid' ? [h.x, h.y, h.z] : [h.x + h.nx, h.y + h.ny, h.z + h.nz];
  const blocked = (c: readonly number[]) => !!who && !!def && def.solid > 0 && touches(who, c[0], c[1], c[2]);
  const cells: [number, number, number][] = [[x, y, z]];
  // 下に じめんが いる物を 宙に置こうとしたら、その ま下へ
  if (def?.needsGround || def?.wall) for (let k = 1; k <= 3 && at(w, x, y - k, z) === AIR; k++) cells.push([x, y - k, z]);
  // 足もとなら、向いている ほうへ 1〜2マス ずらす
  if (who && blocked(cells[0])) {
    const [s, c] = [Math.sin(who.yaw), Math.cos(who.yaw)];
    const a = [Math.sign(s) || 1, 0];
    const b = [0, Math.sign(c) || 1];
    const [p, q] = Math.abs(s) > Math.abs(c) ? [a, b] : [b, a];
    for (const [dx, dz] of [p, [p[0] * 2, p[1] * 2], q, [p[0] + q[0], p[1] + q[1]]]) for (const dy of [0, -1]) cells.push([x + dx, y + dy, z + dz]);
  }
  let no: PutNo | null = null;
  for (const c of cells) {
    const why = blocked(c) ? 'me' : putCheck(w, c[0], c[1], c[2], key);
    if (why === 'ok') return { x: c[0], y: c[1], z: c[2], no: null };
    no ??= why;
  }
  return { x, y, z, no };
}
