// くにづくり: 島を歩く住人とねこ、海をまわる舟、旗とこいのぼり、こわしたときの粒。箱を組み合わせて毎コマ作り直す。
import { AIR, BLOCK_BY_ID, bid } from '../../../game/kuni/blocks';
import type { TileName } from '../../../game/kuni/blocks';
import { D, H, SEA, W, at, idx, posOf } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import type { LightMap } from '../../../game/kuni/light';
import { MAX_WALKERS } from '../../../game/kuni/nation';
import type { Census } from '../../../game/kuni/nation';
import { FACES } from './mesher';
import type { Mesh } from './mesher';
import { LAYER } from './textures';
import type { Firefly } from '../../../game/kuni/adventure';

type V3 = readonly [number, number, number];

/** 置く場所と向き（箱は、この中の座標で組む） */
export interface Pose { x: number; y: number; z: number; yaw: number; sky: number; lamp: number; size?: number }
/** 部品の回転（手足のふり）: rx は左右の軸のまわり、pivot はその中心の高さ */
export interface Bend { rx: number; py: number }

/** 色番号（textures.PAL）を、描画側で「ぼかさずに1点を読む」印付きの層へ */
const palUV = (c: number): readonly [number, number, number] => [((c % 16) + 0.5) / 16, ((c >> 4) + 0.5) / 16, -LAYER.pal - 1];

export function part(m: Mesh, p: Pose, lo: V3, hi: V3, color: number, bend?: Bend, front?: TileName): void {
  const s = Math.sin(p.yaw);
  const c = Math.cos(p.yaw);
  const bs = bend ? Math.sin(bend.rx) : 0;
  const bc = bend ? Math.cos(bend.rx) : 1;
  const [pu, pv, pl] = palUV(color);
  const k0 = p.size ?? 1;
  // 旗の絵は左上の 12x8 ドットだけを使う
  const [fu, fv] = front === 'flag' ? [0.75, 0.5] : [1, 1];
  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const pic = front !== undefined && f === 4;
    for (let k = 0; k < 4; k++) {
      const q = face.c[k];
      const lx = q[0] ? hi[0] : lo[0];
      let ly = q[1] ? hi[1] : lo[1];
      let lz = q[2] ? hi[2] : lo[2];
      if (bend) {
        const dy = ly - bend.py;
        const dz = lz;
        ly = bend.py + dy * bc - dz * bs;
        lz = dy * bs + dz * bc;
      }
      m.v(
        p.x + (lx * c + lz * s) * k0, p.y + ly * k0, p.z + (lz * c - lx * s) * k0,
        pic ? (q[0] ? fu : 0) : pu, pic ? (q[1] ? 0 : fv) : pv, pic ? LAYER[front] : pl,
        face.shade, p.sky, p.lamp,
      );
    }
  }
}

interface Walker {
  kind: 'person' | 'cat';
  k: number;
  home: [number, number, number];
  /** いまのマスと、次のマス */
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
  /** 0〜1 の進み。待っている間は wait を減らす */
  t: number;
  wait: number;
  yaw: number;
  /** 押されて話している間 */
  talk: number;
  surprise?: number;
}

const passable = (b: number): boolean => { const d = BLOCK_BY_ID[b]; return !d || d.solid <= 0.25; };
function standable(w: World, x: number, y: number, z: number): boolean {
  if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1 || y < SEA || y >= H - 1) return false;
  const under = BLOCK_BY_ID[at(w, x, y - 1, z)];
  return !!under && under.solid >= 0.5 && under.solid <= 1 && passable(at(w, x, y, z)) && passable(at(w, x, y + 1, z));
}
/** 足もとの高さ（半分のブロックやふとんの上） */
function footY(w: World, x: number, y: number, z: number): number {
  const under = BLOCK_BY_ID[at(w, x, y - 1, z)]?.solid ?? 1;
  return y - 1 + under + (BLOCK_BY_ID[at(w, x, y, z)]?.solid ?? 0);
}

