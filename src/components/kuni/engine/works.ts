// くにづくり: 建てている途中の現場。だいくさんが足場を組んで、下から順に積んでいく。
// 島の中身（ストア）は押したときに決まっていて、ここは見た目が追いつくまでの間だけ。
import { AIR } from '../../../game/kuni/blocks';
import { BLOCK_BY_ID } from '../../../game/kuni/blocks';
import type { Change } from '../../../game/kuni/blueprints';
import type { LightMap } from '../../../game/kuni/light';
import { D, H, SEA, W, idx, posOf, topOf } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import { drawPerson } from './actors';
import type { Pose } from './actors';
import { heightAt, inWater } from './body';
import { boxFaces } from './mesher';
import type { Mesh } from './mesher';
import { LAYER } from './textures';

/** 足場の床と床の間 */
const FLOOR = 3;
const MAX_CREW = 8;

interface Worker { k: number; /** 足場のまわりのどこか（番号） */ u: number; to: number; work: number; stage: number }

export class Site {
  readonly box: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
  private list: Change[];
  private at = 0;
  private owe = 0;
  private rate: number;
  private rush = 0;
  private ring: [number, number][] = [];
  private foot: number[] = [];
  private base: number;
  private crew: Worker[] = [];
  /** 足場の段（変わったら作り直す） */
  stage = -1;
  fresh = true;
  /** いま積んでいるマス */
  now: [number, number, number];

  constructor(changes: readonly Change[], people: number, w: World) {
    const cells = changes.map(c => posOf(c.i));
    const solid = changes.map((c, k) => ({ c, p: cells[k] })).filter(v => v.c.to !== AIR);
    const of = solid.length ? solid.map(v => v.p) : cells;
    const lo = (k: number) => of.reduce((m, p) => Math.min(m, p[k]), 999);
    const hi = (k: number) => of.reduce((m, p) => Math.max(m, p[k]), -1);
    this.box = { x0: lo(0), x1: hi(0), y0: lo(1), y1: hi(1), z0: lo(2), z1: hi(2) };
    const cx = (this.box.x0 + this.box.x1) / 2;
    const cz = (this.box.z0 + this.box.z1) / 2;
    // かたづけ（草や土をどける）は先に上から、積むのは下から、同じ段は ぐるりと回りながら
    const key = (c: Change, p: [number, number, number]) => (c.to === AIR ? -1000 - p[1] : p[1] * 10 + (Math.atan2(p[2] - cz, p[0] - cx) + Math.PI));
    this.list = changes.map((c, k) => ({ c, s: key(c, cells[k]) })).sort((a, b) => a.s - b.s).map(v => v.c);
    this.now = cells[0];
    const n = Math.max(1, solid.length);
    this.rate = this.list.length / Math.max(3.5, Math.min(34, 3 + n / 42));

    const [x0, x1, z0, z1] = [this.box.x0 - 1, this.box.x1 + 1, this.box.z0 - 1, this.box.z1 + 1];
    for (let x = x0; x <= x1; x++) this.ring.push([x, z0]);
    for (let z = z0 + 1; z <= z1; z++) this.ring.push([x1, z]);
    for (let x = x1 - 1; x >= x0; x--) this.ring.push([x, z1]);
    for (let z = z1 - 1; z > z0; z--) this.ring.push([x0, z]);
    this.foot = this.ring.map(([x, z]) => (x < 0 || z < 0 || x >= W || z >= D ? SEA : Math.max(SEA, topOf(w, x, z) + 1)));
    const sorted = [...this.foot].sort((a, b) => a - b);
    this.base = sorted[sorted.length >> 1];
    const crew = Math.min(MAX_CREW, 2 + Math.floor(people / 3), Math.max(2, this.ring.length >> 2));
    for (let k = 0; k < crew; k++) { const u = Math.floor((k / crew) * this.ring.length); this.crew.push({ k: k * 5 + 2, u, to: u, work: Math.random(), stage: 0 }); }
  }

  get done(): boolean { return this.at >= this.list.length; }
  get progress(): number { return this.at / this.list.length; }
  /** 押すと、しばらく急ぐ */
  hurry(): void { this.rush = 2.2; }
  /** 残りをぜんぶ */
  rest(): Change[] { const out = this.list.slice(this.at); this.at = this.list.length; return out; }
  /** この中のマスか（足場もふくむ） */
  covers(x: number, y: number, z: number): boolean {
    const b = this.box;
    return x >= b.x0 - 1 && x <= b.x1 + 1 && z >= b.z0 - 1 && z <= b.z1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 2;
  }

