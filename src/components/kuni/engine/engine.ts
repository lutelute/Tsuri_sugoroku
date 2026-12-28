// くにづくり: 島を描いて動かす本体。視点（歩く／空から）、指とマウスの操作、ほる・おく・たたく、昼と夜、げんき。
// React からは load / apply / setGhost / setMode などを呼ぶだけ。毎コマの状態は React に戻さない。
import { AIR, BLOCK_BY_ID, bid } from '../../../game/kuni/blocks';
import { CHUNK, CX, CY, CZ, chunkOf, touchChunks } from '../../../game/kuni/light';
import type { LightMap } from '../../../game/kuni/light';
import { D, H, PLAZA, SEA, W, at, idx, posOf, raycast, topOf, wayTo, zoneAt } from '../../../game/kuni/world';
import type { Hit, World, ZoneId } from '../../../game/kuni/world';
import type { Cell, Change } from '../../../game/kuni/blueprints';
import type { Census } from '../../../game/kuni/nation';
import { DAMAGE, HP_MAX, isYokai } from '../../../game/kuni/creatures';
import type { AnimalKind, YokaiKind } from '../../../game/kuni/creatures';
import { Actors } from './actors';
import { bumps, heightAt, inLava, inWater, moveBody, newBody } from './body';
import { Kit, boxSeen, frustum, mul, perspective, view } from './gl';
import type { Buffer, Mat } from './gl';
import { Mesh, boxFaces, meshChunk, meshGhost } from './mesher';
import { Mobs } from './mobs';
import type { MobCtx } from './mobs';
import { CRACKS, LAYER } from './textures';
import { Site } from './works';

export type ViewMode = 'orbit' | 'walk';
export type Tool = 'place' | 'dig';
type V3 = [number, number, number];

export interface EngineEvents {
  /** こわすのにかかる秒数（こわせなければ null） */
  dig: (h: Hit) => number | null;
  /** ほりおわった */
  onBreak: (h: Hit) => void;
  /** かたくて ほれない */
  onHard: (h: Hit) => void;
  /** ほっている最中の音 */
  onDigTick: (h: Hit) => void;
  /** 「おく」道具で島を押した（見本を出しているときも） */
  onPlace: (h: Hit) => void;
  /** 押すと動く物（とびら・ふとん…）。使ったら true */
  onUse: (h: Hit) => boolean;
  /** 空をきった・ようかいをたたいた（手をふる） */
  onSwing: () => void;
  /** 住人（ねこ）を押した。画面のどこかは walkerHead で追える */
  onWalker: (k: number, kind: 'person' | 'cat') => void;
  onPet: (kind: AnimalKind, gives: boolean) => void;
  onStrike: (kind: YokaiKind, won: boolean) => void;
  onHp: (hp: number, hurt: boolean) => void;
  onFaint: () => void;
  onZone: (zone: ZoneId | null) => void;
  onMorning: () => void;
  onNight: (night: boolean) => void;
  /** 建てている現場の数が変わった */
  onWorks: (n: number) => void;
  /** 毎コマの終わり（画面の札の位置合わせ用） */
  onFrame: () => void;
}

const EYE = 1.55;
/** 歩いているときに手が届く長さ・ようかいに届く長さ */
const REACH = 6;
const ARM = 3.7;
const TAP_PX = 10;
const TAP_MS = 260;
/** 1回軽く押したときに ほれる分（秒） */
const TAP_DIG = 0.4;
/** 昼と夜の長さ（秒）・空の色が変わる長さ */
const DAY = 480;
const NIGHT = 240;
const DUSK = 26;
/** 「よる」「ひる」を押したときの早送り（約2秒で空が変わる） */
const RUSH = 260;
const MAX_SITES = 3;
/** げんきの回復 */
const REST = 5;
const HOME_VIEW: V3 = [PLAZA[0] + 0.5, SEA + 3, PLAZA[1] - 3];
const FAR_VIEW = 74;
/** あかりの色。地下は場所ごとに、光る物の色へ寄せる */
const WARM: V3 = [1.16, 0.82, 0.48];
const GLOWS: Record<ZoneId, V3> = { doukutsu: WARM, mizuumi: [0.72, 0.98, 1.06], kinoko: [0.52, 1.08, 1.0], suishou: [1.02, 0.72, 1.32], oni: [1.32, 0.58, 0.3] };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface Chunk { solid: Buffer; water: Buffer; sunny: boolean }
interface Press { x: number; y: number; x0: number; y0: number; t: number; moved: boolean; digging: boolean; mouse: boolean; button: number; hard: boolean }

export class KuniEngine {
  private kit: Kit | null = null;
  private world: World = new Uint8Array(W * D * H);
  private light: LightMap = { sky: new Uint8Array(W * D * H).fill(15), lamp: new Uint8Array(W * D * H) };
  /** 描くのに使う明るさ。建てている間は、まだ屋根のない中を明るくしておく */
  private shown: LightMap = this.light;
  private flag = '';
  private chunks: Chunk[] = [];
  private dirty = new Set<number>();
  private moving: Buffer | null = null;
  private ghost: Buffer | null = null;
  private beam: Buffer | null = null;
  private crackBuf: Buffer | null = null;
  private poles: Buffer | null = null;
  private ghostCells: Cell[] | null = null;
  private ghostOk = true;
  private scratch = new Mesh();
  private scratchW = new Mesh();
  private crew = new Mesh();
  private sites: Site[] = [];
  private shells: { x: number; y: number; z: number; t: number; tall: number; color: number }[] = [];
  private polesFresh = false;
  readonly actors = new Actors();
  readonly mobs = new Mobs();
  private people = 0;

  private mode: ViewMode = 'orbit';
  // 空から見る視点
  private target: V3 = [...HOME_VIEW];
  private yaw = 0.5;
  private pitch = 0.62;
  private dist = 60;
  private goalTarget: V3 | null = null;
  private goalDist = 0;
  private panned = false;
  // 歩く視点
  private me = newBody(PLAZA[0] + 0.5, SEA + 4, PLAZA[1] + 0.5, 0.28, 1.7);
  private look = { yaw: Math.PI, pitch: -0.15 };
  private kick = { x: 0, z: 0 };
  private bob = 0;
  /** 視点を切りかえたときに、前の所から飛んでいく */
  private fly = { t: 1, eye: [0, 0, 0] as V3, f: [0, 0, -1] as V3 };
  /** 歩く向き（画面の左の輪とキー）。x 右 / y 前 */
  private stick = { x: 0, y: 0 };
  private keys = new Set<string>();
  private jump = false;
  private jumpHeld = false;

  // 道具と げんき
  private tool: Tool = 'dig';
  private target3: { h: Hit; key: number; need: number; got: number; idle: number } | null = null;
  private crackStep = -1;
  private tick = 0;
  private rest = 0;
  private repeat = 0;
  private damage = 1;
  private torch = 0;
  private hp = HP_MAX;
  private heal = 0;
  private safe = 0;
  private bed: V3 | null = null;
  private zone: ZoneId | null = null;
  private zoneIn = 0;
  private glow: V3 = [...WARM];
  private rule = { yokai: true, chapter: 0, boss: true };
  /** 画面（つくる など）を開いている間は、げんきも ようかいも止める */
  private paused = false;