/** 家から歩いて出られる、空の見える所（家の中にこもらないように、ここを出歩く中心にする）。出られなければ、ふとんの所 */
function outside(w: World, home: readonly [number, number, number], skip: number): [number, number, number] {
  const seen = new Set<number>([idx(...home)]);
  let ring: [number, number, number][] = [[...home]];
  let left = skip;
  let last: [number, number, number] | null = null;
  for (let step = 0; step < 26 && ring.length; step++) {
    const next: [number, number, number][] = [];
    for (const [x, y, z] of ring) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2]) {
      const [nx, ny, nz] = [x + dx, y + dy, z + dz];
      if (!standable(w, nx, ny, nz) || seen.has(idx(nx, ny, nz))) continue;
      if (dy > 0 && !passable(at(w, x, y + 2, z))) continue;
      seen.add(idx(nx, ny, nz));
      next.push([nx, ny, nz]);
      let open = true;
      for (let q = ny + 2; q < H && open; q++) if (at(w, nx, q, nz) !== AIR) open = false;
      if (open) { last = [nx, ny, nz]; if (left-- <= 0) return last; }
      break;
    }
    ring = next;
  }
  return last ?? [...home];
}

interface Bit { drag?: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; u: number; v: number; layer: number; size: number; sky: number; lamp: number }

const KOI = bid('koinobori');
const MIZU = bid('mizu');
const KIMONO = [3, 2, 4, 6, 5, 11, 14, 12];

/** 魚の色（せ・はら） */
const SCALES = [[23, 13], [11, 21], [26, 31], [4, 13], [12, 21], [16, 31], [6, 10], [22, 31]] as const;
/** ずかんの数から、泳ぐ魚の数（8しゅるいで1ぴき、16ぴきまで） */
export const shoalOf = (fish: number): number => Math.min(16, Math.ceil(fish / 8));
/** 岸の近くの、まわりが水だけの所（魚が輪をかいて泳ぐ中心）。島のまわりに ちらばるように選ぶ */
export function shallows(w: World): { x: number; z: number; r: number }[] {
  const wet = (x: number, z: number): boolean => x >= 1 && z >= 1 && x < W - 1 && z < D - 1 && at(w, x, SEA - 1, z) === MIZU && at(w, x, SEA, z) === AIR && at(w, x, SEA + 1, z) === AIR;
  const out: { x: number; z: number; r: number }[] = [];
  for (let k = 0; k < 16; k++) {
    // 広場から外へ進み、はじめて まわりが水だけになった所
    const a = k * 2.39996;
    for (let r = 12; r < 46; r++) {
      const [x, z] = [Math.round(W / 2 + Math.cos(a) * r), Math.round(D / 2 + Math.sin(a) * r)];
      let open = true;
      for (let dx = -3; dx <= 3 && open; dx++) for (let dz = -3; dz <= 3 && open; dz++) open = wet(x + dx, z + dz);
      if (open) { out.push({ x: x + 0.5, z: z + 0.5, r: 1.3 + (k % 3) * 0.45 }); break; }
    }
  }
  return out;
}

export class Actors {
  fireflies: Firefly[] = [];
  /** ホタルの羽・光るおしり・尾を引く光。島にブロックは置かない */
  drawFireflies(mesh: Mesh, time: number, eye: V3): void {
    for (const { at: [x, y, z] } of this.fireflies) {
      if (Math.hypot(x - eye[0], y - eye[1], z - eye[2]) > 40) continue;
      const t = time * 2 + x;
      const p: Pose = { x: x + 0.5 + Math.cos(t) * 0.3, y: y + 1.18 + Math.sin(t * 1.7) * 0.16, z: z + 0.5 + Math.sin(t) * 0.3, yaw: Math.atan2(eye[0] - x, eye[2] - z), sky: 0, lamp: 2 };
      part(mesh, p, [-0.14, -0.2, -0.14], [0.14, 0.03, 0.14], 16);
      part(mesh, p, [-0.1, -0.15, 0.14], [0.1, -0.04, 0.15], 13);
      part(mesh, { ...p, lamp: 1 }, [-0.15, 0.03, -0.15], [0.15, 0.21, 0.15], 29);
      for (const s of [-1, 1]) {
        part(mesh, p, [0.075 * s - 0.025, 0.1, 0.15], [0.075 * s + 0.025, 0.16, 0.16], 31);
        const a = Math.sin(t * 9) * 0.09;
        part(mesh, p, [0.27 * s - 0.14, a, -0.08], [0.27 * s + 0.14, a + 0.07, 0.08], 22);
        part(mesh, p, [0.44 * s - 0.045, a * 1.8, -0.05], [0.44 * s + 0.045, a * 1.8 + 0.07, 0.05], 31);
      }
      for (let i = 0; i < 9; i++) {
        const a = t + 2.4 * i;
        const v = Math.sin(a) * 0.7;
        const u = ((time * 0.55 + i / 9) % 1) * 1.4 - 0.7;
        const r = 0.027 + 0.013 * Math.cos(a * 3);
        part(mesh, p, [v - r, u - r, -r], [v + r, u + r, r], i % 2 ? 16 : 13);
      }
    }
  }
  walkers: Walker[] = [];
  private bits: Bit[] = [];
  private meat: { x: number; y: number; z: number; t: number }[] = [];
  private flags: [number, number, number][] = [];
  private towers: [number, number, number][] = [];
  private kois: [number, number, number][] = [];
  private boat = 0;
  private hasBoat = false;
  /** 島のまわりを泳ぐ魚（ずかんの しゅるいの数だけ、にぎやかになる） */
  private pond: { x: number; z: number; r: number }[] = [];
  private shoal = 0;
  /** よその国の人（どうぶつ）の、体の色と顔 */
  folk: { fur: number; face: TileName } | null = null;

