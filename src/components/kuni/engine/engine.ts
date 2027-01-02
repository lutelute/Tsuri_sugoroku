// くにづくり: 島を描いて動かす本体。視点（歩く／空から）、指とマウスの操作、ほる・おく・たたく、昼と夜、げんき。
// React からは load / apply / setGhost / setMode などを呼ぶだけ。毎コマの状態は React に戻さない。
import { AIR, BLOCK_BY_ID } from '../../../game/kuni/blocks';
import { CHUNK, CX, CY, CZ, chunkOf, touchChunks } from '../../../game/kuni/light';
import type { LightMap } from '../../../game/kuni/light';
import type { Stander } from '../../../game/kuni/put';
import { D, H, PLAZA, SEA, W, at, idx, posOf, raycast, topOf, wayTo, zoneAt } from '../../../game/kuni/world';
import type { Hit, World, ZoneId } from '../../../game/kuni/world';
import type { Cell, Change } from '../../../game/kuni/blueprints';
import type { Census } from '../../../game/kuni/nation';
import { DAMAGE, HP_MAX, isYokai } from '../../../game/kuni/creatures';
import { CRIT, hurtAt, power } from '../../../game/kuni/mugen';
import { PIT_DROP, pitField, pitStep } from '../../../game/kuni/pit';
import type { Pit } from '../../../game/kuni/pit';
import { nextRune, runePosition } from '../../../game/kuni/adventure';
import { BUMP, VENT_RATE, WHIRL_R, swimSpeed } from '../../../game/kuni/umi';
import type { Dive, DriftId } from '../../../game/kuni/umi';
import type { AnimalKind, YokaiKind } from '../../../game/kuni/creatures';
import { Actors } from './actors';
import { Angler } from './angler';
import type { AnglerView, CastSpot, FishStep } from './angler';
import { Aquarium } from './aquarium';
import type { TankFish } from './aquarium';
import type { Fight, Fish } from '../../../game/kuni/tsuri';
import { findTanks, tankRoom } from '../../../game/kuni/tanks';
import { bumps, heightAt, inLava, inWater, moveBody, newBody } from './body';
import { Kit, boxSeen, frustum, mul, perspective, view } from './gl';
import type { Buffer, Mat } from './gl';
import { Mesh, boxFaces, meshChunk, meshGhost } from './mesher';
import { Mobs } from './mobs';
import type { Mob, MobCtx } from './mobs';
import { CRACKS, LAYER, drawMix } from './textures';
import { mixKey } from '../../../game/kuni/blocks';
import type { MixTile } from '../../../game/kuni/blocks';
import { Boat, berth, floats, shore } from './boat';
import { Reef, swimBody, viewOf } from './reef';
import type { BumpKind } from './reef';
import { Site } from './works';
import { floorOf } from './far';
import { Seas } from './seas';
import type { Chunk, Near, SeaLand } from './seas';
import { SIDES } from '../../../game/kuni/sea';
import type { Land, Links } from '../../../game/kuni/sea';
import type { TileName } from '../../../game/kuni/blocks';
import { isChord, isTyping, keyOf } from '../../../utils/keys';

export type ViewMode = 'orbit' | 'walk';
/** 手に持っている物: ブロック・ほる道具・つりざお・かたな */
export type Tool = 'place' | 'dig' | 'fish' | 'sword';
type V3 = [number, number, number];

/** 海の中の大きなボタンで できること */
export type SeaAct = 'net' | 'shell' | 'chest' | 'touch';
/** うみの そこの できごと。act: ボタンの はたらきが変わった / air: いきが少ない / vent: あわに入った・出た / open: 貝・たからばこを ひらく */
export type SeaStep =
  | { t: 'act'; act: SeaAct } | { t: 'air'; low: boolean } | { t: 'vent'; on: boolean } | { t: 'bump'; kind: BumpKind }
  | { t: 'touch'; at: { x: number; y: number } | null } | { t: 'scoop'; fish: Fish[] } | { t: 'open'; x: number; y: number; z: number };

/** ふねの できごと。near: ふねを だせる所に来た・はなれた / on・off: のった・おりた / pick: ながれものを ひろった / edge: 海の はし（その先は まだ島が ない） */
export type BoatStep = { t: 'near'; on: boolean } | { t: 'on' } | { t: 'off' } | { t: 'pick'; kind: DriftId } | { t: 'edge'; gx: number; gz: number; cloud: boolean };

/** まんなかの印: ようかい・押すと動く物・なにもなし */
export type Aim = 'foe' | 'use' | null;

export interface EngineEvents {
  onSea: (e: SeaStep) => void;
  onBoat: (e: BoatStep) => void;
  /** こわすのにかかる秒数（こわせなければ null） */
  dig: (h: Hit) => number | null;
  /** ほりおわった */
  onBreak: (h: Hit) => void;
  /** かたくて ほれない */
  onHard: (h: Hit) => void;
  /** ほっている最中の音 */
  onDigTick: (h: Hit) => void;
  /** 「おく」道具で島を押した（見本を出しているときも）。null は、とどく所に なにも無い */
  onPlace: (h: Hit | null) => void;
  /** いま置くと入るマス（わくを出す）。手に 置く物が無ければ null */
  spot: (h: Hit) => { x: number; y: number; z: number; no: unknown } | null;
  /** 押すと動く物（とびら・ふとん…）。使ったら true */
  onUse: (h: Hit) => boolean;
  /** 手をふった。foe なら ようかいを ねらって（かたなを ふる） */
  onSwing: (foe: boolean) => void;
  /** ようかいが 近くに来た・いなくなった（「たたく」ボタンを出す） */
  onFoe: (near: boolean) => void;
  /** まんなかの ボタンで、見ている物と 同じ物を 手に持つ */
  onSame: (h: Hit) => void;
  /** ねらっている物が かわった（まんなかの印の色） */
  onAim: (aim: Aim) => void;
  /** 住人（ねこ）を押した。画面のどこかは walkerHead で追える */
  onWalker: (k: number, kind: 'person' | 'cat') => void;
  onPet: (kind: AnimalKind, gives: boolean) => void;
  onHunt: (kind: AnimalKind) => void;
  onSurprise: (k: number) => void;
  onStrike: (kind: YokaiKind, won: boolean, big: boolean) => void;
  /** ようかいに あたった分（画面の位置に数を出す） */
  onDamage: (x: number, y: number, n: number, crit: boolean) => void;
  onHp: (hp: number, hurt: boolean) => void;
  /** めをまわした。あなの中なら、画面のほうで島へ もどす */
  onFaint: () => void;
  /** あなの穴に とびこんだ */
  onDrop: () => void;
  onZone: (zone: ZoneId | null) => void;
  onMorning: () => void;
  onNight: (night: boolean) => void;
  /** となりの島へ 歩いて（泳いで・列車で）渡った。行けなければ false */
  onCross: (id: string) => boolean;
  /** 空から見ていて、ほかの島（雲で かくれた所なら null）を押した */
  onLand: (id: string | null, gx: number, gz: number) => void;
  /** しんかんせんに乗った・下りた */
  onRide: (on: boolean) => void;
  /** 「つる」で水面を押した。つれない所なら null */
  onCast: (spot: CastSpot | null) => void;
  /** 釣りの できごと */
  onFish: (step: FishStep) => void;
  /** 建てている現場の数が変わった */
  onWorks: (n: number) => void;
  /** 毎コマの終わり（画面の札の位置合わせ用） */
  onFrame: () => void;
}

