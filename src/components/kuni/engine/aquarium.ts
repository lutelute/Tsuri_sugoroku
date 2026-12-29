// くにづくり: すいそうの中。つれた魚が泳ぎ、水草がゆれて、あわが のぼる。
import { ARTS, FISH_KINDS, GLOWS, KIND_BY_ID } from '../../../game/kuni/fishArt';
import type { Art } from '../../../game/kuni/fishArt';
import { weedAt } from '../../../game/kuni/tanks';
import type { Tank } from '../../../game/kuni/tanks';
import { idx, posOf } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import type { LightMap } from '../../../game/kuni/light';
import { drawFish, drawGlow, fishLen } from './fishMesh';
import type { Cam, FishPose } from './fishMesh';
import { stick } from './angler';
import type { Actors } from './actors';
import type { Mesh } from './mesher';

export interface TankFish { k: string; g: number; cm: number }
interface Swimmer { f: TankFish; tank: number; len: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; yaw: number; pitch: number; speed: number; beat: number; rest: number; hop: number }
interface Weed { x: number; y: number; z: number; tall: number; color: number; seed: number }

/** いちどに泳ぐ魚の数の上限（iPad で なめらかに動く分） */
export const SWIM_MAX = 48;
const WEED_MAX = 60;
const WEEDS = [19, 4, 27, 10] as const;
const SPAN = FISH_KINDS.length;

const hash = (n: number): number => { const q = Math.sin(n * 12.9898) * 43758.5453; return q - Math.floor(q); };

export class Aquarium {
  private tanks: Tank[] = [];
  private inside: Set<number>[] = [];
  private swim: Swimmer[] = [];
  private weeds: Weed[] = [];
  private bubble = 0;
  get count(): number { return this.swim.length; }

