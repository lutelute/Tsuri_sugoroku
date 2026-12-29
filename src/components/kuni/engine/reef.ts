// くにづくり: うみの そこの 生きものと水。むれで泳ぐ魚・にげる魚・ぬし・サメ・しびれくらげ・あわ・うずしお・光の すじ・あみ。
// 決まり（どの魚がいるか・いきの長さ）は game/kuni/umi.ts。ここは動きと絵だけ。
import { ARTS, GLOWS, KIND_BY_ID, colorAt } from '../../../game/kuni/fishArt';
import type { Art } from '../../../game/kuni/fishArt';
import { NET, SEA_LID, WHIRL_R } from '../../../game/kuni/umi';
import type { Dive, Sea } from '../../../game/kuni/umi';
import type { Fish } from '../../../game/kuni/tsuri';
import { D, W, idx } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import type { LightMap } from '../../../game/kuni/light';
import { part } from './actors';
import { stick } from './angler';
import { heightAt } from './body';
import { Glows, drawFish, drawGlow, fishLen } from './fishMesh';
import type { Cam, FishPose } from './fishMesh';
import type { Mesh } from './mesher';
import { FISH_PAL, LAYER } from './textures';

type V3 = [number, number, number];
interface Swim { f: Fish; len: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; yaw: number; pitch: number; speed: number; beat: number; fear: number; rest: number; /** むれの番号（-1 は 1ぴき）と、むれの中の場所 */ pack: number; o: V3 }
interface Pack { x: number; y: number; z: number; tx: number; ty: number; tz: number; yaw: number; scare: number }
interface Shark { x: number; y: number; z: number; tx: number; ty: number; tz: number; yaw: number; pitch: number; beat: number; mood: 'roam' | 'chase' | 'away'; t: number }
interface Jelly { x: number; y: number; z: number; y0: number; seed: number; off: number }
interface Boss { f: Fish; len: number; a: number; r: number; dir: 1 | -1; x: number; y: number; z: number; yaw: number; pitch: number; beat: number; dash: number; joy: number }
/** うずを まいて泳ぐ 大きな むれの 1ぴき。gone は すくわれて いない間 */
interface Ball { a: number; h: number; r: number; v: number; gone: number }
interface Bubble { x: number; y: number; z: number; r: number; life: number; seed: number }
export type BumpKind = 'shark' | 'jelly';

/** 遠くが かすむ長さ（水の すみぐあい） */
export const viewOf = (s: Sea): number => 15 + 15 * s.look.sun;
const TOP = SEA_LID - 4;
const CENTER = 48;
const LAY = -LAYER.pal - 1;
/** うずまきの むれの数と、1ぴきの長さ */
const BALL = { n: 120, len: 0.62, high: 9 } as const;
const hash = (n: number): number => { const q = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return q - Math.floor(q); };
const turnTo = (from: number, to: number, k: number): number => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + d * Math.min(1, k); };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 足し算の束の 1点。c は PAL の番号 */
const lit = (m: Mesh, x: number, y: number, z: number, c: number, s: number): void => m.v(x, y, z, ((c % 16) + 0.5) / 16, ((c >> 4) + 0.5) / 16, LAY, s, 0, 3);

export class Reef {
  sea: Sea | null = null;
  private exit: V3 = [0, 0, 0];
  private open = false;
  private swim: Swim[] = [];
  private packs: Pack[] = [];
  private sharks: Shark[] = [];
  private jellies: Jelly[] = [];
  private boss: Boss | null = null;
  private bubbles: Bubble[] = [];
  private taken: { s: Swim; t: number }[] = [];
  private swing = 0;
  private vent = 0;
  private breath = 0;
  private back: { k: string; t: number }[] = [];
  private whirl = 0;
  /** うずまきの むれ: 魚たち・広がり（1 が ふだん。近づくと ふくらむ） */
  private ball: Ball[] = [];
  private ballKind = '';
  private ballWide = 1;
  private clock = 0;