  /** 島が変わったとき: 旗の場所を入れかえ、住人の数を合わせる */
  sync(w: World, c: Census, rank: number, fish = 0): void {
    this.flags = c.flagAt;
    this.towers = c.towerAt;
    this.kois = [];
    for (let i = 0; i < w.length; i++) if (w[i] === KOI) this.kois.push(posOf(i));
    const homes = c.homeAt;
    this.hasBoat = rank >= 2;
    this.shoal = fish;
    this.pond = fish > 0 ? shallows(w) : [];
    const want = Math.min(MAX_WALKERS, c.people);
    const cats = homes.length ? Math.min(4, Math.floor(want / 4)) : 0;
    this.fit(w, 'person', want, homes);
    this.fit(w, 'cat', cats, homes);
  }

  private fit(w: World, kind: Walker['kind'], n: number, homes: readonly [number, number, number][]): void {
    const same = this.walkers.filter(a => a.kind === kind);
    const rest = this.walkers.filter(a => a.kind !== kind);
    while (same.length > n) same.pop();
    for (let k = 0; k < n && homes.length; k++) {
      const home = outside(w, homes[(kind === 'cat' ? k * 3 : k) % homes.length], kind === 'cat' ? 12 : 5 + k);
      if (same[k]) { same[k].home = home; continue; }
      const [x, y, z] = home;
      same.push({ kind, k, home, x, y, z, tx: x, ty: y, tz: z, t: 1, wait: 0.5 + k * 0.4, yaw: 0, talk: 0 });
    }
    // うまってしまった人は家へ戻す
    for (const a of same) if (!standable(w, a.tx, a.ty, a.tz)) { [a.x, a.y, a.z] = a.home; [a.tx, a.ty, a.tz] = a.home; a.t = 1; a.wait = 1; }
    this.walkers = [...rest, ...same];
  }

