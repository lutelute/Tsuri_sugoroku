// くにづくり: 釣りの魚を立体で描く。横から見たドット絵（fishArt）に厚みを付け、しっぽを波うたせる。
// 光る魚の まわりの光（後光・オーラ・にじの輪・星）は、足し算で重ねる束に別に描く。
import { ARTS, GLOWS, KIND_BY_ID, colorAt, hueAt, pixelColor } from '../../../game/kuni/fishArt';
import type { Art, ArtId } from '../../../game/kuni/fishArt';
import { FACES } from './mesher';
import type { Mesh } from './mesher';
import { FISH_PAL, LAYER } from './textures';

type V3 = readonly [number, number, number];

/** 横に並んだ同じ色のドットを1つの箱にした物（単位はドット。まんなかが 0） */
interface Run { ch: string; px: number; py: number; z0: number; z1: number; y0: number; y1: number; t: number; mask: number }

const shapes = new Map<ArtId, Run[]>();
const LONG = 3;

function shapeOf(id: ArtId): Run[] {
  const old = shapes.get(id);
  if (old) return old;
  const a: Art = ARTS[id];
  const at = (x: number, y: number) => a.rows[y]?.[x] ?? '.';
  const flesh = (ch: string) => ch !== '.' && ch !== 'f';
  // たての列ごとの体の太さから、まるみを付ける
  const thick = (x: number, y: number): number => {
    const ch = at(x, y);
    if (ch === '.') return 0;
    if (ch === 'f') return 0.35;
    if (ch === 'h') return 1;
    let [top, low] = [y, y];
    while (flesh(at(x, top - 1))) top--;
    while (flesh(at(x, low + 1))) low++;
    const half = (low - top + 1) / 2;
    const q = (y - (top + low) / 2) / half;
    const t = Math.max(0.45, half * 0.62 * a.fat * Math.sqrt(1 - q * q * 0.82));
    // 上から見た絵は、うすくて まんなかが もりあがる
    const flat = a.flat ? Math.min(1.5, t * 0.45) : t;
    return Math.round(flat * 2) / 2 + (ch === 'e' || ch === 'w' ? 0.18 : 0);
  };
  const runs: Run[] = [];
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w;) {
    const ch = at(x, y);
    if (ch === '.') { x++; continue; }
    const t = thick(x, y);
    let n = 1;
    while (n < LONG && at(x + n, y) === ch && thick(x + n, y) === t) n++;
    const covered = (dx: number, dy: number) => thick(x + dx, y + dy) >= t;
    let [up, down] = [false, false];
    for (let k = 0; k < n; k++) { up ||= !covered(k, -1); down ||= !covered(k, 1); }
    const mask = (up ? 1 : 0) | (down ? 2 : 0) | 12 | (covered(n, 0) ? 0 : 16) | (covered(-1, 0) ? 0 : 32);
    runs.push({ ch, px: x, py: y, z0: x - a.w / 2, z1: x + n - a.w / 2, y0: a.h / 2 - y - 1, y1: a.h / 2 - y, t, mask });
    x += n;
  }
  shapes.set(id, runs);
  return runs;
}

export interface FishPose {
  x: number; y: number; z: number;
  /** 進む向き・上向きの かたむき */
  yaw: number;
  pitch: number;
  /** 頭から しっぽまでの長さ（マス） */
  len: number;
  /** およぎの調子（しっぽの ふり） */
  beat: number;
  /** しっぽの ふりの強さ（1 がふつう） */
  wag?: number;
  sky: number;
  lamp: number;
}

/** 描く番号の色の、絵の中の位置 */
const LAY = -LAYER.pal - 1;
const uOf = (c: number) => (((c + FISH_PAL) % 16) + 0.5) / 16;
const vOf = (c: number) => (((c + FISH_PAL) >> 4) + 0.5) / 16;

