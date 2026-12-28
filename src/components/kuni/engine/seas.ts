// くにづくり: 海の むこうの島の描き方。遠くの島は かるい形（far.ts）、すぐ となりの島は 本物の形（near）で持つ。
// しんかんせんも、2つの島に またがって走るので、ここで動かす。
import { computeLight } from '../../../game/kuni/light';
import type { LightMap } from '../../../game/kuni/light';
import { D, SEA, W } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import { DECK, LINE, SIDES, back, linkKey, onLine, stationOf } from '../../../game/kuni/sea';
import type { Links, Side } from '../../../game/kuni/sea';
import { part } from './actors';
import type { Pose } from './actors';
import { boxSeen } from './gl';
import type { Buffer, Kit } from './gl';
import { floorOf, meshFar } from './far';
import type { Mesh } from './mesher';

export interface SeaLand { id: string; gx: number; gz: number }
export interface Chunk { solid: Buffer; water: Buffer; sunny: boolean }
/** 本物の形で持っている、となりの島 */
export interface Near { id: string; world: World; light: LightMap; chunks: Chunk[]; dirty: Set<number>; ready: boolean; /** 中身が変わったので、作りなおす */ old?: boolean }
interface Far { buf: Buffer | null; floor: Uint8Array | null; stale: boolean; rise: number }
/** しんかんせん: t は 駅から駅までの 0〜1、dir は進む向き */
interface Train { key: string; side: Side; other: string; t: number; dir: 1 | -1; wait: number; a: number; b: number }

const RIDE_S = 7.5;
const STOP_S = 5;
const smooth = (t: number) => t * t * (3 - 2 * t);

export class Seas {
  lands: SeaLand[] = [];
  /** まだ見つけていない、となりのマス（雲で かくれている） */
  clouds: [number, number][] = [];
  at = 'home';
  near: Near | null = null;
  trains: Train[] = [];
  private far = new Map<string, Far>();
  private get: (id: string) => World | null = () => null;
  private rest = 0;
  private skip = new Set<string>();

  set(lands: readonly SeaLand[], clouds: readonly [number, number][], links: Links, at: string, get: (id: string) => World | null): void {
    for (const l of lands) if (!this.far.has(l.id)) this.far.set(l.id, { buf: null, floor: null, stale: true, rise: 0 });
    this.lands = lands.map(l => ({ id: l.id, gx: l.gx, gz: l.gz }));
    this.clouds = [...clouds];
    this.at = at;
    this.get = get;
    this.skip.clear();
    this.setTrains(links);
  }
  land(id = this.at): SeaLand | undefined { return this.lands.find(l => l.id === id); }
  here(): SeaLand { return this.land() ?? { id: this.at, gx: 0, gz: 0 }; }
  /** いまいる島の となり（side の向き） */
  beside(side: number): SeaLand | undefined { const h = this.here(); return this.lands.find(l => l.gx === h.gx + SIDES[side][0] && l.gz === h.gz + SIDES[side][1]); }
  /** 島の中の場所 (x, z) が入っている島 */
  over(x: number, z: number): SeaLand | undefined { const h = this.here(); return this.lands.find(l => l.gx === h.gx + Math.floor(x / W) && l.gz === h.gz + Math.floor(z / D)); }
  /** その島の、いまいる島からの ずれ（マス） */
  offset(l: SeaLand): [number, number] { const h = this.here(); return [(l.gx - h.gx) * W, (l.gz - h.gz) * D]; }
  /** すがたが変わったので、つぎに作り直す */
  stale(id: string): void { const f = this.far.get(id); if (f) f.stale = true; if (this.near?.id === id) this.near.old = true; }
  /** 海の下から せり上がって あらわれる */
  rise(id: string): void { const f = this.far.get(id); if (f) f.rise = 1; }
  /** 描画の部品が作り直されたとき */
  forget(): void { this.near = null; for (const f of this.far.values()) { f.buf = null; f.stale = true; } }
  hasFar(id: string): boolean { return !!this.far.get(id)?.buf?.quads; }

