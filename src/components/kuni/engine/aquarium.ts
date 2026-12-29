// くにづくり: すいそうの中。つれた魚が泳ぎ、水草がゆれて、あわが のぼる。
import { ARTS, FISH_KINDS, GLOWS, KIND_BY_ID } from '../../../game/kuni/fishArt';
import type { Art } from '../../../game/kuni/fishArt';
import { weedAt } from '../../../game/kuni/tanks';
import type { Tank } from '../../../game/kuni/tanks';
import { AIR } from '../../../game/kuni/blocks';
import { H, idx, posOf } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import type { LightMap } from '../../../game/kuni/light';
import { drawFish, drawGlow, fishLen } from './fishMesh';
import type { Cam, FishPose } from './fishMesh';
import { stick } from './angler';
import type { Actors } from './actors';
import type { Mesh } from './mesher';

/** n は、つれた数（同じ魚を なんびきまで 出してよいか） */
export interface TankFish { k: string; g: number; cm: number; n?: number }
interface Swimmer { f: TankFish; /** 同じ魚の なんびきめか */ copy: number; tank: number; len: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; yaw: number; pitch: number; speed: number; beat: number; rest: number; hop: number }
interface Weed { x: number; y: number; z: number; tall: number; color: number; seed: number }

/** いちどに泳ぐ魚の数の上限（iPad で なめらかに動く分） */
export const SWIM_MAX = 48;
const WEED_MAX = 60;
const WEEDS = [19, 4, 27, 10] as const;
const SPAN = FISH_KINDS.length;
/** 同じ魚は、つれた数まで。ただし この数を こえない */
const COPIES = 4;
/** かべまでの広さを見る 8つの向き */
const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]] as const;

const hash = (n: number): number => { const q = Math.sin(n * 12.9898) * 43758.5453; return q - Math.floor(q); };

export class Aquarium {
  private w: World | null = null;
  private tanks: Tank[] = [];
  /** すいそうごとの、水のマス → かべまでの広さ（魚の半分の長さが これより短ければ、ガラスから はみ出さない） */
  private wide: Map<number, number>[] = [];
  private most: number[] = [];
  private swim: Swimmer[] = [];
  private weeds: Weed[] = [];
  private bubble = 0;
  get count(): number { return this.swim.length; }
  /** すいそうごとの魚の数 */
  get counts(): number[] { return this.tanks.map((_, i) => this.swim.filter(s => s.tank === i).length); }

  /** 島を移るとき。前の島の魚を 出したままにしない */
  clear(): void { this.w = null; this.tanks = []; this.wide = []; this.most = []; this.swim = []; this.weeds = []; }