/** 魚の体。far なら、横の面だけの かるい形 */
export function drawFish(m: Mesh, k: string, g: number, p: FishPose, time: number, far = false): void {
  const kind = KIND_BY_ID.get(k);
  if (!kind) return;
  const a: Art = ARTS[kind.art];
  const glow = GLOWS[g];
  const px = p.len / a.w;
  const [sy, cy, sp, cp] = [Math.sin(p.yaw), Math.cos(p.yaw), Math.sin(p.pitch), Math.cos(p.pitch)];
  const self = kind.lit || glow.level >= 2;
  const wag = a.wave * a.w * (p.wag ?? 1);
  const bend = (z: number): number => {
    const q = 0.5 - z / a.w;
    return Math.sin(p.beat - q * Math.PI * 2 * a.bends) * wag * (0.12 + q * q);
  };
  // くらげ・たこは、体が のびちぢみする
  const puff = a.wave === 0 || kind.art === 'tako' ? 1 + Math.sin(p.beat * 0.6) * 0.05 : 1;
  for (const r of shapeOf(kind.art)) {
    const c = pixelColor(kind, glow.id, r.ch, r.px, r.py, time);
    const [u, v] = [uOf(c), vOf(c)];
    const [b0, b1] = [bend(r.z0), bend(r.z1)];
    const orb = r.ch === 'h';
    for (let f = far ? 2 : 0; f < (far ? 4 : 6); f++) {
      if (!(r.mask & (1 << f))) continue;
      const face = FACES[f];
      const shade = self || orb ? 0.74 + face.shade * 0.36 : face.shade;
      for (let q = 0; q < 4; q++) {
        const corner = face.c[q];
        const lz = (corner[2] ? r.z1 : r.z0) * px * puff;
        const w = corner[2] ? b1 : b0;
        // ねかせた魚は、ドット絵の たてが よこはばになる
        const lx = a.flat ? (corner[0] ? r.y1 : r.y0) * px : ((corner[0] ? r.t : -r.t) + w) * px;
        const ly = a.flat ? ((corner[1] ? r.t : -r.t) + w * (0.4 + Math.abs(r.y0) / a.h)) * px : ((corner[1] ? r.y1 : r.y0) * px) / puff;
        const fz = lz * cp - ly * sp;
        m.v(p.x + lx * cy + fz * sy, p.y + lz * sp + ly * cp, p.z + fz * cy - lx * sy, u, v, LAY, shade, p.sky, self || orb ? 3 : p.lamp);
      }
    }
  }
}

// ===== まわりの光（足し算で重ねる。影も明るさも受けない） =====

/** 目から見た右と上（光はいつも こちらを向く） */
export interface Cam { r: V3; u: V3; f: V3 }

