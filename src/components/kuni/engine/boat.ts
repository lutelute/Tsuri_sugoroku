// くにづくり: 島のまわりの海を走る ふね。進む・岸で止まる・岸に下りる所・ながれもの・ならんで はねる イルカ・引き波。
// 動きは島の中身（World）だけで決まるので、テストから そのまま動かせる。
import { BLOCK_BY_ID } from '../../../game/kuni/blocks';
import { DRIFTS } from '../../../game/kuni/umi';
import type { DriftId } from '../../../game/kuni/umi';
import { D, SEA, W, at } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import { drawPerson, part } from './actors';
import { bumps, heightAt } from './body';
import { drawFish } from './fishMesh';
import type { Mesh } from './mesher';

type V3 = [number, number, number];
export interface Drift { x: number; z: number; kind: DriftId; seed: number }
interface Foam { x: number; z: number; yaw: number; t: number; v: number }

/** 船のまわり（円で見る）と、いちばん速いとき */
const HULL = 1.15;
export const BOAT_SPEED = 9;
/** 島のはしの手前（となりに島が なければ ここまで） */
const EDGE = 2;
const DRIFT_N = 6;
const OUT = (x: number, z: number) => x < 0 || z < 0 || x >= W || z >= D;

/** ふねが うかべる所か。島の箱の外は 海とみなす */
export function floats(w: World, x: number, z: number): boolean {
  for (let k = 0; k < 9; k++) {
    const r = k ? HULL : 0;
    const [cx, cz] = [Math.floor(x + Math.cos(k * 0.785) * r), Math.floor(z + Math.sin(k * 0.785) * r)];
    if (OUT(cx, cz)) continue;
    if (BLOCK_BY_ID[at(w, cx, SEA - 1, cz)]?.key !== 'mizu' || heightAt(w, cx, SEA, cz) > 0) return false;
  }
  return true;
}
/** いちばん近い、ふねを うかべられる所 */
export function berth(w: World, x: number, z: number, far: number): [number, number] | null {
  let best: [number, number] | null = null;
  let near = far;
  for (let a = -Math.ceil(far); a <= far; a++) for (let c = -Math.ceil(far); c <= far; c++) {
    const [p, q] = [Math.floor(x) + a + 0.5, Math.floor(z) + c + 0.5];
    const d = Math.hypot(p - x, q - z);
    if (d < near && p > EDGE && q > EDGE && p < W - EDGE && q < D - EDGE && floats(w, p, q)) { near = d; best = [p, q]; }
  }
  return best;
}
const LEGS = { half: 0.28, tall: 1.7 };
/** 下りられる 岸。いなければ null */
export function shore(w: World, x: number, z: number, far = 4.4): V3 | null {
  let best: V3 | null = null;
  let near = far;
  for (let a = -5; a <= 5; a++) for (let c = -5; c <= 5; c++) for (let y = SEA; y <= SEA + 3; y++) {
    const [p, q] = [Math.floor(x) + a, Math.floor(z) + c];
    if (OUT(p, q) || heightAt(w, p, y - 1, q) !== 1) continue;
    const d = Math.hypot(p + 0.5 - x, q + 0.5 - z) + (y - SEA) * 0.4;
    if (d >= near || bumps(w, LEGS, p + 0.5, y + 0.02, q + 0.5)) continue;
    near = d;
    best = [p + 0.5, y + 0.02, q + 0.5];
  }
  return best;
}

export class Boat {
  x: number;
  z: number;
  yaw: number;
  v = 0;
  /** 岸に おしつけている時間（つづくと 下りる） */
  push = 0;
  /** 海の はしに おしつけている向き（SIDES の番号。-1 は なし） */
  edge = -1;
  private lean = 0;
  private swift = 0;
  private foam: Foam[] = [];
  private foamIn = 0;
  drifts: Drift[] = [];
  private driftIn = 0;
  constructor(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; }