  burst(w: World, x: number, y: number, z: number, id: number, light: LightMap, n = 10): void {
    const def = BLOCK_BY_ID[id];
    if (!def || this.bits.length > 260) return;
    const i = idx(x, y, z);
    for (let k = 0; k < n; k++) {
      this.bits.push({
        x: x + Math.random(), y: y + Math.random(), z: z + Math.random(),
        vx: (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 3,
        life: 0.5 + Math.random() * 0.35, u: Math.floor(Math.random() * 13) / 16, v: Math.floor(Math.random() * 13) / 16,
        layer: LAYER[def.side], size: 0.07 + Math.random() * 0.07, sky: Math.max(0.4, light.sky[i] / 15), lamp: w[i] === AIR ? light.lamp[i] / 15 : 0,
      });
    }
  }

  /** 色の粒（けむり・火花・はなび）。light が無ければ自分で光る。drag は、ふわふわ止まる粒 */
  puff(x: number, y: number, z: number, color: number, n: number, o: { spread?: number; up?: number; size?: number; life?: number; drag?: boolean; lit?: number } = {}): void {
    if (this.bits.length > 520) return;
    const [u, v, l] = palUV(color);
    const s = o.spread ?? 2;
    for (let k = 0; k < n; k++) {
      this.bits.push({
        x, y, z, vx: (Math.random() - 0.5) * s * 2, vy: (Math.random() - 0.5) * s + (o.up ?? 1.5), vz: (Math.random() - 0.5) * s * 2,
        life: (o.life ?? 0.7) * (0.6 + Math.random() * 0.6), u: u - 0.09, v: v - 0.09, layer: l, size: (o.size ?? 0.16) * (0.6 + Math.random() * 0.8), sky: 1, lamp: o.lit ?? 2, drag: o.drag,
      });
    }
  }

  /** 花火: まわりへ同じ速さで広がる粒 */
  ring(x: number, y: number, z: number, color: number, n: number, speed: number): void {
    const [u, v, l] = palUV(color);
    for (let k = 0; k < n && this.bits.length < 700; k++) {
      const b = 1 - (2 * (k + 0.5)) / n;
      const r = Math.sqrt(1 - b * b);
      const a = k * 2.39996;
      const q = speed * (0.92 + Math.random() * 0.16);
      this.bits.push({ x, y, z, vx: Math.cos(a) * r * q, vy: b * q + 1, vz: Math.sin(a) * r * q, life: 1.3 + Math.random() * 0.6, u: u - 0.09, v: v - 0.09, layer: l, size: 0.26, sky: 1, lamp: 2, drag: true });
    }
  }

  /** 粒を消す（島を移ったとき） */
  clear(): void { this.bits = []; this.meat = []; }

  dropMeat(x: number, y: number, z: number): void {
    this.meat.push({ x, y, z, t: 0 });
    this.puff(x, y + 0.4, z, 31, 22, { spread: 2, up: 1.6, lit: 1, size: 0.16 });
  }

  surprise(a: Walker, w: World): void {
    const [x, y, z] = this.placeOf(a, w);
    a.surprise = 0.8;
    a.talk = 1.2;
    this.puff(x, y + 1.6, z, 16, 7, { spread: 1.5, up: 2, lit: 1 });
  }

  update(dt: number, w: World, night: boolean, still: boolean): void {
    this.boat += dt * 0.012;
    for (const b of this.bits) {
      if (b.drag) { const q = Math.exp(-dt * 2.6); b.vx *= q; b.vy = b.vy * q - 0.5 * dt; b.vz *= q; } else b.vy -= 11 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.life -= dt;
    }
    this.bits = this.bits.filter(b => b.life > 0);
    for (const b of this.meat) b.t += dt;
    if (this.meat.length) this.meat = this.meat.filter(b => b.t < 1);
    for (const a of this.walkers) if (a.surprise) a.surprise = Math.max(0, a.surprise - dt);
    if (still) return;
    for (const a of this.walkers) {
      if (a.talk > 0) { a.talk -= dt; continue; }
      if (a.t < 1) {
        a.t = Math.min(1, a.t + dt * (a.kind === 'cat' ? 2 : 1.35));
        if (a.t >= 1) { a.x = a.tx; a.y = a.ty; a.z = a.tz; }
        continue;
      }
      a.wait -= dt;
      if (a.wait > 0) continue;
      // つぎのマスをえらぶ: まっすぐを好み、家から離れすぎない。夜は家の近くにいる
      const reach = night ? 2 : a.kind === 'cat' ? 12 : 9;
      const opts: [number, number, number, number][] = [];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2]) {
        const x = a.x + dx;
        const y = a.y + dy;
        const z = a.z + dz;
        if (!standable(w, x, y, z)) continue;
        if (dy > 0 && !passable(at(w, a.x, a.y + 2, a.z))) continue;
        if (dy < 0 && !passable(at(w, x, a.y + 1, z))) continue;
        const far = Math.hypot(x - a.home[0], z - a.home[2]);
        const straight = Math.abs(Math.atan2(dx, dz) - a.yaw) < 0.1 ? 3 : 1;
        opts.push([x, y, z, straight * (far > reach ? 0.05 : 1)]);
        break;
      }
      if (!opts.length) { a.wait = 1.5; continue; }
      let r = Math.random() * opts.reduce((s, o) => s + o[3], 0);
      const pick = opts.find(o => (r -= o[3]) <= 0) ?? opts[0];
      [a.tx, a.ty, a.tz] = pick;
      a.yaw = Math.atan2(a.tx - a.x, a.tz - a.z);
      a.t = 0;
      a.wait = Math.random() < (night ? 0.8 : 0.25) ? 1 + Math.random() * 4 : 0;
    }
  }

  /** いまの足もとの位置 */
  placeOf(a: Walker, w: World): V3 {
    const y0 = footY(w, a.x, a.y, a.z);
    if (a.t >= 1) return [a.x + 0.5, y0, a.z + 0.5];
    const y1 = footY(w, a.tx, a.ty, a.tz);
    const hop = y1 !== y0 ? Math.sin(a.t * Math.PI) * 0.35 : 0;
    return [a.x + 0.5 + (a.tx - a.x) * a.t, y0 + (y1 - y0) * a.t + hop, a.z + 0.5 + (a.tz - a.z) * a.t];
  }

  /** 視線にいちばん近い住人（押したとき） */
  pick(w: World, o: V3, d: V3, max: number): Walker | null {
    let best: Walker | null = null;
    let near = max;
    for (const a of this.walkers) {
      const [px, py, pz] = this.placeOf(a, w);
      const cy = py + (a.kind === 'cat' ? 0.3 : 0.85);
      const v: V3 = [px - o[0], cy - o[1], pz - o[2]];
      const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (t < 0 || t > near) continue;
      const off = Math.hypot(v[0] - d[0] * t, (v[1] - d[1] * t) * (a.kind === 'cat' ? 1 : 0.62), v[2] - d[2] * t);
      if (off < 0.55) { best = a; near = t; }
    }
    return best;
  }

  draw(m: Mesh, w: World, light: LightMap, time: number, eye: readonly number[] | null = null): void {
    for (const b of this.meat) {
      const p: Pose = { x: b.x, y: b.y + 0.35 + 4 * b.t * (1 - b.t), z: b.z, yaw: time * 5, lamp: 1.4, sky: 0, size: Math.min(1, (1 - b.t) * 5) };
      part(m, p, [-0.06, -0.34, -0.06], [0.06, 0, 0.06], 31);
      part(m, p, [-0.11, -0.4, -0.07], [0.11, -0.31, 0.07], 31);
      part(m, p, [-0.19, -0.16, -0.18], [0.19, 0.17, 0.18], 30);
      part(m, p, [-0.14, 0.17, -0.13], [0.14, 0.22, 0.13], 26);
      part(m, p, [-0.1, 0.07, 0.18], [0.04, 0.12, 0.19], 13);
    }
    for (const a of this.walkers) {
      const [x, y, z] = this.placeOf(a, w);
      // 目の前に立たれて、画面がふさがらないように
      if (eye && Math.hypot(x - eye[0], z - eye[2]) < 1.25 && Math.abs(y - eye[1]) < 2.4) continue;
      const i = idx(Math.floor(x), Math.max(0, Math.min(H - 1, Math.floor(y + 0.6))), Math.floor(z));
      const p: Pose = { x, y, z, yaw: a.yaw, sky: light.sky[i] / 15, lamp: light.lamp[i] / 15 };
      if (a.surprise) {
        p.y += Math.max(0, Math.sin((0.8 - a.surprise) * 7)) * 0.42;
        const mark = { ...p, lamp: 1.8 };
        part(m, mark, [-0.06, 1.95, -0.06], [0.06, 2.29, 0.06], 16);
        part(m, mark, [-0.06, 1.77, -0.06], [0.06, 1.89, 0.06], 16);
      }
      const swing = a.t < 1 ? Math.sin(a.t * Math.PI * 2) * 0.7 : 0;
      if (a.kind === 'cat') this.cat(m, p, swing, time + a.k);
      else drawPerson(m, p, a.k, swing, a.talk > 0 ? -2.6 + Math.sin(a.talk * 14) * 0.35 : null, this.folk);
    }
    for (const b of this.bits) {
      const s = b.size;
      for (const face of FACES) for (let k = 0; k < 4; k++) {
        const q = face.c[k];
        m.v(b.x + (q[0] - 0.5) * s, b.y + (q[1] - 0.5) * s, b.z + (q[2] - 0.5) * s, b.layer < 0 ? b.u + 0.09 : b.u + (k > 0 && k < 3 ? 0.18 : 0), b.layer < 0 ? b.v + 0.09 : b.v + (k > 1 ? 0.18 : 0), b.layer, face.shade, b.sky, b.lamp);
      }
    }
    for (const [x, y, z] of this.flags) {
      const i = idx(x, y, z);
      this.cloth(m, x + 0.56, y + 1.12, z + 0.5, 1.35, 0.85, time, light.sky[i] / 15, light.lamp[i] / 15);
    }
    for (const [x, y, z] of this.kois) {
      const i = idx(x, y, z);
      [12, 23, 24].forEach((c, k) => this.koi(m, x + 0.56, y + 2.5 - k * 0.72, z + 0.5, 1.7 - k * 0.35, c, time + k * 0.4, light.sky[i] / 15, light.lamp[i] / 15));
    }
    if (this.hasBoat) this.ship(m, time);
    for (let k = 0; k < Math.min(shoalOf(this.shoal), this.pond.length); k++) this.fish(m, this.pond[k], k, time);
  }

  /** 灯台のあかりの帯（夜だけ。ゆっくり回る） */
  beams(m: Mesh, time: number): void {
    const [u, v, l] = palUV(13);
    for (const [x, y, z] of this.towers) for (const turn of [0, Math.PI]) {
      const a = time * 0.45 + turn;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const far = 46;
      const quad = (sx: number, sy: number, sz: number) => {
        for (const [t, s] of [[0.6, -1], [far, -1], [far, 1], [0.6, 1]]) {
          const wide = 0.25 + t * 0.075;
          // 先へいくほど暗くして、消えていくように見せる（足し算で重ねるので、暗い = 見えない）
          m.v(x + 0.5 + dx * t + sx * s * wide, y + 0.2 - t * 0.09 + sy * s * wide, z + 0.5 + dz * t + sz * s * wide, u, v, l, t < 1 ? 1 : 0, 0, 1);
        }
      };
      quad(dz, 0, -dx);
      quad(0, 0.6, 0);
    }
  }

  private cat(m: Mesh, p: Pose, swing: number, time: number): void {
    for (const [x, z, s] of [[-0.09, 0.16, 1], [0.09, 0.16, -1], [-0.09, -0.16, -1], [0.09, -0.16, 1]]) {
      const q = { ...p, x: p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw), z: p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw) };
      part(m, q, [-0.04, 0, -0.04], [0.04, 0.16, 0.04], 7, { rx: swing * s, py: 0.16 });
    }
    part(m, p, [-0.13, 0.14, -0.24], [0.13, 0.36, 0.2], 7);
    part(m, p, [-0.131, 0.24, -0.2], [0.131, 0.365, -0.02], 9);
    part(m, p, [-0.15, 0.28, 0.14], [0.15, 0.54, 0.38], 7, undefined, 'face_cat');
    part(m, p, [-0.14, 0.52, 0.22], [-0.05, 0.62, 0.3], 9);
    part(m, p, [0.05, 0.52, 0.22], [0.14, 0.62, 0.3], 12);
    part(m, p, [-0.03, 0.3, -0.5], [0.03, 0.36, -0.22], 9, { rx: 0.6 + Math.sin(time * 2) * 0.25, py: 0.3 });
  }

  /** 風になびく布（旗と帆）。左上から 12x8 ドットの絵を使う */
  private cloth(m: Mesh, x: number, y: number, z: number, w: number, h: number, time: number, sky: number, lamp: number): void {
    const n = 8;
    const at = (k: number): V3 => {
      const t = k / n;
      return [x + t * w, Math.sin(time * 3.2 - t * 5) * 0.1 * t - 0.05 * t, z + Math.sin(time * 4.1 - t * 6.5) * 0.15 * t];
    };
    for (let k = 0; k < n; k++) {
      const [ax, ay, az] = at(k);
      const [bx, by, bz] = at(k + 1);
      const u0 = (k / n) * 0.75;
      const u1 = ((k + 1) / n) * 0.75;
      const sh = 0.92 + (bz - az) * 1.2;
      const quad = (rev: boolean) => {
        const pts: [number, number, number, number, number][] = [[ax, y + ay, az, u0, 0.5], [bx, y + by, bz, u1, 0.5], [bx, y + by + h, bz, u1, 0], [ax, y + ay + h, az, u0, 0]];
        for (const [px, py, pz, u, v] of rev ? [...pts].reverse() : pts) m.v(px, py, pz, u, v, LAYER.flag, sh, sky, lamp);
      };
      quad(false);
      quad(true);
    }
  }

  /** こいのぼり1ぴき（風にうねる筒） */
  private koi(m: Mesh, x: number, y: number, z: number, long: number, color: number, time: number, sky: number, lamp: number): void {
    const n = 6;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const p: Pose = { x: x + (t + 0.08) * long, y: y + Math.sin(time * 3.4 - t * 5) * 0.1 * t - t * 0.12, z: z + Math.sin(time * 4 - t * 6) * 0.14 * t, yaw: 0, sky, lamp };
      const r = k === n - 1 ? 0.26 : 0.2 - t * 0.07;
      part(m, p, [0, -r, -0.1], [long / n + 0.02, r, 0.1], k === 0 ? 31 : k % 2 ? color : 13);
      if (k === 0) for (const s of [-1, 1]) part(m, p, [0.05, -0.04, s * 0.1 - 0.02], [0.15, 0.06, s * 0.1 + 0.02], 1);
    }
  }

  /** 魚1ぴき: 輪をかいて泳ぎ、ときどき はねる。100しゅるいごとに、大きな ぬしが1ぴき まざる */
  private fish(m: Mesh, at0: { x: number; z: number; r: number }, k: number, time: number): void {
    const boss = k < Math.floor(this.shoal / 100);
    const size = boss ? 2.1 : 0.85 + (k % 4) * 0.14;
    const speed = (boss ? 0.45 : 0.8) + (k % 3) * 0.15;
    const a = time * speed * (k % 2 ? 1 : -1) + k * 2.4;
    const dir = k % 2 ? 1 : -1;
    // 7〜11びょうに1回、水の上へ
    const beat = ((time + k * 1.7) % (7 + (k % 5))) / 1.1;
    const up = beat < 1 ? Math.sin(beat * Math.PI) : 0;
    const p: Pose = { x: at0.x + Math.cos(a) * at0.r, y: SEA - 0.42 * size + up * (1.1 + size * 0.5), z: at0.z + Math.sin(a) * at0.r, yaw: Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), sky: 1, lamp: 0.2, size };
    const [body, belly] = SCALES[k % SCALES.length];
    const nod: Bend | undefined = beat < 1 ? { rx: Math.cos(beat * Math.PI) * -0.9, py: 0.2 } : undefined;
    const wag = Math.sin(time * 9 + k) * 0.07;
    part(m, p, [-0.13, 0.04, -0.34], [0.13, 0.4, 0.36], body, nod);
    part(m, p, [-0.135, 0.03, -0.3], [0.135, 0.15, 0.3], belly, nod);
    part(m, p, [-0.09, 0.1, 0.36], [0.09, 0.32, 0.48], body, nod);
    part(m, p, [-0.03, 0.4, -0.16], [0.03, 0.56, 0.14], body, nod);
    part(m, p, [-0.03 + wag, 0.02, -0.62], [0.03 + wag, 0.44, -0.34], body, nod);
    for (const s of [-1, 1]) part(m, p, [s * 0.13 - 0.015, 0.25, 0.22], [s * 0.13 + 0.015, 0.32, 0.29], 1, nod);
  }

  private ship(m: Mesh, time: number): void {
    const a = this.boat * Math.PI * 2;
    const x = W / 2 + Math.cos(a) * 56;
    const z = D / 2 + Math.sin(a) * 54;
    const p: Pose = { x, y: SEA - 0.4 + Math.sin(time * 1.4) * 0.06, z, yaw: Math.atan2(-Math.sin(a), Math.cos(a)), sky: 1, lamp: 0.35 };
    part(m, p, [-0.7, 0, -1.7], [0.7, 0.5, 1.7], 8);
    part(m, p, [-0.5, 0.15, 1.7], [0.5, 0.75, 2.2], 8);
    part(m, p, [-0.8, 0.5, -1.9], [0.8, 0.62, 1.9], 9);
    part(m, p, [-0.06, 0.6, -0.06], [0.06, 3, 0.06], 17);
    part(m, p, [-0.9, 1, 0.1], [0.9, 2.8, 0.18], 7, undefined, 'flag');
    part(m, p, [-0.4, 0.62, -1.5], [0.4, 1.2, -0.8], 2);
  }
}
export type { Walker };