  enter(p: Dive): void {
    const { sea } = p;
    this.sea = sea;
    this.exit = [...p.exit];
    this.open = false;
    this.packs = [];
    this.swim = [];
    this.bubbles = [];
    this.taken = [];
    this.back = [];
    this.swing = 0;
    this.whirl = 0;
    this.ballKind = sea.look.school[sea.look.school.length - 1];
    this.ballWide = 1;
    this.ball = Array.from({ length: BALL.n }, (_, k) => ({ a: hash(k) * 6.28, h: hash(k + 300), r: 2.2 + hash(k + 600) * 1.5, v: 0.85 + hash(k + 900) * 0.35, gone: 0 }));
    sea.shoals.forEach((s, q) => {
      const at = { x: s.x + 0.5, y: s.y + 0.5, z: s.z + 0.5 };
      const kind = KIND_BY_ID.get(s.k)!;
      const pack = s.n > 1 ? this.packs.push({ ...at, tx: at.x, ty: at.y, tz: at.z, yaw: hash(q) * 6.28, scare: 0 }) - 1 : -1;
      for (let k = 0; k < s.n; k++) {
        const cm = s.n > 1 ? Math.max(1, Math.round(s.cm * (0.8 + hash(q * 9 + k) * 0.5))) : s.cm;
        const len = fishLen(cm, 3.6) * (kind.rank <= 1 ? 1.25 : 1.1);
        const o: V3 = [(hash(q * 7 + k) - 0.5) * (2 + s.n * 0.5), (hash(q * 5 + k + 40) - 0.5) * 2, (hash(q * 3 + k + 80) - 0.5) * (2 + s.n * 0.6)];
        this.swim.push({ f: { k: s.k, g: s.g, cm }, len, x: at.x + o[0] * 0.3, y: at.y + o[1] * 0.3, z: at.z + o[2] * 0.3, tx: at.x, ty: at.y, tz: at.z, yaw: hash(q + k) * 6.28, pitch: 0, speed: 0.6, beat: hash(k + q) * 6, fear: 0, rest: 0, pack, o });
      }
    });
    this.sharks = sea.sharks.map(([x, y, z]) => ({ x: x + 0.5, y: y + 0.5, z: z + 0.5, tx: x, ty: y, tz: z, yaw: 0, pitch: 0, beat: 0, mood: 'roam' as const, t: 4 }));
    this.jellies = sea.jellies.map(([x, y, z], k) => ({ x: x + 0.5, y: y + 1, z: z + 0.5, y0: y + 1, seed: hash(k + x) * 6, off: 0 }));
    const n = sea.nushi;
    this.boss = n ? { f: { k: n.k, g: 0, cm: n.cm }, len: clamp(fishLen(n.cm, 99) * 2.6, 5.5, 8.5), a: Math.atan2(p.exit[0] - CENTER, p.exit[2] - CENTER), r: 17, dir: 1, x: CENTER, y: 26, z: CENTER, yaw: 0, pitch: 0, beat: 0, dash: 0, joy: 0 } : null;
  }
  leave(): void { this.sea = null; this.swim = []; this.packs = []; this.sharks = []; this.jellies = []; this.boss = null; this.bubbles = []; this.taken = []; this.ball = []; }
  /** めあてが すんで、うずしおが まわりだした */
  spin(): void { this.open = true; if (this.boss) this.boss.joy = 4; }
  get spinning(): boolean { return this.open; }
  get count(): number { return this.swim.length; }