const EYE = 1.55;
/** 歩いているときに手が届く長さ・ようかいに届く長さ */
const REACH = 6;
const ARM = 3.7;
/** かたなを持ったときの とどく長さと、ねらいの ひろさ（ラジアン）。つづけて ふる間の秒数 */
const BLADE = 4.9;
const WIDE = { poke: 0.16, tap: 0.62, button: 1.15 } as const;
const SLASH_S = 0.34;
/** ようかいが この近さに いる間は、かたなで 地面を ほらない */
const FOE_NEAR = 8;
const TAP_PX = 10;
const TAP_MS = 260;
/** ブロックを もったまま ひだりを おしつづけると、ほりはじめるまで（それより短ければ おく） */
const HOLD_MS = 520;
/** 1回軽く押したときに ほれる分（秒） */
const TAP_DIG = 0.4;
/** 昼と夜の長さ（秒）・空の色が変わる長さ */
const DAY = 480;
const NIGHT = 240;
const DUSK = 26;
/** 「よる」「ひる」を押したときの早送り（約2秒で空が変わる） */
const RUSH = 260;
/** 島を ひろげる・橋をかけるときに、せり上がる秒数 */
const RISE_S = 2.4;
/** 島のはしから これより近づいたら、となりの島を本物の形にしておく */
const NEAR = 44;
const MAX_SITES = 3;
/** げんきの回復 */
const REST = 5;
const HOME_VIEW: V3 = [PLAZA[0] + 0.5, SEA + 3, PLAZA[1] - 3];
const FAR_VIEW = 74;
/** 見わたすときの いちばん遠く */
const OVER_MAX = 430;
/** あかりの色。地下は場所ごとに、光る物の色へ寄せる */
const WARM: V3 = [1.16, 0.82, 0.48];
/** あなの 空気（色の番号と、のぼる速さ） */
const PIT_MOTES: Record<string, readonly [number, number]> = { iwa: [31, 0.1], kinoko: [22, 0.5], suishou: [31, 0.2], koori: [31, -0.5], momiji: [14, -0.5], shiro: [16, 0.3], oni: [16, 1.6], hoshi: [16, 0.15] };
/** 島をはなれている間に とっておく物 */
interface Isle { world: World; light: LightMap; me: V3; look: { yaw: number; pitch: number }; mobs: Mob[]; walkers: Actors['walkers']; zone: ZoneId | null; census: [Census, number, number] | null }
/** 道しるべの行き先 */
export interface PitGuide { p: V3; steps: number; what: 'foe' | 'stone' | 'exit' | 'shell' | 'nushi' | 'vent' }
const GLOWS: Record<ZoneId, V3> = { doukutsu: WARM, mizuumi: [0.72, 0.98, 1.06], kinoko: [0.52, 1.08, 1.0], suishou: [1.02, 0.72, 1.32], oni: [1.32, 0.58, 0.3] };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 島ごとの見た目の決まり */
export interface LandLook { home: boolean; animals: readonly (readonly [AnimalKind, number])[] | null; folk: { fur: number; face: TileName } | null }
interface Press { x: number; y: number; x0: number; y0: number; t: number; moved: boolean; digging: boolean; mouse: boolean; button: number; hard: boolean; /** マウスを留めるための クリック */ grab: boolean }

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
  /** 目の前で見せる魚と、うしろを暗くする幕 */
  private front: Buffer | null = null;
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
  readonly angler = new Angler(this.actors, s => this.ev.onFish(s));
  private tank = new Aquarium();
  private tankFish: TankFish[] = [];
  /** すいそうを数え直すまでの時間（0 なら、数え直さない） */
  private tankIn = 0;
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
  private hops = 0;
  /** はしる: 丸を はしまで・W を 2かい。rush は 見た目の いきおい（0〜1） */
  private stickRun = false;
  private dash = false;
  private lastW = 0;
  private running = false;
  private rush = 0;
  private dust = 0;
  private jumpHeld = false;

  // 道具と げんき
  private tool: Tool = 'dig';
  /** 「たたく」を押しつづけている・つぎに ふれるまで */
  private slashHeld = false;
  private slashIn = 0;
  private foeNear = false;
  private aimIn = 0;
  private aimAt: Aim = null;
  /** マウスが いまの島の上にある所（空から見ているときの わく用） */
  private hover: { x: number; y: number } | null = null;
  private wasLocked = false;
  private target3: { h: Hit; key: number; need: number; got: number; idle: number } | null = null;
  private crackStep = -1;
  private tick = 0;
  private rest = 0;
  private repeat = 0;
  private damage = 1;
  /** かたなの きょうか の力 */
  private might = { sweep: false, crit: false, drain: false };
  private torch = 0;
  private hpMax = HP_MAX;
  private homeLv = 0;
  private hp = HP_MAX;
  private mixes: readonly string[] = [];
  /** むげんの あな にいる間だけ */
  private pit: Pit | null = null;
  private pitOpen = false;
  private isle: Isle | null = null;
  /** しまじま（遠くの島・となりの島・列車） */
  readonly seas = new Seas();
  /** いまいる島: 家の島か・どうぶつ・よその国の人 */
  private land: LandLook = { home: true, animals: null, folk: null };
  /** 遠くへ飛んで来た島を細かく作っている間は、かるい形を見せておく */
  private veil = false;
  private risers: { list: Change[]; k: number; t: number }[] = [];
  private rider: string | null = null;
  private nearIn = 0;
  private flyLong = 0.9;
  private after: (() => void) | null = null;
  private field: { key: number; at: number; map: Uint16Array } | null = null;
  private heal = 0;
  private safe = 0;
  /** 糸を まいている指 */
  private reeling = -1;
  /** うみの そこ: 生きもの・泳ぐ速さ・いき・かぶとの力 */
  readonly reef = new Reef();
  private vel: V3 = [0, 0, 0];
  private sinkHeld = false;
  private air = 1;
  private gear = { air: 60, swift: false, net: false, calm: false };
  private act: SeaAct = 'net';
  private inVent = false;
  private low = false;
  /** ふね: のっている間だけ ある。dock は 岸で「ふねを だす」が 出ているか */
  private boat: Boat | null = null;
  private hasBoat = false;
  private dock = false;
  private dockIn = 0;
  private edgeTold = -1;
  private bed: V3 | null = null;
  private zone: ZoneId | null = null;
  private zoneIn = 0;
  private glow: V3 = [...WARM];
  private rule = { yokai: true, chapter: 0, boss: true, island: 'home' as Land['kind'], mine: false };
  private drill = false;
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
    this.front = kit.buffer();
    this.polesFresh = true;
    this.crackStep = -1;
    if (this.flag) kit.setFlag(this.flag);
    this.sendMixes();
    this.seas.forget();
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
  /** 別の世界へ移るとき: 前の形を消してから、近い順に作る */
  private swap(): void {
    for (const c of this.chunks) { c.solid.quads = 0; c.water.quads = 0; }
    this.all();
  }

  load(world: World, light: LightMap, flag: string, bed: V3 | null, land: LandLook): void {
    this.pit = null;
    this.isle = null;
    this.boat = null;
    this.surface();
    this.land = land;
    this.actors.folk = land.folk;
    this.risers = [];
    this.rider = null;
    this.sites = [];
    this.polesFresh = true;
    this.world = world.slice();
    this.light = light;
    this.shown = light;
    this.bed = bed;
    this.setFlag(flag);
    this.sendFloor();
    this.all();
    this.mobs.reset(this.world, land.animals);
    this.angler.end();
    this.tank.clear();
    this.tankIn = 0.01;
    this.hp = this.hpMax;
    this.look.yaw = Math.PI; // 山のほう
    this.wake();
    this.dropIn();
  }

  // ===== 釣りと すいそう =====

  /** すいそうに見せる魚（めずらしい順）。入る数だけ泳ぐ */
  setTankFish(list: TankFish[]): void { this.tankFish = list; this.tankIn = 0.01; }
  /** すいそうに入る魚の数 */
  get tankRoom(): number { return this.pit ? 0 : tankRoom(findTanks(this.world)); }
  /** 手に持つ つりざおの段（0 なら出さない） */
  setRod(tier: number): void { if (!this.angler.busy) this.angler.rod = tier; }
  /** なげる。空から見ているときは、近くの岸か ふねに 釣る人が出る */
  cast(spot: CastSpot, fish: Fish, wait: number, tier: number, plus: number): void {
    this.angler.start(spot, fish, wait, tier, plus, this.mode === 'orbit' ? this.bank(spot) : null, this.r);
    if (this.mode === 'orbit') { this.focus(spot.x - 0.5, spot.y + 1.2, spot.z - 0.5, this.aspect < 1 ? 14 : 11); this.pitch = Math.min(this.pitch, 0.5); }
  }
  hook(): void { this.angler.hook(); }
  reel(on: boolean): void { this.angler.pull = on; }
  endFishing(): void { this.angler.end(); }
  get fight(): Fight | null { return this.angler.phase === 'fight' ? this.angler.fight : null; }
  /** 水面の近くの、人が立てる岸 */
  private bank(s: CastSpot): V3 | null {
    let best: V3 | null = null;
    let near = 7.5;
    for (let x = Math.floor(s.x) - 7; x <= s.x + 7; x++) for (let z = Math.floor(s.z) - 7; z <= s.z + 7; z++) for (let y = Math.floor(s.y); y <= s.y + 3; y++) {
      if (x < 1 || z < 1 || x >= W - 1 || z >= D - 1) continue;
      const floor = heightAt(this.world, x, y - 1, z);
      if (floor < 0.5 || floor > 1 || heightAt(this.world, x, y, z) > 0 || heightAt(this.world, x, y + 1, z) > 0 || inWater(this.world, x + 0.5, y + 0.2, z + 0.5)) continue;
      const d = Math.hypot(x + 0.5 - s.x, z + 0.5 - s.z) + (y - s.y) * 0.4;
      if (d > 1.6 && d < near) { near = d; best = [x + 0.5, y - 1 + floor, z + 0.5]; }
    }
    return best;
  }
  /** 画面のその所の水面。水でなければ null */
  private water(px: number, py: number): CastSpot | null {
    const d = this.locked ? this.f : this.ray(px, py);
    const e = this.eye;
    const max = this.mode === 'walk' ? 15 : 260;
    const flat = SEA - 0.16;
    const toSea = d[1] < -0.004 && e[1] > flat ? (flat - e[1]) / d[1] : Infinity;
    const hit = raycast(this.world, e[0], e[1], e[2], d[0], d[1], d[2], max, true);
    const wet = hit ? BLOCK_BY_ID[hit.b] : undefined;
    if (hit && wet?.shape !== 'liquid' && hit.dist < toSea) return null;
    let [x, y, z] = [0, 0, 0];
    if (hit && wet?.shape === 'liquid' && !(hit.y === SEA - 1 && wet.key === 'mizu')) {
      y = hit.y;
      while (y + 1 < H && at(this.world, hit.x, y + 1, hit.z) === hit.b) y++;
      if (at(this.world, hit.x, y + 1, hit.z) !== AIR) return null;
      return this.deepAt(hit.x + 0.5, y + 0.875, hit.z + 0.5, wet.key === 'yogan', y);
    }
    if (toSea > max) return null;
    [x, y, z] = [e[0] + d[0] * toSea, flat, e[2] + d[2] * toSea];
    const [cx, cz] = [Math.floor(x), Math.floor(z)];
    const out = cx < 0 || cz < 0 || cx >= W || cz >= D;
    if (!out && BLOCK_BY_ID[at(this.world, cx, SEA - 1, cz)]?.key !== 'mizu') return null;
    if (out && this.seas.over(x, z)) return null;
    return out ? { x, y, z, lava: false, depth: 12, under: false } : this.deepAt(x, y, z, false, SEA - 1);
  }
  private deepAt(x: number, y: number, z: number, lava: boolean, top: number): CastSpot {
    const [cx, cz] = [Math.floor(x), Math.floor(z)];
    const key = lava ? 'yogan' : 'mizu';
    let depth = 0;
    while (top - depth > 0 && BLOCK_BY_ID[at(this.world, cx, top - depth, cz)]?.key === key) depth++;
    return { x, y, z, lava, depth, under: top < SEA - 3 && topOf(this.world, cx, cz) > top };
  }
  private look3(): AnglerView {
    const s = this.angler.spot;
    const p = this.mode === 'walk' || !s ? this.eye : [s.x, s.y + 1, s.z];
    const [x, y, z] = p.map(Math.floor);
    const i = x < 0 || z < 0 || x >= W || z >= D || y < 0 || y >= H ? -1 : idx(x, y, z);
    return { cam: { r: this.r, u: this.u, f: this.f }, eye: this.eye, walk: this.mode === 'walk', tanY: this.tanY, aspect: this.aspect, sky: i < 0 ? 1 : this.light.sky[i] / 15, lamp: i < 0 ? 0.3 : Math.max(0.3, this.light.lamp[i] / 15) };
  }

  // ===== しまじま =====

  /** 海図が変わった（島を見つけた・つないだ・移った） */
  setSea(lands: readonly SeaLand[], clouds: readonly [number, number][], links: Links, at: string, get: (id: string) => World | null): void {
    this.seas.set(lands, clouds, links, at, get);
    if (this.kit && !this.pit) { this.seas.floors(this.kit); this.sendFloor(); }
  }
  /** ほかの島の すがたが変わった */
  stale(id: string): void { this.seas.stale(id); }
  /** 見つけた島が、海の下から あらわれる */
  rise(id: string): void { if (!this.still) this.seas.rise(id); }

  /**
   * ほかの島へ移る。島の中の座標が変わるので、目や体の場所を ずらして、見えている景色は そのままにする。
   * walk なら その場で つづき（歩いて渡った）。そうでなければ、その島の広場まで飛んでいく。
   */
  move(id: string, world: World, light: LightMap, bed: V3 | null, land: LandLook, walked: boolean, lands: readonly SeaLand[]): void {
    const kit = this.kit;
    this.seas.lands = [...lands];
    this.angler.end();
    this.flush();
    for (const s of [...this.sites]) this.finish(s);
    const from = this.seas.at;
    const to = this.seas.land(id);
    const [ox, oz] = to ? this.seas.offset(to) : [0, 0];
    const near = this.seas.near;
    if (kit && !this.seas.hasFar(from)) this.seas.build(kit, this.scratch, from, this.world); else this.seas.stale(from);
    const old: Near = { id: from, world: this.world, light: this.light, chunks: this.chunks, dirty: this.dirty, ready: this.dirty.size === 0 };
    this.world = world.slice();
    this.light = light;
    this.shown = light;
    this.land = land;
    this.actors.folk = land.folk;
    this.actors.walkers = [];
    this.actors.clear();
    this.bed = bed;
    if (near?.id === id && near.ready && !near.old) {
      // となりを本物の形で持っていたら、入れかえるだけ
      this.chunks = near.chunks;
      this.dirty = near.dirty;
      this.seas.near = old;
      this.veil = false;
    } else {
      this.veil = this.seas.hasFar(id);
      this.dirty = new Set();
      this.swap();
      this.seas.near = null;
    }
    this.seas.at = id;
    // すいそうは島ごとに ちがう。前の島の魚を そのままの所に 出しておかない
    this.tank.clear();
    this.tankIn = 0.01;
    for (const p of [this.target, this.eye, this.fly.eye]) { p[0] -= ox; p[2] -= oz; }
    this.me.x -= ox;
    this.me.z -= oz;
    if (this.boat) {
      // ふねで となりの海へ入った。うかべない所なら、すぐ そばの水へ
      const b = this.boat;
      [b.x, b.z, b.drifts] = [b.x - ox, b.z - oz, []];
      if (!walked) this.unboat();
      else if (!floats(this.world, b.x, b.z)) { const q = berth(this.world, b.x, b.z, 10); if (q) [b.x, b.z] = q; }
    }
    if (this.goalTarget) { this.goalTarget[0] -= ox; this.goalTarget[2] -= oz; }
    this.target3 = null;
    this.mark = null;
    this.zone = null;
    this.shells = [];
    this.mobs.reset(this.world, land.animals);
    if (walked) return;
    const far = Math.hypot(ox, oz);
    if (this.mode === 'walk') {
      this.flyLong = clamp(far / 70, 0.9, 2.6);
      this.fly = { t: this.still ? 1 : 0, eye: [...this.eye], f: [...this.f] };
      this.look.yaw = Math.PI;
      this.wake();
    } else { this.wake(); this.visit(); }
  }
  /** いまいる島を、ほどよい大きさで見る */
  visit(): void {
    this.goalTarget = [...HOME_VIEW];
    this.goalDist = this.tallScreen() ? FAR_VIEW + 14 : FAR_VIEW;
    this.panned = false;
    if (this.pitch > 0.9) this.pitch = 0.74;
  }
  /** しまじまを 見わたす。to があれば、その島が まんなかに来るように */
  overview(to: { gx: number; gz: number } | null = null): void {
    if (this.mode === 'walk') this.setMode('orbit');
    // 島が ぜんぶ入る大きさで。遠くまで広がったら、いまいる島を まんなかにする
    const h = this.seas.here();
    const list = to ? [h, to] : this.seas.lands;
    const [xs, zs] = [list.map(l => l.gx - h.gx), list.map(l => l.gz - h.gz)];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    this.pitch = to ? 0.8 : 0.95;
    const [hw, hd] = [((x1 - x0) / 2 + 0.62) * W, ((z1 - z0) / 2 + 0.62) * D];
    const need = Math.max(hw / (this.tanY * this.aspect), (hd * Math.sin(this.pitch)) / this.tanY) + hd * Math.cos(this.pitch);
    const mid = need > OVER_MAX ? 0 : 1;
    this.goalTarget = [HOME_VIEW[0] + ((x0 + x1) / 2) * W * mid, HOME_VIEW[1], HOME_VIEW[2] + ((z0 + z1) / 2) * D * mid];
    this.goalDist = clamp(need, 150, OVER_MAX);
    this.yaw = Math.round(this.yaw / (Math.PI / 2)) * (Math.PI / 2);
  }
  isFar(): boolean { return this.mode === 'orbit' && this.dist > 118; }
  private tallScreen(): boolean { return this.canvas.clientWidth < this.canvas.clientHeight; }
  /** 島の名札を出す所（画面の px）。見えなければ null */
  landSpot(gx: number, gz: number): { x: number; y: number; far: number } | null {
    const h = this.seas.here();
    const p: V3 = [(gx - h.gx) * W + W / 2, SEA + 17, (gz - h.gz) * D + D / 2];
    const q = this.project(...p);
    return q && { ...q, far: Math.hypot(p[0] - this.eye[0], p[1] - this.eye[1], p[2] - this.eye[2]) };
  }

  /** せり上がりの途中の物を、ぜんぶ置く */
  private flush(): void {
    for (const r of this.risers) for (; r.k < r.list.length; r.k++) this.write(r.list[r.k]);
    this.risers = [];
  }
  /** 海から せり上がる: まんなかに近い物・低い物から順に */
  private raise(changes: readonly Change[]): void {
    const rank = (c: Change) => { const [x, y, z] = posOf(c.i); return Math.hypot(x - W / 2, z - D / 2) * 0.55 + y * 0.9; };
    this.risers.push({ list: [...changes].map(c => [rank(c), c] as const).sort((a, b) => a[0] - b[0]).map(q => q[1]), k: 0, t: 0 });
  }
  private rising(dt: number): void {
    for (const r of this.risers) {
      r.t += dt / RISE_S;
      const to = Math.min(r.list.length, Math.ceil(r.list.length * r.t));
      for (const k0 = r.k; r.k < to; r.k++) {
        const c = r.list[r.k];
        this.write(c);
        const [x, y, z] = posOf(c.i);
        if (y >= SEA - 1 && (r.k - k0) % 9 === 0) this.actors.puff(x + 0.5, Math.max(y, SEA) + 0.3, z + 0.5, r.k % 2 ? 31 : 18, 2, { spread: 1.2, up: 2.6, size: 0.24, life: 0.6, lit: 0.6 });
      }
    }
    const done = this.risers.filter(r => r.k >= r.list.length);
    if (!done.length) return;
    this.risers = this.risers.filter(r => r.k < r.list.length);
    if (this.risers.length) return;
    // 途中は 明るめに描いていたので、できあがりの明るさで描きなおす
    for (const r of done) for (const c of r.list) touchChunks(this.dirty, ...posOf(c.i));
    this.sendFloor();
    this.tankIn = 0.1;
  }

  // ----- しんかんせん -----
  riding(): boolean { return this.rider !== null; }
  private ride(dt: number): void {
    const arrived = this.seas.run(dt, this.rider);
    const t = this.seas.trains.find(q => q.key === this.rider);
    if (!this.rider) return;
    if (!t) { this.rider = null; this.ev.onRide(false); return; }
    const p = this.seas.place(t);
    const over = this.seas.over(p[0], p[2]);
    if (over && over.id !== this.seas.at) { this.cross(over.id); return; }
    if (this.mode === 'walk') { this.me.x = p[0]; this.me.y = p[1] + 1.1; this.me.z = p[2]; this.me.vy = 0; this.me.top = this.me.y; } else this.target = [p[0], p[1], p[2]];
    if (!arrived) return;
    this.rider = null;
    // となりの列に下りる
    if (this.mode === 'walk') this.stand(SIDES[t.side][0] ? [p[0], p[1] + 0.05, p[2] + 1] : [p[0] + 1, p[1] + 0.05, p[2]]);
    this.ev.onRide(false);
  }
  /** このコマが終わってから、となりの島へ移る。行けなければ 手前で止まる */
  private cross(id: string): void {
    this.after ??= () => {
      if (this.ev.onCross(id)) return;
      this.rider = null;
      this.me.x = clamp(this.me.x, 1, W - 1);
      this.me.z = clamp(this.me.z, 1, D - 1);
      if (this.boat) { this.boat.x = clamp(this.boat.x, 2, W - 2); this.boat.z = clamp(this.boat.z, 2, D - 2); this.boat.v = 0; }
      this.goalTarget = [clamp(this.target[0], 4, W - 4), this.target[1], clamp(this.target[2], 4, D - 4)];
    };
  }
  /** 歩いて出られる向き */
  private openSides(): number { return this.pit ? 0 : [0, 1, 2, 3].reduce((a, k) => a | (this.seas.beside(k) ? 1 << k : 0), 0); }
  /** すぐ となりの島を、本物の形で持っておく */
  private keepNear(dt: number): void {
    const kit = this.kit;
    if (!kit || (this.nearIn -= dt) > 0 || this.dirty.size) return;
    this.nearIn = 0.3;
    const p = this.mode === 'walk' ? [this.me.x, this.me.z] : [this.target[0], this.target[2]];
    if (this.mode === 'orbit' && this.dist > 80) return;
    const gaps = [W - p[0], D - p[1], p[0], p[1]];
    let best: string | null = null;
    let close = NEAR;
    gaps.forEach((g, k) => { const l = g < close ? this.seas.beside(k) : undefined; if (l) { close = g; best = l.id; } });
    if (best) this.seas.want(best, kit, CX * CY * CZ);
  }

  setFlag(flag: string): void {
    this.flag = flag;
    this.kit?.setFlag(flag);
  }

  /** まぜブロックの絵（番号の順の、まぜた印） */
  setMixes(codes: readonly string[]): void {
    if (codes === this.mixes) return;
    this.mixes = codes;
    this.sendMixes();
  }
  private sendMixes(): void {
    this.kit?.setTiles(this.mixes.flatMap((code, k) => (code ? [{ layer: LAYER[mixKey(k) as MixTile], d: drawMix(code) }] : [])));
  }

  // ===== むげんの あな =====

  /** あなの その かいへ入る（島は そのまま とっておく） */
  enterPit(pit: Pit, light: LightMap): void {
    if (!this.isle) {
      for (const s of [...this.sites]) this.finish(s);
      this.isle = { world: this.world, light: this.light, me: [this.me.x, this.me.y, this.me.z], look: { ...this.look }, mobs: this.mobs.list, walkers: this.actors.walkers, zone: this.zone, census: null };
      this.actors.walkers = [];
      this.hp = this.hpMax;
      this.ev.onHp(this.hp, false);
    }
    this.pit = pit;
    this.pitOpen = false;
    this.world = pit.world.slice();
    this.light = light;
    this.shown = light;
    this.field = null;
    this.target3 = null;
    this.mark = null;
    this.zone = null;
    this.mode = 'walk';
    this.fly.t = 1;
    this.glow = [...pit.theme.glow];
    this.pointers.clear();
    this.swap();
    this.mobs.enterPit(nextRune(pit) === undefined ? pit.foes : [], pit.floor, pit.world);
    this.stand([pit.start[0] + 0.5, pit.start[1] + 0.01, pit.start[2] + 0.5]);
    // 出口のほうを向いて はじめる
    this.openView(Math.atan2(pit.exit[0] - pit.start[0], pit.exit[2] - pit.start[2]));
    if (pit.ruin) this.look.pitch = 0.08;
    this.safe = 2;
    if (pit.sea) {
      this.reef.enter(pit as Dive);
      this.me.tall = 0.9;
      this.vel = [0, 0, 0];
      this.look.pitch = -0.24;
      this.air = this.gear.air;
      this.act = 'net';
      this.inVent = this.low = false;
      this.ev.onSea({ t: 'act', act: 'net' });
      this.ev.onSea({ t: 'air', low: false });
    } else this.surface();
  }
  /** 海から上がった（歩く体に もどす） */
  private surface(): void { this.reef.leave(); this.me.tall = 1.7; this.sinkHeld = false; }
  /** もぐりかぶと: いきの秒数と、きょうかの力 */
  setGear(g: { air: number; swift: boolean; net: boolean; calm: boolean }): void { this.gear = g; }
  /** のこりの いき（0〜1） */
  airLeft(): number { return Math.max(0, Math.min(1, this.air / this.gear.air)); }
  /** 島へ もどる。home なら、ふとんで めをさます */
  leavePit(home: boolean): void {
    const i = this.isle;
    if (!i) return;
    this.pit = null;
    this.isle = null;
    this.surface();
    this.world = i.world;
    this.light = i.light;
    this.shown = i.light;
    this.actors.walkers = i.walkers;
    this.mobs.list = i.mobs;
    this.mobs.shots = [];
    this.zone = i.zone;
    this.target3 = null;
    this.mark = null;
    this.pointers.clear();
    this.swap();
    this.sendFloor();
    this.stand(i.me);
    this.look = i.look;
    if (home) { this.wake(); this.unboat(); }
    this.hp = this.hpMax;
    this.ev.onHp(this.hp, false);
    if (i.census) this.syncPeople(...i.census);
    // もぐっている間に つれた魚・かわった島を、すいそうへ
    this.tankIn = 0.01;
  }
  private stand(p: V3): void {
    [this.me.x, this.me.y, this.me.z] = p;
    this.me.vy = 0;
    this.me.top = p[1];
    this.kick = { x: 0, z: 0 };
  }
  /** ふういんが とけた */
  openPit(): void { this.pitOpen = true; this.field = null; if (this.pit?.sea) this.reef.spin(); }
  inPit(): boolean { return !!this.pit; }
  /** つぎの めあて（ようかい・ほしいし・穴）への道しるべ */
  pitGuide(): PitGuide | null {
    const p = this.pit;
    if (!p) return null;
    if (p.sea) return this.seaGuide(p as Dive);
    const far = (q: readonly number[]) => Math.hypot(q[0] - this.me.x, (q[1] - this.me.y) * 2, q[2] - this.me.z);
    let what: PitGuide['what'] = 'exit';
    let goal: V3 | null = null;
    const rune = nextRune(p);
    if (rune !== undefined) { what = 'stone'; goal = runePosition(rune); }
    else if (this.pitOpen && p.ruin && !p.world[idx(...p.exit)]) {
      if (!p.world[p.ruin.secret]) return null;
      goal = posOf(p.ruin.secret);
    } else if (this.pitOpen) goal = [p.exit[0], p.exit[1], p.exit[2]];
    else if (p.goal === 'stones') {
      what = 'stone';
      const left = p.stones.filter(i => this.world[i] !== AIR).map(posOf).sort((a, b) => far(a) - far(b));
      goal = left[0] ?? null;
    } else {
      what = 'foe';
      const m = [...this.mobs.list].filter(q => isYokai(q.kind)).sort((a, b) => far([a.b.x, a.b.y, a.b.z]) - far([b.b.x, b.b.y, b.b.z]))[0];
      if (m) goal = [Math.floor(m.b.x), Math.floor(m.b.y), Math.floor(m.b.z)];
    }
    if (!goal) return null;
    const near = Math.round(Math.hypot(goal[0] + 0.5 - this.me.x, goal[2] + 0.5 - this.me.z));
    const straight: PitGuide = { p: goal, steps: near, what };
    if (near < (p.ruin ? 3 : 5)) return straight;
    // 遠いときは、部屋と道をたどって つぎに曲がる所を指す
    const key = idx(goal[0], goal[1], goal[2]);
    if (!this.field || (this.field.key !== key && this.time - this.field.at > 1.2)) {
      const map = pitField(this.world, goal, 3, !!p.ruin);
      this.field = { key, at: this.time, map };
    }
    const to = pitStep(this.field.map, [this.me.x, this.me.y, this.me.z], 7, p.ruin ? this.world : undefined);
    if (!to) return straight;
    const steps = p.ruin ? this.stepsTo(to) + this.field.map[idx(...to)] - 1 : near;
    return { p: to, steps, what };
  }

  /** 海の中の めあて。まっすぐ泳げるので、道は たどらない。いきが少ないときは、あわ */
  private seaGuide(p: Dive): PitGuide | null {
    const far = (q: readonly number[]) => Math.hypot(q[0] + 0.5 - this.me.x, q[1] + 0.5 - this.me.y, q[2] + 0.5 - this.me.z);
    const near = (list: V3[]): V3 | undefined => list.sort((a, b) => far(a) - far(b))[0];
    const to = (g: V3 | null | undefined, what: PitGuide['what']): PitGuide | null => (g ? { p: g, steps: Math.round(far(g)), what } : null);
    if (this.low && !this.inVent) return to(near(p.sea.vents.map(v => [v[0], v[1] + 1, v[2]] as V3)), 'vent');
    if (this.pitOpen) return to([p.exit[0], p.exit[1] + 1, p.exit[2]], 'exit');
    if (p.goal === 'nushi') { const b = this.reef.bossAt(); return to(b && [b[0] - 0.5, b[1], b[2] - 0.5], 'nushi'); }
    return to(near(p.sea.shells.filter(i => this.world[i] !== AIR).map(posOf)), 'shell');
  }

  /** fish は、島のまわりを泳ぐ魚のもと（ずかんの しゅるい） */
  syncPeople(c: Census, rank: number, fish = 0): void {
    if (this.isle) { this.isle.census = [c, rank, fish]; return; }
    this.people = c.people;
    this.actors.sync(this.world, c, rank, fish);
  }

  /** 島の変わった所を映す。build は、だいくさんが下から順に積んでいく */
  apply(style: string, changes: readonly Change[], light: LightMap, dirty: ReadonlySet<number>, pit = false): void {
    if (!!this.pit !== pit) {
      // あなに いる間の、島の変わり: とっておいた島のほうを書きかえる（もどったときに ぜんぶ作り直す）
      if (this.isle) { this.isle.light = light; for (const c of changes) this.isle.world[c.i] = c.to; }
      return;
    }
    this.light = light;
    for (const c of dirty) this.dirty.add(c);
    if (changes.length) this.flush();
    if (style === 'rise' && !this.still && changes.length > 6) { this.raise(changes); this.relume(); return; }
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
    const dungeon = this.pit;
    const gate = dungeon?.ruin?.gate;
    if (dungeon && gate && changes.some(c => c.i === gate[0])) {
      this.mobs.enterPit(dungeon.foes, dungeon.floor, this.world);
    }
    if (!pit) { this.sendFloor(); if (changes.length) this.tankIn = 0.4; } else if (changes.length) this.field = null;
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
    this.tankIn = 0.1;
  }

  private sendFloor(): void {
    if (!this.kit) return;
    this.kit.setFloor(floorOf(this.world, this.light), W, D);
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
      // ふとんが無ければ、屋根や木の下より 空の見える所から始める
      const d = Math.hypot(x - near[0], (y - near[1]) * 2, z - near[2]) + (!this.bed && topOf(this.world, x, z) > y ? 8 : 0);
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
      this.unboat();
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
  /** 左下の丸。run は、はしまで たおしたとき（はしる） */
  setStick(x: number, y: number, run = false): void { this.stick = { x, y }; this.stickRun = run; }
  /** ジャンプ（押している間は、水の中で上へ） */
  hop(on: boolean): void { if (on) this.jump = true; this.jumpHeld = on; }
  /** 海の中で 下へ */
  sink(on: boolean): void { this.sinkHeld = on; }

  setTool(t: Tool): void { this.tool = t; }
  /** 「たたく」ボタン・スペースの となり。押している間 つづけて ふる */
  slash(on: boolean): void { this.slashHeld = on; if (on && !this.paused) { this.slashIn = 0; this.swingAt(this.f, WIDE.button, true); } }
  setBoat(has: boolean): void { this.hasBoat = has; }
  /** かたなの段と、手に あかりを持っているか */
  setHands(katana: number, torch: boolean, plus = 0, might = this.might): void { this.damage = (DAMAGE[katana] ?? 1) * (katana ? power(plus) : 1); this.might = might; this.torch = torch ? 1 : 0; }
  /** げんきの上限と、いえの段（段が上がったら、その分 げんきになる） */
  setBody(hpMax: number, home: number): void {
    if (hpMax !== this.hpMax) { this.hp = Math.max(1, Math.min(hpMax, this.hp + Math.max(0, hpMax - this.hpMax))); this.hpMax = hpMax; this.ev.onHp(this.hp, false); }
    this.homeLv = home;
  }
  setBed(b: V3 | null): void { this.bed = b; }
  setRule(yokai: boolean, chapter: number, boss: boolean, island: Land['kind'], mine: boolean): void {
    this.rule = { yokai, chapter, boss, island, mine };
  }
  /** れんしゅうの間は、ようかいが いなくても かたなを ふる（ふつうは、そばに いなければ ほる） */
  setDrill(on: boolean): void { this.drill = on; }
  /** 歩く体の 場所と 向き・じぶんで 跳んだ回数（れんしゅうで、できたかを見る） */
  pose(): { x: number; z: number; yaw: number; hops: number; run: boolean } { return { x: this.me.x, z: this.me.z, yaw: this.look.yaw, hops: this.hops, run: this.running }; }
  setPaused(v: boolean): void {
    if (v === this.paused) return;
    this.paused = v;
    if (v) { this.wasLocked = this.locked; this.freeMouse(); this.stick = { x: 0, y: 0 }; this.keys.clear(); this.pointers.clear(); this.jumpHeld = this.slashHeld = false; } else if (this.wasLocked && this.mode === 'walk' && !this.ghostCells) {
      // 紙を とじたら、もういちど クリックしなくても つづきが できるように
      this.wasLocked = false;
      this.grabMouse();
    }
  }
  /** 食べて げんきになる */
  cure(n: number): void {
    this.hp = Math.min(this.hpMax, this.hp + n);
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
    // はしると、すこし 広く見える（いきおいが 出る）
    const fov = (this.aspect < 1 ? Math.min(1.65, 2 * Math.atan(Math.tan(wide / 2) / Math.max(0.55, this.aspect * 1.15))) : wide) * (this.mode === 'walk' && !this.still ? 1 + 0.1 * this.rush : 1);
    this.tanY = Math.tan(fov / 2);
    let yaw: number;
    let pitch: number;
    if (this.mode === 'walk') {
      yaw = this.look.yaw;
      pitch = this.look.pitch;
      const swing = this.still ? 0 : Math.sin(this.bob) * 0.045;
      this.eye = this.pit?.sea ? [this.me.x, this.me.y + 0.6 + (this.still ? 0 : Math.sin(this.time * 1.1) * 0.05), this.me.z] : [this.me.x, this.me.y + EYE + swing, this.me.z];
      if (this.boat && !this.pit) this.eye = this.fromBoat(yaw, pitch);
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
      const hop = this.flyLong > 1 ? Math.sin(t * Math.PI) * 26 : 0;
      this.eye = this.eye.map((v, k) => mix(this.fly.eye[k], v, t) + (k === 1 ? hop : 0)) as V3;
      const d = this.f.map((v, k) => mix(this.fly.f[k], v, t));
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      this.f = [d[0] / l, d[1] / l, d[2] / l];
      const q = Math.hypot(this.f[0], this.f[2]) || 1;
      this.r = [-this.f[2] / q, 0, this.f[0] / q];
    }
    const { f, r } = this;
    this.u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    this.vp = mul(perspective(fov, this.aspect, this.mode === 'walk' ? 0.06 : 0.5, 2400), view(this.eye, this.f, this.r, this.u));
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

  /** 歩いている人（体と重なる所には 置かない）。空から見ているときは null */
  stander(): Stander | null {
    const b = this.me;
    return this.mode === 'walk' ? { x: b.x, y: b.y, z: b.z, half: b.half, tall: b.tall, yaw: this.look.yaw } : null;
  }

  // ===== 指・マウス・キー =====

  private on<K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void, opt?: AddEventListenerOptions): void {
    el.addEventListener(type, fn as EventListener, opt);
    this.offs.push(() => el.removeEventListener(type, fn as EventListener, opt));
  }

  /** マウスを画面の中央に留めて、動かすだけで見まわせるようにしているか */
  private get locked(): boolean { return document.pointerLockElement === this.canvas; }
  private grabMouse(): void { try { void (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* 使えない所では、引きずって見まわす */ } }
  private freeMouse(): void { if (this.locked) document.exitPointerLock(); }

  private listen(): void {
    const c = this.canvas;
    this.on(c, 'pointerdown', e => {
      if (this.paused) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* 合成の操作では取れないことがある */ }
      const mouse = e.pointerType === 'mouse';
      const grab = mouse && this.mode === 'walk' && !this.ghostCells && !this.locked;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false, digging: false, mouse, button: e.button, hard: false, grab });
      this.pinch = 0;
      // かかったら 押した しゅんかんに。ひきあいの間は、画面のどこを押しつづけても まく
      if (this.angler.phase === 'bite') this.angler.hook();
      if (this.angler.phase === 'fight') { this.angler.pull = true; this.reeling = e.pointerId; return; }
      this.goalTarget = null;
      if (this.pointers.size > 1 && this.mode === 'orbit') for (const p of this.pointers.values()) p.moved = true;
      if (this.locked) {
        this.repeat = 0;
        if (e.button === 1) { e.preventDefault(); this.takeSame(); return; }
        // マウスでは、押した しゅんかんに かたなを ふる
        if (e.button === 0 && this.tool !== 'fish' && !this.pit?.sea && !this.onBoat() && this.foeAt(this.f, this.tool === 'sword' ? WIDE.tap : WIDE.poke)) { this.swingAt(this.f, this.tool === 'sword' ? WIDE.tap : WIDE.poke, false); this.pointers.get(e.pointerId)!.digging = true; }
      } else if (grab) this.grabMouse();
    });
    this.on(c, 'pointermove', e => {
      if (this.locked) {
        this.look.yaw -= e.movementX * 0.0026;
        this.look.pitch = clamp(this.look.pitch - e.movementY * 0.0026, -1.5, 1.5);
        return;
      }
      const p = this.pointers.get(e.pointerId);
      this.hover = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      // ほっている指は、動かすと ほる所が変わる
      if (p.digging || this.reeling === e.pointerId) return;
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
      if (this.reeling === e.pointerId) { this.reeling = -1; this.angler.pull = false; this.pinch = 0; return; }
      this.pinch = 0;
      if (!p || p.moved || p.digging || e.type === 'pointercancel' || performance.now() - p.t > (this.tool === 'place' ? HOLD_MS : TAP_MS + 140)) return;
      // マウスを留めるための 1回めの クリックでは、なにも こわさない
      if ((p.grab && this.locked) || p.button === 1) return;
      // ひだりクリックは、手に もっている物を つかう（ブロックなら おく）。みぎクリックは、いつでも おく
      if (this.locked || (p.mouse && p.button === 2)) this.tap(e.clientX, e.clientY, p.button === 2 ? 'place' : this.tool);
      else this.tap(e.clientX, e.clientY, this.tool);
    };
    this.on(c, 'pointerup', up);
    this.on(c, 'pointercancel', up);
    this.on(c, 'wheel', e => { if (this.mode === 'orbit') { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.0032)); } }, { passive: false });
    this.on(c, 'pointerleave', () => { this.hover = null; });
    this.on(c, 'mousedown', e => { if (e.button === 1) e.preventDefault(); });
    this.on(c, 'contextmenu', e => e.preventDefault());
    this.on(c, 'webglcontextlost' as 'click', e => { e.preventDefault(); this.kit = null; });
    this.on(c, 'webglcontextrestored' as 'click', () => this.boot());
    this.on(window, 'keydown', e => {
      if (this.paused || isTyping(e.target) || isChord(e)) return;
      const k = keyOf(e);
      if (k === 'space' || k.startsWith('arrow')) e.preventDefault();
      if (k === 'space' && !e.repeat) {
        // つりの間は、スペースでも あわせて まける
        if (this.angler.phase === 'bite') this.angler.hook();
        if (this.angler.phase === 'fight') this.angler.pull = true;
        else if (this.angler.busy) this.angler.hook();
        else if (this.mode === 'walk') { this.jump = true; this.jumpHeld = true; }
      }
      // W（まえ）を つづけて 2かい おすと、はなすまで はしる
      if ((k === 'w' || k === 'arrowup') && !e.repeat) { if (e.timeStamp - this.lastW < 320) this.dash = true; this.lastW = e.timeStamp; }
      this.keys.add(k);
    });
    this.on(window, 'keyup', e => { const k = keyOf(e); this.keys.delete(k); if (k === 'space') { this.jumpHeld = false; if (this.reeling < 0) this.angler.pull = false; } });
    this.on(window, 'blur', () => { this.keys.clear(); this.pointers.clear(); this.jumpHeld = false; this.slashHeld = false; this.reeling = -1; this.angler.pull = false; });
  }

  private zoom(k: number): void {
    this.goalDist = 0;
    this.dist = clamp(this.dist * k, 7, this.seas.lands.length > 1 || this.seas.clouds.length ? 460 : 130);
  }
  /** 空から見ているとき: WASD・やじるしで 見る所を動かす */
  private slide(dt: number): void {
    if (this.paused || !this.keys.size) return;
    const k = this.keys;
    const x = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const y = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    if (!x && !y) return;
    const v = dt * (this.canvas.clientHeight || 600) * (k.has('shift') ? 1.4 : 0.7);
    this.goalTarget = null;
    this.pan(-x * v, y * v);
  }
  private pan(dx: number, dy: number): void {
    const k = (this.dist * this.tanY * 2) / (this.canvas.clientHeight || 1);
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    // となりに島があれば、その上まで動かせる
    let [x0, x1, z0, z1] = [0, W, 0, D];
    if (!this.pit) for (const l of this.seas.lands) { const [ox, oz] = this.seas.offset(l); x0 = Math.min(x0, ox); x1 = Math.max(x1, ox + W); z0 = Math.min(z0, oz); z1 = Math.max(z1, oz + D); }
    this.target[0] = clamp(this.target[0] - dx * k * c - dy * k * s, x0, x1);
    this.target[2] = clamp(this.target[2] + dx * k * s - dy * k * c, z0, z1);
    this.panned = true;
  }

  /** 画面のその所（マウスを留めているときは、まんなか）から見える物 */
  private see(px: number, py: number): { d: V3; hit: Hit | null; max: number } {
    const d = this.locked ? this.f : this.ray(px, py);
    const max = this.mode === 'walk' ? REACH : 260;
    return { d, max, hit: raycast(this.world, this.eye[0], this.eye[1], this.eye[2], d[0], d[1], d[2], max) };
  }

  /** 置くときの ねらい。とどく所に なにも無ければ（まっすぐ 前を見ているとき）、すこし前の じめん */
  private aimPut(d: V3, hit: Hit | null): Hit | null {
    if (hit || this.mode !== 'walk' || d[1] > 0.4) return hit;
    const l = Math.hypot(d[0], d[2]) || 1;
    for (const r of [2.4, 1.5]) {
      const h = raycast(this.world, this.eye[0] + d[0] / l * r, this.eye[1], this.eye[2] + d[2] / l * r, 0, -1, 0, 5);
      if (h?.ny === 1) return h;
    }
    return null;
  }
  /** 目の前の じめんの、画面での 場所（指で「ここ」と さす） */
  ahead(): { x: number; y: number } | null {
    const h = this.aimPut([this.f[0], Math.min(this.f[1], 0), this.f[2]], null);
    return h ? this.project(h.x + 0.5, h.y + 1, h.z + 0.5) : null;
  }

  private tap(px: number, py: number, tool: Tool): void {
    // 釣っている間は、画面のどこを押しても 釣りの操作
    if (this.angler.busy) { this.angler.hook(); return; }
    if (this.pit?.sea) { this.seaTap(px, py); return; }
    if (this.tool === 'fish' && !this.ghostCells && !this.isFar()) { this.ev.onCast(this.pit ? null : this.water(px, py)); return; }
    const { d, hit, max } = this.see(px, py);
    if (this.boat && !this.pit) { if (hit && hit.y >= SEA - 1 && Math.hypot(hit.x + 0.5 - this.boat.x, hit.z + 0.5 - this.boat.z) < 6) this.land2(hit.x + 0.5, hit.z + 0.5); return; }
    if (this.ghostCells) { if (hit) this.ev.onPlace(hit); return; }
    const reach = hit ? hit.dist + 0.4 : max;
    // 建てている所を押すと、だいくさんが急ぐ
    if (this.sites.length) {
      const [x, y, z] = hit ? [hit.x, hit.y, hit.z] : [-1, -1, -1];
      const s = this.sites.find(q => q.covers(x, y, z)) ?? (this.mode === 'orbit' && hit ? this.sites.find(q => Math.hypot((q.box.x0 + q.box.x1) / 2 - x, (q.box.z0 + q.box.z1) / 2 - z) < 7) : undefined);
      if (s) { s.hurry(); this.ev.onSwing(false); return; }
    }
    if (tool === 'sword' && this.bladeTarget(d)) return;
    const mob = this.mobs.pick(this.eye, d, Math.min(reach, this.mode === 'walk' ? ARM + 0.6 : 999));
    if (mob && !isYokai(mob.kind)) { this.ev.onPet(mob.kind, this.mobs.pet(mob, this.actors)); return; }
    if (mob || (tool !== 'place' && this.foeAt(d, this.tool === 'sword' ? WIDE.tap : WIDE.poke))) { this.swingAt(d, this.tool === 'sword' ? WIDE.tap : WIDE.poke, false, mob); return; }
    const seen = this.seas.trains.length ? this.seas.pick(this.eye, d, Math.min(reach, this.mode === 'walk' ? 14 : 999)) : null;
    const train = seen ?? (hit && BLOCK_BY_ID[hit.b]?.key === 'senro' ? this.seas.onRail(hit.x, hit.z) : null);
    if (train && !this.rider) {
      this.rider = train.key;
      this.seas.board(train, !seen);
      if (this.mode === 'walk') { this.flyLong = 0.7; this.fly = { t: this.still ? 1 : 0, eye: [...this.eye], f: [...this.f] }; }
      this.ev.onRide(true);
      return;
    }
    if (this.mode === 'orbit' && (!hit || this.isFar())) {
      // ほかの島を押した: 海の高さで、どの島の上かを見る
      const t = d[1] < -0.01 ? (SEA + 2 - this.eye[1]) / d[1] : 0;
      if (t > 0) {
        const [x, z] = [this.eye[0] + d[0] * t, this.eye[2] + d[2] * t];
        const l = this.seas.over(x, z);
        const h = this.seas.here();
        const [gx, gz] = [h.gx + Math.floor(x / W), h.gz + Math.floor(z / D)];
        if (l && (l.id !== this.seas.at || this.isFar())) { this.ev.onLand(l.id, gx, gz); return; }
        if (!l && this.isFar() && this.seas.clouds.some(q => q[0] === gx && q[1] === gz)) { this.ev.onLand(null, gx, gz); return; }
      }
      if (this.isFar()) return;
    }
    const who = this.actors.pick(this.world, this.eye, d, reach);
    if (who) {
      who.talk = 3.2;
      const p = this.actors.placeOf(who, this.world);
      who.yaw = Math.atan2(this.eye[0] - p[0], this.eye[2] - p[2]);
      this.ev.onWalker(who.k, who.kind);
      return;
    }
    if (!hit && tool === 'place' && this.mode === 'walk') { this.ev.onPlace(this.aimPut(d, null)); return; }
    if (!hit) { if (tool === 'sword') this.swingAt(d, WIDE.tap, false); else this.ev.onSwing(false); return; }
    if (BLOCK_BY_ID[hit.b]?.use && this.ev.onUse(hit)) return;
    if (tool === 'place') this.ev.onPlace(hit);
    else if (tool === 'sword' && (this.foeNear || this.drill)) this.swingAt(d, WIDE.tap, false);
    else this.digAt(hit, TAP_DIG, true);
  }

  // ===== うみの そこ =====

  /** 押した所: 貝・たからばこ → ぬし → 魚（あみ）→ ほる */
  private seaTap(px: number, py: number): void {
    const { d, hit } = this.see(px, py);
    if (hit && BLOCK_BY_ID[hit.b]?.use) { this.ev.onSea({ t: 'open', x: hit.x, y: hit.y, z: hit.z }); return; }
    if (!this.reef.bossShy && this.reef.bossFar(this.eye) < 4.2) { const b = this.reef.bossAt()!; const q = [b[0] - this.eye[0], b[1] - this.eye[1], b[2] - this.eye[2]]; if (q[0] * d[0] + q[1] * d[1] + q[2] * d[2] > 0) { this.touch(); return; } }
    if (this.reef.sees(this.eye, d, this.gear.net, 0.8)) { this.net(d); return; }
    if (hit) this.digAt(hit, TAP_DIG, true); else this.net(d);
  }
  private net(d: V3): void { if (this.reef.resting) this.ev.onSea({ t: 'scoop', fish: this.reef.scoop(this.eye, d, this.gear.net) }); }
  private touch(): void {
    const b = this.reef.bossAt();
    if (!b || this.reef.bossShy || this.pitOpen) return;
    this.reef.tickle();
    this.ev.onSea({ t: 'touch', at: this.project(b[0], b[1] + 1, b[2]) });
  }
  /** 手の とどく 貝か たからばこ */
  private inReach(): { i: number; act: SeaAct } | null {
    const s = this.pit?.sea;
    if (!s) return null;
    let best: { i: number; act: SeaAct } | null = null;
    let near = 4.6;
    for (const i of [...s.shells, s.chest]) {
      const use = BLOCK_BY_ID[this.world[i]]?.use;
      if (!use) continue;
      const [x, y, z] = posOf(i);
      const q = [x + 0.5 - this.eye[0], y + 0.4 - this.eye[1], z + 0.5 - this.eye[2]];
      const d = Math.hypot(q[0], q[1], q[2]);
      if (d < near && (d < 2.2 || q[0] * this.f[0] + q[1] * this.f[1] + q[2] * this.f[2] > d * 0.35)) { near = d; best = { i, act: use === 'chest' ? 'chest' : 'shell' }; }
    }
    return best;
  }
  /** 大きなボタン: いま いちばん したいこと */
  doAct(): void {
    if (!this.pit?.sea || this.paused) return;
    const r = this.inReach();
    if (r) { const [x, y, z] = posOf(r.i); this.ev.onSea({ t: 'open', x, y, z }); } else if (this.act === 'touch') this.touch(); else this.net(this.f);
  }
  /** 貝を ひらいた・ごほうびが出た（あわと きらめき） */
  popShell(x: number, y: number, z: number): void {
    this.reef.blow(x + 0.5, y + 0.6, z + 0.5, 26);
    this.actors.puff(x + 0.5, y + 0.7, z + 0.5, 31, 16, { drag: true, spread: 1.5, up: 1.6, size: 0.09, life: 0.9 });
    this.actors.puff(x + 0.5, y + 0.7, z + 0.5, 10, 10, { drag: true, spread: 1.2, up: 1.2, size: 0.09, life: 0.9 });
  }

  private swim(dt: number): void {
    const p = this.pit as Dive;
    const k = this.keys;
    let mx = this.stick.x + (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let my = this.stick.y + (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    const up = (this.jumpHeld ? 1 : 0) - (this.sinkHeld || k.has('shift') || k.has('c') ? 1 : 0);
    const top = swimSpeed(this.gear.swift);
    const [s, c, cp, sp] = [Math.sin(this.look.yaw), Math.cos(this.look.yaw), Math.cos(this.look.pitch), Math.sin(this.look.pitch)];
    const want = [(s * cp * my - c * mx) * top, (sp * my + up * 0.75) * top, (c * cp * my + s * mx) * top];
    const ease = 1 - Math.exp(-dt * 3.4);
    for (let q = 0; q < 3; q++) this.vel[q] += (want[q] - this.vel[q]) * ease;
    const b = this.me;
    const out = [p.exit[0] + 0.5 - b.x, p.exit[1] + 0.6 - b.y, p.exit[2] + 0.5 - b.z];
    const off = Math.hypot(out[0], out[1], out[2]);
    // ひらいた うずしおは、近くまで来ると すいこむ
    if (this.pitOpen && off < 7) for (let q = 0; q < 3; q++) this.vel[q] += (out[q] / off) * dt * 22;
    swimBody(this.world, b, this.vel, dt);
    this.jump = false;
    if (this.pitOpen && Math.hypot(out[0], out[2]) < WHIRL_R && b.y < p.exit[1] + 4) { this.after ??= () => this.ev.onDrop(); return; }
    // いき
    const vent = this.reef.inVent(b.x, b.y, b.z);
    if (vent !== this.inVent) { this.inVent = vent; this.ev.onSea({ t: 'vent', on: vent }); }
    this.air = Math.min(this.gear.air, this.air + (vent ? this.gear.air * VENT_RATE : -1) * dt);
    this.safe = Math.max(0, this.safe - dt);
    const hit = this.reef.update(dt, this.eye, Math.hypot(...this.vel));
    if (hit && this.safe <= 0) {
      this.safe = 1.6;
      this.air -= this.gear.air * BUMP[hit] * (this.gear.calm ? BUMP.calm : 1);
      this.vel = [-this.f[0] * 7, 2.5, -this.f[2] * 7];
      this.reef.blow(this.eye[0] + this.f[0], this.eye[1], this.eye[2] + this.f[2], 30, 1.2);
      this.ev.onSea({ t: 'bump', kind: hit });
    }
    const low = this.air < Math.max(this.gear.air * 0.3, Math.min(12, this.gear.air * 0.5));
    if (low !== this.low) { this.low = low; this.ev.onSea({ t: 'air', low }); }
    if (this.air <= 0) { this.after ??= () => this.ev.onFaint(); return; }
    if (!this.reef.bossShy && !this.pitOpen && this.reef.bossFar(this.eye) < 1) this.touch();
    const act: SeaAct = this.inReach()?.act ?? (!this.pitOpen && !this.reef.bossShy && this.reef.bossFar(this.eye) < 3.6 ? 'touch' : 'net');
    if (act !== this.act) { this.act = act; this.ev.onSea({ t: 'act', act }); }
  }

  /**
   * ねらいの近くにいる ようかい。ゆびの先が すこし ずれていても当たるように、向きの差が wide までの いちばん近い1ぴき。
   * かべの むこうは たたけない。
   */
  private foeAt(d: V3, wide: number): Mob | null {
    if (this.mode !== 'walk' || (this.pit?.sea ?? false)) return null;
    let best: Mob | null = null;
    let low = Infinity;
    for (const m of this.mobs.list) {
      if (!isYokai(m.kind)) continue;
      const y = clamp(this.eye[1], m.b.y + 0.2, m.b.y + m.b.tall);
      const q = [m.b.x - this.eye[0], y - this.eye[1], m.b.z - this.eye[2]];
      const l = Math.hypot(q[0], q[1], q[2]) || 1e-3;
      const gap = l - m.b.half;
      if (gap > BLADE) continue;
      const turn = Math.acos(clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l, -1, 1));
      if (gap > 0.6 && turn > wide + Math.atan2(m.b.half, l)) continue;
      const wall = raycast(this.world, this.eye[0], this.eye[1], this.eye[2], q[0] / l, q[1] / l, q[2] / l, gap);
      if (wall && BLOCK_BY_ID[wall.b]?.shape === 'cube') continue;
      const score = turn * 2 + gap * 0.25;
      if (score < low) { low = score; best = m; }
    }
    return best;
  }
  /** 刀で直接ねらったときだけ。ようかいへの範囲攻撃に動物や住人を巻きこまない */
  private bladeTarget(d: V3): boolean {
    if (this.tool !== 'sword' || !this.rule.mine || this.pit || this.drill || this.mode !== 'walk' || this.onBoat()) return false;
    const wall = raycast(this.world, ...this.eye, ...d, BLADE);
    const limit = wall?.dist ?? BLADE;
    const animal = this.mobs.pick(this.eye, d, limit);
    if (animal && isYokai(animal.kind)) return false;
    const person = this.actors.pick(this.world, this.eye, d, limit);
    if (!animal && person?.kind !== 'person') return false;
    if (this.slashIn > 0) return true;
    this.slashIn = SLASH_S;
    this.ev.onSwing(true);
    if (animal && !isYokai(animal.kind)) {
      this.mobs.list = this.mobs.list.filter(m => m !== animal);
      this.actors.dropMeat(animal.b.x, animal.b.y, animal.b.z);
      this.ev.onHunt(animal.kind);
    } else if (person) {
      this.actors.surprise(person, this.world);
      this.ev.onSurprise(person.k);
    }
    return true;
  }
  /** 手をふる。近くの ようかいに当たる。turn なら、そちらへ すこし 向きなおす */
  private swingAt(d: V3, wide: number, turn: boolean, sure: Mob | null = null): void {
    const m = sure ?? this.foeAt(d, wide);
    if (!m && this.bladeTarget(d)) return;
    this.slashIn = SLASH_S;
    this.ev.onSwing(true);
    if (!m) return;
    if (turn) {
      const to = Math.atan2(m.b.x - this.eye[0], m.b.z - this.eye[2]);
      const gap = Math.atan2(Math.sin(to - this.look.yaw), Math.cos(to - this.look.yaw));
      this.look.yaw += gap * 0.6;
    }
    this.strike(m);
  }
  /** 見ている物と 同じブロックを、手に持つ（マウスの まんなかのボタン） */
  private takeSame(): void { const { hit } = this.see(0, 0); if (hit) this.ev.onSame(hit); }
  /** ようかいが 近いか・まんなかに なにが あるか。画面の ボタンと 印のため */
  private sense(dt: number): void {
    if ((this.aimIn -= dt) > 0) return;
    this.aimIn = 0.12;
    const on = this.mode === 'walk' && !this.pit?.sea && !this.onBoat() && !this.angler.busy;
    const near = on && this.mobs.list.some(m => isYokai(m.kind) && Math.hypot(m.b.x - this.me.x, m.b.y - this.me.y, m.b.z - this.me.z) < FOE_NEAR);
    if (near !== this.foeNear) { this.foeNear = near; this.ev.onFoe(near); }
    let aim: Aim = null;
    if (on && this.locked) {
      if (near && this.foeAt(this.f, this.tool === 'sword' ? WIDE.tap : WIDE.poke)) aim = 'foe';
      else { const { hit } = this.see(0, 0); if (hit && BLOCK_BY_ID[hit.b]?.use) aim = 'use'; }
    }
    if (aim !== this.aimAt) { this.aimAt = aim; this.ev.onAim(aim); }
  }

  /** ようかいをたたく。きょうかの力で、まわりにも あたる・かいしんの いちげき・かつと げんきが もどる */
  private strike(first: Mob): void {
    const c = this.ctx();
    const near = this.might.sweep ? this.mobs.list.filter(m => m !== first && isYokai(m.kind) && Math.hypot(m.b.x - first.b.x, m.b.z - first.b.z) < 2.8 && Math.abs(m.b.y - first.b.y) < 2.5) : [];
    for (const m of [first, ...near]) {
      const kind = m.kind as YokaiKind;
      const crit = this.might.crit && Math.random() < CRIT.chance;
      const dmg = this.damage * (crit ? CRIT.mul : 1) * (m === first ? 1 : 0.6);
      const was = m.hp;
      const big = m.size > 1;
      const at = this.project(m.b.x, m.b.y + m.b.tall + 0.2, m.b.z);
      const shown = this.mobs.effect(m, dmg);
      const won = this.mobs.strike(c, m, dmg, this.me.x, this.me.z);
      if (m.hp < was && at) this.ev.onDamage(at.x, at.y, shown, crit);
      if (won && this.might.drain && this.hp < this.hpMax) { this.hp++; this.ev.onHp(this.hp, false); }
      this.ev.onStrike(kind, won, big);
    }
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
    this.slashIn = Math.max(0, this.slashIn - dt);
    if (this.slashHeld && this.slashIn <= 0) this.swingAt(this.f, WIDE.button, true);
    let busy = false;
    const now = performance.now();
    for (const p of this.pointers.values()) {
      if (this.ghostCells || this.isFar() || (p.moved && !this.locked)) continue;
      const right = p.button === 2;
      if (now - p.t < (!this.locked || p.grab ? TAP_MS : this.tool === 'place' && !right ? HOLD_MS : 60)) continue;
      if (this.locked && right) {
        // 右ボタンを押しつづけると、つづけて置く
        if ((this.repeat -= dt) > 0) continue;
        this.repeat = 0.26;
        const { d, hit } = this.see(p.x, p.y);
        const put = this.aimPut(d, hit);
        if (put && now - p.t > TAP_MS) { p.digging = true; this.ev.onPlace(put); }
        continue;
      }
      if (right || (!this.locked && this.tool !== 'dig' && this.tool !== 'sword') || p.button === 1 || p.hard) continue;
      {
        // ようかいの上で 押しつづけたら、つづけて たたく
        const d = this.locked ? this.f : this.ray(p.x, p.y);
        const wide = this.tool === 'sword' ? WIDE.tap : WIDE.poke;
        if (!p.digging && this.bladeTarget(d)) { p.digging = p.hard = true; continue; }
        if (this.foeAt(d, wide)) { p.digging = true; busy = true; if (this.slashIn <= 0) this.swingAt(d, wide, false); continue; }
        if (this.tool === 'sword' && (this.foeNear || this.drill)) { busy = true; if (p.digging || now - p.t > TAP_MS) { p.digging = true; if (this.slashIn <= 0) this.swingAt(d, wide, false); } continue; }
      }
      if (!p.digging) {
        const { d, hit, max } = this.see(p.x, p.y);
        // 生きものの上では ほらない
        if (!hit || this.mobs.pick(this.eye, d, Math.min(hit.dist, max))) continue;
        // 遺跡では少し長めのクリックも「押す」。離す前に採掘に切り替えない
        if (this.pit?.ruin && BLOCK_BY_ID[hit.b]?.use) {
          p.digging = true;
          p.hard = true;
          this.ev.onUse(hit);
          continue;
        }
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
      w: this.world, light: this.light, night: this.isNight(), ...this.rule, pit: !!this.pit, home: this.land.home,
      me: this.mode === 'walk' && !this.ghostCells ? this.me : null, hit: (n, x, z) => this.hurt(this.pit ? hurtAt(this.pit.floor, this.homeLv, n) : n, x, z), fx: this.actors,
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
    if (this.hp <= 0 && this.pit) {
      // あなの中: このコマが終わってから、島へ もどす
      this.after ??= () => this.ev.onFaint();
    } else if (this.hp <= 0) {
      // めをまわして、ふとんで めをさます（持ち物はなくならない）
      this.ev.onFaint();
      this.mobs.list = this.mobs.list.filter(m => !isYokai(m.kind));
      this.hp = this.hpMax;
      this.kick = { x: 0, z: 0 };
      this.wake();
      this.safe = 3;
      this.ev.onHp(this.hp, false);
    }
  }

  // ===== ふね =====

  onBoat(): boolean { return !!this.boat && !this.pit; }
  /** ふねを だして のる・岸に おりる */
  useBoat(): void {
    if (this.pit || this.mode !== 'walk' || this.rider || this.angler.busy) return;
    if (this.boat) { if (!this.land2(this.boat.x + Math.sin(this.boat.yaw) * 1.6, this.boat.z + Math.cos(this.boat.yaw) * 1.6, 7)) this.unboat(); return; }
    const p = berth(this.world, this.me.x + this.f[0] * 1.5, this.me.z + this.f[2] * 1.5, 5.5);
    if (!p) return;
    this.glide(0.75);
    this.boat = new Boat(p[0], p[1], Math.atan2(p[0] - this.me.x, p[1] - this.me.z));
    this.look.yaw = this.boat.yaw;
    this.look.pitch = -0.3;
    this.edgeTold = -1;
    this.stand([p[0], SEA, p[1]]);
    this.actors.puff(p[0], SEA, p[1], 31, 26, { drag: true, spread: 2.6, up: 2.2, size: 0.13, life: 0.7 });
    this.ev.onBoat({ t: 'on' });
  }
  /** 目の場所を、いまの所から なめらかに うつす */
  private glide(long: number): void { this.flyLong = long; this.fly = { t: this.still ? 1 : 0, eye: [...this.eye], f: [...this.f] }; }
  /** その所に近い岸へ 下りる */
  private land2(x: number, z: number, far = 4.4): boolean {
    const p = shore(this.world, x, z, far);
    if (!p || !this.boat) return false;
    this.glide(0.6);
    this.stand(p);
    this.unboat();
    return true;
  }
  private unboat(): void { if (!this.boat) return; this.boat = null; this.dock = false; this.dockIn = 0.2; this.ev.onBoat({ t: 'off' }); }
  /** ふねに のっているときの目: うしろの すこし上から。つりをするときは、へさきに立つ */
  private fromBoat(yaw: number, pitch: number): V3 {
    const b = this.boat!;
    const sway = this.still ? 0 : b.bob(this.time);
    if (this.tool === 'fish' || this.angler.busy) return [b.x + Math.sin(b.yaw) * 1.35, SEA + 1.72 + sway, b.z + Math.cos(b.yaw) * 1.35];
    const c = Math.cos(pitch);
    const f = [Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c];
    let eye: V3 = [b.x, SEA + 2, b.z];
    for (let d = 0.4; d <= 7.2; d += 0.4) {
      const p: V3 = [b.x - f[0] * d, Math.max(SEA + 1.1, SEA + 2 - f[1] * d + d * 0.1), b.z - f[2] * d];
      if (d > 2 && heightAt(this.world, Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2])) > 0) break;
      eye = p;
    }
    return eye;
  }
  private row(dt: number): void {
    const b = this.boat!;
    const k = this.keys;
    const mx = this.stick.x + (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const my = this.stick.y + (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const [s, c] = [Math.sin(this.look.yaw), Math.cos(this.look.yaw)];
    const was = b.yaw;
    const got = b.update(this.world, dt, s * my - c * mx, c * my + s * mx, side => !!this.seas.beside(side));
    // かじを きった分だけ、目も ゆっくり ついていく
    if (Math.abs(mx) > 0.2 && !this.pointers.size) this.look.yaw += (b.yaw - was) * 0.55;
    [this.me.x, this.me.y, this.me.z] = [b.x, SEA, b.z];
    this.me.vy = 0;
    this.me.top = SEA;
    this.safe = Math.max(this.safe, 0.6);
    this.jump = false;
    if (got) { this.actors.puff(got.x, SEA + 0.6, got.z, 16, 18, { drag: true, spread: 1.8, up: 1.8, size: 0.13 }); this.ev.onBoat({ t: 'pick', kind: got.kind }); }
    if (b.x < 0 || b.z < 0 || b.x >= W || b.z >= D) { const l = this.seas.over(b.x, b.z); if (l) this.cross(l.id); }
    if (b.push > 0.45) { b.push = 0; const w = Math.hypot(mx, my) || 1; this.land2(b.x + ((s * my - c * mx) / w) * 1.8, b.z + ((c * my + s * mx) / w) * 1.8, 2.8); }
    if (b.edge < 0) { if (b.x > 8 && b.z > 8 && b.x < W - 8 && b.z < D - 8) this.edgeTold = -1; } else if (b.edge !== this.edgeTold) {
      this.edgeTold = b.edge;
      const h = this.seas.here();
      const [gx, gz] = [h.gx + SIDES[b.edge][0], h.gz + SIDES[b.edge][1]];
      this.ev.onBoat({ t: 'edge', gx, gz, cloud: this.seas.clouds.some(q => q[0] === gx && q[1] === gz) });
    }
  }
  /** 岸に いるとき、ふねを だせるか */
  private moor(dt: number): void {
    if ((this.dockIn -= dt) > 0) return;
    this.dockIn = 0.3;
    const b = this.me;
    const on = this.hasBoat && b.y < SEA + 4 && b.y > SEA - 4 && !!berth(this.world, b.x + this.f[0] * 1.5, b.z + this.f[2] * 1.5, 5.5);
    if (on !== this.dock) { this.dock = on; this.ev.onBoat({ t: 'near', on }); }
  }

  private walk(dt: number): void {
    const k = this.keys;
    let mx = this.stick.x + (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let my = this.stick.y + (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    const b = this.me;
    // はしる: Shift・W を 2かい・左下の丸を はしまで。うしろへは はしれない
    if (my <= 0.1) this.dash = false;
    this.running = !b.wet && !b.climb && my > 0.1 && (k.has('shift') || this.dash || this.stickRun);
    this.rush += ((this.running ? 1 : 0) - this.rush) * Math.min(1, dt * 7);
    if (this.running && b.ground && !this.still && (this.dust -= dt) <= 0) {
      this.dust = 0.2;
      const [gx, gy, gz] = [Math.floor(b.x), Math.floor(b.y - 0.1), Math.floor(b.z)];
      this.actors.burst(this.world, gx, gy, gz, at(this.world, gx, gy, gz), this.light, 2);
    }
    const speed = b.wet ? 2.8 : this.running ? 7.2 : 4.7;
    const s = Math.sin(this.look.yaw);
    const c = Math.cos(this.look.yaw);
    const dx = (s * my - c * mx) * speed + this.kick.x;
    const dz = (c * my + s * mx) * speed + this.kick.z;
    const slow = Math.exp(-dt * 6);
    this.kick.x *= slow;
    this.kick.z *= slow;
    // 水の中: 下を向いて進むともぐる。ジャンプを押している間は上へ
    const lift = this.jumpHeld ? 1 : b.wet && my > 0.3 && this.look.pitch < -0.55 ? -1 : b.climb && my > 0.3 && this.look.pitch < -0.7 ? -1 : 0;
    if (this.jump && (b.ground || b.wet)) this.hops++;
    const { fell } = moveBody(this.world, b, dx * dt, dz * dt, dt, { jump: this.jump, lift, open: this.openSides() });
    this.jump = false;
    if (!this.pit && (b.x < 0 || b.z < 0 || b.x >= W || b.z >= D)) { const l2 = this.seas.over(b.x, b.z); if (l2) this.cross(l2.id); }
    if (b.ground && l > 0.1) this.bob += dt * speed * 2.1;
    if (this.pit) { if (b.y <= PIT_DROP + 0.6) { this.after ??= () => this.ev.onDrop(); return; } } else if (fell > 5) this.hurt(Math.min(6, Math.floor((fell - 3.5) / 1.6)), b.x + 0.01, b.z);
    if (inLava(this.world, b.x, b.y + 0.2, b.z) && this.safe <= 0) { this.hurt(3, b.x - s, b.z - c); b.vy = 8; }
    if (b.y < -4) this.wake();
    this.safe = Math.max(0, this.safe - dt);
    this.heal += dt;
    if (this.heal > REST) { this.heal = 0; if (this.hp < this.hpMax) { this.hp++; this.ev.onHp(this.hp, false); } }
    if (!this.pit && (this.zoneIn -= dt) <= 0) {
      this.zoneIn = 0.4;
      const z = this.land.home ? zoneAt(this.world, b.x, b.y, b.z) : null;
      if (z !== this.zone) { this.zone = z; this.ev.onZone(z); }
    }
    this.motes(dt);
    if (!this.pit) this.moor(dt);
  }
  /** 地下の空気: きのこの胞子・すいしょうの光・おにの しろの火の粉 */
  private motes(dt: number): void {
    if (this.still || !(this.zone || this.pit) || Math.random() > dt * 9) return;
    const a = Math.random() * 6.28;
    const r = 2 + Math.random() * 7;
    const [color, up] = ({ kinoko: [22, 0.5], suishou: [31, 0.2], oni: [16, 1.6], mizuumi: [18, 0.2], doukutsu: [28, 0] } as const)[this.zone ?? 'doukutsu'];
    if (this.pit) {
      const [k, v] = PIT_MOTES[this.pit.theme.id] ?? [31, 0.1];
      this.actors.puff(this.me.x + Math.cos(a) * r, this.me.y + 0.4 + Math.random() * 3, this.me.z + Math.sin(a) * r, k, 1, { drag: true, spread: 0.4, up: v, size: 0.05, life: 2.6, lit: 2 });
      return;
    }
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
    this.fly.t = Math.min(1, this.fly.t + dt / this.flyLong);
    if (this.fly.t >= 1) this.flyLong = 0.9;
    // 時間がたつ（昼 8分・夜 4分）。早送りの間は 90 倍
    const was = this.isNight();
    if (!this.pit && (!this.paused || this.rushTo)) this.clock += dt * (this.rushTo ? RUSH : 1);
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
    if (this.mode === 'walk') { if (!this.paused && this.fly.t > 0.5 && !this.rider && !this.angler.busy) { if (this.pit?.sea) this.swim(dt); else if (this.onBoat()) this.row(dt); else this.walk(dt); } } else {
      const k = 1 - Math.exp(-dt * 3.2);
      this.slide(dt);
      if (this.goalDist > 0) { this.dist += (this.goalDist - this.dist) * k; if (Math.abs(this.goalDist - this.dist) < 0.1) this.goalDist = 0; }
      const g = this.goalTarget;
      if (g) {
        for (let q = 0; q < 3; q++) this.target[q] += (g[q] - this.target[q]) * k;
        if (Math.hypot(g[0] - this.target[0], g[2] - this.target[2]) < 0.1) this.goalTarget = null;
      } else if (!this.pointers.size && !this.isFar() && (this.target[0] < 0 || this.target[2] < 0 || this.target[0] >= W || this.target[2] >= D)) {
        // 見ている所が となりの島に入ったら、そちらへ移る。海の上なら もどる
        const l = this.seas.over(this.target[0], this.target[2]);
        if (l && l.id !== this.seas.at) this.cross(l.id); else this.goalTarget = [clamp(this.target[0], 6, W - 6), this.target[1], clamp(this.target[2], 6, D - 6)];
      }
    }
    if (!this.paused) {
      if (this.tool !== 'fish' && !this.onBoat()) this.work(dt);
      this.angler.update(dt);
      this.sense(dt);
      if (this.angler.busy) this.safe = Math.max(this.safe, 0.6);
      if (!this.still || this.mode === 'walk') this.mobs.update(dt, this.ctx());
    }
    if (this.risers.length) this.rising(dt);
    if (!this.pit && this.kit) {
      if (!this.paused || this.rider) this.ride(dt);
      this.seas.work(this.kit, this.scratch, dt, this.eye);
      this.keepNear(dt);
    }
    if (!this.pit && this.tankIn > 0 && (this.tankIn -= dt) <= 0) { this.tankIn = 0; this.tank.set(this.world, findTanks(this.world), this.tankFish); }
    if (!this.pit && !this.still) this.tank.update(dt, this.actors, this.eye);
    if (this.shells.length) this.burstShells(dt);
    if (this.mark && (this.mark.t -= dt) <= 0) this.mark = null;
    this.actors.update(dt, this.world, night, this.still);
    const f = this.after;
    this.after = null;
    f?.();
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
      meshChunk(this.scratch, this.scratchW, this.world, this.shown, Math.floor(best / (CY * CZ)), cy, cz, this.risers.length ? 0.62 : 0);
      const ch = this.chunks[best];
      kit.upload(ch.solid, this.scratch);
      kit.upload(ch.water, this.scratchW);
      ch.sunny = this.scratch.sunny || this.scratchW.sunny;
      this.dirty.delete(best);
      if (performance.now() - t0 > ms) return;
    }
    this.veil = false;
    // 手があいたら、となりの島の本物の形も作っておく
    const n = this.seas.near;
    if (!n || this.pit) return;
    for (const c of n.dirty) {
      const cy = c % CY;
      const cz = Math.floor(c / CY) % CZ;
      meshChunk(this.scratch, this.scratchW, n.world, n.light, Math.floor(c / (CY * CZ)), cy, cz);
      const ch = n.chunks[c];
      kit.upload(ch.solid, this.scratch);
      kit.upload(ch.water, this.scratchW);
      ch.sunny = this.scratch.sunny || this.scratchW.sunny;
      n.dirty.delete(c);
      if (performance.now() - t0 > ms) return;
    }
    n.ready = true;
  }

  private render(all = false): void {
    const kit = this.kit;
    if (!kit || !this.moving || !this.ghost || !this.crackBuf || !this.poles || !this.front) return;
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
    this.actors.draw(this.crew, this.world, this.shown, time, this.mode === 'walk' ? this.eye : null);
    this.mobs.draw(this.crew, this.shown, time, this.mode === 'walk' ? this.look.yaw : this.yaw + Math.PI);
    for (const s of this.sites) s.draw(this.crew, this.light, time);
    const sight = this.look3();
    this.angler.draw(this.crew, sight, time);
    this.reef.draw(this.crew, this.shown, time, sight.cam, this.eye);
    if (this.onBoat()) this.boat!.draw(this.crew, time, this.tool !== 'fish' && !this.angler.busy);
    if (!this.pit) {
      this.actors.drawFireflies(this.crew, time, this.eye);
      this.tank.draw(this.crew, this.light, time, this.eye);
      this.seas.drawTrains(this.crew);
      if (this.mode === 'orbit' && this.dist > 84) this.seas.drawClouds(this.crew, time);
    }
    if (this.mark) this.outline(this.mark.x, this.mark.y, this.mark.z);
    else {
      // マウスのときは、いま ねらっている ブロックに ほそい わくを付ける
      const over = this.paused || this.ghostCells || this.angler.busy || this.pit?.sea || this.onBoat() || this.tool === 'fish' ? null : this.locked ? (this.aimAt === 'foe' ? null : this.see(0, 0).hit) : this.mode === 'orbit' && this.hover && !this.pointers.size && !this.isFar() ? this.see(this.hover.x, this.hover.y).hit : null;
      // ブロックを もっているときは、置かれる所に わくを出す（きん = おける、あか = おけない）
      const put = this.tool === 'place' && !this.target3 && this.aimAt !== 'use' && this.aimAt !== 'foe' ? this.putAim(over) : null;
      if (put) this.outline(put.x, put.y, put.z, this.mode === 'orbit' ? 1.1 : 0.8, put.no ? 2 : 16);
      else if (over) this.outline(over.x, over.y, over.z, this.mode === 'orbit' ? 0.7 : 0.3, 1);
    }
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

    const sea = this.pit?.sea;
    // 目が水の中なら、青くかすむ
    const under = inWater(this.world, this.eye[0], this.eye[1], this.eye[2]) && !(Math.floor(this.eye[1]) === SEA - 1 && this.eye[1] % 1 > 0.84);
    const fog: [number, number, number, number] = under ? [mix(0.03, 0.12, this.day), mix(0.12, 0.40, this.day), mix(0.24, 0.56, this.day), 13] : sea ? [...sea.look.fog, viewOf(sea)] : this.pit ? [...this.pit.theme.fog, 30] : [0, 0, 0, 0];
    const upper: [number, number, number, number] = sea ? [...sea.look.up, 1] : [0, 0, 0, 0];
    const hand = this.mode === 'walk' ? (sea ? 0.98 - sea.look.sun * 0.62 : this.torch ? 0.96 : this.pit ? 0.56 : this.zone ? 0.42 : 0.12) : 0;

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
    const tint = this.pit ? this.pit.theme.glow : this.mode === 'walk' && this.zone ? GLOWS[this.zone] : WARM;
    this.glow = this.glow.map((v, k) => v + (mix(WARM[k], tint[k], 0.75) - v) * 0.04) as V3;
    gl.uniform3fv(b.u('uGlow'), this.glow);
    gl.uniform1f(b.u('uDim'), sea ? 0.05 + (1 - sea.look.sun) * 0.13 : this.pit ? 0.17 : 0);
    gl.uniform4fv(b.u('uUp'), upper);
    gl.uniform2f(b.u('uSun'), sea?.look.sun ?? 0, time);
    const haze: [number, number] = this.mode === 'orbit' ? [90 + this.dist, 300 + this.dist * 2.2] : [90, 330];
    gl.uniform2fv(b.u('uHaze'), haze);
    gl.uniform3f(b.u('uOff'), 0, 0, 0);
    const seen: Chunk[] = [];
    if (!this.veil || this.pit) for (let cx = 0; cx < CX; cx++) for (let cz = 0; cz < CZ; cz++) for (let cy = 0; cy < CY; cy++) {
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
    const wet: { ch: Chunk; ox: number; oz: number }[] = [];
    if (!this.pit) this.seas.draw(kit, this.planes, this.veil, (x, y, z) => gl.uniform3f(b.u('uOff'), x, y, z), (n, ox, oz) => {
      for (let cx = 0; cx < CX; cx++) for (let cz = 0; cz < CZ; cz++) for (let cy = 0; cy < CY; cy++) {
        const ch = n.chunks[chunkOf(cx * CHUNK, cy * CHUNK, cz * CHUNK)];
        if ((!ch.solid.quads && !ch.water.quads) || !ch.sunny || !boxSeen(this.planes, ox + cx * CHUNK, cy * CHUNK, oz + cz * CHUNK, CHUNK)) continue;
        if (ch.water.quads) wet.push({ ch, ox, oz });
        kit.draw(ch.solid);
      }
    });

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
    gl.uniform4fv(s.u('uUp'), upper);
    gl.uniform2f(s.u('uSeaSun'), sea?.look.sun ?? 0, time);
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
    for (const q of wet) { gl.uniform3f(b.u('uOff'), q.ox, 0, q.oz); kit.draw(q.ch.water); }
    gl.uniform3f(b.u('uOff'), 0, 0, 0);

    if (!this.pit) this.drawSea(kit, fog, haze);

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

    // 魚の かがやき（足し算で重ねる）
    this.crew.reset();
    if (!this.pit) this.tank.drawLight(this.crew, sight.cam, this.light, time, this.eye);
    this.angler.drawLight(this.crew, sight, time);
    this.reef.drawLight(this.crew, this.shown, time, sight.cam, this.eye);
    if (this.crew.quads && this.beam) this.shine(kit, this.beam);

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
    if (this.angler.front) this.showFish(kit, this.front, sight, time);
    gl.depthMask(true);
    gl.bindVertexArray(null);
  }
  private shine(kit: Kit, b: Buffer): void {
    const { gl } = kit;
    kit.upload(b, this.crew, true);
    gl.useProgram(kit.block.p);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.uniform1f(kit.block.u('uAlpha'), 1);
    gl.uniform4f(kit.block.u('uFog'), 0, 0, 0, 0);
    gl.uniform4f(kit.block.u('uTint'), 0, 0, 0, 0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    kit.draw(b);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  /** つれた魚を、うしろを暗くして 目の前に大きく見せる */
  private showFish(kit: Kit, b: Buffer, v: AnglerView, time: number): void {
    const { gl } = kit;
    const u = kit.block.u;
    gl.useProgram(kit.block.p);
    // 暗い幕（目の前いっぱいの板）
    this.crew.reset();
    const [w, h, far] = [this.tanY * this.aspect * 9.6, this.tanY * 9.6, 9];
    for (const [a, q] of [[-w, -h], [w, -h], [w, h], [-w, h]]) {
      const p = [0, 1, 2].map(k => this.eye[k] + this.f[k] * far + this.r[k] * a + this.u[k] * q);
      this.crew.v(p[0], p[1], p[2], 0.5 / 16, 0.5 / 16, -LAYER.pal - 1, 1, 0, 3);
    }
    kit.upload(b, this.crew, true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.uniform4f(u('uFog'), 0, 0, 0, 0);
    gl.uniform4f(u('uTint'), 0.03, 0.07, 0.15, 1);
    gl.uniform1f(u('uAlpha'), this.angler.dim);
    kit.draw(b);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.uniform4f(u('uTint'), 0, 0, 0, 0);
    gl.uniform1f(u('uAlpha'), 1);
    gl.uniform1f(u('uDay'), 1);
    this.crew.reset();
    this.angler.drawFront(this.crew, v, time);
    kit.upload(b, this.crew, true);
    kit.draw(b);
    this.crew.reset();
    this.angler.drawFrontLight(this.crew, v, time);
    if (this.crew.quads) this.shine(kit, b);
  }

  private drawSea(kit: Kit, fog: readonly number[], haze: [number, number]): void {
    const { gl } = kit;
    const e = kit.sea;
    gl.useProgram(e.p);
    gl.bindVertexArray(kit.empty);
    gl.uniformMatrix4fv(e.u('uVP'), false, this.vp);
    gl.uniform1f(e.u('uY'), SEA - 0.16);
    gl.uniform2f(e.u('uC'), this.eye[0], this.eye[2]);
    gl.uniform2fv(e.u('uHaze'), haze);
    gl.uniform3fv(e.u('uEye'), this.eye);
    gl.uniform1f(e.u('uDay'), this.day);
    gl.uniform1f(e.u('uT'), this.time);
    gl.uniform1i(e.u('uFloor'), 1);
    gl.uniform2f(e.u('uSize'), W, D);
    gl.uniform4fv(e.u('uFog'), fog);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** ほっているブロックを包む、ひびの絵 */
  private crackBox(h: Hit): void {
    const def = BLOCK_BY_ID[h.b];
    const tall = def?.shape === 'parts' || def?.shape === 'fence' ? Math.max(2, Math.min(16, Math.max(...(def.parts ?? []).map(p => p.box[4])))) : 16;
    const q = -LAYER.hibi - 1;
    boxFaces(this.crew, h.x, h.y, h.z, [-0.06, -0.06, -0.06, 16.06, tall + 0.06, 16.06], q, q, 1, 1);
  }

  private putAim(over: Hit | null): { x: number; y: number; z: number; no: unknown } | null {
    if (this.paused || this.ghostCells || this.angler.busy || this.pit || this.onBoat() || this.isFar() || !(this.locked || this.hover)) return null;
    const h = over ?? this.aimPut(this.locked ? this.f : this.ray(this.hover!.x, this.hover!.y), null);
    return h && this.ev.spot(h);
  }

  private outline(x: number, y: number, z: number, t = 0.7, color = 13): void {
    const a = -0.4;
    const b = 16.4;
    const L = -LAYER.pal - 1;
    const seg = (q: readonly [number, number, number, number, number, number]) => {
      const from = this.crew.n;
      boxFaces(this.crew, x, y, z, q, L, L, 1, 1);
      // 単色（PAL の 13 番）にする
      for (let k = from; k < this.crew.n; k += 9) { this.crew.data[k + 3] = (color % 16 + 0.5) / 16; this.crew.data[k + 4] = (Math.floor(color / 16) + 0.5) / 16; }
    };
    for (const p of [a, b]) for (const q of [a, b]) {
      seg([a, p - t / 2, q - t / 2, b, p + t / 2, q + t / 2]);
      seg([p - t / 2, a, q - t / 2, p + t / 2, b, q + t / 2]);
      seg([p - t / 2, q - t / 2, a, p + t / 2, q + t / 2, b]);
    }
  }

  /** 島の写真（タイトルの札に使う） */
  photo(w: number, h: number): string {
    // あなの中からは島が写らないので、前の写真を そのまま使ってもらう
    if (!this.kit || this.pit) return '';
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
    this.flush();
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