  /** すいそうと、見せる魚を入れる。いま泳いでいる魚は、なるべく そのままにする */
  set(w: World, tanks: Tank[], fish: readonly TankFish[]): void {
    const old = this.swim;
    this.clear();
    if (!tanks.length) return;
    this.w = w;
    this.tanks = tanks;
    this.wide = tanks.map(t => this.widths(t));
    this.most = this.wide.map(m => Math.max(...m.values()));
    const room = this.share(tanks);
    // 1ぴきめを ぜんぶ入れてから、2ひきめ・3びきめ
    const list: { f: TankFish; copy: number }[] = [];
    for (let copy = 0; copy < COPIES; copy++) for (const f of fish) if (copy < Math.max(1, f.n ?? 1)) list.push({ f, copy });
    const need = room.reduce((a, q) => a + q, 0);
    const put = new Set<number>();
    const key = (f: TankFish, copy: number) => `${f.k}.${f.g}.${copy}`;
    const at = new Map(list.slice(0, need).map((q, i) => [key(q.f, q.copy), i]));
    // いまの所に いられる魚は、動かさない
    for (const s of old) {
      const i = at.get(key(s.f, s.copy));
      const tank = i === undefined ? -1 : tanks.findIndex((_, t) => room[t] > 0 && this.free(t, s.x, s.y, s.z));
      if (i === undefined || tank < 0) continue;
      put.add(i);
      room[tank]--;
      this.swim.push({ ...s, f: list[i].f, tank, len: this.fit(tank, list[i].f), tx: s.x, ty: s.y, tz: s.z, rest: 0, hop: 0 });
    }
    list.forEach((q, i) => {
      if (put.has(i)) return;
      const want = fishLen(q.f.cm, 3.4);
      let best = -1;
      let score = -Infinity;
      tanks.forEach((t, k) => {
        if (room[k] <= 0) return;
        // 大きな魚は 入る所へ。だれも いない すいそうを 先に
        const here = this.swim.filter(s => s.tank === k);
        const v = (here.length ? 0 : 4) + this.fit(k, q.f) / want * 3 + room[k] / t.room - (here.some(s => s.f.k === q.f.k) ? 1.5 : 0);
        if (v > score) { score = v; best = k; }
      });
      if (best < 0) return;
      room[best]--;
      const len = this.fit(best, q.f);
      const [x, y, z] = this.spot(best, len);
      this.swim.push({ f: q.f, copy: q.copy, tank: best, len, x, y, z, tx: x, ty: y, tz: z, yaw: Math.random() * 6.28, pitch: 0, speed: 0, beat: Math.random() * 6, rest: 0, hop: 0 });
    });
    for (const t of tanks) for (const i of t.cells) {
      if (this.weeds.length >= WEED_MAX) return;
      if (hash(i) > 0.16 || !weedAt(w, i)) continue;
      const [x, y, z] = posOf(i);
      this.weeds.push({ x: x + 0.25 + hash(i + 1) * 0.5, y, z: z + 0.25 + hash(i + 2) * 0.5, tall: Math.min(t.y1 + 0.7 - y, 0.6 + hash(i + 3) * 1.5), color: WEEDS[Math.floor(hash(i + 4) * WEEDS.length)], seed: hash(i + 5) * 6 });
    }
  }
  /** 魚の数の分け方: どの すいそうにも 1ぴきは入れて、のこりは 広さに合わせる */
  private share(tanks: Tank[]): number[] {
    const out = tanks.map(() => 0);
    let left = Math.min(SWIM_MAX, tanks.reduce((a, t) => a + t.room, 0));
    while (left > 0) {
      let best = -1;
      let low = Infinity;
      tanks.forEach((t, i) => { if (out[i] < t.room && out[i] / t.room < low) { low = out[i] / t.room; best = i; } });
      if (best < 0) break;
      out[best]++;
      left--;
    }
    return out;
  }
  private widths(t: Tank): Map<number, number> {
    const m = new Map<number, number>(t.cells.map(i => [i, 0]));
    for (const i of t.cells) {
      const [x, y, z] = posOf(i);
      let r = 4.5;
      for (const [dx, dz, l] of AROUND) for (let k = 1; k <= 4; k++) if (!m.has(idx(x + dx * k, y, z + dz * k))) { r = Math.min(r, (k - 0.5) * l); break; }
      m.set(i, r);
    }
    return m;
  }
  /** その すいそうで見せる長さ。ガラスから はみ出さない分まで */
  private fit(tank: number, f: TankFish): number {
    const t = this.tanks[tank];
    return Math.min(fishLen(f.cm, 3.4), Math.max(0.42, Math.min(this.most[tank] * 1.7, (t.y1 - t.y0 + 1) * 1.1)));
  }
  private wideAt(tank: number, x: number, y: number, z: number): number { return this.wide[tank]?.get(idx(Math.floor(x), Math.floor(y), Math.floor(z))) ?? -1; }
  private free(tank: number, x: number, y: number, z: number): boolean { return this.wideAt(tank, x, y, z) >= 0; }
  /** すいそうの中の、かべから はなれた所 */
  private spot(tank: number, len: number): [number, number, number] {
    const t = this.tanks[tank];
    const half = len * 0.5;
    let best = t.cells[0];
    let most = -1;
    for (let k = 0; k < 18; k++) {
      const i = t.cells[Math.floor(Math.random() * t.cells.length)];
      const r = this.wide[tank].get(i)!;
      if (r > most) { most = r; best = i; }
      if (r >= half) break;
    }
    if (most < Math.min(half, this.most[tank])) for (const [i, r] of this.wide[tank]) if (r > most) { most = r; best = i; }
    const [x, y, z] = posOf(best);
    // マスの中での ずれは、かべまでの あまりの分だけ
    const slip = Math.max(0, Math.min(0.42, most - half));
    const top = this.wide[tank].has(idx(x, y + 1, z));
    return [x + 0.5 + (Math.random() - 0.5) * 2 * slip, y + 0.3 + Math.random() * (top ? 0.45 : 0.15), z + 0.5 + (Math.random() - 0.5) * 2 * slip];
  }
  /** そこまで まっすぐ泳いで、からだが 水から出ないか */
  private open(tank: number, a: readonly number[], b: readonly number[], len: number): boolean {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.06);
    const least = Math.min(len * 0.36, this.most[tank] * 0.7);
    for (let k = 1; k <= n; k++) { const t = k / n; if (this.wideAt(tank, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t) < least) return false; }
    return true;
  }
  /** 上が あいているか（はねても 天じょうに ぶつからない） */
  private sky(s: Swimmer): number {
    if (!this.w) return -1;
    const [x, z] = [Math.floor(s.x), Math.floor(s.z)];
    let y = Math.floor(s.y);
    while (this.free(s.tank, s.x, y + 1, s.z)) y++;
    for (let k = 1; k <= 3; k++) if (y + k < H && this.w[idx(x, y + k, z)] !== AIR) return -1;
    return y;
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
          if (t.open && s.len > 1 && t.cells.length > 60 && s.y > t.y1 - 0.8 && Math.random() < 0.5) {
            const top = this.sky(s);
            if (top >= 0) { s.hop = 1; s.rest = 0.5; if (Math.hypot(s.x - eye[0], s.z - eye[2]) < 40) fx.puff(s.x, top + 1, s.z, 31, 10, { spread: 1.4, up: 3, size: 0.1, life: 0.5, lit: 1 }); continue; }
          }
          for (let k = 0; k < 6; k++) { const p = this.spot(s.tank, s.len); if (this.open(s.tank, [s.x, s.y, s.z], p, s.len)) { [s.tx, s.ty, s.tz] = p; break; } }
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
        const p = [s.x + (d[0] / far) * step, s.y + (d[1] / far) * step, s.z + (d[2] / far) * step] as const;
        // 岩の かどを かすめそうなら、そこで 行き先を えらびなおす
        if (this.free(s.tank, ...p)) [s.x, s.y, s.z] = p; else [s.tx, s.ty, s.tz] = [s.x, s.y, s.z];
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