export class Glows {
  private m: Mesh;
  private c: Cam;
  constructor(m: Mesh, c: Cam) { this.m = m; this.c = c; }
  /** まんなか o から、画面の右へ a・上へ b の点。s は明るさ（0 で見えない） */
  private p(o: V3, a: number, b: number, color: number, s: number): void {
    const { r, u } = this.c;
    this.m.v(o[0] + r[0] * a + u[0] * b, o[1] + r[1] * a + u[1] * b, o[2] + r[2] * a + u[2] * b, uOf(color), vOf(color), LAY, s, 0, 3);
  }
  /** ふんわり光る円 */
  disc(o: V3, rx: number, ry: number, color: number, s: number): void {
    const n = 16;
    for (let k = 0; k < n; k += 2) {
      this.p(o, 0, 0, color, s);
      for (let q = 0; q < 3; q++) { const a = ((k + q) / n) * Math.PI * 2; this.p(o, Math.cos(a) * rx, Math.sin(a) * ry, color, 0); }
    }
  }
  /** 光の輪。まんなかの線がいちばん明るい */
  ring(o: V3, rx: number, ry: number, w: number, color: (t: number) => number, s: number, turn = 0): void {
    const n = 24;
    for (let k = 0; k < n; k++) {
      const [a, b] = [(k / n) * Math.PI * 2 + turn, ((k + 1) / n) * Math.PI * 2 + turn];
      const c = color(k / n);
      for (const [i, j, si, sj] of [[1 - w, 1, 0, s], [1, 1 + w, s, 0]] as const) {
        this.p(o, Math.cos(a) * rx * i, Math.sin(a) * ry * i, c, si);
        this.p(o, Math.cos(a) * rx * j, Math.sin(a) * ry * j, c, sj);
        this.p(o, Math.cos(b) * rx * j, Math.sin(b) * ry * j, c, sj);
        this.p(o, Math.cos(b) * rx * i, Math.sin(b) * ry * i, c, si);
      }
    }
  }
  /** ひろがる光のすじ */
  ray(o: V3, a: number, from: number, to: number, w: number, color: number, s: number): void {
    this.p(o, Math.cos(a) * from, Math.sin(a) * from, color, s);
    this.p(o, Math.cos(a - w) * to, Math.sin(a - w) * to, color, 0);
    this.p(o, Math.cos(a) * to * 1.06, Math.sin(a) * to * 1.06, color, 0);
    this.p(o, Math.cos(a + w) * to, Math.sin(a + w) * to, color, 0);
  }
  /** 十字の きらめき */
  star(o: V3, a: number, b: number, size: number, color: number, s: number): void {
    const t = size * 0.13;
    for (const [w, h] of [[size, t], [t, size]]) { this.p(o, a - w, b, color, 0.2 * s); this.p(o, a, b - h, color, s); this.p(o, a + w, b, color, 0.2 * s); this.p(o, a, b + h, color, s); }
    const d = size * 0.2;
    this.p(o, a - d, b - d, color, s); this.p(o, a + d, b - d, color, s); this.p(o, a + d, b + d, color, s); this.p(o, a - d, b + d, color, s);
  }
  /** 四角い粒 */
  dot(o: V3, a: number, b: number, size: number, color: number, s: number): void {
    this.p(o, a - size, b - size, color, s); this.p(o, a + size, b - size, color, s); this.p(o, a + size, b + size, color, s); this.p(o, a - size, b + size, color, s);
  }
  /** 体を つつむ ほのお。四角い粒を積んで、上ほど すけて赤くなる。n は よこの列の数 */
  fire(o: V3, rx: number, ry: number, tall: number, n: number, color: (t: number) => number, s: number, time: number): void {
    const cell = (rx * 2.5) / n;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 2;
      const round = Math.sqrt(Math.max(0, 1 - x * x));
      // 列ごとの高さ: ゆっくりした波と、速い ゆらぎ
      const lick = 0.5 + 0.28 * Math.sin(time * 3.1 + i * 1.7) + 0.22 * Math.sin(time * 9 + i * 4.3);
      const from = -ry * round * 0.95;
      const to = ry * round * 0.9 + tall * (0.35 + 0.65 * round) * lick;
      const rows = Math.max(1, Math.round((to - from) / cell));
      const step = Math.floor(time * 9);
      for (let k = 0; k < rows; k++) {
        const t = (k + 0.5) / rows;
        // 先のほうは、ところどころ ちぎれる
        if (t > 0.55 && rnd(i * 7.7 + k * 3.3 + step) < (t - 0.55) * 1.5) continue;
        this.dot(o, x * rx * 1.25, from + (k + 0.5) * cell, cell * 0.5, color(t), s * Math.min(1, 1.35 - t * 1.1) * (k === 0 ? 0.5 : 1));
      }
    }
  }
  /** いなずま（折れた線） */
  bolt(o: V3, a: number, b: number, dir: number, long: number, seed: number, color: number, s: number): void {
    let [x, y] = [a, b];
    for (let k = 0; k < 4; k++) {
      const q = dir + Math.sin(seed * 7.3 + k * 2.4) * 1.0;
      const [nx, ny] = [x + (Math.cos(q) * long) / 4, y + (Math.sin(q) * long) / 4];
      const w = long * 0.03 * (1 - k / 5);
      const [ox, oy] = [-Math.sin(q) * w, Math.cos(q) * w];
      this.p(o, x + ox, y + oy, color, s); this.p(o, x - ox, y - oy, color, s); this.p(o, nx - ox * 0.7, ny - oy * 0.7, color, s * 0.8); this.p(o, nx + ox * 0.7, ny + oy * 0.7, color, s * 0.8);
      [x, y] = [nx, ny];
    }
  }
  /** 空へ のびる光の柱 */
  pillar(o: V3, w: number, h: number, color: number, s: number): void {
    const { r } = this.c;
    const at = (a: number, y: number, q: number) => this.m.v(o[0] + r[0] * a, o[1] + y, o[2] + r[2] * a, uOf(color), vOf(color), LAY, q, 0, 3);
    for (const [x0, x1, a0, a1] of [[-w, 0, 0, s], [0, w, s, 0]] as const) { at(x0, 0, a0); at(x1, 0, a1); at(x1, h, a1 * 0.05); at(x0, h, a0 * 0.05); }
  }
}

const rnd = (n: number): number => { const q = Math.sin(n * 91.7) * 43758.5453; return q - Math.floor(q); };

