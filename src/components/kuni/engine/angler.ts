// くにづくり: 釣りの動き。なげる → まつ → 魚の かげが よる → かかる → ひきあい → はねて、目の前で見せる。
// 何が釣れるかは game/kuni/tsuri が決める。ここは時間を進めて、描いて、できごとを知らせるだけ。
import { ARTS, GLOWS, KIND_BY_ID, hueAt } from '../../../game/kuni/fishArt';
import type { Art } from '../../../game/kuni/fishArt';
import { BITE_S, fightStep, newFight } from '../../../game/kuni/tsuri';
import type { Fight, Fish } from '../../../game/kuni/tsuri';
import { drawPerson } from './actors';
import type { Actors } from './actors';
import { Glows, drawFish, drawGlow, fishLen } from './fishMesh';
import type { Cam, FishPose } from './fishMesh';
import { FACES } from './mesher';
import type { Mesh } from './mesher';
import { FISH_PAL, LAYER } from './textures';

type V3 = [number, number, number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: readonly number[], b: readonly number[], t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ease = (t: number) => t * t * (3 - 2 * t);

/** 釣る水面の所 */
export interface CastSpot { x: number; y: number; z: number; lava: boolean; depth: number; under: boolean }
export type FishStep = 'splash' | 'near' | 'nibble' | 'bite' | 'gone' | 'early' | 'hook' | 'wild' | 'cut' | 'got' | 'show';
type Phase = 'cast' | 'wait' | 'near' | 'bite' | 'rest' | 'fight' | 'leap' | 'show';
const CAST_S = 0.75;
const NEAR_S = 2;
const REST_S = 1.1;
const LEAP_S = 1.05;
/** つりざおの色（段ごと） */
const ROD = [30, 30, 20, 21, 22] as const;

/** 2つの点を むすぶ細い箱 */
export function stick(m: Mesh, a: readonly number[], b: readonly number[], w: number, color: number, sky: number, lamp: number, w2 = w): void {
  let [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l; dy /= l; dz /= l;
  let [px, py, pz] = Math.abs(dy) > 0.98 ? [1, 0, 0] : [dz, 0, -dx];
  const q = Math.hypot(px, py, pz) || 1;
  px /= q; py /= q; pz /= q;
  const [ux, uy, uz] = [dy * pz - dz * py, dz * px - dx * pz, dx * py - dy * px];
  const [u, v, lay] = [((color % 16) + 0.5) / 16, ((color >> 4) + 0.5) / 16, -LAYER.pal - 1];
  for (const face of FACES) for (let k = 0; k < 4; k++) {
    const c = face.c[k];
    const o = c[2] ? b : a;
    const s = c[2] ? w2 : w;
    const [i, j] = [c[0] ? s : -s, c[1] ? s : -s];
    m.v(o[0] + px * i + ux * j, o[1] + py * i + uy * j, o[2] + pz * i + uz * j, u, v, lay, face.shade, sky, lamp);
  }
}

export interface AnglerView { cam: Cam; eye: readonly number[]; walk: boolean; tanY: number; aspect: number; /** その所の明るさ */ sky: number; lamp: number }

export class Angler {
  phase: Phase | null = null;
  fish: Fish | null = null;
  fight: Fight | null = null;
  /** まいている（押している）間 */
  pull = false;
  /** 釣りの道具を持っている（歩いているとき、手もとに さおを出す） */
  rod = 0;
  plus = 0;
  spot: CastSpot | null = null;
  /** 空から見ているときに 釣る人が立つ所。null なら ふね */
  private stand: V3 | null = null;
  private boat: V3 = [0, 0, 0];
  private t = 0;
  private wait = 0;
  private nibbles = 0;
  private side = 1;
  private from: V3 = [0, 0, 0];
  private float: V3 = [0, 0, 0];
  private flick = 0;
  private tip: V3 = [0, 0, 0];
  private pop = 0;
  private readonly fx: Actors;
  private readonly tell: (s: FishStep) => void;
  constructor(fx: Actors, tell: (s: FishStep) => void) { this.fx = fx; this.tell = tell; }

  start(spot: CastSpot, fish: Fish, wait: number, tier: number, plus: number, stand: V3 | null, right: readonly number[]): void {
    this.spot = spot;
    this.fish = fish;
    this.wait = wait;
    this.rod = tier;
    this.plus = plus;
    this.stand = stand;
    // ふねは、目から見て左手まえ
    this.boat = [spot.x - right[0] * 3.4 - right[2] * 1.2, spot.y, spot.z - right[2] * 3.4 + right[0] * 1.2];
    this.fight = null;
    this.pull = false;
    this.nibbles = 0;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.from = [...this.tip];
    this.float = [...this.tip];
    this.go('cast');
  }
  end(): void { this.phase = null; this.spot = null; this.fight = null; this.pull = false; }
  get busy(): boolean { return this.phase !== null; }
  private go(p: Phase): void { this.phase = p; this.t = 0; }

  /** 「いまだ！」を押した */
  hook(): void {
    if (!this.fish) return;
    if (this.phase === 'bite') {
      this.fight = newFight(this.fish, this.rod, this.plus);
      this.pull = false;
      this.go('fight');
      this.splash(10);
      this.tell('hook');
    } else if (this.phase === 'wait' || this.phase === 'near') { this.flick = 1; this.tell('early'); }
  }

  private splash(n: number, power = 1): void {
    const s = this.spot;
    if (!s) return;
    this.fx.puff(this.float[0], s.y + 0.1, this.float[2], s.lava ? 16 : 31, n, { spread: 1.6 * power, up: 3.4 * power, size: 0.09 + 0.03 * power, life: 0.55, lit: s.lava ? 2 : 1 });
    this.fx.puff(this.float[0], s.y + 0.1, this.float[2], s.lava ? 14 : 18, n >> 1, { spread: 1.1 * power, up: 2.6 * power, size: 0.1, life: 0.5, lit: s.lava ? 2 : 1 });
  }

  update(dt: number, rnd: () => number = Math.random): void {
    this.flick = Math.max(0, this.flick - dt * 3);
    const { spot: s, fish } = this;
    if (!this.phase || !s || !fish) return;
    const was = this.t;
    this.t += dt;
    const level = GLOWS[fish.g].level;
    switch (this.phase) {
      case 'cast': {
        const k = Math.min(1, this.t / CAST_S);
        this.float = mix3(this.from, [s.x, s.y, s.z], k);
        this.float[1] += Math.sin(k * Math.PI) * 2.4;
        if (k >= 1) { this.splash(8); this.go('wait'); this.tell('splash'); }
        break;
      }
      case 'wait':
        this.bob(s, 0.05);
        if (this.t >= this.wait) { this.nibbles = 0; this.go('near'); this.tell('near'); }
        break;
      case 'near': {
        this.bob(s, 0.05);
        // 2回 つつく
        for (const at of [1.05, 1.5]) {
          if (was < at && this.t >= at) { this.nibbles++; this.splash(3, 0.5); this.tell('nibble'); }
          const q = this.t - at;
          if (q >= 0 && q < 0.22) this.float[1] -= Math.sin((q / 0.22) * Math.PI) * 0.12;
        }
        if (this.t >= NEAR_S) { this.go('bite'); this.splash(12, 1.1); this.tell('bite'); }
        break;
      }
      case 'bite':
        this.float = [s.x + Math.sin(this.t * 21) * 0.05, s.y - 0.24 + Math.sin(this.t * 13) * 0.06, s.z + Math.cos(this.t * 17) * 0.05];
        if ((this.pop -= dt) <= 0) { this.pop = 0.16; this.splash(3, 0.7); }
        if (this.t >= BITE_S) { this.go('rest'); this.tell('gone'); }
        break;
      case 'rest':
        // にげた魚は、すぐまた よってくる
        this.bob(s, 0.05);
        if (this.t >= REST_S) { this.go('near'); this.tell('near'); }
        break;
      case 'fight': {
        const f = this.fight!;
        const { s: next, out } = fightStep(f, this.pull, dt, rnd);
        if (next.wild && !f.wild) this.tell('wild');
        this.fight = next;
        const near = this.shore();
        const at = mix3([s.x, s.y, s.z], near, (1 - next.left) * 0.8);
        const swing = Math.sin(next.t * (next.wild ? 5.5 : 2.1)) * (next.wild ? 1 : 0.4) * (0.35 + next.left * 0.8);
        const [dx, dz] = [near[2] - s.z, s.x - near[0]];
        const l = Math.hypot(dx, dz) || 1;
        this.float = [at[0] + (dx / l) * swing, s.y - 0.16 + Math.sin(next.t * 15) * 0.05, at[2] + (dz / l) * swing];
        if ((this.pop -= dt) <= 0) { this.pop = next.wild ? 0.07 : 0.22; this.splash(next.wild ? 5 : 2, next.wild ? 1.2 : 0.6); }
        if (out === 'cut') { this.go('rest'); this.splash(12, 1.2); this.tell('cut'); } else if (out === 'got') {
          this.from = [...this.float];
          this.go('leap');
          this.splash(26, 1.7);
          if (level >= 3) this.fx.ring(this.float[0], s.y + 1.2, this.float[2], FISH_PAL + GLOWS[fish.g].a, 40, 6);
          this.tell('got');
        }
        break;
      }
      case 'leap': if (this.t >= LEAP_S) { this.go('show'); this.tell('show'); } break;
      case 'show': break;
    }
  }
  private bob(s: CastSpot, h: number): void { this.float = [s.x, s.y + Math.sin(this.t * 2.6) * h, s.z]; }
  /** 魚を ひきよせる先（足もとか ふねの前） */
  private shore(): V3 { const s = this.spot!; const p = this.stand ?? this.boat; return this.walkFrom ?? [p[0], s.y, p[2]]; }
  private walkFrom: V3 | null = null;

  // ===== 描く =====

  /** 水の中・手もとの物 */
  draw(m: Mesh, v: AnglerView, time: number): void {
    const { cam, eye } = v;
    const color = ROD[this.rod] ?? 30;
    const bend = this.phase === 'fight' ? 0.35 + (this.fight?.tense ?? 0) * 0.75 : this.phase === 'bite' ? 0.35 : this.flick * -0.4;
    let base: V3;
    let mid: V3;
    if (v.walk) {
      if (!this.rod) return;
      // 手もとの さお: 右下から前へ
      const cast = this.phase === 'cast' ? Math.sin(Math.min(1, this.t / CAST_S) * Math.PI) : 0;
      const at = (f: number, r: number, u: number): V3 => [0, 1, 2].map(k => eye[k] + cam.f[k] * f + cam.r[k] * r + cam.u[k] * u) as V3;
      const sway = Math.sin(time * 1.7) * 0.01;
      base = at(0.5, 0.36, -0.42);
      mid = at(1.05, 0.33, -0.12 + sway + cast * 0.3);
      this.tip = at(1.75, 0.27, 0.24 + sway + cast * 0.5 - bend * 0.3);
      const s = this.spot;
      this.walkFrom = s ? [eye[0] + cam.f[0] * 1.6, s.y, eye[2] + cam.f[2] * 1.6] : null;
      stick(m, base, mid, 0.014, color, v.sky, v.lamp, 0.01);
      stick(m, mid, this.tip, 0.01, color, v.sky, v.lamp, 0.004);
      stick(m, at(0.62, 0.34, -0.39), at(0.72, 0.34, -0.34), 0.028, this.rod === 1 ? 17 : 30, v.sky, v.lamp);
    } else {
      this.walkFrom = null;
      if (!this.spot || !this.phase) return;
      const s = this.spot;
      const rock = Math.sin(time * 1.6) * 0.05;
      const p: V3 = this.stand ?? [this.boat[0], this.boat[1] + 0.16 + rock, this.boat[2]];
      const yaw = Math.atan2(s.x - p[0], s.z - p[2]);
      const pose = { x: p[0], y: p[1], z: p[2], yaw, sky: v.sky, lamp: v.lamp };
      if (!this.stand) this.ship(m, pose);
      const lift = this.phase === 'cast' ? -2.4 + Math.min(1, this.t / CAST_S) * 1 : -1.45 - bend * 0.25;
      drawPerson(m, pose, 0, 0, lift);
      const at = (f: number, r: number, u: number): V3 => [p[0] + Math.sin(yaw) * f + Math.cos(yaw) * r, p[1] + u, p[2] + Math.cos(yaw) * f - Math.sin(yaw) * r];
      base = at(0.42, 0.31, 0.95);
      mid = at(1.15, 0.31, 1.75 - bend * 0.12);
      this.tip = at(1.95, 0.31, 2.35 - bend * 0.75);
      stick(m, base, mid, 0.045, color, v.sky, v.lamp, 0.035);
      stick(m, mid, this.tip, 0.035, color, v.sky, v.lamp, 0.015);
    }
    if (!this.phase || this.phase === 'show' || !this.spot) return;
    // 糸と うき
    const w = v.walk ? 0.006 : 0.014;
    const sag = this.phase === 'fight' ? 0.05 : 0.55;
    const end: V3 = [...this.float];
    if (this.phase !== 'leap') {
      let a: V3 = this.tip;
      for (let k = 1; k <= 8; k++) { const t = k / 8; const b = mix3(this.tip, end, t); b[1] -= Math.sin(t * Math.PI) * sag; stick(m, a, b, w, 31, 1, 0.8); a = b; }
      const r = v.walk ? 0.07 : 0.12;
      stick(m, [end[0], end[1] - r * 0.6, end[2]], [end[0], end[1] + r * 0.5, end[2]], r, 31, 1, 0.6);
      stick(m, [end[0], end[1] + r * 0.5, end[2]], [end[0], end[1] + r * 1.9, end[2]], r, 23, 1, 0.6, r * 0.5);
    }
    this.shadow(m, time);
  }
  /** 小さな ふね */
  private ship(m: Mesh, p: { x: number; y: number; z: number; yaw: number; sky: number; lamp: number }): void {
    const at = (f: number, r: number, u: number): V3 => [p.x + Math.sin(p.yaw) * f + Math.cos(p.yaw) * r, p.y + u, p.z + Math.cos(p.yaw) * f - Math.sin(p.yaw) * r];
    stick(m, at(-1.1, 0, -0.1), at(1.0, 0, -0.1), 0.42, 30, p.sky, p.lamp);
    stick(m, at(1.0, 0, -0.06), at(1.6, 0, 0.12), 0.38, 30, p.sky, p.lamp, 0.12);
    for (const s of [-1, 1]) stick(m, at(-1.15, s * 0.46, 0.36), at(1.05, s * 0.42, 0.36), 0.06, 17, p.sky, p.lamp);
  }

  /** よってくる魚の場所と向き */
  private under(time: number): FishPose | null {
    const { fish, spot: s, phase } = this;
    if (!fish || !s) return null;
    const len = Math.min(2.6, fishLen(fish.cm) * 1.15);
    const base = { pitch: 0, len, beat: time * 7, sky: 1, lamp: 0.3 };
    if (phase === 'near') {
      const k = ease(Math.min(1, this.t / 1.1));
      const far = 4.6 * (1 - k) + len * 0.62;
      const a = this.side * (0.7 + (1 - k) * 1.5) + s.x;
      const [x, z] = [s.x + Math.cos(a) * far, s.z + Math.sin(a) * far];
      return { ...base, x, y: s.y - 0.3 - len * 0.06, z, yaw: Math.atan2(s.x - x, s.z - z) };
    }
    if (phase === 'bite') return { ...base, x: s.x, y: s.y - 0.32, z: s.z, yaw: s.x + Math.sin(this.t * 9) * 0.5, beat: time * 14 };
    if (phase === 'fight') {
      const n = this.shore();
      return { ...base, x: this.float[0], y: s.y - 0.24, z: this.float[2], yaw: Math.atan2(this.float[0] - n[0], this.float[2] - n[2]) + Math.sin(time * 5) * 0.5, beat: time * (this.fight?.wild ? 18 : 10), wag: 1.6 };
    }
    return null;
  }
  private shadow(m: Mesh, time: number): void {
    const p = this.under(time);
    if (p && this.fish) drawFish(m, this.fish.k, this.fish.g, p, time);
  }

  /** 水面の光（足し算）: よってくる魚の かがやきの色が 先に見える */
  drawLight(m: Mesh, v: AnglerView, time: number): void {
    const { fish, spot: s, phase } = this;
    const p = fish && s ? this.under(time) : null;
    if (!p || !fish || !s) return;
    const glow = GLOWS[fish.g];
    const flat = new Glows(m, { r: [1, 0, 0], u: [0, 0, 1], f: [0, -1, 0] });
    const o: V3 = [p.x, s.y + 0.06, p.z];
    const niji = glow.id === 'niji';
    // にじの魚は、水の中でも 色が うつりかわる
    const tint = (k: number) => (niji ? hueAt(time * 0.45 + k) : glow.a);
    if (glow.level >= 1 || KIND_BY_ID.get(fish.k)?.lit) {
      const big = 0.9 + p.len * 0.7 + glow.level * 0.22;
      flat.disc(o, big, big, tint(0), Math.min(0.9, 0.35 + glow.level * 0.12) * (0.85 + 0.15 * Math.sin(time * 6)));
      if (glow.level >= 3) flat.ring(o, big * (0.5 + ((time * 0.7) % 1) * 0.8), big * (0.5 + ((time * 0.7) % 1) * 0.8), 0.12, k => (niji ? hueAt(k) : glow.b), 0.8 * (1 - ((time * 0.7) % 1)));
    }
    if (phase === 'bite' || phase === 'fight') {
      const up = new Glows(m, v.cam);
      if (niji) for (let i = 0; i < 6; i++) up.pillar([p.x + v.cam.r[0] * (i - 2.5) * 0.3, s.y, p.z + v.cam.r[2] * (i - 2.5) * 0.3], 0.34, 12, hueAt(i / 7), 0.6);
      else if (glow.level >= 4) up.pillar([p.x, s.y, p.z], 0.7 + glow.level * 0.08, 12, glow.a, 0.5);
      if (glow.level >= 2) for (let i = 0; i < 5; i++) { const a = time * 2 + i * 1.26; up.star([p.x, s.y + 0.4, p.z], Math.cos(a) * 1.1, Math.sin(a * 1.3) * 0.5 + 0.3, 0.24, glow.b, 0.9); }
    }
  }

  /** 目の前で見せているか（この間は、うしろを暗くして さいごに重ねて描く） */
  get front(): boolean { return this.phase === 'leap' || this.phase === 'show'; }
  /** うしろの暗さ */
  get dim(): number { return this.phase === 'show' ? 0.62 : this.phase === 'leap' ? 0.62 * ease(Math.min(1, this.t / LEAP_S)) : 0; }
  private held(v: AnglerView, time: number): FishPose | null {
    const { fish } = this;
    if (!fish || !this.front) return null;
    const a = ARTS[KIND_BY_ID.get(fish.k)!.art] as Art;
    const far = 4;
    const high = far * v.tanY * 2;
    const wide = high * v.aspect;
    // 画面の はばと高さの どちらにも おさまる長さ。大きな魚ほど すこし大きく
    const part = 0.8 + Math.min(0.2, Math.log10(Math.max(1, fish.cm / 10)) * 0.08);
    const len = Math.min(wide * 0.62, (high * 0.36 * a.w) / (a.flat ? a.h * 0.6 : a.h), high * 0.75) * part;
    const { r, u, f } = v.cam;
    const goal: V3 = [0, 1, 2].map(k => v.eye[k] + f[k] * far + u[k] * high * 0.13) as V3;
    const side = Math.atan2(r[0], r[2]);
    if (this.phase === 'show') return { x: goal[0], y: goal[1] + Math.sin(time * 1.6) * high * 0.012, z: goal[2], yaw: side + Math.sin(this.t * 0.8) * 0.65, pitch: a.flat ? 0.5 : 0, len, beat: time * 5, sky: 1, lamp: 0.6 };
    const k = Math.min(1, this.t / LEAP_S);
    const q = ease(k);
    const at = mix3(this.from, goal, q);
    at[1] += Math.sin(k * Math.PI) * 1.6;
    return { x: at[0], y: at[1], z: at[2], yaw: side + (1 - q) * 5, pitch: Math.cos(k * Math.PI) * 0.7 * (1 - q), len: mix(Math.min(len, fishLen(fish.cm)), len, q), beat: time * 16, sky: 1, lamp: 0.6 };
  }
  drawFront(m: Mesh, v: AnglerView, time: number): void { const p = this.held(v, time); if (p && this.fish) drawFish(m, this.fish.k, this.fish.g, p, time); }
  drawFrontLight(m: Mesh, v: AnglerView, time: number): void {
    const p = this.held(v, time);
    if (!p || !this.fish) return;
    drawGlow(m, v.cam, this.fish.k, this.fish.g, p, time);
    // 見せた しゅんかんの ひかり
    const t = this.phase === 'show' ? this.t : 0;
    if (t > 0 && t < 0.7) {
      const q = new Glows(m, v.cam);
      const glow = GLOWS[this.fish.g];
      q.ring([p.x, p.y, p.z], p.len * (0.4 + t * 2.2), p.len * (0.4 + t * 2.2), 0.2, () => glow.b, 0.9 * (1 - t / 0.7));
    }
  }
}