  update(dt: number): Change[] {
    this.rush = Math.max(0, this.rush - dt);
    this.owe += dt * this.rate * (this.rush > 0 ? 6 : 1);
    const n = Math.min(this.list.length - this.at, Math.floor(this.owe));
    this.owe -= n;
    const out = this.list.slice(this.at, this.at + n);
    this.at += n;
    if (out.length) this.now = posOf(out[out.length - 1].i);
    const tall = this.box.y1 - this.base >= FLOOR;
    const stage = tall && out.length && out[out.length - 1].to !== AIR ? Math.max(this.stage, Math.floor((this.now[1] - this.base) / FLOOR)) : this.stage;
    if (stage !== this.stage) { this.stage = stage; this.fresh = true; }
    const P = this.ring.length;
    for (const a of this.crew) {
      a.stage = Math.max(0, this.stage - (a.k % 3 === 0 && this.stage > 0 ? 1 : 0));
      if (a.work > 0) { a.work -= dt; continue; }
      const gap = ((a.to - a.u + P * 1.5) % P) - P / 2;
      if (Math.abs(gap) < 0.15) {
        a.work = 0.8 + Math.random() * 1.6;
        // つぎは、いま積んでいる所の近くへ
        let near = 0;
        let best = Infinity;
        this.ring.forEach(([x, z], i) => { const d = Math.hypot(x - this.now[0], z - this.now[2]); if (d < best) { best = d; near = i; } });
        a.to = (near + Math.floor((Math.random() - 0.5) * P * 0.5) + P) % P;
      } else a.u = (a.u + Math.sign(gap) * Math.min(Math.abs(gap), dt * (this.rush > 0 ? 7 : 3)) + P) % P;
    }
    return out;
  }

  /** 竹の足場と板。段が上がるたびに作り直す */
  scaffold(m: Mesh, w: World, light: LightMap): void {
    m.reset();
    this.fresh = false;
    if (this.stage < 0) return;
    const top = this.base + (this.stage + 1) * FLOOR + 1;
    const [pole, plank] = [LAYER.take, LAYER.ita];
    this.ring.forEach(([x, z], i) => {
      if (x < 0 || z < 0 || x >= W || z >= D) return;
      const i0 = idx(x, Math.min(H - 1, this.base + this.stage * FLOOR + 1), z);
      const [sky, lamp] = [light.sky[i0] / 15, light.lamp[i0] / 15];
      if (i % 3 === 0) for (let y = this.foot[i]; y < Math.min(H, top); y++) if (heightAt(w, x, y, z) === 0) boxFaces(m, x, y, z, [7, 0, 7, 9, 16, 9], pole, pole, sky, lamp);
      for (let s = 0; s <= this.stage; s++) {
        const y = this.base + s * FLOOR;
        const sea = inWater(w, x, y - 1, z);
        if ((s === 0 && !sea) || y >= H || heightAt(w, x, y, z) > 0) continue;
        boxFaces(m, x, y, z, [0, -2, 0, 16, 0, 16], plank, plank, sky, lamp);
        // 手すり
        const flat = this.ring[(i + 1) % this.ring.length][1] === z;
        boxFaces(m, x, y, z, flat ? [0, 12, 7, 16, 13, 9] : [7, 12, 0, 9, 13, 16], pole, pole, sky, lamp);
      }
    });
  }

  draw(m: Mesh, light: LightMap, time: number): void {
    const P = this.ring.length;
    for (const a of this.crew) {
      const i = Math.floor(a.u) % P;
      const f = a.u - Math.floor(a.u);
      const [ax, az] = this.ring[i];
      const [bx, bz] = this.ring[(i + 1) % P];
      const x = ax + (bx - ax) * f + 0.5;
      const z = az + (bz - az) * f + 0.5;
      const y = a.stage > 0 ? this.base + a.stage * FLOOR : this.foot[i];
      const j = idx(Math.max(0, Math.min(W - 1, Math.floor(x))), Math.min(H - 1, y + 1), Math.max(0, Math.min(D - 1, Math.floor(z))));
      const busy = a.work > 0;
      const dir = ((a.to - a.u + P * 1.5) % P) - P / 2 >= 0 ? 1 : -1;
      const yaw = busy ? Math.atan2(this.now[0] + 0.5 - x, this.now[2] + 0.5 - z) : Math.atan2((bx - ax) * dir, (bz - az) * dir);
      const p: Pose = { x, y, z, yaw, sky: light.sky[j] / 15, lamp: light.lamp[j] / 15 };
      const fast = this.rush > 0 ? 2 : 1;
      drawPerson(m, p, a.k, busy ? 0 : Math.sin(time * 9 * fast + a.k) * 0.6, busy ? -1.5 + Math.sin(time * 13 * fast + a.k) * 0.9 : -2.9);
      // 運んでいるブロック（頭の上）
      const c = this.list[Math.min(this.list.length - 1, this.at + a.k)];
      const def = BLOCK_BY_ID[c.to];
      if (!busy && def && def.shape !== 'cross') boxFaces(m, x - 0.21, y + 1.68, z - 0.21, [0, 0, 0, 6.7, 6.7, 6.7], LAYER[def.top], LAYER[def.side], p.sky, p.lamp);
    }
  }
}