  /** すいそうと、見せる魚を入れる。同じ魚は、泳いでいる所を引きつぐ */
  set(w: World, tanks: Tank[], fish: readonly TankFish[]): void {
    const old = new Map(this.swim.map(s => [`${s.f.k}.${s.f.g}`, s]));
    this.tanks = tanks;
    this.inside = tanks.map(t => new Set(t.cells));
    this.swim = [];
    this.weeds = [];
    if (!tanks.length) return;
    // 大きな魚から、入る すいそうへ。すいそうごとの入る数を こえない。せまい所では 小さく見せる
    const room = tanks.map(t => t.room);
    const list = [...fish].slice(0, SWIM_MAX);
    let turn = 0;
    for (const f of list) {
      let best = -1;
      const want = fishLen(f.cm, 3.4);
      let score = -Infinity;
      tanks.forEach((t, i) => {
        if (room[i] <= 0) return;
        const fit = Math.min(1, this.longest(t) / want);
        // 入る中で、あいている所へ ちらばらせる
        const q = fit * 3 + room[i] / t.room + ((i + turn) % tanks.length) * 0.01;
        if (q > score) { score = q; best = i; }
      });
      if (best < 0) break;
      room[best]--;
      turn++;
      const len = Math.min(want, this.longest(tanks[best]));
      const was = old.get(`${f.k}.${f.g}`);
      const s: Swimmer = { f, tank: best, len, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, yaw: Math.random() * 6.28, pitch: 0, speed: 0, beat: Math.random() * 6, rest: 0, hop: 0 };
      if (was && this.free(best, was.x, was.y, was.z)) { s.x = was.x; s.y = was.y; s.z = was.z; s.yaw = was.yaw; } else [s.x, s.y, s.z] = this.spot(best, len);
      [s.tx, s.ty, s.tz] = [s.x, s.y, s.z];
      this.swim.push(s);
    }
    for (const t of tanks) for (const i of t.cells) {
      if (this.weeds.length >= WEED_MAX) return;
      if (hash(i) > 0.16 || !weedAt(w, i)) continue;
      const [x, y, z] = posOf(i);
      this.weeds.push({ x: x + 0.25 + hash(i + 1) * 0.5, y, z: z + 0.25 + hash(i + 2) * 0.5, tall: Math.min(t.y1 + 0.7 - y, 0.6 + hash(i + 3) * 1.5), color: WEEDS[Math.floor(hash(i + 4) * WEEDS.length)], seed: hash(i + 5) * 6 });
    }
  }
  private longest(t: Tank): number { const [a, b, h] = [t.x1 - t.x0 + 1, t.z1 - t.z0 + 1, t.y1 - t.y0 + 1]; return Math.max(0.42, Math.min(Math.max(a, b) * 0.42, Math.min(a, b) * 0.8, h * 1.1)); }
  private free(tank: number, x: number, y: number, z: number): boolean { return !!this.inside[tank]?.has(idx(Math.floor(x), Math.floor(y), Math.floor(z))); }
  /** すいそうの中の、かべから はなれた所 */
  private spot(tank: number, len: number): [number, number, number] {
    const t = this.tanks[tank];
    let last: [number, number, number] = [t.x0 + 0.5, t.y0 + 0.5, t.z0 + 0.5];
    const edge = Math.min(0.42, len * 0.4);
    for (let k = 0; k < 14; k++) {
      const [x, y, z] = posOf(t.cells[Math.floor(Math.random() * t.cells.length)]);
      const p: [number, number, number] = [x + 0.2 + Math.random() * 0.6, y + 0.25 + Math.random() * (y === t.y1 ? 0.2 : 0.5), z + 0.2 + Math.random() * 0.6];
      last = [x + 0.5, y + 0.4, z + 0.5];
      if ([[edge, 0], [-edge, 0], [0, edge], [0, -edge]].every(([dx, dz]) => this.free(tank, p[0] + dx, p[1], p[2] + dz))) return p;
    }
    return last;
  }
  private clear(tank: number, a: readonly number[], b: readonly number[]): boolean {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.4);
    for (let k = 1; k <= n; k++) { const t = k / n; if (!this.free(tank, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)) return false; }
    return true;
  }

  update(dt: number, fx: Actors, eye: readonly number[]): void {
    for (const s of this.swim) {
      const t = this.tanks[s.tank];
      const art = ARTS[KIND_BY_ID.get(s.f.k)!.art] as Art;
      if (s.hop > 0) { s.hop = Math.max(0, s.hop - dt / 1.1); s.beat += dt * 12; continue; }
      const d = [s.tx - s.x, s.ty - s.y, s.tz - s.z];
      const far = Math.hypot(d[0], d[1], d[2]);
      if (far < 0.25 || s.rest > 0) {
        s.rest -= dt;
        s.speed += (0.12 - s.speed) * Math.min(1, dt * 2);
        if (s.rest <= 0) {
          // 大きくて上が あいた すいそうでは、イルカや クジラが はねる
          if (t.open && s.len > 1 && t.cells.length > 60 && s.y > t.y1 - 0.8 && Math.random() < 0.5) { s.hop = 1; s.rest = 0.5; if (Math.hypot(s.x - eye[0], s.z - eye[2]) < 40) fx.puff(s.x, t.y1 + 1, s.z, 31, 10, { spread: 1.4, up: 3, size: 0.1, life: 0.5, lit: 1 }); continue; }
          for (let k = 0; k < 6; k++) { const p = this.spot(s.tank, s.len); if (this.clear(s.tank, [s.x, s.y, s.z], p)) { [s.tx, s.ty, s.tz] = p; break; } }
          s.rest = Math.random() < 0.3 ? 0.4 + Math.random() * 1.6 : 0;
        }
      }
      if (far > 0.05) {
        const want = Math.atan2(d[0], d[2]);
        let turn = want - s.yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        s.yaw += turn * Math.min(1, dt * 2.6);
        const top = (0.45 + s.len * 0.35) * (art.wave === 0 ? 0.35 : 1);
        s.speed += (top * Math.max(0.25, Math.cos(turn)) - s.speed) * Math.min(1, dt * 1.6);
        // 目あての所へ まっすぐ進む（むきは あとから ついてくる）ので、かべに めりこまない
        const step = Math.min(far, s.speed * dt);
        s.x += (d[0] / far) * step; s.y += (d[1] / far) * step; s.z += (d[2] / far) * step;
        s.pitch += (Math.max(-0.5, Math.min(0.5, d[1] / far)) * (art.w > art.h ? 0.8 : 0.2) - s.pitch) * Math.min(1, dt * 2);
      }
      s.beat += dt * (2.5 + s.speed * 6);
    }
    if ((this.bubble -= dt) <= 0 && this.tanks.length) {
      this.bubble = 0.3;
      const t = this.tanks[Math.floor(Math.random() * this.tanks.length)];
      const [x, y, z] = posOf(t.cells[Math.floor(Math.random() * t.cells.length)]);
      if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) < 26) fx.puff(x + 0.5, y + 0.3, z + 0.5, 31, 1, { drag: true, spread: 0.12, up: 1.3, size: 0.06, life: Math.max(0.3, (t.y1 - y) * 0.6 + 0.4), lit: 1 });
    }
  }

  private pose(s: Swimmer, light: LightMap): FishPose {
    const i = idx(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z));
    const up = s.hop > 0 ? Math.sin(s.hop * Math.PI) * (1.4 + s.len) : 0;
    const pitch = s.hop > 0 ? -Math.cos(s.hop * Math.PI) * 0.9 : s.pitch;
    // すいそうの中は、夜でも見えるように すこし明るくする
    return { x: s.x, y: s.y + up, z: s.z, yaw: s.yaw, pitch, len: s.len, beat: s.beat, sky: light.sky[i] / 15, lamp: Math.max(0.62, light.lamp[i] / 15) };
  }

  draw(m: Mesh, light: LightMap, time: number, eye: readonly number[]): void {
    for (const s of this.swim) { const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]); if (d < 120) drawFish(m, s.f.k, s.f.g, this.pose(s, light), time, d > 34); }
    for (const q of this.weeds) {
      if (Math.hypot(q.x - eye[0], q.z - eye[2]) > 46) continue;
      const i = idx(Math.floor(q.x), q.y, Math.floor(q.z));
      const [sky, lamp] = [light.sky[i] / 15, Math.max(0.55, light.lamp[i] / 15)];
      let a = [q.x, q.y, q.z];
      for (let k = 1; k <= 3; k++) {
        const b = [q.x + Math.sin(time * 1.3 + q.seed + k * 0.9) * 0.09 * k, q.y + (q.tall * k) / 3, q.z + Math.cos(time * 1.1 + q.seed + k * 0.8) * 0.07 * k];
        stick(m, a, b, 0.07 - k * 0.012, q.color, sky, lamp);
        a = b;
      }
    }
  }
  drawLight(m: Mesh, cam: Cam, light: LightMap, time: number, eye: readonly number[]): void {
    for (const s of this.swim) {
      if (!GLOWS[s.f.g].level && !KIND_BY_ID.get(s.f.k)?.lit) continue;
      const d = Math.hypot(s.x - eye[0], s.y - eye[1], s.z - eye[2]);
      if (d < 90) drawGlow(m, cam, s.f.k, s.f.g, this.pose(s, light), time + (s.beat % 1) / SPAN, d > 40 ? 0.7 : 0.9, true);
    }
  }
}