/** 住人を1人。arm は右うでの角度（null なら歩くふりに合わせる） */
export function drawPerson(m: Mesh, p: Pose, k: number, swing: number, arm: number | null = null, folk: Actors['folk'] = null): void {
  const cloth = KIMONO[k % KIMONO.length];
  const face = (['face_a', 'face_b', 'face_c'] as const)[k % 3];
  if (folk) { drawFolk(m, p, k, swing, arm, folk.fur, folk.face); return; }
  const hair = k % 3 === 2 ? 15 : k % 3 === 1 ? 17 : 1;
  part(m, p, [-0.2, 0, -0.1], [-0.02, 0.5, 0.1], 12, { rx: swing, py: 0.5 });
  part(m, p, [0.02, 0, -0.1], [0.2, 0.5, 0.1], 12, { rx: -swing, py: 0.5 });
  part(m, p, [-0.24, 0.42, -0.14], [0.24, 1.05, 0.14], cloth);
  part(m, p, [-0.25, 0.62, -0.15], [0.25, 0.74, 0.15], 16);
  part(m, p, [-0.38, 0.5, -0.09], [-0.24, 1.04, 0.09], cloth, { rx: -swing, py: 1 });
  part(m, p, [0.24, 0.5, -0.09], [0.38, 1.04, 0.09], cloth, { rx: arm ?? swing, py: 1 });
  part(m, p, [-0.23, 1.06, -0.2], [0.23, 1.5, 0.22], hair, undefined, face);
  if (k % 3 === 1) part(m, p, [-0.1, 1.46, -0.24], [0.1, 1.64, -0.02], 17);
  // 笠をかぶる人
  if (k % 4 === 0) { part(m, p, [-0.36, 1.46, -0.36], [0.36, 1.54, 0.36], 5); part(m, p, [-0.2, 1.54, -0.2], [0.2, 1.64, 0.2], 9); }
}

