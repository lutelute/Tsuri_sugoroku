// くにづくり: 体（人・動物・ようかい）が島の中を動く決まり。ぶつかる・落ちる・泳ぐ・のぼる。描画には依存しない。
import { BLOCK_BY_ID, bid } from '../../../game/kuni/blocks';
import { D, W, at, inWorld, idx } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';

export interface Body {
  x: number; y: number; z: number;
  vy: number;
  half: number;
  tall: number;
  ground: boolean;
  /** 体が水につかっているか・はしごにつかまっているか */
  wet: boolean;
  climb: boolean;
  /** 足が地面をはなれてから、いちばん高かった所（落ちた高さの計算） */
  top: number;
}
export const newBody = (x: number, y: number, z: number, half: number, tall: number): Body => ({ x, y, z, vy: 0, half, tall, ground: false, wet: false, climb: false, top: y });

const MIZU = bid('mizu');
const YOGAN = bid('yogan');

export function heightAt(w: World, x: number, y: number, z: number): number {
  if (x < 0 || z < 0 || x >= W || z >= D) return y < 2 ? 1 : 0;
  if (y < 0) return 1;
  return BLOCK_BY_ID[at(w, x, y, z)]?.solid ?? 0;
}
export function bumps(w: World, b: Pick<Body, 'half' | 'tall'>, px: number, py: number, pz: number): boolean {
  for (let x = Math.floor(px - b.half); x <= Math.floor(px + b.half); x++) for (let z = Math.floor(pz - b.half); z <= Math.floor(pz + b.half); z++) {
    for (let y = Math.floor(py) - 1; y <= Math.floor(py + b.tall); y++) {
      const h = heightAt(w, x, y, z);
      if (h > 0 && y + h > py + 1e-4 && y < py + b.tall) return true;
    }
  }
  return false;
}
const isAt = (w: World, x: number, y: number, z: number, id: number) => { const [a, b, c] = [Math.floor(x), Math.floor(y), Math.floor(z)]; return inWorld(a, b, c) && w[idx(a, b, c)] === id; };
export const inWater = (w: World, x: number, y: number, z: number): boolean => isAt(w, x, y, z, MIZU);
export const inLava = (w: World, x: number, y: number, z: number): boolean => isAt(w, x, y, z, YOGAN);

export interface MoveOpt { jump?: boolean; /** もぐる・のぼるの向き（1 上、-1 下） */ lift?: number; power?: number }
export interface MoveOut { /** 前へ進めなかった */ stuck: boolean; /** 落ちた高さ（着地したコマだけ） */ fell: number }

/** 1コマ動かす。dx, dz はこのコマで進みたい量 */
export function moveBody(w: World, b: Body, dx: number, dz: number, dt: number, o: MoveOpt = {}): MoveOut {
  b.wet = inWater(w, b.x, b.y + 0.55, b.z);
  const here = BLOCK_BY_ID[at(w, Math.floor(b.x), Math.floor(b.y + 0.2), Math.floor(b.z))] ?? BLOCK_BY_ID[at(w, Math.floor(b.x), Math.floor(b.y + 1), Math.floor(b.z))];
  b.climb = !!here?.climb;
  let stuck = false;
  const go = (nx: number, nz: number): boolean => {
    if (nx < 1 || nz < 1 || nx > W - 1 || nz > D - 1) return false;
    if (!bumps(w, b, nx, b.y, nz)) { b.x = nx; b.z = nz; return true; }
    // 1段の段差は、押しながら自動でのぼる
    for (const up of [0.51, 1.01]) if ((b.ground || b.wet) && !bumps(w, b, b.x, b.y + up, b.z) && !bumps(w, b, nx, b.y + up, nz)) {
      b.vy = Math.max(b.vy, up > 0.6 ? 7.2 : 5);
      return false;
    }
    stuck = true;
    return false;
  };
  if (dx || dz) if (!go(b.x + dx, b.z + dz)) { go(b.x + dx, b.z); go(b.x, b.z + dz); }
  if (o.jump && (b.ground || b.wet)) b.vy = b.wet ? 5 : (o.power ?? 7.6);
  if (b.climb && !b.wet) b.vy = o.lift ? o.lift * 3.2 : dx || dz || o.jump ? 3.2 : -1.4;
  else if (b.wet) {
    // 水の中は、力をぬくと水面まで浮く
    let y = Math.floor(b.y + 0.55);
    while (inWater(w, b.x, y + 1, b.z)) y++;
    const want = o.lift ? o.lift * 3 : Math.max(-1, Math.min(2.4, (y + 0.2 - b.y) * 4));
    b.vy += (want - b.vy) * Math.min(1, dt * 5);
  } else b.vy = Math.max(-24, b.vy - 22 * dt);
  if (b.wet || b.climb) b.top = b.y;
  b.top = Math.max(b.top, b.y);
  let step = b.vy * dt;
  const was = b.ground;
  let fell = 0;
  b.ground = false;
  const dir = Math.sign(step);
  step = Math.abs(step);
  while (step > 0) {
    const d = Math.min(step, 0.12);
    if (bumps(w, b, b.x, b.y + d * dir, b.z)) {
      if (dir < 0) {
        b.ground = true;
        // ブロックの上の面にぴったり乗せる
        const y = b.y;
        for (const q of [0.0625, 0.03, 0.01, 0.003]) while (!bumps(w, b, b.x, b.y - q, b.z) && y - b.y < 0.2) b.y -= q;
        if (!was) fell = Math.max(0, b.top - b.y);
        b.top = b.y;
      }
      b.vy = 0;
      break;
    }
    b.y += d * dir;
    step -= d;
  }
  // うまってしまったら上へ出す
  if (bumps(w, b, b.x, b.y, b.z)) { b.y += 0.25; b.top = b.y; }
  return { stuck, fell };
}