  /** 底・いわの上の高さ */
  private low(x: number, z: number): number { return this.sea!.tops[clamp(Math.floor(x), 0, W - 1) * D + clamp(Math.floor(z), 0, D - 1)]; }
  /** 泳いで行ける、どこか */
  private spot(x: number, y: number, z: number, far: number): V3 {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * 6.28;
      const d = far * (0.4 + Math.random() * 0.6);
      const p: V3 = [clamp(x + Math.cos(a) * d, 20, 76), y + (Math.random() - 0.5) * 7, clamp(z + Math.sin(a) * d, 20, 76)];
      const low = this.low(p[0], p[2]);
      if (low > TOP - 4) continue;
      p[1] = clamp(p[1], low + 1.2, Math.min(TOP, low + 16));
      return p;
    }
    return [CENTER, 30, CENTER];
  }

  /** うずまきの むれの まんなか（底の高さに合わせて、ゆっくり動く） */
  private core(): V3 {
    const x = CENTER + Math.cos(this.clock * 0.05) * 9;
    const z = CENTER + Math.sin(this.clock * 0.05) * 9;
    let low = 0;
    for (const [a, b] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) low = Math.max(low, this.low(x + a, z + b));
    return [x, Math.min(TOP - BALL.high, low + 3), z];
  }
  private ballY = 0;
  /** うずまきの中の 1ぴきの場所と、進む向き */
  private inBall(b: Ball, c: readonly number[]): { p: V3; d: V3 } {
    const bulge = 0.55 + Math.sin(b.h * Math.PI) * 0.75;
    const r = b.r * bulge * this.ballWide;
    const [s, q] = [Math.sin(b.a), Math.cos(b.a)];
    return { p: [c[0] + q * r, this.ballY + b.h * BALL.high * (0.8 + this.ballWide * 0.2) + Math.sin(b.a * 2 + b.h * 9) * 0.3, c[2] + s * r], d: [-s, Math.cos(b.a * 2 + b.h * 9) * 0.12, q] };
  }

  /** me は目の場所。ぶつかった物を返す */
  update(dt: number, me: readonly number[], fast: number): BumpKind | null {
    const { sea } = this;
    if (!sea) return null;
    let hit: BumpKind | null = null;
    this.swing = Math.max(0, this.swing - dt / 0.42);
    this.whirl += dt * (this.open ? 3.4 : 0.5);
    this.clock += dt;
    const c = this.core();
    this.ballY = this.ballY ? this.ballY + (c[1] - this.ballY) * Math.min(1, dt * 0.5) : c[1];
    const close = Math.hypot(c[0] - me[0], c[2] - me[2]);
    const wide = close < 6 && me[1] > this.ballY - 2 && me[1] < this.ballY + BALL.high + 2 ? 1 + (6 - close) * 0.3 : 1;
    this.ballWide += (wide - this.ballWide) * Math.min(1, dt * (wide > this.ballWide ? 2.6 : 0.7));
    for (const b of this.ball) { b.a += (dt * b.v * 2.3) / (b.r * 0.55 * this.ballWide); b.gone = Math.max(0, b.gone - dt); }
    for (const p of this.packs) {
      const near = Math.hypot(p.x - me[0], p.y - me[1], p.z - me[2]);
      p.scare = Math.max(0, p.scare - dt);
      if (near < 4.6 && fast > 1 && p.scare <= 0) { p.scare = 1.5; [p.tx, p.ty, p.tz] = this.spot(p.x + (p.x - me[0]) * 3, p.y, p.z + (p.z - me[2]) * 3, 6); }
      const d = [p.tx - p.x, p.ty - p.y, p.tz - p.z];
      const l = Math.hypot(d[0], d[1], d[2]);
      if (l < 1) { [p.tx, p.ty, p.tz] = this.spot(p.x, p.y, p.z, 20); continue; }
      const v = Math.min(l, (p.scare > 0 ? 3.4 : 1.25) * dt);
      p.x += (d[0] / l) * v; p.y += (d[1] / l) * v; p.z += (d[2] / l) * v;
      p.y = Math.max(p.y, Math.min(TOP, this.low(p.x, p.z) + 1.4));
      p.yaw = turnTo(p.yaw, Math.atan2(d[0], d[2]), dt * 2);
    }
    for (const s of this.swim) this.move(s, dt, me, fast);
    for (const j of this.jellies) {
      j.seed += dt;
      j.off = Math.max(0, j.off - dt);
      j.y = Math.max(this.low(j.x, j.z) + 1.2, j.y0 + Math.sin(j.seed * 0.5) * 3);
      j.x += Math.sin(j.seed * 0.23) * dt * 0.4;
      j.z += Math.cos(j.seed * 0.19) * dt * 0.4;
      if (j.off <= 0 && Math.hypot(j.x - me[0], j.y - me[1], j.z - me[2]) < 1.25) { j.off = 2.5; hit = 'jelly'; }
    }
    for (const s of this.sharks) if (this.hunt(s, dt, me)) hit = 'shark';
    this.lead(dt);
    this.water(dt, me);
    this.taken = this.taken.filter(q => (q.t += dt / 0.34) < 1);
    for (const b of this.back) if ((b.t -= dt) <= 0) {
      // すくった むれの分は、しばらくすると また泳いでくる
      const [x, y, z] = this.spot(me[0], me[1], me[2], 34);
      const cm = Math.round(KIND_BY_ID.get(b.k)!.cm * (0.75 + Math.random() * 0.6));
      this.swim.push({ f: { k: b.k, g: 0, cm }, len: fishLen(cm, 3.6) * 1.2, x, y, z, tx: x, ty: y, tz: z, yaw: 0, pitch: 0, speed: 0.6, beat: 0, fear: 0, rest: 0, pack: -1, o: [0, 0, 0] });
    }
    this.back = this.back.filter(b => b.t > 0);
    return hit;
  }

  private move(s: Swim, dt: number, me: readonly number[], fast: number): void {
    const kind = KIND_BY_ID.get(s.f.k)!;
    const art = ARTS[kind.art] as Art;
    const away = [s.x - me[0], s.y - me[1], s.z - me[2]];
    const near = Math.hypot(away[0], away[1], away[2]) || 1;
    s.fear = Math.max(0, s.fear - dt);
    // いそいで近づくと にげる。そっと近づけば、すぐそばまで行ける
    if (near < (fast > 2 ? 4.4 : 2) && s.fear <= 0) s.fear = 0.9 + hash(s.o[0] + s.len) * 0.7;
    const p = this.packs[s.pack];
    let goal: V3;
    if (s.fear > 0) {
      const side = Math.sin(s.beat * 0.4) * 0.8;
      goal = [s.x + (away[0] / near) * 5 - (away[2] / near) * side * 3, s.y + (away[1] / near) * 2.4 + 0.5, s.z + (away[2] / near) * 5 + (away[0] / near) * side * 3];
    } else if (p) {
      const [sn, cs] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      goal = [p.x + s.o[0] * cs + s.o[2] * sn + Math.sin(s.beat * 0.3) * 0.3, p.y + s.o[1] + Math.sin(s.beat * 0.23) * 0.25, p.z + s.o[2] * cs - s.o[0] * sn];
    } else {
      if ((s.rest -= dt) <= 0 || Math.hypot(s.tx - s.x, s.ty - s.y, s.tz - s.z) < 0.7) { [s.tx, s.ty, s.tz] = this.spot(s.x, s.y, s.z, 13); s.rest = 5 + Math.random() * 6; }
      goal = [s.tx, s.ty, s.tz];
    }
    const d = [goal[0] - s.x, goal[1] - s.y, goal[2] - s.z];
    const l = Math.hypot(d[0], d[1], d[2]);
    const slowKind = art.wave === 0 ? 0.5 : 1;
    const top = (s.fear > 0 ? 3.1 + kind.rank * 0.25 : p ? Math.min(4.2, 0.4 + l * 1.4) : 0.7 + s.len * 0.25) * slowKind;
    s.speed += (Math.min(top, l * 3) - s.speed) * Math.min(1, dt * 4);
    if (l > 0.05) {
      const v = Math.min(l, s.speed * dt);
      s.x = clamp(s.x + (d[0] / l) * v, 16, 80);
      s.z = clamp(s.z + (d[2] / l) * v, 16, 80);
      s.y += (d[1] / l) * v;
      if (Math.hypot(d[0], d[2]) > 0.2) s.yaw = turnTo(s.yaw, Math.atan2(d[0], d[2]), dt * (s.fear > 0 ? 9 : 3.2));
      s.pitch += (clamp(d[1] / l, -0.6, 0.6) * (art.w > art.h ? 0.8 : 0.2) - s.pitch) * Math.min(1, dt * 3);
    }
    s.y = clamp(s.y, Math.min(TOP, this.low(s.x, s.z) + 0.35 + s.len * 0.15), TOP);
    s.beat += dt * (2.5 + s.speed * 5);
  }

  private hunt(s: Shark, dt: number, me: readonly number[]): boolean {
    s.t -= dt;
    const far = Math.hypot(s.x - me[0], s.y - me[1], s.z - me[2]);
    if (s.mood === 'roam' && far < 12 && s.t <= 0) { s.mood = 'chase'; s.t = 6; }
    if (s.mood === 'chase' && (s.t <= 0 || far > 18)) { s.mood = 'roam'; s.t = 7; }
    if (s.mood === 'away' && s.t <= 0) { s.mood = 'roam'; s.t = 6; }
    if (s.mood === 'chase') [s.tx, s.ty, s.tz] = [me[0], me[1] - 0.2, me[2]];
    const d = [s.tx - s.x, s.ty - s.y, s.tz - s.z];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    if (s.mood !== 'chase' && l < 1.5) [s.tx, s.ty, s.tz] = this.spot(s.x, s.y, s.z, 24);
    s.yaw = turnTo(s.yaw, Math.atan2(d[0], d[2]), dt * (s.mood === 'chase' ? 2.2 : 1.6));
    s.pitch += (clamp(d[1] / l, -0.6, 0.6) - s.pitch) * Math.min(1, dt * 2);
    // 頭の向きにしか進めないので、横へ よければ かわせる
    const v = (s.mood === 'chase' ? 4.9 : s.mood === 'away' ? 4.4 : 1.7) * dt;
    s.x = clamp(s.x + Math.sin(s.yaw) * Math.cos(s.pitch) * v, 16, 80);
    s.z = clamp(s.z + Math.cos(s.yaw) * Math.cos(s.pitch) * v, 16, 80);
    s.y = clamp(s.y + Math.sin(s.pitch) * v, Math.min(TOP, this.low(s.x, s.z) + 1), TOP);
    s.beat += dt * (s.mood === 'chase' ? 13 : 5);
    if (s.mood === 'chase' && far < 1.5) { s.mood = 'away'; s.t = 5; [s.tx, s.ty, s.tz] = this.spot(s.x + (s.x - me[0]) * 8, s.y, s.z + (s.z - me[2]) * 8, 8); return true; }
    return false;
  }

  private lead(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.dash = Math.max(0, b.dash - dt);
    b.joy = Math.max(0, b.joy - dt);
    const v = 2.3 + (b.dash > 0 ? 5.2 : 0);
    b.a += (b.dir * v * dt) / b.r;
    const [px, py, pz] = [b.x, b.y, b.z];
    const wave = b.r + Math.sin(b.a * 2.3) * 3;
    const x = CENTER + Math.sin(b.a) * wave;
    const z = CENTER + Math.cos(b.a) * wave;
    let floor = 0;
    for (let k = 0; k <= 4; k++) { const q = b.a + b.dir * k * 0.09; for (const s of [-1.5, 0, 1.5]) floor = Math.max(floor, this.low(CENTER + Math.sin(q) * (wave + s), CENTER + Math.cos(q) * (wave + s))); }
    const y = clamp(27 + Math.sin(b.a * 1.7) * 6 + (b.joy > 0 ? Math.sin(b.joy * 3) * 3 : 0), Math.min(TOP - 3, floor + 2.6), TOP - 2);
    const k = Math.min(1, dt * 2.4);
    b.x += (x - b.x) * k; b.z += (z - b.z) * k; b.y += (y - b.y) * Math.min(1, dt * 1.2);
    const [dx, dy, dz] = [b.x - px, b.y - py, b.z - pz];
    const l = Math.hypot(dx, dz);
    if (l > 1e-4) { b.yaw = turnTo(b.yaw, Math.atan2(dx, dz), dt * 2.4); b.pitch += (clamp(Math.atan2(dy, l), -0.5, 0.5) - b.pitch) * Math.min(1, dt * 2); }
    b.beat += dt * (1.6 + v * 0.7);
  }

  private water(dt: number, me: readonly number[]): void {
    const { sea } = this;
    if (!sea) return;
    const add = (x: number, y: number, z: number, r: number, life: number) => { if (this.bubbles.length < 170) this.bubbles.push({ x, y, z, r, life, seed: Math.random() * 6 }); };
    if ((this.vent -= dt) <= 0) {
      this.vent = 0.07;
      for (const [x, y, z] of sea.vents) if (Math.hypot(x - me[0], z - me[2]) < 34) add(x + 0.5 + (Math.random() - 0.5) * 0.9, y + 0.1, z + 0.5 + (Math.random() - 0.5) * 0.9, 0.06 + Math.random() * 0.13, 4.2);
    }
    if ((this.breath -= dt) <= 0) { this.breath = 2.6 + Math.random(); for (let k = 0; k < 5; k++) add(me[0] + (Math.random() - 0.5) * 0.7, me[1] + 0.35 + Math.random() * 0.2, me[2] + (Math.random() - 0.5) * 0.7, 0.03 + Math.random() * 0.05, 1.6); }
    for (const b of this.bubbles) { b.life -= dt; b.seed += dt * 5; b.y += dt * (1.5 + b.r * 7); b.x += Math.sin(b.seed) * dt * 0.35; b.z += Math.cos(b.seed * 0.8) * dt * 0.35; }
    this.bubbles = this.bubbles.filter(b => b.life > 0 && b.y < SEA_LID + 4);
  }
  /** あわを ふきだす（貝を ひらいた・ぶつかった） */
  blow(x: number, y: number, z: number, n: number, wide = 0.8): void {
    for (let k = 0; k < n && this.bubbles.length < 220; k++) this.bubbles.push({ x: x + (Math.random() - 0.5) * wide, y: y + Math.random() * wide * 0.6, z: z + (Math.random() - 0.5) * wide, r: 0.04 + Math.random() * 0.12, life: 1 + Math.random() * 1.6, seed: Math.random() * 6 });
  }
  /** あわの わきでる所に いるか（いきが もどる） */
  inVent(x: number, y: number, z: number): boolean { return !!this.sea?.vents.some(v => Math.hypot(v[0] + 0.5 - x, v[2] + 0.5 - z) < 1.7 && y > v[1] - 0.5 && y < v[1] + 8); }

  // ===== あみ・さわる =====

  /** その向きの 先に いる魚（あみが とどく所） */
  private aim(eye: readonly number[], f: readonly number[], big: boolean, tight = 1): Swim[] {
    const reach = big ? NET.wide : NET.reach;
    return this.swim.filter(s => {
      const d = [s.x - eye[0], s.y - eye[1], s.z - eye[2]];
      const t = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
      if (t < 0.1 || t > reach) return false;
      const off = Math.hypot(d[0] - f[0] * t, d[1] - f[1] * t, d[2] - f[2] * t);
      return off < (0.9 + t * 0.22 + s.len * 0.3) * (big ? 1.45 : 1) * tight;
    });
  }
  /** うずまきの むれの中で、あみが とどく魚 */
  private aimBall(eye: readonly number[], f: readonly number[], big: boolean, tight = 1): Ball[] {
    const reach = big ? NET.wide : NET.reach;
    const c = this.core();
    if (Math.hypot(c[0] - eye[0], c[2] - eye[2]) > reach + 9) return [];
    return this.ball.filter(b => {
      if (b.gone > 0) return false;
      const { p } = this.inBall(b, c);
      const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
      const t = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
      return t > 0.1 && t < reach && Math.hypot(d[0] - f[0] * t, d[1] - f[1] * t, d[2] - f[2] * t) < (0.7 + t * 0.16) * (big ? 1.45 : 1) * tight;
    });
  }
  sees(eye: readonly number[], f: readonly number[], big: boolean, tight = 1): boolean { return this.aim(eye, f, big, tight).length > 0 || this.aimBall(eye, f, big, tight).length > 0; }
  /** あみを ふる。すくえた魚を返す */
  scoop(eye: readonly number[], f: readonly number[], big: boolean): Fish[] {
    this.swing = 1;
    const got = this.aim(eye, f, big).slice(0, 9);
    for (const s of got) { this.taken.push({ s, t: 0 }); if (s.f.g === 0) this.back.push({ k: s.f.k, t: 24 + Math.random() * 16 }); }
    this.swim = this.swim.filter(s => !got.includes(s));
    // うずまきの むれからは、いちどに 3びきまで（しばらくすると もどってくる）
    const kind = KIND_BY_ID.get(this.ballKind)!;
    const c = this.core();
    for (const b of this.aimBall(eye, f, big).slice(0, Math.max(0, 3 - got.length))) {
      const { p, d } = this.inBall(b, c);
      b.gone = 20 + hash(b.a) * 15;
      const cm = Math.max(1, Math.round(kind.cm * (0.7 + Math.random() * 0.75)));
      const s: Swim = { f: { k: kind.id, g: 0, cm }, len: BALL.len, x: p[0], y: p[1], z: p[2], tx: 0, ty: 0, tz: 0, yaw: Math.atan2(d[0], d[2]), pitch: 0, speed: 0, beat: 0, fear: 0, rest: 0, pack: -1, o: [0, 0, 0] };
      got.push(s);
      this.taken.push({ s, t: 0 });
    }
    return got.map(s => s.f);
  }
  get resting(): boolean { return this.swing <= 0.25; }
  /** ぬしの 体までの遠さ */
  bossFar(p: readonly number[]): number {
    const b = this.boss;
    if (!b) return Infinity;
    const c = Math.cos(b.pitch);
    const f = [Math.sin(b.yaw) * c, Math.sin(b.pitch), Math.cos(b.yaw) * c];
    const d = [p[0] - b.x, p[1] - b.y, p[2] - b.z];
    const t = clamp(d[0] * f[0] + d[1] * f[1] + d[2] * f[2], -b.len * 0.42, b.len * 0.45);
    return Math.hypot(d[0] - f[0] * t, d[1] - f[1] * t, d[2] - f[2] * t) - b.len * 0.14;
  }
  bossAt(): V3 | null { return this.boss ? [this.boss.x, this.boss.y, this.boss.z] : null; }
  /** さわった直後は、すこしの間 さわれない */
  get bossShy(): boolean { return !this.boss || this.boss.dash > 0; }
  /** さわられた ぬしは、よろこんで 向きをかえて はやく泳ぐ */
  tickle(): void {
    const b = this.boss;
    if (!b) return;
    b.dash = 2.6;
    b.dir = b.dir > 0 ? -1 : 1;
    b.r = 13 + Math.random() * 8;
    this.blow(b.x, b.y, b.z, 40, 4);
  }

  // ===== 絵 =====

  private pose(s: { x: number; y: number; z: number; yaw: number; pitch: number; beat: number; len: number }, light: LightMap): FishPose {
    const i = idx(clamp(Math.floor(s.x), 0, W - 1), clamp(Math.floor(s.y), 0, 79), clamp(Math.floor(s.z), 0, D - 1));
    return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, len: s.len, beat: s.beat, sky: light.sky[i] / 15, lamp: light.lamp[i] / 15 };
  }
  draw(m: Mesh, light: LightMap, time: number, cam: Cam, eye: readonly number[]): void {
    const { sea } = this;
    if (!sea) return;
    const see = viewOf(sea) * 2.4;
    const show = (x: number, y: number, z: number, r: number): number => {
      const d = [x - eye[0], y - eye[1], z - eye[2]];
      return d[0] * cam.f[0] + d[1] * cam.f[1] + d[2] * cam.f[2] < -r ? Infinity : Math.hypot(d[0], d[1], d[2]);
    };
    for (const s of this.swim) { const d = show(s.x, s.y, s.z, s.len); if (d < see) drawFish(m, s.f.k, s.f.g, { ...this.pose(s, light), wag: s.fear > 0 ? 1.4 : 1 }, time, d > 12); }
    this.drawBall(m, light, eye, cam, see);
    for (const { s, t } of this.taken) {
      // あみの中へ すいこまれる
      const to = [0, 1, 2].map(k => eye[k] + cam.f[k] * 1.3 - cam.u[k] * 0.55);
      const q = t * t;
      drawFish(m, s.f.k, s.f.g, { ...this.pose(s, light), x: s.x + (to[0] - s.x) * q, y: s.y + (to[1] - s.y) * q, z: s.z + (to[2] - s.z) * q, len: s.len * (1 - q * 0.75), wag: 2.2 }, time);
    }
    for (const s of this.sharks) { const d = show(s.x, s.y, s.z, 4); if (d < see) drawFish(m, 'same', 0, this.pose({ ...s, len: 3.6 }, light), time, d > 20); }
    for (const j of this.jellies) if (show(j.x, j.y, j.z, 2) < see) this.jelly(m, j);
    const b = this.boss;
    if (b && show(b.x, b.y, b.z, b.len) < see * 1.4) drawFish(m, b.f.k, b.f.g, { ...this.pose(b, light), sky: Math.max(0.8, this.pose(b, light).sky), lamp: 0.35 }, time);
    if (this.swing > 0) this.net(m, cam, eye);
  }
  /** うずまきの むれ。数が多いので、1ぴきは 棒3本（せなか・はら・お） */
  private drawBall(m: Mesh, light: LightMap, eye: readonly number[], cam: Cam, see: number): void {
    const c = this.core();
    const mid = [c[0] - eye[0], this.ballY + BALL.high / 2 - eye[1], c[2] - eye[2]];
    if (Math.hypot(mid[0], mid[1], mid[2]) > see + 6 || mid[0] * cam.f[0] + mid[1] * cam.f[1] + mid[2] * cam.f[2] < -8) return;
    const { pal, lit } = KIND_BY_ID.get(this.ballKind)!;
    const [back, belly, fin] = [pal.d, pal.l, pal.f].map(c => FISH_PAL + colorAt(c));
    const i = idx(clamp(Math.floor(c[0]), 0, W - 1), clamp(Math.floor(this.ballY + 5), 0, 79), clamp(Math.floor(c[2]), 0, D - 1));
    const [sky, lamp] = [Math.max(0.45, light.sky[i] / 15), lit ? 2 : 0.25];
    const l = BALL.len / 2;
    for (const b of this.ball) {
      if (b.gone > 0) continue;
      const { p, d } = this.inBall(b, c);
      const at = (t: number, y: number, side = 0): V3 => [p[0] + d[0] * t + d[2] * side, p[1] + d[1] * t + y, p[2] + d[2] * t - d[0] * side];
      const w = Math.sin(this.clock * 9 + b.h * 40) * 0.07;
      stick(m, at(-l * 0.55, 0.05), at(l, 0.03), 0.055, back, sky, lamp, 0.075);
      stick(m, at(-l * 0.5, -0.045), at(l * 0.9, -0.05), 0.05, belly, sky, lamp, 0.06);
      stick(m, at(-l * 0.5, 0.01), at(-l * 1.05, 0.02, w), 0.03, fin, sky, lamp, 0.11);
    }
  }
  private jelly(m: Mesh, j: Jelly): void {
    const q = 1 + Math.sin(j.seed * 2.4) * 0.12;
    const p = { x: j.x, y: j.y, z: j.z, yaw: j.seed * 0.2, sky: 0, lamp: 2 };
    part(m, p, [-0.42 * q, 0, -0.42 * q], [0.42 * q, 0.34 / q, 0.42 * q], 6);
    part(m, p, [-0.3 * q, 0.34 / q, -0.3 * q], [0.3 * q, 0.52 / q, 0.3 * q], 32);
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3], [0, 0]]) {
      let a: V3 = [j.x + x, j.y, j.z + z];
      for (let k = 1; k <= 3; k++) { const n: V3 = [j.x + x * (1 - k * 0.12) + Math.sin(j.seed * 2 + k + x * 9) * 0.1, j.y - k * 0.32, j.z + z * (1 - k * 0.12) + Math.cos(j.seed * 1.7 + k + z * 9) * 0.1]; stick(m, a, n, 0.045, k % 2 ? 16 : 6, 0, 2); a = n; }
    }
  }
  /** 手に持った あみ（右から左へ ふる） */
  private net(m: Mesh, cam: Cam, eye: readonly number[]): void {
    const t = 1 - this.swing;
    const a = 0.9 - t * 1.8;
    const at = (x: number, y: number, z: number): V3 => [0, 1, 2].map(k => eye[k] + cam.r[k] * x + cam.u[k] * y + cam.f[k] * z) as V3;
    const [cx, cy, cz] = [a * 0.72, -0.18 + Math.sin(t * Math.PI) * 0.2, 1.25];
    const ring = Array.from({ length: 11 }, (_, k) => { const q = (k / 10) * Math.PI * 2; return at(cx + Math.cos(q) * 0.3, cy + Math.sin(q) * 0.36, cz + Math.cos(q) * 0.08); });
    for (let k = 0; k < 10; k++) stick(m, ring[k], ring[k + 1], 0.018, 9, 0.9, 0.7);
    const tail = at(cx + 0.24, cy - 0.04, cz + 0.42);
    for (let k = 0; k < 10; k += 1) stick(m, ring[k], tail, 0.006, 7, 1, 0.8);
    stick(m, at(cx, cy - 0.36, cz), at(0.3 + cx * 0.3, -0.95, 0.7), 0.026, 8, 0.9, 0.6);
  }

  drawLight(m: Mesh, light: LightMap, time: number, cam: Cam, eye: readonly number[]): void {
    const { sea } = this;
    if (!sea) return;
    const see = viewOf(sea);
    const dim = (d: number) => Math.exp(-d / (see * 1.5));
    const q = new Glows(m, cam);
    for (const s of this.swim) {
      if (!GLOWS[s.f.g].level && !KIND_BY_ID.get(s.f.k)?.lit) continue;
      const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]);
      if (d < see * 3) drawGlow(m, cam, s.f.k, s.f.g, this.pose(s, light), time + (s.beat % 1) * 0.1, dim(d) * (GLOWS[s.f.g].level ? 1 : 0.7), GLOWS[s.f.g].level < 2);
    }
    const b = this.boss;
    if (b) {
      const d = Math.hypot(b.x - eye[0], b.y - eye[1], b.z - eye[2]);
      const s = dim(d) * (b.joy > 0 ? 0.55 : b.dash > 0 ? 0.42 : 0.2);
      q.disc([b.x + cam.f[0] * 2, b.y + cam.f[1] * 2, b.z + cam.f[2] * 2], b.len * 0.95, b.len * 0.62, colorAt(b.joy > 0 ? 'kogane' : 'hikari'), s);
      if (b.dash > 0 || b.joy > 0) for (let k = 0; k < 9; k++) { const u = (time * 0.7 + hash(k)) % 1; q.star([b.x, b.y, b.z], (hash(k + 5) - 0.5) * b.len * 1.6, (hash(k + 9) - 0.5) * b.len + u * 2, 0.35 * Math.sin(u * Math.PI), colorAt(k % 2 ? 'kogane' : 'shiro'), dim(d)); }
    }
    for (const j of this.jellies) { const d = Math.hypot(j.x - eye[0], j.y - eye[1], j.z - eye[2]); if (d > see * 2) continue; q.disc([j.x, j.y, j.z], 0.9, 0.9, colorAt('murasaki'), 0.3 * dim(d)); for (let k = 0; k < 3; k++) { const n = Math.floor(time * 6 + k * 2.3 + j.seed); if (hash(n + k * 7) > 0.6) q.bolt([j.x, j.y, j.z], (hash(n) - 0.5) * 0.6, (hash(n + 3) - 0.6) * 0.8, hash(n + 6) * 6.28, 0.8, n, colorAt('hikari'), dim(d)); } }
    for (const s of this.sharks) if (s.mood === 'chase') { const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]); q.disc([s.x, s.y + 1.3, s.z], 0.45, 0.45, colorAt('aka'), 0.8 * dim(d) * (0.6 + 0.4 * Math.sin(time * 14))); }
    for (const v of this.bubbles) {
      const d = Math.hypot(v.x - eye[0], v.y - eye[1], v.z - eye[2]);
      if (d > see * 1.6 || d < 0.4) continue;
      const s = Math.min(1, v.life * 2) * dim(d);
      q.dot([v.x, v.y, v.z], 0, 0, v.r, colorAt('usumizu'), 0.26 * s);
      q.dot([v.x, v.y, v.z], -v.r * 0.4, v.r * 0.4, v.r * 0.3, colorAt('shiro'), 0.8 * s);
    }
    // ただよう こまかい つぶ（泳いでいる速さが わかる）
    for (let k = 0; k < 64; k++) {
      const wrap = (v: number, c: number) => { const r = 11; return c + ((((v - c + r) % (2 * r)) + 2 * r) % (2 * r)) - r; };
      const p: V3 = [wrap(hash(k) * 97 + Math.sin(time * 0.2 + k) * 0.6, eye[0]), wrap(hash(k + 70) * 53 - time * 0.12, eye[1]), wrap(hash(k + 140) * 89 + Math.cos(time * 0.17 + k) * 0.6, eye[2])];
      const d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      if (d > 1.2 && d < 11) q.dot(p, 0, 0, 0.012 + hash(k + 9) * 0.018, colorAt('usumizu'), 0.5 * (1 - d / 11) * Math.min(1, d - 1.2));
    }
    this.shafts(m, time, eye, see);
    this.pool(m, eye, see);
  }
  /** 水面から さしこむ 光の すじ */
  private shafts(m: Mesh, time: number, eye: readonly number[], see: number): void {
    const { sun, id } = this.sea!.look;
    if (sun < 0.2) return;
    const axis: V3 = [0.32, 1, -0.38];
    const c = id === 'u_ryugu' ? 10 : 7;
    const [gx, gz] = [Math.floor(eye[0] / 7), Math.floor(eye[2] / 7)];
    for (let i = gx - 5; i <= gx + 5; i++) for (let j = gz - 5; j <= gz + 5; j++) {
      const h = hash(i * 31 + j * 17);
      if (h > 0.42) continue;
      const [x, z] = [(i + hash(i * 7 + j)) * 7, (j + hash(i + j * 5)) * 7];
      if (x < 16 || x > 80 || z < 16 || z > 80) continue;
      const y0 = this.low(x, z);
      if (y0 > TOP - 8) continue;
      const mid = [x - eye[0], z - eye[2]];
      const d = Math.hypot(mid[0], mid[1]);
      const s = sun * 0.17 * Math.exp(-d / (see * 0.9)) * Math.min(1, d / 5) * (0.55 + 0.45 * Math.sin(time * (0.35 + h) + h * 40));
      if (s < 0.004) continue;
      const w = 0.7 + hash(i + j * 13) * 1.5;
      const [sx, sz] = [(-mid[1] / (d || 1)) * w, (mid[0] / (d || 1)) * w];
      const tall = 52 - y0;
      const low: V3 = [x, y0, z];
      const top: V3 = [x + axis[0] * tall, 52, z + axis[2] * tall];
      for (const q of [-1, 1]) {
        lit(m, low[0] + sx * q * 1.5, low[1], low[2] + sz * q * 1.5, c, 0); lit(m, low[0], low[1], low[2], c, s * 0.12);
        lit(m, top[0], top[1], top[2], c, s); lit(m, top[0] + sx * q, top[1], top[2] + sz * q, c, 0);
      }
    }
  }
  /** うずしお。ひらくまでは、底で しずかに まわっている */
  private pool(m: Mesh, eye: readonly number[], see: number): void {
    const [x, y, z] = [this.exit[0] + 0.5, this.exit[1], this.exit[2] + 0.5];
    const d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
    const s = (this.open ? 0.9 : 0.22) * Math.exp(-d / (see * 2.4));
    if (s < 0.01) return;
    const [arms, seg] = [this.open ? 7 : 4, 16];
    for (let a = 0; a < arms; a++) for (let k = 0; k < seg; k++) {
      const pt = (t: number, w: number): V3 => {
        const r = 0.25 + t * (WHIRL_R + 0.5);
        const q = (a / arms) * Math.PI * 2 + this.whirl - t * 4.4 + w;
        return [x + Math.cos(q) * r, y + 0.12 + (this.open ? t ** 1.7 * 5.5 : 0), z + Math.sin(q) * r];
      };
      const [t0, t1] = [k / seg, (k + 1) / seg];
      const c = a % 3 === 0 ? 31 : a % 3 === 1 ? 18 : 22;
      const f = (t: number) => s * Math.sin(Math.min(1, t * 1.05 + 0.08) * Math.PI) ** 0.7;
      const [p0, p1, p2, p3] = [pt(t0, -0.2), pt(t1, -0.2), pt(t1, 0.2), pt(t0, 0.2)];
      lit(m, ...p0, c, f(t0) * 0.15); lit(m, ...p1, c, f(t1) * 0.15); lit(m, ...p2, c, f(t1)); lit(m, ...p3, c, f(t0));
    }
    if (this.open) for (let k = 0; k < 10; k++) { // 立ちのぼる 光の輪で、遠くからも分かる
      const t = (this.whirl * 0.07 + k / 10) % 1;
      const r = WHIRL_R * (0.7 + t * 0.5);
      for (let j = 0; j < 18; j++) {
        const [a0, a1] = [(j / 18) * Math.PI * 2, ((j + 1) / 18) * Math.PI * 2];
        const yy = y + t * 14;
        const v = s * 0.4 * (1 - t);
        lit(m, x + Math.cos(a0) * r, yy, z + Math.sin(a0) * r, 22, v); lit(m, x + Math.cos(a1) * r, yy, z + Math.sin(a1) * r, 22, v);
        lit(m, x + Math.cos(a1) * r, yy + 0.4, z + Math.sin(a1) * r, 22, 0); lit(m, x + Math.cos(a0) * r, yy + 0.4, z + Math.sin(a0) * r, 22, 0);
      }
    }
  }
}