/** 服をきた どうぶつの国の人。人より すこし小さく、頭が大きい */
function drawFolk(m: Mesh, p0: Pose, k: number, swing: number, arm: number | null, fur: number, face: TileName): void {
  const p = { ...p0, size: 0.86 };
  const cloth = KIMONO[(k * 3 + 1) % KIMONO.length];
  part(m, p, [-0.2, 0, -0.11], [-0.02, 0.36, 0.13], fur, { rx: swing, py: 0.36 });
  part(m, p, [0.02, 0, -0.11], [0.2, 0.36, 0.13], fur, { rx: -swing, py: 0.36 });
  part(m, p, [-0.26, 0.3, -0.17], [0.26, 0.92, 0.17], cloth);
  part(m, p, [-0.12, 0.34, 0.15], [0.12, 0.86, 0.19], 31);
  part(m, p, [-0.4, 0.42, -0.09], [-0.26, 0.9, 0.09], fur, { rx: -swing, py: 0.88 });
  part(m, p, [0.26, 0.42, -0.09], [0.4, 0.9, 0.09], fur, { rx: arm ?? swing, py: 0.88 });
  part(m, p, [-0.31, 0.9, -0.27], [0.31, 1.44, 0.29], fur, undefined, face);
  if (face === 'face_usagi') for (const x of [-0.13, 0.13]) part(m, p, [x - 0.06, 1.42, -0.06], [x + 0.06, 1.86, 0.03], fur, { rx: swing * 0.2, py: 1.42 });
  else if (face === 'face_pengin') { part(m, p, [-0.09, 1.08, 0.28], [0.09, 1.18, 0.44], 26); part(m, p, [-0.2, 0, 0.02], [0.2, 0.06, 0.26], 26); }
  else if (face === 'face_kani') for (const x of [-1, 1]) { part(m, p, [x * 0.46 - 0.14, 0.84, -0.12], [x * 0.46 + 0.14, 1.12, 0.14], fur, { rx: arm ?? swing * 0.4, py: 0.7 }); part(m, p, [x * 0.14 - 0.04, 1.42, 0], [x * 0.14 + 0.04, 1.62, 0.08], fur); }
  else if (face === 'face_kappa') { part(m, p, [-0.35, 1.4, -0.31], [0.35, 1.47, 0.33], 12); part(m, p, [-0.19, 1.47, -0.16], [0.19, 1.52, 0.18], 18); part(m, p, [-0.13, 1.02, 0.28], [0.13, 1.12, 0.4], 26); }
  else { for (const x of [-0.2, 0.2]) part(m, p, [x - 0.09, 1.42, -0.06], [x + 0.09, 1.6, 0.04], fur); part(m, p, [-0.05, 0.34, -0.5], [0.05, 0.46, -0.16], fur, { rx: 0.5 + swing * 0.3, py: 0.4 }); }
}