  /** その島の かるい形を作る（world が無ければ取りに行く） */
  build(kit: Kit, scratch: Mesh, id: string, world: World | null = this.get(id)): boolean {
    const f = this.far.get(id);
    if (!f) return false;
    if (!world) { this.skip.add(id); return false; }
    meshFar(scratch, world);
    f.buf ??= kit.buffer();
    kit.upload(f.buf, scratch);
    f.floor = floorOf(world, null);
    f.stale = false;
    this.sendFloor(kit, id);
    return true;
  }
  /** 近い順に、1つずつ作る（引っかからないように、間をあける） */
  work(kit: Kit, scratch: Mesh, dt: number, eye: readonly number[]): void {
    for (const f of this.far.values()) if (f.rise > 0) f.rise = Math.max(0, f.rise - dt / 2.6);
    if ((this.rest -= dt) > 0) return;
    this.rest = 0.12;
    let best: SeaLand | null = null;
    let close = Infinity;
    for (const l of this.lands) {
      if (l.id === this.at || !this.far.get(l.id)?.stale || this.skip.has(l.id)) continue;
      const [ox, oz] = this.offset(l);
      const d = Math.hypot(ox + W / 2 - eye[0], oz + D / 2 - eye[2]);
      if (d < close) { close = d; best = l; }
    }
    if (best && close < 900) this.build(kit, scratch, best.id);
  }
  /** となりの島の海の底を、まわり 3×3 の表へ */
  private sendFloor(kit: Kit, id: string): void {
    const l = this.land(id);
    const h = this.here();
    const f = this.far.get(id)?.floor;
    if (!l || id === this.at || !f) return;
    const [dx, dz] = [l.gx - h.gx, l.gz - h.gz];
    if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) kit.setFloor(f, W, D, dx, dz);
  }
  floors(kit: Kit): void { kit.clearFloor(W, D); for (const l of this.lands) this.sendFloor(kit, l.id); }

  /** 本物の形で持っておく島を決める。変わったら、前の描画の部品を使い回す */
  want(id: string | null, kit: Kit, count: number): void {
    if (!id || (this.near?.id === id && !this.near.old)) return;
    const world = this.get(id);
    if (!world) return;
    const chunks = this.near?.chunks ?? Array.from({ length: count }, () => ({ solid: kit.buffer(), water: kit.buffer(), sunny: true }));
    for (const c of chunks) { c.solid.quads = 0; c.water.quads = 0; }
    this.near = { id, world: world.slice(), light: computeLight(world), chunks, dirty: new Set(Array.from({ length: count }, (_, k) => k)), ready: false };
  }

  /** 遠くの島を描く。each は、となりの本物の形を描くとき（ずれを渡す）。shift は、いま描く物のずれを決める */
  draw(kit: Kit, planes: Float32Array, veil: boolean, shift: (x: number, y: number, z: number) => void, near: (n: Near, ox: number, oz: number) => void): void {
    for (const l of this.lands) {
      if (l.id === this.at && !veil) continue;
      const [ox, oz] = this.offset(l);
      if (!boxSeen(planes, ox, 0, oz, W)) continue;
      if (this.near?.ready && !this.near.old && this.near.id === l.id) { shift(ox, 0, oz); near(this.near, ox, oz); continue; }
      const f = this.far.get(l.id);
      if (!f?.buf?.quads) continue;
      shift(ox, -30 * f.rise * f.rise * f.rise, oz);
      kit.draw(f.buf);
    }
    shift(0, 0, 0);
  }

  // ===== しんかんせん =====

  private setTrains(links: Links): void {
    const h = this.here();
    const was = new Map(this.trains.map(t => [t.key, t]));
    this.trains = [];
    for (const side of [0, 1, 2, 3] as Side[]) {
      const key = linkKey(h.gx, h.gz, side);
      const to = this.beside(side);
      if (!to || (links[key] ?? 0) < 2) continue;
      const old = was.get(key);
      const [mine, theirs] = [this.get(this.at), this.get(to.id)];
      if (!mine || !theirs) continue;
      const [near, far] = [stationOf(mine, side), stationOf(theirs, back(side))];
      const first = side < 2;
      this.trains.push({ key, t: 0, dir: 1, wait: STOP_S, ...old, side, other: to.id, a: first ? near : far, b: first ? far : near });
    }
  }
  /** 先頭車両の、島の端からの長さ（正なら島の中）と 横への向き */
  private along(t: Train): number { const p = -t.a + (t.a + t.b) * smooth(t.t); return t.side < 2 ? -p : p; }
  /** 列車の まんなかの場所（島の中の座標） */
  place(t: Train): [number, number, number] {
    const u = this.along(t);
    const [x, z] = onLine(t.side, 0, 0);
    const [dx, dz] = SIDES[t.side];
    // 端のマスから、外へ -u
    return [dx ? (dx > 0 ? W - u : u) : x + 0.5, DECK + 1, dz ? (dz > 0 ? D - u : u) : z + 0.5];
  }
  /** 動かす。rider は乗っている列車。着いたら true */
  run(dt: number, rider: string | null): boolean {
    let arrived = false;
    for (const t of this.trains) {
      if (t.wait > 0) { t.wait -= dt; if (rider === t.key) t.wait = Math.min(t.wait, 0.6); continue; }
      t.t += (dt / RIDE_S) * t.dir;
      if (t.t <= 0 || t.t >= 1) { t.t = t.t <= 0 ? 0 : 1; t.dir = t.t ? -1 : 1; t.wait = STOP_S; if (rider === t.key) arrived = true; }
    }
    return arrived;
  }
  /** 視線に当たる列車 */
  /** 乗る。こちら側にいる列車は、かならず となりへ向かう。線路を押して よんだときは、こちらの駅から出る */
  board(t: Train, called: boolean): void {
    const near = t.side < 2 ? 0 : 1;
    if (called) { t.t = near; t.wait = 0.6; }
    const here = called || this.along(t) > 0;
    t.dir = (near === 0) === here ? 1 : -1;
  }
  /** その線路を走る列車（線路を押しても乗れるように） */
  onRail(x: number, z: number): Train | null {
    return this.trains.find(t => {
      const [dx, dz] = SIDES[t.side];
      const u = dx ? (dx > 0 ? W - 1 - x : x) : dz > 0 ? D - 1 - z : z;
      return Math.abs((dx ? z : x) - LINE) < 2 && u <= Math.max(t.a, t.b) + 2;
    }) ?? null;
  }
  pick(o: readonly number[], d: readonly number[], max: number): Train | null {
    for (const t of this.trains) {
      const p = this.place(t);
      const long = SIDES[t.side][0] !== 0;
      const lo = [p[0] - (long ? 7.5 : 1.2), p[1], p[2] - (long ? 1.2 : 7.5)];
      const hi = [p[0] + (long ? 7.5 : 1.2), p[1] + 2.6, p[2] + (long ? 1.2 : 7.5)];
      let [t0, t1] = [0, max];
      for (let k = 0; k < 3; k++) {
        const q = Math.abs(d[k]) < 1e-6 ? 1e-6 : d[k];
        const [a, b] = [(lo[k] - o[k]) / q, (hi[k] - o[k]) / q];
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1) return t;
    }
    return null;
  }
  drawTrains(m: Mesh): void {
    for (const t of this.trains) {
      const c = this.place(t);
      const [dx, dz] = SIDES[t.side];
      for (let k = -1; k <= 1; k++) {
        const p: Pose = { x: c[0] + Math.abs(dx) * k * 5, y: c[1], z: c[2] + Math.abs(dz) * k * 5, yaw: Math.atan2(Math.abs(dx), Math.abs(dz)), sky: 1, lamp: 0.5 };
        part(m, p, [-0.85, 0.2, -2.35], [0.85, 0.45, 2.35], 24);
        part(m, p, [-0.95, 0.45, -2.42], [0.95, 1.3, 2.42], 31);
        part(m, p, [-0.96, 0.62, -2.42], [0.96, 0.82, 2.42], 24);
        part(m, { ...p, lamp: 1.7 }, [-0.97, 1.3, -2.1], [0.97, 1.75, 2.1], 13);
        part(m, p, [-0.98, 1.28, -0.12], [0.98, 1.8, 0.12], 31);
        for (const z of [-1.3, 1.3]) part(m, p, [-0.98, 1.28, z - 0.12], [0.98, 1.8, z + 0.12], 31);
        part(m, p, [-0.9, 1.75, -2.35], [0.9, 2.2, 2.35], 31);
        if (k) part(m, p, [-0.7, 1.45, k > 0 ? 2.3 : -2.42], [0.7, 2.02, k > 0 ? 2.42 : -2.3], 24);
        // 前と後ろは、とがった鼻
        if (k) for (const [q, y, w2] of [[0, 1.6, 0.8], [0.45, 1.25, 0.7], [0.9, 0.9, 0.55]] as const) part(m, p, [-w2, 0.3, k > 0 ? 2.35 + q : -2.85 - q], [w2, y, k > 0 ? 2.85 + q : -2.35 - q], q > 0.5 ? 24 : 31);
        if (k) part(m, { ...p, lamp: 2 }, [-0.4, 0.55, k > 0 ? 3.7 : -3.78], [0.4, 0.7, k > 0 ? 3.78 : -3.7], 13);
      }
    }
  }

  /** まだ見つけていない所を かくす雲 */
  drawClouds(m: Mesh, time: number): void {
    const h = this.here();
    for (const [gx, gz] of this.clouds) {
      const [cx, cz] = [(gx - h.gx) * W + W / 2, (gz - h.gz) * D + D / 2];
      if (Math.hypot(cx - W / 2, cz - D / 2) > 420) continue;
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9 + gx * 1.7 + gz * 2.3;
        const r = k ? 12 + (k % 3) * 3 : 0;
        const s = k ? 6 + ((k * 5 + gx + gz * 3) & 3) * 1.3 : 10;
        const y = SEA + 7 + (k % 2) * 3 + Math.sin(time * 0.5 + k + gx) * 0.8;
        part(m, { x: cx + Math.cos(a) * r, y, z: cz + Math.sin(a) * r, yaw: 0, sky: 1, lamp: 0.1 }, [-s, 0, -s * 0.8], [s, 6 + (k % 3) * 2, s * 0.8], 31);
      }
    }
  }
}
export { LINE };
export type { Train };