  private clock = 30;
  private rushTo: 'day' | 'night' | null = null;
  private day = 1;
  private time = 0;
  private last = 0;
  private raf = 0;
  private vp: Mat = new Float32Array(16);
  private planes = new Float32Array(24);
  private eye: V3 = [0, 0, 0];
  private f: V3 = [0, 0, -1];
  private r: V3 = [1, 0, 0];
  private u: V3 = [0, 1, 0];
  private tanY = 0.5;
  private aspect = 1;
  private pointers = new Map<number, Press>();
  private pinch = 0;
  private mark: { x: number; y: number; z: number; t: number } | null = null;
  private slow = 0;
  private maxDpr = 2;
  private offs: (() => void)[] = [];

  private canvas: HTMLCanvasElement;
  private ev: EngineEvents;
  /** 動きを減らす設定 */
  private still: boolean;

  constructor(canvas: HTMLCanvasElement, ev: EngineEvents, still: boolean) {
    this.canvas = canvas;
    this.ev = ev;
    this.still = still;
    this.boot();
    this.listen();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** WebGL2 が使えない端末では null のまま（画面に知らせる） */
  static supported(): boolean {
    try {
      return !!document.createElement('canvas').getContext('webgl2');
    } catch {
      return false;
    }
  }

  private boot(): void {
    const gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'default' });
    if (!gl || gl.isContextLost()) { this.kit = null; return; }
    const kit = new Kit(gl);
    this.kit = kit;
    this.chunks = Array.from({ length: CX * CY * CZ }, () => ({ solid: kit.buffer(), water: kit.buffer(), sunny: true }));
    this.moving = kit.buffer();
    this.ghost = kit.buffer();
    this.beam = kit.buffer();
    this.crackBuf = kit.buffer();
    this.poles = kit.buffer();
    this.polesFresh = true;
    this.crackStep = -1;
    if (this.flag) kit.setFlag(this.flag);
    this.sendFloor();
    this.all();
    if (this.ghostCells) this.setGhost(this.ghostCells, this.ghostOk);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.offs.forEach(f => f());
    this.freeMouse();
    this.kit?.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.kit = null;
  }

  // ===== 島 =====

  private all(): void { for (let c = 0; c < CX * CY * CZ; c++) this.dirty.add(c); }

  load(world: World, light: LightMap, flag: string, bed: V3 | null): void {
    this.sites = [];
    this.polesFresh = true;
    this.world = world.slice();
    this.light = light;
    this.shown = light;
    this.bed = bed;
    this.setFlag(flag);
    this.sendFloor();
    this.all();
    this.mobs.reset(this.world);
    this.hp = HP_MAX;
    this.look.yaw = Math.PI; // 山のほう
    this.wake();
    this.dropIn();
  }

  setFlag(flag: string): void {
    this.flag = flag;
    this.kit?.setFlag(flag);
  }

  syncPeople(c: Census, rank: number): void {
    this.people = c.people;
    this.actors.sync(this.world, c, rank);
  }

  /** 島の変わった所を映す。build は、だいくさんが下から順に積んでいく */
  apply(style: string, changes: readonly Change[], light: LightMap, dirty: ReadonlySet<number>): void {
    this.light = light;
    for (const c of dirty) this.dirty.add(c);
    // 建てている途中の所にさわったら、そこは先に仕上げる
    for (const s of [...this.sites]) if (changes.some(c => s.covers(...posOf(c.i)))) this.finish(s);
    if (style === 'build' && !this.still && changes.length > 6) {
      while (this.sites.length >= MAX_SITES) this.finish(this.sites[0]);
      this.sites.push(new Site(changes, this.people, this.world));
      this.mobs.shoo(this.world, this.sites[this.sites.length - 1].box);
      this.ev.onWorks(this.sites.length);
    } else {
      for (const c of changes) this.write(c);
      if (style === 'break') for (const c of changes.slice(0, 24)) { const [x, y, z] = posOf(c.i); this.actors.burst(this.world, x, y, z, c.from, light, changes.length > 1 ? 5 : 12); }
      if (style === 'place') for (const c of changes) { const [x, y, z] = posOf(c.i); this.actors.burst(this.world, x, y, z, c.to, light, 5); }
    }
    this.relume();
    this.sendFloor();
  }

  private relume(): void {
    if (!this.sites.length) { this.shown = this.light; return; }
    const sky = this.light.sky.slice();
    for (const s of this.sites) {
      const b = s.box;
      for (let x = Math.max(0, b.x0 - 1); x <= Math.min(W - 1, b.x1 + 1); x++) for (let z = Math.max(0, b.z0 - 1); z <= Math.min(D - 1, b.z1 + 1); z++) for (let y = Math.max(SEA, b.y0); y <= Math.min(H - 1, b.y1 + 1); y++) { const i = idx(x, y, z); if (sky[i] < 13) sky[i] = 13; }
    }
    this.shown = { sky, lamp: this.light.lamp };
  }

  private write(c: Change): void {
    this.world[c.i] = c.to;
    touchChunks(this.dirty, ...posOf(c.i));
  }
  private finish(s: Site): void {
    for (const c of s.rest()) this.write(c);
    this.sites = this.sites.filter(q => q !== s);
    this.polesFresh = true;
    this.relume();
    const b = s.box;
    for (let x = b.x0 - 1; x <= b.x1 + CHUNK; x += CHUNK) for (let z = b.z0 - 1; z <= b.z1 + CHUNK; z += CHUNK) for (let y = b.y0 - 1; y <= b.y1 + CHUNK; y += CHUNK) {
      const [p, q, r] = [Math.min(x, b.x1 + 1), Math.min(y, b.y1 + 1), Math.min(z, b.z1 + 1)];
      if (p >= 0 && q >= 0 && r >= 0 && p < W && q < H && r < D) touchChunks(this.dirty, p, q, r);
    }
    this.ev.onWorks(this.sites.length);
  }

  private sendFloor(): void {
    if (!this.kit) return;
    const a = new Uint8Array(W * D * 4);
    const wet = bid('mizu');
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      let y = SEA - 1;
      while (y >= 0 && !BLOCK_BY_ID[this.world[idx(x, y, z)]]?.opaque) y--;
      const o = (z * W + x) * 4;
      a[o] = Math.round((Math.min(7, SEA - 1 - y) / 7) * 255);
      a[o + 1] = Math.round((this.light.lamp[idx(x, SEA, z)] / 15) * 255);
      a[o + 2] = this.world[idx(x, SEA - 1, z)] === wet ? 255 : 0;
    }
    this.kit.setFloor(a, W, D);
  }

  // ===== 見本（せっけいず） =====

  setGhost(cells: Cell[] | null, ok: boolean): void {
    this.ghostCells = cells;
    this.ghostOk = ok;
    if (!this.kit || !this.ghost) return;
    if (!cells) { this.ghost.quads = 0; return; }
    meshGhost(this.scratch, cells);
    this.kit.upload(this.ghost, this.scratch);
  }

  // ===== 視点 =====

  /** はじめに、遠くから島へ寄る */
  private dropIn(): void {
    this.goalTarget = null;
    this.panned = false;
    this.target = [...HOME_VIEW];
    this.yaw = 0.5;
    const tall = this.canvas.clientWidth < this.canvas.clientHeight;
    this.pitch = tall ? 0.74 : 0.56;
    const far = tall ? FAR_VIEW + 14 : FAR_VIEW;
    this.dist = this.still ? far : far + 34;
    this.goalDist = far;
  }
  resetView(): void {
    this.dropIn();
    this.dist = this.goalDist;
  }
  focus(x: number, y: number, z: number, dist = 22): void {
    this.goalTarget = [x + 0.5, y, z + 0.5];
    this.goalDist = dist;
  }
  /** いま見ている所のマス（歩いているときは、目の前） */
  center(): [number, number] {
    const [x, z] = this.mode === 'walk' ? [this.me.x + Math.sin(this.look.yaw) * 9, this.me.z + Math.cos(this.look.yaw) * 9] : [this.target[0], this.target[2]];
    return [clamp(Math.floor(x), 1, W - 2), clamp(Math.floor(z), 1, D - 2)];
  }
  /** カメラが向いている四方（せっけいずの正面を、見ている人へ向ける） */
  facing(): number {
    const yaw = this.mode === 'walk' ? this.look.yaw + Math.PI : this.yaw;
    const a = ((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return [0, 1, 2, 3][Math.round(a / (Math.PI / 2)) % 4] ?? 0;
  }

  /** めをさます所（ふとん、なければ広場）に立つ */
  private wake(): void {
    const near = this.bed ?? [PLAZA[0], SEA, PLAZA[1]];
    let best: V3 = [PLAZA[0] + 0.5, Math.max(SEA, topOf(this.world, PLAZA[0], PLAZA[1]) + 1.02), PLAZA[1] + 0.5];
    let d0 = Infinity;
    for (let x = near[0] - 6; x <= near[0] + 6; x++) for (let z = near[2] - 6; z <= near[2] + 6; z++) for (let y = Math.max(1, near[1] - 3); y <= near[1] + 6; y++) {
      const floor = heightAt(this.world, x, y - 1, z);
      if (floor < 0.5 || floor > 1 || bumps(this.world, this.me, x + 0.5, y + 0.01, z + 0.5) || inWater(this.world, x, y, z)) continue;
      const d = Math.hypot(x - near[0], (y - near[1]) * 2, z - near[2]);
      if (d < d0) { d0 = d; best = [x + 0.5, y + 0.01, z + 0.5]; }
    }
    [this.me.x, this.me.y, this.me.z] = best;
    this.me.vy = 0;
    this.me.top = best[1];
    this.openView();
  }
  /** 壁や木で目の前がふさがっていたら、開けたほうを向く */
  private openView(face = this.look.yaw): void {
    let most = -Infinity;
    let yaw = face;
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      let free = 1;
      while (free < 12 && heightAt(this.world, Math.floor(this.me.x + Math.sin(face + turn) * free), Math.floor(this.me.y + 1.6), Math.floor(this.me.z + Math.cos(face + turn) * free)) === 0) free++;
      const q = free - Math.abs(turn) * 1.5;
      if (q > most) { most = q; yaw = face + turn; }
    }
    this.look = { yaw, pitch: -0.06 };
  }

  getMode(): ViewMode { return this.mode; }
  setMode(m: ViewMode): void {
    if (m === this.mode) return;
    this.fly = { t: this.still ? 1 : 0, eye: [...this.eye], f: [...this.f] };
    this.mode = m;
    this.pointers.clear();
    this.target3 = null;
    this.stick = { x: 0, y: 0 };
    if (m === 'walk') {
      // 空で動かなければ、前に立っていた所へ戻る
      if (!this.panned) return;
      // いま見ている所の近くの、空の見える地面に降りる（屋根や木の上には降りない）
      let best: V3 | null = null;
      let near = Infinity;
      for (let x = 1; x < W - 1; x++) for (let z = 1; z < D - 1; z++) {
        const far = Math.hypot(x + 0.5 - this.target[0], z + 0.5 - this.target[2]);
        if (far > near) continue;
        const y = topOf(this.world, x, z);
        const g = BLOCK_BY_ID[at(this.world, x, y, z)];
        if (y < SEA - 1 || !g || g.shape !== 'cube' || g.key === 'maruta' || g.by === undefined || heightAt(this.world, x, y, z) !== 1) continue;
        // 木にうもれないように、まわりが開けた所を好む
        let shut = 0;
        for (const q of [1, 2]) for (const [dx, dz] of [[q, 0], [-q, 0], [0, q], [0, -q]]) if (heightAt(this.world, x + dx, y + 2, z + dz) > 0) shut++;
        const d = far + shut * 2;
        if (d < near) { near = d; best = [x + 0.5, y + 1.01, z + 0.5]; }
      }
      if (best) { [this.me.x, this.me.y, this.me.z] = best; this.me.vy = 0; this.me.top = best[1]; }
      this.openView(this.yaw + Math.PI);
    } else {
      this.freeMouse();
      this.panned = false;
      const y = Math.max(SEA + 2, topOf(this.world, clamp(Math.floor(this.me.x), 0, W - 1), clamp(Math.floor(this.me.z), 0, D - 1)));
      this.target = [this.me.x, y, this.me.z];
      this.yaw = this.look.yaw - Math.PI;
      this.pitch = 0.62;
      this.dist = 26;
      this.goalDist = 38;
      this.goalTarget = null;
    }
  }
  setStick(x: number, y: number): void { this.stick = { x, y }; }
  /** ジャンプ（押している間は、水の中で上へ） */
  hop(on: boolean): void { if (on) this.jump = true; this.jumpHeld = on; }

  setTool(t: Tool): void { this.tool = t; }
  /** かたなの段と、手に あかりを持っているか */
  setHands(katana: number, torch: boolean): void { this.damage = DAMAGE[katana] ?? 1; this.torch = torch ? 1 : 0; }
  setBed(b: V3 | null): void { this.bed = b; }
  setRule(yokai: boolean, chapter: number, boss: boolean): void { this.rule = { yokai, chapter, boss }; }
  setPaused(v: boolean): void { this.paused = v; if (v) { this.freeMouse(); this.stick = { x: 0, y: 0 }; this.keys.clear(); this.pointers.clear(); } }
  /** 食べて げんきになる */
  cure(n: number): void {
    this.hp = Math.min(HP_MAX, this.hp + n);
    this.actors.puff(this.me.x + this.f[0], this.me.y + 1.5, this.me.z + this.f[2], 14, 6, { drag: true, spread: 0.6, up: 0.8, size: 0.05 });
    this.ev.onHp(this.hp, false);
  }

  /** 花火を打ち上げる */
  firework(x: number, y: number, z: number): void {
    for (let k = 0; k < 3; k++) this.shells.push({ x: x + 0.5 + (Math.random() - 0.5) * 5, y: y + 1, z: z + 0.5 + (Math.random() - 0.5) * 5, t: -k * 0.5, tall: 15 + Math.random() * 7, color: [23, 16, 22, 14, 19, 18][Math.floor(Math.random() * 6)] });
  }
  private burstShells(dt: number): void {
    for (const s of this.shells) {
      const was = s.t;
      s.t += dt;
      if (s.t < 0) continue;
      const u = s.t / 0.85;
      if (u < 1) this.actors.puff(s.x, s.y + s.tall * (1 - (1 - u) * (1 - u)), s.z, 16, 2, { drag: true, spread: 0.3, up: 0, size: 0.16, life: 0.4 });
      else if (was < 0.85) {
        // 玉のように、同じ速さで丸く広げる
        this.actors.ring(s.x, s.y + s.tall, s.z, s.color, 90, 9);
        this.actors.ring(s.x, s.y + s.tall, s.z, 31, 36, 4.5);
      }
    }
    this.shells = this.shells.filter(s => s.t < 1);
  }

  /** 空の色を、昼か夜へ早送りする */
  setNight(night: boolean): void { if (night !== this.isNight()) this.rushTo = night ? 'night' : 'day'; }
  isNight(): boolean { return this.clock >= DAY; }

  /** いまの場所から、地下のその場所への道しるべ（島の中の位置） */
  way(zone: ZoneId): V3 { return wayTo([this.me.x, this.me.y, this.me.z], zone); }
  /** 目からの歩数 */
  stepsTo(p: readonly number[]): number { return Math.round(Math.hypot(p[0] + 0.5 - this.me.x, p[1] - this.me.y, p[2] + 0.5 - this.me.z)); }
  /** 画面の外でも、どちらにあるかを返す（矢印用）。x,y は画面のはしに留めた位置、turn は矢印の向き */
  pointer(x: number, y: number, z: number, margin: number): { x: number; y: number; turn: number | null } {
    const seen = this.project(x, y, z);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (seen && seen.x > margin && seen.y > margin && seen.x < w - margin && seen.y < h - margin) return { ...seen, turn: null };
    const d = [x - this.eye[0], y - this.eye[1], z - this.eye[2]];
    const dot = (a: V3) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
    let sx = dot(this.r);
    let sy = -dot(this.u);
    if (dot(this.f) < 0 && Math.abs(sx) < 0.5) sx = 0.5;
    const l = Math.hypot(sx, sy) || 1;
    sx /= l;
    sy /= l;
    const k = Math.min((w / 2 - margin) / Math.max(0.01, Math.abs(sx)), (h / 2 - margin) / Math.max(0.01, Math.abs(sy)));
    return { x: w / 2 + sx * k, y: h / 2 + sy * k, turn: Math.atan2(sy, sx) };
  }

  private aim(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.aspect = w / h;
    // 縦長の画面では、横に見える広さをそろえる
    const wide = this.mode === 'walk' ? 1.25 : 0.86;
    const fov = this.aspect < 1 ? Math.min(1.65, 2 * Math.atan(Math.tan(wide / 2) / Math.max(0.55, this.aspect * 1.15))) : wide;
    this.tanY = Math.tan(fov / 2);
    let yaw: number;
    let pitch: number;
    if (this.mode === 'walk') {
      yaw = this.look.yaw;
      pitch = this.look.pitch;
      const swing = this.still ? 0 : Math.sin(this.bob) * 0.045;
      this.eye = [this.me.x, this.me.y + EYE + swing, this.me.z];
    } else {
      yaw = this.yaw + Math.PI;
      pitch = -this.pitch;
      const cp = Math.cos(this.pitch);
      this.eye = [this.target[0] + Math.sin(this.yaw) * cp * this.dist, this.target[1] + Math.sin(this.pitch) * this.dist, this.target[2] + Math.cos(this.yaw) * cp * this.dist];
    }
    const cp = Math.cos(pitch);
    this.f = [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
    this.r = [-Math.cos(yaw), 0, Math.sin(yaw)];
    if (this.fly.t < 1) {
      // 切りかえの間は、前の視点から なめらかに飛ぶ
      const t = this.fly.t * this.fly.t * (3 - 2 * this.fly.t);
      this.eye = this.eye.map((v, k) => mix(this.fly.eye[k], v, t)) as V3;
      const d = this.f.map((v, k) => mix(this.fly.f[k], v, t));
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      this.f = [d[0] / l, d[1] / l, d[2] / l];
      const q = Math.hypot(this.f[0], this.f[2]) || 1;
      this.r = [-this.f[2] / q, 0, this.f[0] / q];
    }
    const { f, r } = this;
    this.u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    this.vp = mul(perspective(fov, this.aspect, this.mode === 'walk' ? 0.06 : 0.5, 900), view(this.eye, this.f, this.r, this.u));
    frustum(this.vp, this.planes);
  }

  private ray(px: number, py: number): V3 {
    const b = this.canvas.getBoundingClientRect();
    const nx = ((px - b.left) / b.width) * 2 - 1;
    const ny = 1 - ((py - b.top) / b.height) * 2;
    const { f, r, u, tanY, aspect } = this;
    const d: V3 = [0, 1, 2].map(k => f[k] + r[k] * nx * tanY * aspect + u[k] * ny * tanY) as V3;
    const l = Math.hypot(...d);
    return [d[0] / l, d[1] / l, d[2] / l];
  }

  /** 島の中の場所 → 画面の位置（CSS の px）。後ろや画面の外なら null */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    const m = this.vp;
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.05) return null;
    const px = (m[0] * x + m[4] * y + m[8] * z + m[12]) / cw;
    const py = (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw;
    if (Math.abs(px) > 1.02 || Math.abs(py) > 1.02) return null;
    return { x: ((px + 1) / 2) * this.canvas.clientWidth, y: ((1 - py) / 2) * this.canvas.clientHeight };
  }
  walkerHead(k: number, kind: 'person' | 'cat'): { x: number; y: number } | null {
    const a = this.actors.walkers.find(v => v.k === k && v.kind === kind);
    if (!a) return null;
    const p = this.actors.placeOf(a, this.world);
    return this.project(p[0], p[1] + (kind === 'cat' ? 0.8 : 1.85), p[2]);
  }

  /** 押した所を印す（置いた・こわした手ごたえ） */
  flash(x: number, y: number, z: number): void { this.mark = { x, y, z, t: 0.35 }; }

  /** 歩いている人の体と重なる所には置かない */
  blocksMe(x: number, y: number, z: number): boolean {
    if (this.mode !== 'walk') return false;
    const b = this.me;
    return x < b.x + b.half && x + 1 > b.x - b.half && z < b.z + b.half && z + 1 > b.z - b.half && y < b.y + b.tall && y + 1 > b.y;
  }

  // ===== 指・マウス・キー =====

  private on<K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions): void {
    el.addEventListener(type, fn as EventListener, opt);
    this.offs.push(() => el.removeEventListener(type, fn as EventListener, opt));
  }

  /** マウスを画面の中央に留めて、動かすだけで見まわせるようにしているか */
  private get locked(): boolean { return document.pointerLockElement === this.canvas; }
  private freeMouse(): void { if (this.locked) document.exitPointerLock(); }

  private listen(): void {
    const c = this.canvas;
    this.on(c, 'pointerdown', e => {
      if (this.paused) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* 合成の操作では取れないことがある */ }
      const mouse = e.pointerType === 'mouse';
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false, digging: false, mouse, button: e.button, hard: false });
      this.pinch = 0;
      this.goalTarget = null;
      if (this.pointers.size > 1 && this.mode === 'orbit') for (const p of this.pointers.values()) p.moved = true;
      if (this.locked) this.repeat = 0;
      else if (mouse && this.mode === 'walk' && !this.ghostCells) { try { void (c.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* 使えない所では、引きずって見まわす */ } }
    });
    this.on(c, 'pointermove', e => {
      if (this.locked) {
        this.look.yaw -= e.movementX * 0.0026;
        this.look.pitch = clamp(this.look.pitch - e.movementY * 0.0026, -1.5, 1.5);
        return;
      }
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      // ほっている指は、動かすと ほる所が変わる
      if (p.digging) return;
      if (!p.moved && Math.hypot(p.x - p.x0, p.y - p.y0) < TAP_PX) return;
      p.moved = true;
      if (this.mode === 'walk') {
        this.look.yaw -= dx * 0.0052;
        this.look.pitch = clamp(this.look.pitch - dy * 0.0046, -1.5, 1.5);
      } else if (this.pointers.size === 1 && p.button !== 2) {
        this.yaw -= dx * 0.0068;
        this.pitch = clamp(this.pitch + dy * 0.0055, 0.08, 1.5);
      } else if (this.pointers.size === 1) {
        this.pan(dx, dy);
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const gap = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch > 0) this.zoom(this.pinch / gap);
        this.pinch = gap;
        this.pan(dx / 2, dy / 2);
      }
    });
    const up = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      this.pinch = 0;
      if (!p || p.moved || p.digging || e.type === 'pointercancel' || performance.now() - p.t > TAP_MS + 140) return;
      if (this.locked || (p.mouse && p.button === 2)) this.tap(e.clientX, e.clientY, p.button === 2 ? 'place' : 'dig');
      else this.tap(e.clientX, e.clientY, this.tool);
    };
    this.on(c, 'pointerup', up);
    this.on(c, 'pointercancel', up);
    this.on(c, 'wheel', e => { if (this.mode === 'orbit') { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.0032)); } }, { passive: false });
    this.on(c, 'contextmenu', e => e.preventDefault());
    this.on(c, 'webglcontextlost' as 'click', e => { e.preventDefault(); this.kit = null; });
    this.on(c, 'webglcontextrestored' as 'click', () => this.boot());
    this.on(window, 'keydown', e => {
      if (this.paused || (e.target as HTMLElement | null)?.closest?.('input,textarea')) return;
      const k = e.key.toLowerCase();
      if (this.mode === 'walk' && k === ' ') { this.jump = true; this.jumpHeld = true; e.preventDefault(); }
      this.keys.add(k);
    });
    this.on(window, 'keyup', e => { const k = e.key.toLowerCase(); this.keys.delete(k); if (k === ' ') this.jumpHeld = false; });
    this.on(window, 'blur', () => { this.keys.clear(); this.pointers.clear(); this.jumpHeld = false; });
  }

  private zoom(k: number): void {
    this.goalDist = 0;
    this.dist = clamp(this.dist * k, 7, 130);
  }
  private pan(dx: number, dy: number): void {
    const k = (this.dist * this.tanY * 2) / (this.canvas.clientHeight || 1);
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.target[0] = clamp(this.target[0] - dx * k * c - dy * k * s, 0, W);
    this.target[2] = clamp(this.target[2] + dx * k * s - dy * k * c, 0, D);
    this.panned = true;
  }

  /** 画面のその所（マウスを留めているときは、まんなか）から見える物 */
  private see(px: number, py: number): { d: V3; hit: Hit | null; max: number } {
    const d = this.locked ? this.f : this.ray(px, py);
    const max = this.mode === 'walk' ? REACH : 260;
    return { d, max, hit: raycast(this.world, this.eye[0], this.eye[1], this.eye[2], d[0], d[1], d[2], max) };
  }

  private tap(px: number, py: number, tool: Tool): void {
    const { d, hit, max } = this.see(px, py);
    if (this.ghostCells) { if (hit) this.ev.onPlace(hit); return; }
    const reach = hit ? hit.dist + 0.4 : max;
    // 建てている所を押すと、だいくさんが急ぐ
    if (this.sites.length) {
      const [x, y, z] = hit ? [hit.x, hit.y, hit.z] : [-1, -1, -1];
      const s = this.sites.find(q => q.covers(x, y, z)) ?? (this.mode === 'orbit' && hit ? this.sites.find(q => Math.hypot((q.box.x0 + q.box.x1) / 2 - x, (q.box.z0 + q.box.z1) / 2 - z) < 7) : undefined);
      if (s) { s.hurry(); this.ev.onSwing(); return; }
    }
    const mob = this.mobs.pick(this.eye, d, Math.min(reach, this.mode === 'walk' ? ARM + 0.6 : 999));
    if (mob) {
      if (isYokai(mob.kind)) {
        const kind = mob.kind;
        const won = this.mobs.strike(this.ctx(), mob, this.damage, this.me.x, this.me.z);
        this.ev.onSwing();
        this.ev.onStrike(kind, won);
      } else this.ev.onPet(mob.kind, this.mobs.pet(mob, this.actors));
      return;
    }
    const who = this.actors.pick(this.world, this.eye, d, reach);
    if (who) {
      who.talk = 3.2;
      const p = this.actors.placeOf(who, this.world);
      who.yaw = Math.atan2(this.eye[0] - p[0], this.eye[2] - p[2]);
      this.ev.onWalker(who.k, who.kind);
      return;
    }
    if (!hit) { this.ev.onSwing(); return; }
    if (BLOCK_BY_ID[hit.b]?.use && this.ev.onUse(hit)) return;
    if (tool === 'place') this.ev.onPlace(hit);
    else this.digAt(hit, TAP_DIG, true);
  }

  // ===== ほる =====

  /** hit を dt 秒ぶん ほる。1回の押しでも、すこしずつ進む */
  private digAt(h: Hit, dt: number, tapped: boolean): void {
    const key = idx(h.x, h.y, h.z);
    if (this.target3?.key !== key) {
      const need = this.ev.dig(h);
      if (need === null) { this.target3 = null; this.ev.onHard(h); return; }
      this.target3 = { h, key, need: need * (this.mode === 'orbit' ? 0.6 : 1), got: 0, idle: 0 };
      this.tick = 0;
    }
    const t = this.target3;
    t.h = h;
    t.idle = 0;
    t.got += tapped ? Math.max(dt, t.need * 0.2) : dt;
    if ((this.tick -= dt) <= 0) {
      this.tick = 0.24;
      this.ev.onDigTick(h);
      this.actors.burst(this.world, h.x, h.y, h.z, h.b, this.light, 3);
    }
    if (t.got < t.need) return;
    this.target3 = null;
    this.rest = 0.1;
    this.ev.onBreak(h);
  }

  /** 押しつづけている指（マウスのボタン）で ほる・おきつづける */
  private work(dt: number): void {
    this.rest = Math.max(0, this.rest - dt);
    let busy = false;
    const now = performance.now();
    for (const p of this.pointers.values()) {
      if (this.ghostCells || p.moved && !this.locked) continue;
      const right = p.button === 2;
      if (now - p.t < (this.locked ? 60 : TAP_MS)) continue;
      if (this.locked && right) {
        // 右ボタンを押しつづけると、つづけて置く
        if ((this.repeat -= dt) > 0) continue;
        this.repeat = 0.26;
        const { hit } = this.see(p.x, p.y);
        if (hit && now - p.t > TAP_MS) { p.digging = true; this.ev.onPlace(hit); }
        continue;
      }
      if (right || (!this.locked && this.tool !== 'dig') || p.hard) continue;
      if (!p.digging) {
        const { d, hit, max } = this.see(p.x, p.y);
        // 生きものの上では ほらない
        if (!hit || this.mobs.pick(this.eye, d, Math.min(hit.dist, max))) continue;
        p.digging = true;
      }
      if (this.rest > 0) { busy = true; continue; }
      const { hit } = this.see(p.x, p.y);
      if (!hit) continue;
      busy = true;
      this.digAt(hit, dt, false);
      if (!this.target3 && this.rest === 0) p.hard = true;
    }
    if (!busy && this.target3 && (this.target3.idle += dt) > 2.2) this.target3 = null;
  }

  // ===== 歩く・げんき =====

  private ctx(): MobCtx {
    return {
      w: this.world, light: this.light, night: this.isNight(), ...this.rule,
      me: this.mode === 'walk' && !this.ghostCells ? this.me : null, hit: (n, x, z) => this.hurt(n, x, z), fx: this.actors,
    };
  }

  private hurt(n: number, x: number, z: number): void {
    if (this.safe > 0) return;
    this.safe = 0.9;
    this.heal = -4;
    const l = Math.hypot(this.me.x - x, this.me.z - z) || 1;
    this.kick = { x: ((this.me.x - x) / l) * 7, z: ((this.me.z - z) / l) * 7 };
    if (this.me.ground) this.me.vy = 3.6;
    this.hp = Math.max(0, this.hp - n);
    this.ev.onHp(this.hp, true);
    if (this.hp <= 0) {
      // めをまわして、ふとんで めをさます（持ち物はなくならない）
      this.ev.onFaint();
      this.mobs.list = this.mobs.list.filter(m => !isYokai(m.kind));
      this.hp = HP_MAX;
      this.kick = { x: 0, z: 0 };
      this.wake();
      this.safe = 3;
      this.ev.onHp(this.hp, false);
    }
  }

  private walk(dt: number): void {
    const k = this.keys;
    let mx = this.stick.x + (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let my = this.stick.y + (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    const b = this.me;
    const speed = b.wet ? 2.8 : k.has('shift') ? 6.4 : 4.7;
    const s = Math.sin(this.look.yaw);
    const c = Math.cos(this.look.yaw);
    const dx = (s * my - c * mx) * speed + this.kick.x;
    const dz = (c * my + s * mx) * speed + this.kick.z;
    const slow = Math.exp(-dt * 6);
    this.kick.x *= slow;
    this.kick.z *= slow;
    // 水の中: 下を向いて進むともぐる。ジャンプを押している間は上へ
    const lift = this.jumpHeld ? 1 : b.wet && my > 0.3 && this.look.pitch < -0.55 ? -1 : b.climb && my > 0.3 && this.look.pitch < -0.7 ? -1 : 0;
    const { fell } = moveBody(this.world, b, dx * dt, dz * dt, dt, { jump: this.jump, lift });
    this.jump = false;
    if (b.ground && l > 0.1) this.bob += dt * speed * 2.1;
    if (fell > 5) this.hurt(Math.min(6, Math.floor((fell - 3.5) / 1.6)), b.x + 0.01, b.z);
    if (inLava(this.world, b.x, b.y + 0.2, b.z) && this.safe <= 0) { this.hurt(3, b.x - s, b.z - c); b.vy = 8; }
    if (b.y < -4) this.wake();
    this.safe = Math.max(0, this.safe - dt);
    this.heal += dt;
    if (this.heal > REST) { this.heal = 0; if (this.hp < HP_MAX) { this.hp++; this.ev.onHp(this.hp, false); } }
    if ((this.zoneIn -= dt) <= 0) {
      this.zoneIn = 0.4;
      const z = zoneAt(this.world, b.x, b.y, b.z);
      if (z !== this.zone) { this.zone = z; this.ev.onZone(z); }
    }
    this.motes(dt);
  }
  /** 地下の空気: きのこの胞子・すいしょうの光・おにの しろの火の粉 */
  private motes(dt: number): void {
    if (this.still || !this.zone || Math.random() > dt * 9) return;
    const a = Math.random() * 6.28;
    const r = 2 + Math.random() * 7;
    const [color, up] = ({ kinoko: [22, 0.5], suishou: [31, 0.2], oni: [16, 1.6], mizuumi: [18, 0.2], doukutsu: [28, 0] } as const)[this.zone];
    this.actors.puff(this.me.x + Math.cos(a) * r, this.me.y + Math.random() * 3.4, this.me.z + Math.sin(a) * r, color, 1, { drag: true, spread: 0.4, up, size: 0.045, life: 2.6, lit: this.zone === 'doukutsu' ? 0.3 : 2 });
  }

  // ===== 毎コマ =====

  private frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
    // 重い端末では、描く細かさを下げる
    if (this.last && now - this.last > 40) this.slow++; else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 45 && this.maxDpr > 1) { this.maxDpr = this.maxDpr > 1.5 ? 1.5 : 1; this.slow = 0; }
    this.last = now;
    if (document.hidden) return;
    this.step(dt);
    this.render();
    this.ev.onFrame();
  };

  private step(dt: number): void {
    this.time += dt;
    this.fly.t = Math.min(1, this.fly.t + dt / 0.9);
    // 時間がたつ（昼 8分・夜 4分）。早送りの間は 90 倍
    const was = this.isNight();
    if (!this.paused || this.rushTo) this.clock += dt * (this.rushTo ? RUSH : 1);
    if (this.clock >= DAY + NIGHT) { this.clock = 0; this.ev.onMorning(); }
    const night = this.isNight();
    if (night !== was) { this.ev.onNight(night); if ((this.rushTo === 'night') === night) this.rushTo = null; }
    this.day = night ? clamp((this.clock - (DAY + NIGHT - DUSK)) / DUSK, 0, 1) * 0.5 : clamp(0.5 + this.clock / DUSK, 0, 1) * clamp((DAY - this.clock) / DUSK, 0, 1);

    for (const s of [...this.sites]) {
      const put = s.update(dt);
      for (const c of put) this.write(c);
      for (const c of put.slice(0, 3)) if (c.to !== AIR) { const [x, y, z] = posOf(c.i); this.actors.burst(this.world, x, y, z, c.to, this.light, 3); }
      if (s.fresh) this.polesFresh = true;
      if (s.done) {
        const b = s.box;
        for (let k = 0; k < 26; k++) this.actors.puff(mix(b.x0, b.x1 + 1, Math.random()), b.y1 + 1.5 + Math.random() * 2, mix(b.z0, b.z1 + 1, Math.random()), [23, 16, 18, 19, 10, 31][k % 6], 2, { drag: true, spread: 2.2, up: 1.6, size: 0.2, life: 1.8 });
        this.finish(s);
      }
    }
    if (this.mode === 'walk') { if (!this.paused && this.fly.t > 0.5) this.walk(dt); } else {
      const k = 1 - Math.exp(-dt * 3.2);
      if (this.goalDist > 0) { this.dist += (this.goalDist - this.dist) * k; if (Math.abs(this.goalDist - this.dist) < 0.1) this.goalDist = 0; }
      const g = this.goalTarget;
      if (g) {
        for (let q = 0; q < 3; q++) this.target[q] += (g[q] - this.target[q]) * k;
        if (Math.hypot(g[0] - this.target[0], g[2] - this.target[2]) < 0.1) this.goalTarget = null;
      }
    }
    if (!this.paused) {
      this.work(dt);
      if (!this.still || this.mode === 'walk') this.mobs.update(dt, this.ctx());
    }
    if (this.shells.length) this.burstShells(dt);
    if (this.mark && (this.mark.t -= dt) <= 0) this.mark = null;
    this.actors.update(dt, this.world, night, this.still);
  }

  /** 変わったまとまりを、近い順に作り直す（ひとコマの時間を決めて、引っかからないように） */
  private remesh(kit: Kit, ms: number): void {
    const t0 = performance.now();
    while (this.dirty.size) {
      let best = -1;
      let near = Infinity;
      for (const c of this.dirty) {
        const cy = c % CY;
        const cz = Math.floor(c / CY) % CZ;
        const cx = Math.floor(c / (CY * CZ));
        const d = Math.hypot(cx * CHUNK + 8 - this.eye[0], cy * CHUNK + 8 - this.eye[1], cz * CHUNK + 8 - this.eye[2]) + (this.mode === 'orbit' && cy < 2 ? 200 : 0);
        if (d < near) { near = d; best = c; }
      }
      const cy = best % CY;
      const cz = Math.floor(best / CY) % CZ;
      meshChunk(this.scratch, this.scratchW, this.world, this.shown, Math.floor(best / (CY * CZ)), cy, cz);
      const ch = this.chunks[best];
      kit.upload(ch.solid, this.scratch);
      kit.upload(ch.water, this.scratchW);
      ch.sunny = this.scratch.sunny || this.scratchW.sunny;
      this.dirty.delete(best);
      if (performance.now() - t0 > ms) return;
    }
  }

  private render(all = false): void {
    const kit = this.kit;
    if (!kit || !this.moving || !this.ghost || !this.crackBuf || !this.poles) return;
    const { gl } = kit;
    const c = this.canvas;
    const dpr = Math.min(this.maxDpr, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * dpr));
    const h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.remesh(kit, all ? Infinity : this.dirty.size > 40 ? 14 : 7);
    this.aim();
    const time = this.still ? 0 : this.time;
    this.crew.reset();
    this.actors.draw(this.crew, this.world, this.shown, time);
    this.mobs.draw(this.crew, this.shown, time);
    for (const s of this.sites) s.draw(this.crew, this.light, time);
    if (this.mark) this.outline(this.mark.x, this.mark.y, this.mark.z);
    kit.upload(this.moving, this.crew, true);
    if (this.polesFresh) {
      this.polesFresh = false;
      const all3 = new Mesh();
      for (const s of this.sites) { s.scaffold(this.scratch, this.world, this.light); all3.join(this.scratch); }
      kit.upload(this.poles, all3);
    }
    // ひび
    const t = this.target3;
    const step = t ? Math.min(CRACKS - 1, Math.floor((t.got / t.need) * CRACKS)) : -1;
    if (step !== this.crackStep) { this.crackStep = step; if (step >= 0) kit.setCrack(step); }
    this.crew.reset();
    if (t && step >= 0) this.crackBox(t.h);
    kit.upload(this.crackBuf, this.crew, true);

    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    kit.bindTextures();

    // 目が水の中なら、青くかすむ
    const under = inWater(this.world, this.eye[0], this.eye[1], this.eye[2]) && !(Math.floor(this.eye[1]) === SEA - 1 && this.eye[1] % 1 > 0.84);
    const fog: [number, number, number, number] = under ? [mix(0.03, 0.12, this.day), mix(0.12, 0.40, this.day), mix(0.24, 0.56, this.day), 13] : [0, 0, 0, 0];
    const hand = this.mode === 'walk' ? (this.torch ? 0.96 : this.zone ? 0.42 : 0.12) : 0;

    const b = kit.block;
    gl.useProgram(b.p);
    gl.uniform1i(b.u('uTex'), 0);
    gl.uniformMatrix4fv(b.u('uVP'), false, this.vp);
    gl.uniform3fv(b.u('uEye'), this.eye);
    gl.uniform1f(b.u('uDay'), this.day);
    gl.uniform4f(b.u('uTint'), 0, 0, 0, 0);
    gl.uniform1f(b.u('uAlpha'), 1);
    gl.uniform4fv(b.u('uFog'), fog);
    gl.uniform1f(b.u('uHand'), hand);
    const tint = this.mode === 'walk' && this.zone ? GLOWS[this.zone] : WARM;
    this.glow = this.glow.map((v, k) => v + (mix(WARM[k], tint[k], 0.75) - v) * 0.04) as V3;
    gl.uniform3fv(b.u('uGlow'), this.glow);
    const seen: Chunk[] = [];
    for (let cx = 0; cx < CX; cx++) for (let cz = 0; cz < CZ; cz++) for (let cy = 0; cy < CY; cy++) {
      const ch = this.chunks[chunkOf(cx * CHUNK, cy * CHUNK, cz * CHUNK)];
      if (!ch.solid.quads && !ch.water.quads) continue;
      // 空から見るときは、日の当たらない地下は見えない
      if (this.mode === 'orbit' && this.fly.t >= 1 && !ch.sunny) continue;
      if (!boxSeen(this.planes, cx * CHUNK, cy * CHUNK, cz * CHUNK, CHUNK)) continue;
      seen.push(ch);
      kit.draw(ch.solid);
    }
    kit.draw(this.moving);
    kit.draw(this.poles);

    const s = kit.sky;
    gl.useProgram(s.p);
    gl.bindVertexArray(kit.empty);
    gl.disable(gl.CULL_FACE);
    const sy = this.tanY;
    const sx = this.tanY * this.aspect;
    const arc = (this.isNight() ? (this.clock - DAY) / NIGHT : this.clock / DAY) * Math.PI;
    const sun = [Math.cos(arc), Math.sin(arc) * 0.8, -0.55];
    const sl = Math.hypot(...sun);
    gl.uniform3fv(s.u('uF'), this.f);
    gl.uniform3f(s.u('uR'), this.r[0] * sx, this.r[1] * sx, this.r[2] * sx);
    gl.uniform3f(s.u('uU'), this.u[0] * sy, this.u[1] * sy, this.u[2] * sy);
    gl.uniform3fv(s.u('uEye'), this.eye);
    gl.uniform3f(s.u('uSun'), sun[0] / sl, sun[1] / sl, sun[2] / sl);
    gl.uniform4fv(s.u('uFog'), fog);
    gl.uniform1f(s.u('uDay'), this.day);
    gl.uniform1f(s.u('uT'), this.time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this.crackBuf.quads) {
      gl.useProgram(b.p);
      gl.uniform1f(b.u('uAlpha'), 0.72);
      kit.draw(this.crackBuf);
    }
    gl.depthMask(false);
    // 地下や池の水（奥が透ける）
    gl.useProgram(b.p);
    gl.uniform1f(b.u('uAlpha'), 0.66);
    for (const ch of seen) kit.draw(ch.water);

    const e = kit.sea;
    gl.useProgram(e.p);
    gl.bindVertexArray(kit.empty);
    gl.uniformMatrix4fv(e.u('uVP'), false, this.vp);
    gl.uniform1f(e.u('uY'), SEA - 0.16);
    gl.uniform2f(e.u('uC'), W / 2, D / 2);
    gl.uniform3fv(e.u('uEye'), this.eye);
    gl.uniform1f(e.u('uDay'), this.day);
    gl.uniform1f(e.u('uT'), this.time);
    gl.uniform1i(e.u('uFloor'), 1);
    gl.uniform2f(e.u('uSize'), W, D);
    gl.uniform4fv(e.u('uFog'), fog);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    if (this.day < 0.95 && this.beam) {
      this.crew.reset();
      this.actors.beams(this.crew, time);
      if (this.crew.quads) {
        kit.upload(this.beam, this.crew, true);
        gl.useProgram(b.p);
        gl.uniform1f(b.u('uAlpha'), 0.34 * (1 - this.day));
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        kit.draw(this.beam);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }
    }

    if (this.ghost.quads) {
      // 見本: 奥の線が透けて重ならないように、先に奥行きだけ書いてから色を重ねる
      gl.enable(gl.CULL_FACE);
      gl.useProgram(b.p);
      const pulse = 0.12 + 0.08 * Math.sin(this.time * 4);
      if (this.ghostOk) gl.uniform4f(b.u('uTint'), 0.55, 0.95, 0.62, pulse);
      else gl.uniform4f(b.u('uTint'), 0.9, 0.22, 0.14, 0.45 + pulse);
      gl.uniform1f(b.u('uAlpha'), 0.74);
      gl.depthMask(true);
      gl.colorMask(false, false, false, false);
      kit.draw(this.ghost);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      kit.draw(this.ghost);
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  /** ほっているブロックを包む、ひびの絵 */
  private crackBox(h: Hit): void {
    const def = BLOCK_BY_ID[h.b];
    const tall = def?.shape === 'parts' || def?.shape === 'fence' ? Math.max(2, Math.min(16, Math.max(...(def.parts ?? []).map(p => p.box[4])))) : 16;
    const q = -LAYER.hibi - 1;
    boxFaces(this.crew, h.x, h.y, h.z, [-0.06, -0.06, -0.06, 16.06, tall + 0.06, 16.06], q, q, 1, 1);
  }

  private outline(x: number, y: number, z: number): void {
    const a = -0.4;
    const b = 16.4;
    const t = 0.7;
    const L = -LAYER.pal - 1;
    const seg = (q: readonly [number, number, number, number, number, number]) => {
      const from = this.crew.n;
      boxFaces(this.crew, x, y, z, q, L, L, 1, 1);
      // 単色（PAL の 13 番）にする
      for (let k = from; k < this.crew.n; k += 9) { this.crew.data[k + 3] = 13.5 / 16; this.crew.data[k + 4] = 0.5 / 16; }
    };
    for (const p of [a, b]) for (const q of [a, b]) {
      seg([a, p - t / 2, q - t / 2, b, p + t / 2, q + t / 2]);
      seg([p - t / 2, a, q - t / 2, p + t / 2, b, q + t / 2]);
      seg([p - t / 2, q - t / 2, a, p + t / 2, q + t / 2, b]);
    }
  }

  /** 島の写真（タイトルの札に使う） */
  photo(w: number, h: number): string {
    if (!this.kit) return '';
    const keep = { mode: this.mode, target: this.target, yaw: this.yaw, pitch: this.pitch, dist: this.dist, ghost: this.ghost?.quads ?? 0, mark: this.mark, fly: this.fly, day: this.day, t: this.target3 };
    this.mode = 'orbit';
    this.fly = { ...this.fly, t: 1 };
    this.day = Math.max(this.day, 0.9);
    this.target3 = null;
    this.target = [PLAZA[0], SEA + 2, PLAZA[1] - 2];
    this.yaw = 0.62;
    this.pitch = 0.5;
    this.dist = this.canvas.clientWidth < this.canvas.clientHeight ? 62 : 54;
    if (this.ghost) this.ghost.quads = 0;
    this.mark = null;
    for (const s of [...this.sites]) this.finish(s);
    try {
      this.render(true);
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const src = this.canvas;
      // まんなかを、札の形に切り取る
      const k = Math.min(src.width / w, src.height / h);
      out.getContext('2d')!.drawImage(src, (src.width - w * k) / 2, (src.height - h * k) / 2, w * k, h * k, 0, 0, w, h);
      return out.toDataURL('image/jpeg', 0.82);
    } catch {
      return '';
    } finally {
      this.mode = keep.mode;
      this.fly = keep.fly;
      this.day = keep.day;
      this.target3 = keep.t;
      this.target = keep.target;
      this.yaw = keep.yaw;
      this.pitch = keep.pitch;
      this.dist = keep.dist;
      if (this.ghost) this.ghost.quads = keep.ghost;
      this.mark = keep.mark;
    }
  }
}