  /** want は 進みたい向き（長さ 0〜1）。open は となりに島がある向き */
  update(w: World, dt: number, wantX: number, wantZ: number, open: (side: number) => boolean): Drift | null {
    const m = Math.min(1, Math.hypot(wantX, wantZ));
    let turn = 0;
    if (m > 0.12) {
      const to = Math.atan2(wantX, wantZ);
      const off = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw));
      turn = Math.max(-2.3 * dt, Math.min(2.3 * dt, off * Math.min(1, dt * 5)));
      this.yaw += turn;
      this.v += (m * BOAT_SPEED * Math.max(0.2, Math.cos(off)) - this.v) * Math.min(1, dt * 1.7);
    } else this.v *= Math.exp(-dt * 0.9);
    this.lean += (Math.max(-0.16, Math.min(0.16, (turn / Math.max(dt, 1e-4)) * -0.06)) - this.lean) * Math.min(1, dt * 4);
    let nx = this.x + Math.sin(this.yaw) * this.v * dt;
    let nz = this.z + Math.cos(this.yaw) * this.v * dt;
    // 海の はし: となりに島があれば そのまま出る
    this.edge = -1;
    const stop = (side: number, over: boolean) => { if (!over || open(side)) return false; if (m > 0.3) this.edge = side; return true; };
    if (stop(0, nx > W - EDGE)) nx = W - EDGE;
    if (stop(1, nz > D - EDGE)) nz = D - EDGE;
    if (stop(2, nx < EDGE)) nx = EDGE;
    if (stop(3, nz < EDGE)) nz = EDGE;
    let hit = false;
    if (floats(w, nx, nz)) { this.x = nx; this.z = nz; } else {
      hit = true;
      if (floats(w, nx, this.z)) this.x = nx; else if (floats(w, this.x, nz)) this.z = nz;
      this.v *= Math.exp(-dt * 5);
    }
    this.push = hit && m > 0.5 ? this.push + dt : 0;
    this.swift = this.v > BOAT_SPEED * 0.7 ? this.swift + dt : 0;
    for (const f of this.foam) f.t += dt;
    this.foam = this.foam.filter(f => f.t < 1.5);
    if ((this.foamIn -= dt) <= 0 && this.v > 1.4) { this.foamIn = 0.1; this.foam.push({ x: this.x - Math.sin(this.yaw) * 1.7, z: this.z - Math.cos(this.yaw) * 1.7, yaw: this.yaw, t: 0, v: this.v / BOAT_SPEED }); }
    this.flotsam(w, dt);
    const got = this.drifts.find(q => Math.hypot(q.x - this.x, q.z - this.z) < 1.9);
    if (got) this.drifts = this.drifts.filter(q => q !== got);
    return got ?? null;
  }
  /** ながれものを、ふねから すこし はなれた海に うかべる */
  private flotsam(w: World, dt: number): void {
    if (this.drifts.length >= DRIFT_N || (this.driftIn -= dt) > 0) return;
    this.driftIn = this.drifts.length < 3 ? 0.5 : 9;
    for (let k = 0; k < 12; k++) {
      const [x, z] = [5 + Math.random() * (W - 10), 5 + Math.random() * (D - 10)];
      if (Math.hypot(x - this.x, z - this.z) < 9 || !floats(w, x, z) || this.drifts.some(q => Math.hypot(q.x - x, q.z - z) < 8)) continue;
      this.drifts.push({ x, z, kind: DRIFTS[Math.floor(Math.random() * DRIFTS.length)].id, seed: Math.random() * 6 });
      return;
    }
  }
  /** 水面での ゆれ */
  bob(time: number): number { return Math.sin(time * 1.7) * 0.05 + Math.sin(time * 1.1 + 1) * 0.04; }
  /** ならんで泳ぐ イルカが いるか */
  get friends(): boolean { return this.swift > 1.6; }

  /** sail が false なら、ほを たたむ（船の先から つりをしているとき） */
  draw(m: Mesh, time: number, sail: boolean): void {
    const y = SEA - 0.42 + this.bob(time);
    const p = { x: this.x, y, z: this.z, yaw: this.yaw, sky: 1, lamp: 0.35 };
    part(m, p, [-0.72, 0, -1.6], [0.72, 0.5, 1.2], 8);
    part(m, p, [-0.54, 0.08, 1.2], [0.54, 0.62, 1.75], 8);
    part(m, p, [-0.26, 0.24, 1.75], [0.26, 0.86, 2.2], 8);
    part(m, p, [-0.62, 0.5, -1.5], [0.62, 0.53, 1.3], 30);
    for (const s of [-1, 1]) part(m, p, [s * 0.8 - 0.09, 0.46, -1.72], [s * 0.8 + 0.09, 0.72, 1.28], 9);
    for (const s of [-1, 1]) part(m, p, [s * 0.52 - 0.09, 0.56, 1.2], [s * 0.52 + 0.09, 0.84, 1.8], 9);
    part(m, p, [-0.89, 0.46, -1.8], [0.89, 0.78, -1.6], 9);
    if (sail) part(m, p, [-0.1, 0.8, 2.05], [0.1, 1.2, 2.25], 2);
    part(m, p, [-0.55, 0.53, -0.35], [0.55, 0.76, -0.1], 9);
    if (sail) {
      part(m, p, [-0.07, 0.5, 0.36], [0.07, 3.5, 0.5], 17);
      part(m, p, [-1.15, 3.12, 0.38], [1.15, 3.24, 0.5], 17);
      part(m, p, [-1.05, 1.35, 0.5], [1.05, 3.12, 0.56], 13, undefined, 'flag');
      part(m, { ...p, yaw: p.yaw + Math.PI }, [-1.05, 1.35, -0.5], [1.05, 3.12, -0.44], 13, undefined, 'flag');
      const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      drawPerson(m, { ...p, x: p.x - s * 1.05, y: y + 0.53, z: p.z - c * 1.05 }, 0, Math.sin(time * 1.7) * 0.08 + this.lean, -1.1 + Math.sin(time * 2) * 0.1);
    }
    for (const f of this.foam) {
      const k = 1 - f.t / 1.5;
      for (const s of [-1, 1]) { const o = s * (0.35 + f.t * 1.3); const r = 0.1 + 0.13 * k; part(m, { x: f.x, y: SEA - 0.17, z: f.z, yaw: f.yaw, sky: 1, lamp: 0.5 }, [o - r, 0, -0.45 * k], [o + r, 0.05 * k + 0.01, 0.45 * k], 31); }
      if (f.t < 0.5) part(m, { x: f.x, y: SEA - 0.17, z: f.z, yaw: f.yaw, sky: 1, lamp: 0.5 }, [-0.3 * k, 0, -0.4], [0.3 * k, 0.04, 0.4], 18);
    }
    if (this.friends) for (const s of [-1, 1]) {
      const q = (time * 0.62 + (s > 0 ? 0.42 : 0)) % 1;
      if (q > 0.56) continue;
      const u = q / 0.56;
      const along = (u - 0.35) * 5;
      const [sn, cs] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      drawFish(m, 'iruka', 0, { x: this.x + sn * along + cs * s * 2.7, y: SEA - 0.9 + Math.sin(u * Math.PI) * 2.3, z: this.z + cs * along - sn * s * 2.7, yaw: this.yaw, pitch: Math.cos(u * Math.PI) * 0.8, len: 2, beat: time * 9, sky: 1, lamp: 0.35 }, time);
    }
    for (const q of this.drifts) this.thing(m, q, time);
  }
  private thing(m: Mesh, q: Drift, time: number): void {
    const p = { x: q.x, y: SEA - 0.36 + Math.sin(time * 1.6 + q.seed) * 0.07, z: q.z, yaw: q.seed + Math.sin(time * 0.4 + q.seed) * 0.4, sky: 1, lamp: 0.4 };
    if (q.kind === 'taru') { part(m, p, [-0.42, 0, -0.55], [0.42, 0.72, 0.55], 6 + 3); for (const z of [-0.4, 0.3]) part(m, p, [-0.45, -0.03, z], [0.45, 0.75, z + 0.1], 12); } else if (q.kind === 'hako') { part(m, p, [-0.45, 0, -0.45], [0.45, 0.72, 0.45], 30); part(m, p, [-0.49, 0.3, -0.49], [0.49, 0.42, 0.49], 8); part(m, p, [-0.12, 0.72, -0.49], [0.12, 0.76, 0.49], 8); } else { part(m, p, [-0.16, 0.05, -0.36], [0.16, 0.37, 0.24], 22); part(m, p, [-0.08, 0.13, 0.24], [0.08, 0.29, 0.46], 22); part(m, p, [-0.09, 0.12, 0.46], [0.09, 0.3, 0.56], 9); part(m, p, [-0.07, 0.13, -0.24], [0.07, 0.28, 0.14], 7); }
    // 見つけやすいように、上に小さな きらめきを うかべる
    const s = 0.09 + Math.sin(time * 5 + q.seed) * 0.03;
    part(m, { ...p, y: p.y + 1.25 + Math.sin(time * 2.4 + q.seed) * 0.1, yaw: time * 1.5, lamp: 2 }, [-s, -s, -s], [s, s, s], 16);
  }
}