/** 泳ぐ体を1コマ動かす。かべでは すべり、低い段は 上へ よけて こえる。戻り値は、ぶつかって止まった速さ */
export function swimBody(w: World, b: { x: number; y: number; z: number; half: number; tall: number }, v: V3, dt: number): void {
  const free = (x: number, y: number, z: number): boolean => {
    for (let i = Math.floor(x - b.half); i <= Math.floor(x + b.half); i++) for (let k = Math.floor(z - b.half); k <= Math.floor(z + b.half); k++) for (let j = Math.floor(y) - 1; j <= Math.floor(y + b.tall); j++) {
      const h = heightAt(w, i, j, k);
      if (h > 0 && j + h > y + 1e-4 && j < y + b.tall) return false;
    }
    return true;
  };
  const n = Math.max(1, Math.ceil((Math.hypot(...v) * dt) / 0.2));
  const t = dt / n;
  for (let s = 0; s < n; s++) {
    let shut = false;
    if (free(b.x + v[0] * t, b.y, b.z)) b.x += v[0] * t; else { v[0] *= 0.3; shut = true; }
    if (free(b.x, b.y, b.z + v[2] * t)) b.z += v[2] * t; else { v[2] *= 0.3; shut = true; }
    if (shut && v[1] > -1.2 && free(b.x, b.y + 2.4 * t, b.z)) b.y += 2.4 * t;
    if (free(b.x, b.y + v[1] * t, b.z)) b.y += v[1] * t; else v[1] = 0;
  }
  if (!free(b.x, b.y, b.z)) b.y += 3 * dt;
  b.y = Math.min(b.y, SEA_LID - 1.6);
}