/** 魚の まわりの光。size は魚の長さ、s は強さ（遠い・水の中では弱く） */
export function drawGlow(m: Mesh, cam: Cam, k: string, g: number, p: FishPose, time: number, s = 1, calm = false): void {
  const kind = KIND_BY_ID.get(k);
  const glow = GLOWS[g];
  if (!kind || (!glow.level && !kind.lit)) return;
  const q = new Glows(m, cam);
  // すいそうの中（calm）では、なんびきも重なって白く とばないように、広い光だけ弱くする
  const d = s * (calm ? 0.34 : 1);
  const a = ARTS[kind.art] as Art;
  const L = p.len;
  // 画面で見た はばと高さ（横を向いているほど長い）
  const side = Math.abs(Math.sin(p.yaw) * cam.r[0] + Math.cos(p.yaw) * cam.r[2]);
  const tall = a.flat ? 0.4 : a.h / a.w;
  const rx = L * (0.3 + 0.32 * side);
  const ry = L * Math.max(0.26, tall * 0.62);
  // 光は魚の すこし後ろに置く（体の前を白くしない）
  const o: V3 = [p.x + cam.f[0] * L * 0.16, p.y + cam.f[1] * L * 0.16, p.z + cam.f[2] * L * 0.16];
  const front: V3 = [p.x - cam.f[0] * L * 0.3, p.y - cam.f[1] * L * 0.3, p.z - cam.f[2] * L * 0.3];
  const beat = 0.86 + 0.14 * Math.sin(time * 3.1 + k.length);
  const sparks = (n: number, color: (i: number) => number, size: number) => {
    for (let i = 0; i < n; i++) {
      const life = (time * (0.5 + rnd(i) * 0.5) + rnd(i + 9)) % 1;
      const turn = Math.floor(time * (0.5 + rnd(i) * 0.5) + rnd(i + 9));
      const an = rnd(i * 3.1 + turn) * Math.PI * 2;
      const far = 0.55 + rnd(i * 5.7 + turn) * 0.6;
      q.star(front, Math.cos(an) * rx * far, Math.sin(an) * ry * far, L * size * Math.sin(life * Math.PI), color(i), s * 0.95);
    }
  };
  if (kind.lit && glow.level < 2) q.disc(o, rx * 1.25, ry * 1.35, pixelColor(kind, 'futsu', kind.pal.h && a.rows.some(r => r.includes('h')) ? 'h' : 'l', 0, 0, 0), 0.34 * d * beat);
  switch (glow.id) {
    case 'futsu': break;
    case 'kira': sparks(5, i => (i % 2 ? glow.a : glow.b), 0.15); break;
    case 'hika':
      q.disc(o, rx * 1.6, ry * 1.8, glow.a, 0.6 * d * beat);
      q.disc(o, rx * 1.05, ry * 1.2, glow.b, 0.45 * d);
      sparks(4, () => glow.b, 0.13);
      break;
    case 'hono': case 'nami': case 'mori': case 'kami': case 'haru': case 'yami': {
      q.disc(o, rx * 1.5, ry * 1.75, glow.a, (glow.id === 'yami' ? 0.75 : 0.5) * d * beat);
      if (glow.id === 'hono' || glow.id === 'yami') {
        const top = colorAt(glow.id === 'hono' ? 'aka' : 'ai');
        q.fire(o, rx, ry, L * 0.42, L > 1.3 ? 26 : 13, v => (v < 0.4 ? glow.b : v < 0.72 ? glow.a : top), 0.85 * (calm ? s * 0.6 : s), time);
      } else if (glow.id === 'nami') {
        for (let i = 0; i < 3; i++) { const t = (time * 0.55 + i / 3) % 1; q.ring(o, rx * (0.7 + t * 1.1), ry * (0.7 + t * 1.2), 0.16, v => (Math.sin(v * 40 + time * 5) > 0 ? glow.a : glow.b), 0.85 * d * (1 - t)); }
        for (let i = 0; i < 6; i++) { const t = (time * 0.5 + rnd(i)) % 1; q.dot(front, (rnd(i + 3) - 0.5) * rx * 2.2, (t * 2.2 - 0.9) * ry, L * 0.022, glow.b, 0.8 * s * (1 - t)); }
      } else if (glow.id === 'kami') {
        for (let i = 0; i < 6; i++) { const beatNo = Math.floor(time * 7 + i * 1.7); if (rnd(beatNo + i * 13) < 0.45) continue; const an = rnd(beatNo * 1.7 + i) * Math.PI * 2; q.bolt(front, Math.cos(an) * rx * 0.6, Math.sin(an) * ry * 0.6, an, L * 0.6, beatNo + i, i % 2 ? glow.a : glow.b, s); }
        q.ring(o, rx * 1.15, ry * 1.25, 0.1, () => glow.a, 0.4 * d * beat);
      } else {
        // 葉っぱ・花びらが まわる
        for (let i = 0; i < 12; i++) {
          const an = time * (0.7 + rnd(i) * 0.5) + i * 0.9;
          const far = 0.95 + rnd(i + 5) * 0.45;
          const near = Math.sin(an) > 0 ? front : o;
          q.dot(near, Math.cos(an) * rx * far * 1.1, (rnd(i + 2) - 0.5) * ry * 2.2 + Math.sin(an) * ry * 0.35, L * (0.022 + 0.018 * Math.abs(Math.sin(time * 3 + i))), i % 3 ? glow.a : glow.b, 0.9 * s);
        }
      }
      break;
    }
    case 'kin':
      q.disc(o, rx * 1.7, ry * 2, glow.a, 0.55 * d * beat);
      for (let i = 0; i < 12; i++) q.ray(o, (i / 12) * Math.PI * 2 + time * 0.25, L * 0.1, L * (i % 2 ? 0.95 : 0.7), 0.09, glow.b, 0.42 * d);
      sparks(6, i => (i % 2 ? glow.b : colorAt('shiro')), 0.17);
      break;
    case 'niji':
      for (let i = 0; i < 6; i++) q.ring(o, rx * (1.02 + i * 0.13), ry * (1.1 + i * 0.16), 0.075, () => hueAt(0.8 - i * 0.15), 0.6 * d * beat);
      for (let i = 0; i < 18; i++) q.ray(o, (i / 18) * Math.PI * 2 - time * 0.3, L * 0.15, L * 1.02, 0.07, hueAt(i / 18 + time * 0.1), 0.34 * d);
      sparks(6, i => hueAt(i / 6 + time * 0.2, true), 0.16);
      break;
    case 'gin':
      q.disc(o, rx * 1.9, ry * 2.2, glow.a, 0.62 * d * beat);
      for (let i = 0; i < 34; i++) {
        // うずをまく星
        const far = 0.35 + (i / 34) * 1.1;
        const an = far * 5.2 + (i % 2) * Math.PI + time * 0.5;
        const tw = 0.5 + 0.5 * Math.sin(time * 4 + i * 1.9);
        q.dot(Math.sin(an) > 0 ? o : front, Math.cos(an) * rx * far * 1.25, Math.sin(an) * ry * far * 1.1, L * (0.01 + 0.014 * rnd(i)), i % 4 ? glow.b : hueAt(rnd(i), true), s * (0.35 + 0.65 * tw));
      }
      sparks(5, () => colorAt('shiro'), 0.2);
      break;
    case 'ten':
      if (!calm) q.pillar([o[0], o[1] - ry, o[2]], L * 0.75, L * 3.4, glow.a, 0.5 * d * beat);
      q.disc(o, rx * 2, ry * 2.4, glow.a, 0.6 * d * beat);
      for (let i = 0; i < 16; i++) q.ray(o, (i / 16) * Math.PI * 2 + time * 0.2, L * 0.1, L * (i % 2 ? 1.25 : 0.85), 0.08, i % 2 ? glow.b : hueAt(i / 16, true), 0.4 * d);
      for (let i = 0; i < 3; i++) q.ring(o, rx * (1.15 + i * 0.12), ry * (1.25 + i * 0.14), 0.08, v => hueAt(v + time * 0.15 + i * 0.1, true), 0.5 * d, time * 0.3);
      sparks(9, i => (i % 3 ? glow.b : hueAt(i / 9, true)), 0.2);
      break;
  }
}

/** 見せる長さ（マス）。きょうかして大きくなった魚は、数字は どこまでも、見た目は ここで止める */
export const fishLen = (cm: number, max = 4): number => Math.min(max, Math.max(0.3, 0.27 * (cm / 10) ** 0.47));
