// くにづくり: 動物と ようかいの動きと絵。数や強さは game/kuni/creatures.ts。
// 動物は島をのんびり歩く。ようかいは暗い所や島の地下に出て、種類ごとに とっしん・回り込み・遠距離弾などの違いを見せる。
import { SEA, W, D, H, PLAZA, ZONES, at, idx, inWorld, topOf, zoneAt } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import { BLOCK_BY_ID } from '../../../game/kuni/blocks';
import type { LightMap } from '../../../game/kuni/light';
import { ANIMALS, BOSS_GUARD, NIGHT_FROM, PET_REST, YOKAI, isBoss, isYokai } from '../../../game/kuni/creatures';
import type { AnimalKind, MobKind, YokaiKind } from '../../../game/kuni/creatures';
import { REGIONS } from '../../../game/kuni/caverns';
import type { Land } from '../../../game/kuni/sea';
import type { Foe } from '../../../game/kuni/pit';
import { foeHp } from '../../../game/kuni/mugen';
import { bumps, heightAt, inWater, moveBody, newBody, seatBody } from './body';
import type { Body } from './body';
import { drawPerson, part } from './actors';
import type { Actors, Pose } from './actors';
import type { Mesh } from './mesher';

export type MobAct = 'idle' | 'charge' | 'dash' | 'aim';

export interface Mob {
  id: number;
  kind: MobKind;
  b: Body;
  yaw: number;
  hp: number;
  max: number;
  /** 体の大きさの倍（あなの 大きな ようかい） */
  size: number;
  /** たたかれて光っている間 */
  hurt: number;
  /** はじかれる速さ */
  kx: number; kz: number;
  /** 歩く／待つの残り */
  go: number;
  wait: number;
  /** 足のふり */
  phase: number;
  /** つぎに たたく（物をくれる）までの間・ふりかぶっている間 */
  cool: number;
  wind: number;
  /** おおおに・おに: 目を回している間・跳んでいるか */
  dizzy: number;
  leap: boolean;
  /** 種類ごとの動き（ため・とっしん・ねらい）と残り秒数 */
  act: MobAct;
  actT: number;
  /** 回り込みの左右（1 / -1）・わざの待ち時間・とっしん中の当て済み・ぬしの交互わざ */
  side: number;
  skill: number;
  didHit: boolean;
  alt: number;
}

export interface Shot {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  grav: number;
  r: number;
  hit: number;
  life: number;
  /** 外側と芯の色番号（textures.PAL） */
  outer: number;
  core: number;
}

export interface MobCtx {
  w: World;
  light: LightMap;
  night: boolean;
  /** むげんの あな の中（ようかいは はじめから いて、消えない。空の光も関係ない） */
  pit: boolean;
  /** 家の島か（地下の場所は、家の島にだけある） */
  home: boolean;
  /** いまいる島の種類（地下で出る ようかいの顔ぶれに使う） */
  island?: Land['kind'];
  /** 自分の島（友だちになった島）か */
  mine?: boolean;
  /** ようかいを出すか・いまの章・おおおにがまだいるか */
  yokai: boolean;
  chapter: number;
  boss: boolean;
  /** 歩いている人（空から見ているときは null） */
  me: Body | null;
  hit: (n: number, fromX: number, fromZ: number) => void;
  fx: Actors;
}

const SIZE: Record<MobKind, readonly [number, number]> = {
  tori: [0.2, 0.7], pengin: [0.24, 0.8], kani: [0.3, 0.42], tanuki: [0.28, 0.62], ushi: [0.42, 1.2], hitsuji: [0.4, 1.1], shika: [0.32, 1.3], usagi: [0.18, 0.5],
  kasa: [0.32, 1.4], chochin: [0.34, 1.1], oni: [0.36, 1.75], oni_ao: [0.36, 1.75], ooni: [0.8, 3.4],
  hitodama: [0.26, 0.9], kappa: [0.34, 1.35], nurikabe: [0.62, 2.1], gasha: [0.8, 3.5],
};
const FLOATS = new Set<MobKind>(['chochin', 'hitodama']);
const FAR = 36;
let nextId = 1;

const lampAt = (l: LightMap, x: number, y: number, z: number, map: 'sky' | 'lamp') => (x < 0 || z < 0 || x >= W || z >= D || y < 0 || y >= H ? 0 : l[map][idx(x, y, z)]);

/** その点に固いブロックがあるか（壁を貫通しない判定に使う） */
const solidPoint = (w: World, x: number, y: number, z: number): boolean => {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  if (!inWorld(ix, iy, iz)) return true;
  const h = heightAt(w, ix, iy, iz);
  return h > 0 && y < iy + h;
};

/** 2点の間に固い壁や床があるか */
const blocked = (w: World, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return false;
  const steps = Math.ceil(dist / 0.2);
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    if (solidPoint(w, x0 + dx * t, y0 + dy * t, z0 + dz * t)) return true;
  }
  return false;
};

/** 海面より下で、上に不透明な屋根がある地下か */
const underRoof = (w: World, x: number, y: number, z: number): boolean => {
  if (y >= SEA - 1) return false;
  const [a, c] = [Math.floor(x), Math.floor(z)];
  for (let k = Math.floor(y) + 2; k < H; k++) if (BLOCK_BY_ID[at(w, a, k, c)]?.opaque) return true;
  return false;
};

export class Mobs {
  list: Mob[] = [];
  shots: Shot[] = [];
  private spawnIn = 3;

  private make(kind: MobKind, x: number, y: number, z: number, size = 1, hp = isYokai(kind) ? YOKAI[kind].hp : 1): Mob {
    const [half, tall] = SIZE[kind];
    const m: Mob = {
      id: nextId++, kind, size, max: hp,
      b: newBody(x + 0.5, y + 0.02, z + 0.5, Math.min(0.9, half * size), tall * size),
      yaw: Math.random() * 6.28, hp, hurt: 0, kx: 0, kz: 0, go: 0, wait: Math.random() * 3, phase: 0,
      cool: 0, wind: 0, dizzy: 0, leap: false,
      act: 'idle', actT: 0, side: Math.random() < 0.5 ? 1 : -1, skill: 0.9 + Math.random() * 0.9, didHit: false, alt: 0,
    };
    this.list.push(m);
    return m;
  }

  /** 空室にイベントの ようかい か 救出どうぶつを1体出す */
  public encounter(kind: MobKind, x: number, y: number, z: number, w: World): void {
    const m = this.make(kind, x, y, z);
    if (!seatBody(w, m.b)) this.list.pop();
  }

  /** 島を開いたとき: 動物を草の上に置く。kinds が無ければ家の島の動物 */
  reset(w: World, kinds: readonly (readonly [AnimalKind, number])[] | null = null): void {
    this.list = [];
    this.shots = [];
    this.spawnIn = 3;
    for (const [k, count] of kinds ?? (Object.keys(ANIMALS) as AnimalKind[]).map((q): [AnimalKind, number] => [q, ANIMALS[q].n])) {
      for (let n = 0, tries = 0; n < count && tries < 400; tries++) {
        const r = 7 + Math.random() * (k === 'shika' ? 26 : 17);
        const q = Math.random() * 6.28;
        const x = Math.floor(PLAZA[0] + Math.cos(q) * r);
        const z = Math.floor(PLAZA[1] + Math.sin(q) * r);
        if (x < 3 || z < 3 || x >= W - 3 || z >= D - 3) continue;
        const y = topOf(w, x, z);
        const def = BLOCK_BY_ID[at(w, x, y, z)];
        if (y < SEA || y > SEA + 9 || !(def?.key === 'kusa' || def?.shape === 'cross' || (kinds && def?.shape === 'cube' && def.cat === 'shizen' && def.by))) continue;
        this.make(k, x, def.shape === 'cross' ? y : y + 1, z);
        n++;
      }
    }
  }

  /** むげんの あな に入ったとき: その かいの ようかいを置く */
  enterPit(foes: readonly Foe[], floor: number, w: World): void {
    this.list = [];
    this.shots = [];
    for (const f of foes) {
      const boss = isBoss(f.kind);
      // 島の おおおに より早く勝てるように、あなの ぬし は半分の げんき
      const m = this.make(f.kind, f.x, f.y, f.z, f.big && !boss ? 1.45 : 1, foeHp(floor, YOKAI[f.kind].hp * (boss ? 0.5 : f.big ? 2.6 : 1)));
      if (seatBody(w, m.b)) continue;
      // 大きな体の入る所が無ければ、ふつうの大きさで
      [m.b.half, m.b.tall] = SIZE[f.kind];
      m.size = 1;
      seatBody(w, m.b);
    }
  }

  /** 暗い床や島の地下をさがして ようかいを出す */
  private spawn(c: MobCtx, me: Body): void {
    if (c.mine === false) return;
    const zone = c.home ? zoneAt(c.w, me.x, me.y, me.z) : null;
    const cave = zone !== null || (!c.home && underRoof(c.w, me.x, me.y, me.z));
    if (!cave && (!c.night || c.chapter < NIGHT_FROM)) return;
    if (zone === 'oni' && c.boss && !this.list.some(m => m.kind === 'ooni')) {
      const q = ZONES[3];
      this.make('ooni', q.x + 1, q.floor + 1, q.z);
      return;
    }
    const now = this.list.filter(m => isYokai(m.kind)).length;
    const cap = cave ? (c.chapter < NIGHT_FROM ? 2 : zone === 'oni' ? 4 : c.home ? 5 : 4) : 3;
    if (now >= cap) return;
    const regionFoes = c.island ? REGIONS[c.island]?.foes : undefined;
    for (let t = 0; t < 18; t++) {
      const a = Math.random() * 6.28;
      const r = (cave && !c.home ? 6 : 9) + Math.random() * 10;
      const x = Math.floor(me.x + Math.cos(a) * r);
      const z = Math.floor(me.z + Math.sin(a) * r);
      for (let dy = 5; dy >= -6; dy--) {
        const y = Math.floor(me.y) + dy;
        if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2 || y < 2 || y >= H - 3) continue;
        if (at(c.w, x, y, z) !== 0 || at(c.w, x, y + 1, z) !== 0 || heightAt(c.w, x, y - 1, z) !== 1 || inWater(c.w, x, y - 1, z)) continue;
        if (lampAt(c.light, x, y, z, 'sky') > 4 && !c.night) continue;
        if ((c.home || !cave) && lampAt(c.light, x, y, z, 'lamp') > 5) continue;
        if (cave && !c.home && !underRoof(c.w, x + 0.5, y, z + 0.5)) continue;
        const u = Math.random();
        const kind: YokaiKind = c.chapter < NIGHT_FROM
          ? 'kasa'
          : c.home && zone === 'oni'
            ? (u < 0.5 ? 'oni' : 'oni_ao')
            : c.home && zone === 'suishou'
              ? (u < 0.45 ? 'oni_ao' : 'chochin')
              : cave && regionFoes
                ? regionFoes[Math.floor(u * regionFoes.length)]
                : u < 0.58 ? 'kasa' : 'chochin';
        const [half, tall] = SIZE[kind];
        if (bumps(c.w, { half, tall }, x + 0.5, y + 0.02, z + 0.5)) continue;
        const m = this.make(kind, x, y, z);
        c.fx.puff(m.b.x, m.b.y + 0.7, m.b.z, 6, 14, { drag: true, spread: 1.6, up: 0.6, lit: 0.5 });
        return;
      }
    }
  }

  private vanish(c: MobCtx, m: Mob): void {
    c.fx.puff(m.b.x, m.b.y + m.b.tall * 0.5, m.b.z, 31, isBoss(m.kind) ? 60 : 22, { drag: true, spread: isBoss(m.kind) ? 5 : 2.4, up: 1, size: 0.24, life: 0.9, lit: 0.8 });
    this.list = this.list.filter(q => q !== m);
  }

  private fire(x: number, y: number, z: number, tx: number, ty: number, tz: number, speed: number, hit: number, r: number, life: number, outer: number, core: number, grav = 0, spreadYaw = 0): void {
    const dx = tx - x;
    const dz = tz - z;
    const hdist = Math.hypot(dx, dz) || 1;
    const baseYaw = Math.atan2(dx, dz) + spreadYaw;
    const tFlight = hdist / speed;
    const vx = Math.sin(baseYaw) * speed;
    const vz = Math.cos(baseYaw) * speed;
    let vy = (ty - y) / Math.max(0.15, tFlight) + 0.5 * grav * tFlight;
    if (!grav) {
      const l = Math.hypot(vx, vy, vz) || 1;
      const k = speed / l;
      this.shots.push({ x, y, z, vx: vx * k, vy: vy * k, vz: vz * k, grav, r, hit, life, outer, core });
      return;
    }
    vy = Math.max(-6, Math.min(9, vy));
    this.shots.push({ x, y, z, vx, vy, vz, grav, r, hit, life, outer, core });
  }

  private updateShots(dt: number, c: MobCtx): void {
    if (!this.shots.length) return;
    if (!c.yokai && !c.pit) { this.shots = []; return; }
    const { w, me } = c;
    const keep: Shot[] = [];
    for (const s of this.shots) {
      s.life -= dt;
      if (s.life <= 0) continue;
      const speed = Math.hypot(s.vx, s.vy, s.vz);
      const steps = Math.max(1, Math.ceil((speed * dt) / 0.2));
      const sub = dt / steps;
      let dead = false;
      for (let k = 0; k < steps; k++) {
        if (s.grav) s.vy -= s.grav * sub;
        s.x += s.vx * sub;
        s.y += s.vy * sub;
        s.z += s.vz * sub;
        if (solidPoint(w, s.x, s.y, s.z)) {
          c.fx.puff(s.x, s.y, s.z, s.outer, 8, { drag: true, spread: 1.5, up: 0.6, size: 0.14, life: 0.4 });
          dead = true;
          break;
        }
        if (me && Math.hypot(s.x - me.x, s.z - me.z) < me.half + s.r && s.y >= me.y - 0.1 && s.y <= me.y + me.tall + 0.15) {
          c.hit(s.hit, s.x - s.vx * 0.2, s.z - s.vz * 0.2);
          c.fx.puff(s.x, s.y, s.z, s.core, 10, { drag: true, spread: 1.8, up: 0.8, size: 0.16, life: 0.45 });
          dead = true;
          break;
        }
      }
      if (!dead) {
        if (Math.random() < dt * 16) c.fx.puff(s.x, s.y, s.z, s.outer, 1, { drag: true, spread: 0.3, up: 0.1, size: 0.11, life: 0.25 });
        keep.push(s);
      }
    }
    this.shots = keep;
  }

  update(dt: number, c: MobCtx): void {
    const { w, me } = c;
    if (me && !c.pit && c.yokai && (this.spawnIn -= dt) <= 0) { this.spawnIn = 1.8 + Math.random() * 1.6; this.spawn(c, me); }
    this.updateShots(dt, c);
    for (const m of [...this.list]) {
      m.hurt = Math.max(0, m.hurt - dt);
      m.cool = Math.max(0, m.cool - dt);
      m.skill = Math.max(0, m.skill - dt);
      const k = Math.exp(-dt * 5);
      m.kx *= k; m.kz *= k;
      if (isYokai(m.kind)) this.hunt(dt, c, m);
      else {
        // 動物: すこし歩いて、草を食べて、また歩く
        let v = 0;
        if (m.wait > 0) m.wait -= dt;
        else if (m.go > 0) {
          m.go -= dt;
          v = m.kind === 'usagi' ? 2.3 : m.kind === 'tori' ? 1.3 : 1;
          const ax = m.b.x + Math.sin(m.yaw) * 0.9;
          const az = m.b.z + Math.cos(m.yaw) * 0.9;
          if (!this.safe(w, ax, m.b.y, az)) { m.yaw += 1.4 + Math.random() * 1.6; v = 0; }
          if (m.go <= 0) m.wait = 1.5 + Math.random() * 5;
        } else { m.go = 1 + Math.random() * 3; m.yaw += (Math.random() - 0.5) * 2.4; }
        const r = moveBody(w, m.b, Math.sin(m.yaw) * v * dt + m.kx * dt, Math.cos(m.yaw) * v * dt + m.kz * dt, dt, { jump: m.kind === 'usagi' && v > 0, power: 4.2 });
        if (r.stuck) m.yaw += 1.2;
        m.phase += v * dt * 5;
      }
      if (m.b.y < 1 && !c.pit) this.vanish(c, m);
    }
  }

  /** 建て始める所にいる動物を、外の草の上へどかす */
  shoo(w: World, box: { x0: number; x1: number; z0: number; z1: number }): void {
    for (const m of this.list) {
      const { x, z } = m.b;
      if (isYokai(m.kind) || x < box.x0 - 1 || x > box.x1 + 2 || z < box.z0 - 1 || z > box.z1 + 2) continue;
      let near = 14;
      for (let a = box.x0 - 6; a <= box.x1 + 6; a++) for (let c = box.z0 - 6; c <= box.z1 + 6; c++) {
        if (a < 3 || c < 3 || a >= W - 3 || c >= D - 3 || (a >= box.x0 - 2 && a <= box.x1 + 2 && c >= box.z0 - 2 && c <= box.z1 + 2)) continue;
        const y = topOf(w, a, c, Math.min(H - 1, Math.floor(m.b.y) + 3)) + 1;
        const d = Math.hypot(a + 0.5 - x, c + 0.5 - z);
        if (d >= near || Math.abs(y - m.b.y) > 3 || inWater(w, a, y, c) || heightAt(w, a, y - 1, c) !== 1 || bumps(w, m.b, a + 0.5, y + 0.02, c + 0.5)) continue;
        near = d;
        [m.b.x, m.b.y, m.b.z] = [a + 0.5, y + 0.02, c + 0.5];
      }
    }
  }

  /** 進む先が、がけや水でないか */
  private safe(w: World, x: number, y: number, z: number): boolean {
    const [a, b, c] = [Math.floor(x), Math.floor(y + 0.1), Math.floor(z)];
    if (a < 3 || c < 3 || a >= W - 3 || c >= D - 3) return false;
    for (let k = 1; k >= -2; k--) if (heightAt(w, a, b + k, c) > 0) return heightAt(w, a, b + k, c) <= 1 && k < 1 ? !inWater(w, x, b + k + 1, z) : k === 1 ? heightAt(w, a, b + 2, c) === 0 : false;
    return false;
  }

  private hunt(dt: number, c: MobCtx, m: Mob): void {
    const kind = m.kind as YokaiKind;
    const s = YOKAI[kind];
    const { w, me } = c;
    const sky = lampAt(c.light, Math.floor(m.b.x), Math.floor(m.b.y + 0.5), Math.floor(m.b.z), 'sky');
    const d = me ? Math.hypot(me.x - m.b.x, me.z - m.b.z) : 99;
    const boss = isBoss(kind);
    if (c.pit) { if (!me) return; } else if (!me || !c.yokai || d > FAR || Math.abs(me.y - m.b.y) > 22 || (!c.night && sky > 8 && !boss)) { this.vanish(c, m); return; }
    const near = d < (boss ? 20 : 14) && Math.abs(me.y - m.b.y) < 7;
    const my = m.b.y + Math.min(1.3, m.b.tall * 0.65);
    const py = me.y + Math.min(1.1, me.tall * 0.6);
    const reach = m.b.half + me.half + 0.75;
    const canSee = near && !blocked(w, m.b.x, my, m.b.z, me.x, py, me.z);
    const steer = (targetYaw: number, rate = 5) => {
      const turn = Math.atan2(Math.sin(targetYaw - m.yaw), Math.cos(targetYaw - m.yaw));
      m.yaw += Math.max(-dt * rate, Math.min(dt * rate, turn));
    };
    let v = 0;
    let moveYaw = m.yaw;
    let hopped = false;

    if (m.dizzy > 0) {
      m.act = 'idle'; m.actT = 0; m.wind = 0;
      m.dizzy -= dt;
      if (Math.random() < dt * 7) c.fx.puff(m.b.x, m.b.y + m.b.tall + 0.3, m.b.z, 16, 1, { drag: true, spread: 1.2, up: 0.2, size: 0.2 });
    } else if (m.act === 'charge') {
      // 予告のため時間（最後の 0.18秒は向きを固定して、横によけられるようにする）
      if (m.actT > 0.18) steer(Math.atan2(me.x - m.b.x, me.z - m.b.z), 7);
      const spark = kind === 'kappa' ? 22 : kind === 'oni_ao' ? 24 : kind === 'nurikabe' ? 20 : kind === 'kasa' ? 14 : 23;
      if (Math.random() < dt * 16) c.fx.puff(m.b.x, m.b.y + (kind === 'nurikabe' ? 0.35 : 0.7), m.b.z, spark, 2, { drag: true, spread: 1.1, up: 0.5, size: 0.15, life: 0.35 });
      m.actT -= dt;
      if (m.actT <= 0) {
        if (kind === 'nurikabe') {
          // ぬりかべ: 予告つきの地ならし（離れるか跳べば よけられる・壁は抜けない）
          for (let k = 0; k < 18; k++) {
            const a = (k / 18) * 6.28;
            c.fx.puff(m.b.x + Math.cos(a) * 1.4, m.b.y + 0.2, m.b.z + Math.sin(a) * 1.4, 20, 2, { spread: 1.6, up: 0.9, size: 0.18 });
          }
          if (me.ground && d < 4.2 && Math.abs(me.y - m.b.y) < 1.8 && !blocked(w, m.b.x, my, m.b.z, me.x, py, me.z)) c.hit(s.hit, m.b.x, m.b.z);
          m.act = 'idle';
          m.cool = 1.4;
          m.skill = 2.8;
        } else {
          // 予告つき とっしん開始
          m.act = 'dash';
          m.didHit = false;
          m.actT = kind === 'oni' ? 0.52 : kind === 'ooni' ? 0.58 : kind === 'kasa' ? 0.42 : 0.38;
          if (kind === 'kasa' && m.b.ground) { m.b.vy = 5.4; m.b.ground = false; hopped = true; }
          c.fx.puff(m.b.x, m.b.y + 0.5, m.b.z, spark, 10, { drag: true, spread: 1.6, up: 0.8, size: 0.16, life: 0.4 });
        }
      }
    } else if (m.act === 'dash') {
      moveYaw = m.yaw;
      v = s.speed * (kind === 'oni' ? 2.6 : kind === 'ooni' ? 2.5 : kind === 'kasa' ? 2.5 : 2.35);
      if (Math.random() < dt * 20) c.fx.puff(m.b.x, m.b.y + 0.4, m.b.z, kind === 'kappa' ? 18 : kind === 'oni_ao' ? 24 : 16, 1, { drag: true, spread: 0.6, up: 0.3, size: 0.14, life: 0.3 });
      if (!m.didHit && d < reach + 0.35 && Math.abs(me.y - m.b.y) < m.b.tall && !blocked(w, m.b.x, my, m.b.z, me.x, py, me.z)) {
        c.hit(s.hit, m.b.x, m.b.z);
        m.didHit = true;
        m.act = 'idle';
        m.actT = 0;
        m.cool = 1.5;
        m.skill = boss ? 3.4 : 2.3;
      } else if ((m.actT -= dt) <= 0) {
        m.act = 'idle';
        m.cool = kind === 'oni' ? 1.1 : 0.8;
        m.skill = boss ? 3.6 : kind === 'oni' ? 2.5 : 2.1;
      }
    } else if (m.act === 'aim') {
      // 遠距離攻撃の予告（最後の 0.22秒は向きを固定して、横歩きで よけられる）
      if (m.actT > 0.22) steer(Math.atan2(me.x - m.b.x, me.z - m.b.z), 7);
      const glow = kind === 'chochin' ? 26 : kind === 'hitodama' ? 22 : kind === 'kappa' ? 18 : 23;
      if (Math.random() < dt * 18) c.fx.puff(m.b.x + Math.sin(m.yaw) * 0.4, my, m.b.z + Math.cos(m.yaw) * 0.4, glow, 2, { drag: true, spread: 0.7, up: 0.3, size: 0.14, life: 0.3 });
      m.actT -= dt;
      if (m.actT <= 0) {
        m.act = 'idle';
        const tx = m.b.x + Math.sin(m.yaw) * Math.max(3, d);
        const tz = m.b.z + Math.cos(m.yaw) * Math.max(3, d);
        if (kind === 'chochin') {
          this.fire(m.b.x, my, m.b.z, tx, py, tz, 7.5, s.hit, 0.34, 1.9, 26, 16);
          m.skill = 2.5;
        } else if (kind === 'hitodama') {
          this.fire(m.b.x, my, m.b.z, tx, py, tz, 9.0, s.hit, 0.28, 1.6, 22, 31);
          m.skill = 2.2;
        } else if (kind === 'kappa') {
          this.fire(m.b.x, my, m.b.z, tx, py, tz, 7.8, s.hit, 0.32, 1.7, 18, 22, 4.5);
          m.skill = 2.6;
        } else if (kind === 'gasha') {
          for (const a of [-0.28, 0, 0.28]) this.fire(m.b.x, my, m.b.z, tx, py, tz, 7.2, s.hit, 0.36, 2.2, 23, 16, 0, a);
          m.skill = 3.5;
          m.cool = 1.6;
        }
        c.fx.puff(m.b.x + Math.sin(m.yaw) * 0.4, my, m.b.z + Math.cos(m.yaw) * 0.4, glow, 8, { drag: true, spread: 1.2, up: 0.4, size: 0.14, life: 0.35 });
      }
    } else if (near) {
      const want = Math.atan2(me.x - m.b.x, me.z - m.b.z);
      if (Math.random() < dt * 0.45) m.side = -m.side;
      if (m.wind > 0) {
        steer(want);
        m.wind -= dt;
        if (m.wind <= 0) {
          m.cool = kind === 'oni_ao' ? 1.15 : 1.4;
          if (d < reach + 0.45 && Math.abs(me.y - m.b.y) < m.b.tall && !blocked(w, m.b.x, my, m.b.z, me.x, py, me.z)) c.hit(s.hit, m.b.x, m.b.z);
        }
      } else if (boss && m.cool <= 0 && m.b.ground && !m.leap && (m.alt % 2 === 1) && m.skill <= 0 && canSee && d > 4.2 && d < (kind === 'gasha' ? 14 : 12)) {
        // ぬし: 跳びたたきと交互に、おおおに は突進、がしゃどくろ は3方向たま
        steer(want, 8);
        m.act = kind === 'gasha' ? 'aim' : 'charge';
        m.actT = kind === 'gasha' ? 0.9 : 0.85;
        m.alt++;
      } else if (boss && m.cool <= 0 && m.b.ground && d < 9.5) {
        // 跳び上がって、地面をたたく
        steer(want, 7);
        m.leap = true;
        m.b.vy = 9.5;
        m.b.ground = false;
        m.cool = m.hp < m.max / 2 ? 4.2 : 5;
        m.alt++;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && kind === 'chochin' && d > 3.2 && d < 11) {
        steer(want, 7); m.act = 'aim'; m.actT = 0.75;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && kind === 'hitodama' && d > 3.5 && d < 11.5) {
        steer(want, 7); m.act = 'aim'; m.actT = 0.65;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && kind === 'kappa' && d >= 6.8 && d < 10.5) {
        steer(want, 7); m.act = 'aim'; m.actT = 0.65;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && m.b.ground && kind === 'kasa' && d > 2.8 && d < 7.5) {
        steer(want, 7); m.act = 'charge'; m.actT = 0.55;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && m.b.ground && kind === 'kappa' && d > 2.8 && d < 6.8) {
        steer(want, 7); m.act = 'charge'; m.actT = 0.55;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && m.b.ground && kind === 'oni' && d > 3.4 && d < 9) {
        steer(want, 7); m.act = 'charge'; m.actT = 0.7;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && m.b.ground && kind === 'oni_ao' && d > 2.8 && d < 6.5) {
        steer(want, 7); m.act = 'charge'; m.actT = 0.5;
      } else if (!boss && m.skill <= 0 && m.cool <= 0 && canSee && m.b.ground && kind === 'nurikabe' && d < 4.2) {
        steer(want, 6); m.act = 'charge'; m.actT = 0.85;
      } else if (d < reach && m.cool <= 0 && Math.abs(me.y - m.b.y) < m.b.tall && canSee) {
        steer(want);
        m.wind = boss || kind === 'nurikabe' ? 0.7 : kind === 'oni_ao' ? 0.42 : 0.5;
      } else if (kind === 'chochin') {
        // ちょうちん: ほどよい距離を保ちつつ横へふわりと漂う
        steer(want);
        if (d < 3.6) { moveYaw = want + Math.PI + m.side * 0.4; v = s.speed * 0.75; }
        else if (d < 7.5) { moveYaw = want + m.side * 1.35; v = s.speed * 0.7; }
        else { moveYaw = want; v = s.speed; }
      } else if (kind === 'hitodama') {
        // ひとだま: 大きく回り込む
        const flank = d < 5 ? 1.25 : d < 9 ? 0.9 : 0.35;
        moveYaw = want + m.side * flank;
        steer(moveYaw, 6);
        v = s.speed;
      } else if (kind === 'kappa' || kind === 'oni_ao') {
        // かっぱ・あおおに: 斜めに回り込みながら間合いを詰める
        const flank = d > reach * 1.1 && d < 8.5 ? (kind === 'oni_ao' ? 0.85 : 0.78) : 0;
        moveYaw = want + m.side * flank;
        steer(moveYaw, 6);
        if (d > reach * 0.8) v = s.speed;
      } else {
        steer(want);
        moveYaw = m.yaw;
        if (d > reach * 0.8) v = s.speed * (m.leap ? 1.7 : 1);
      }
    } else if (m.wait > 0) m.wait -= dt;
    else if (m.go > 0) { m.go -= dt; v = s.speed * 0.4; moveYaw = m.yaw; if (m.go <= 0) m.wait = 1 + Math.random() * 3; }
    else { m.go = 1 + Math.random() * 2; m.yaw = Math.random() * 6.28; }

    const dx = (Math.sin(moveYaw) * v + m.kx) * dt;
    const dz = (Math.cos(moveYaw) * v + m.kz) * dt;
    m.phase += Math.max(v, 0.6) * dt * 4;
    if (FLOATS.has(kind)) {
      // ふわふわ飛ぶ
      // 高く上がりすぎると 手が とどかなくなる（あなの かいが 終わらない）ので、下の床から はなれすぎない
      let floor = Math.floor(m.b.y);
      for (let k = 0; k < 8 && floor > 0 && (BLOCK_BY_ID[at(w, Math.floor(m.b.x), floor - 1, Math.floor(m.b.z))]?.solid ?? 0) < 0.5; k++) floor--;
      // 人が高い段にいても、ついて上がらない（段の下の壁ぎわで、とどかない高さに止まってしまう）
      const top = floor + 2.2;
      const y = Math.min(top, near && me ? me.y + 0.7 : Math.floor(m.b.y) + 0.6) + Math.sin(m.phase) * 0.25;
      // 壁に当たったら上へよける。天井は ぬけない
      const rise = (sub: number) => { if (m.b.y < top && !bumps(w, m.b, m.b.x, m.b.y + sub, m.b.z)) m.b.y += sub; };
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.24));
      const [sdx, sdz, sdt] = [dx / steps, dz / steps, dt / steps];
      let hitWall = false;
      for (let k = 0; k < steps; k++) {
        const step = Math.max(-1.6 * sdt, Math.min(1.6 * sdt, y - m.b.y));
        if (!bumps(w, m.b, m.b.x, m.b.y + step, m.b.z)) m.b.y += step;
        if (!bumps(w, m.b, m.b.x + sdx, m.b.y, m.b.z)) m.b.x += sdx; else { rise(sdt); hitWall = true; }
        if (!bumps(w, m.b, m.b.x, m.b.y, m.b.z + sdz)) m.b.z += sdz; else { rise(sdt); hitWall = true; }
      }
      if (hitWall && near) m.side = -m.side;
      return;
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.24));
    let stuck = false;
    for (let k = 0; k < steps; k++) {
      const r = moveBody(w, m.b, dx / steps, dz / steps, dt / steps, { jump: !hopped && kind === 'kasa' && v > 0 && m.act === 'idle', power: 5 });
      stuck ||= r.stuck;
    }
    if (stuck) {
      if (m.act === 'dash') {
        m.act = 'idle'; m.actT = 0; m.skill = boss ? 3.4 : 2.4;
        if (kind === 'oni' || kind === 'ooni') {
          m.dizzy = kind === 'ooni' ? 1.8 : 0.8;
          c.fx.puff(m.b.x, m.b.y + 1, m.b.z, 16, 12, { drag: true, spread: 2, up: 0.8, size: 0.18 });
        }
      } else if (near) m.side = -m.side;
      else m.yaw += 1.5;
    }
    if (m.leap && m.b.ground) {
      m.leap = false;
      m.dizzy = 2.8;
      for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.28; c.fx.puff(m.b.x + Math.cos(a) * 1.6, m.b.y + 0.2, m.b.z + Math.sin(a) * 1.6, 28, 2, { spread: 2, up: 1.2, lit: 0.8 }); }
      if (me && me.ground && d < 4.6 && Math.abs(me.y - m.b.y) < 2 && !blocked(w, m.b.x, m.b.y + 0.8, m.b.z, me.x, py, me.z)) c.hit(s.hit, m.b.x, m.b.z);
    }
  }

  /** 視線に当たる動物・ようかい */
  pick(o: readonly number[], d: readonly number[], max: number): Mob | null {
    let best: Mob | null = null;
    let near = max;
    for (const m of this.list) {
      const r = m.b.half + 0.22;
      // 体を包む箱との当たり
      let t0 = 0;
      let t1 = near;
      const lo = [m.b.x - r, m.b.y - 0.1, m.b.z - r];
      const hi = [m.b.x + r, m.b.y + m.b.tall + 0.1, m.b.z + r];
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        if (Math.abs(d[k]) < 1e-6) { if (o[k] < lo[k] || o[k] > hi[k]) t1 = -1; continue; }
        const a = (lo[k] - o[k]) / d[k];
        const b = (hi[k] - o[k]) / d[k];
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1 && t0 < near) { near = t0; best = m; }
    }
    return best;
  }

  /** そのようかいに、じっさいに きく分 */
  effect(m: Mob, dmg: number): number { return isBoss(m.kind) && m.dizzy <= 0 ? Math.max(1, dmg * BOSS_GUARD) : dmg; }

  /** ようかいをたたく。おいはらったら true */
  strike(c: MobCtx, m: Mob, dmg: number, fromX: number, fromZ: number): boolean {
    // ぬし は かたい。地面をたたいて ふらふらの間だけ、しっかり きく（つづけざまの連打も きかない）
    const boss = isBoss(m.kind);
    if (boss && m.hurt > 0) return false;
    m.hp -= this.effect(m, dmg);
    m.hurt = 0.28;
    const l = Math.hypot(m.b.x - fromX, m.b.z - fromZ) || 1;
    const push = boss ? 1.4 : m.kind === 'nurikabe' ? 2.4 : 7;
    m.kx = ((m.b.x - fromX) / l) * push;
    m.kz = ((m.b.z - fromZ) / l) * push;
    if (!boss) { m.wind = 0; m.act = 'idle'; m.actT = 0; if (m.b.ground) m.b.vy = 3.4; }
    c.fx.puff(m.b.x, m.b.y + m.b.tall * 0.6, m.b.z, 16, 6, { spread: 2.4, size: 0.12 });
    if (m.hp > 0) return false;
    this.vanish(c, m);
    return true;
  }
  /** なでる。物をくれるなら true */
  pet(m: Mob, fx: Actors): boolean {
    fx.puff(m.b.x, m.b.y + m.b.tall + 0.2, m.b.z, 14, 5, { drag: true, spread: 0.7, up: 1.2, size: 0.14, life: 1 });
    m.wait = 2;
    m.go = 0;
    if (m.cool > 0) return false;
    m.cool = PET_REST;
    return true;
  }

  /** cam はカメラの向き（げんきの帯を、見ている人へ向ける） */
  draw(m: Mesh, light: LightMap, time: number, cam: number): void {
    for (const s of this.shots) {
      const r = s.r * 0.75;
      const p: Pose = { x: s.x, y: s.y, z: s.z, yaw: time * 7, sky: 0, lamp: 2 };
      part(m, p, [-r, -r, -r], [r, r, r], s.outer, { rx: time * 5, py: 0 });
      const c = r * 0.55;
      part(m, p, [-c, -c, -c], [c, c, c], s.core);
    }
    for (const q of this.list) {
      if (q.hp < q.max && isYokai(q.kind)) {
        const p: Pose = { x: q.b.x, y: q.b.y + q.b.tall + (isBoss(q.kind) ? 0.75 : 0.35), z: q.b.z, yaw: cam + Math.PI, sky: 1, lamp: 1.2, size: isBoss(q.kind) ? 2.2 : 1 };
        const k = Math.max(0.03, Math.min(1, q.hp / q.max));
        part(m, p, [-0.48, 0, -0.012], [0.48, 0.13, 0.012], 1);
        part(m, p, [-0.45, 0.03, 0.014], [-0.45 + 0.9 * k, 0.1, 0.03], k > 0.5 ? 19 : k > 0.25 ? 16 : 23);
      }
      const { x, y, z } = q.b;
      const [i, j, k] = [Math.floor(x), Math.floor(y + 0.6), Math.floor(z)];
      const flash = q.hurt > 0 && Math.floor(q.hurt * 20) % 2 === 0;
      const warn = (q.act === 'charge' || q.act === 'aim') && Math.floor(time * 16) % 2 === 0;
      const p: Pose = { x, y, z, yaw: q.yaw, sky: lampAt(light, i, j, k, 'sky') / 15, lamp: flash || warn ? 2 : lampAt(light, i, j, k, 'lamp') / 15, size: q.size };
      const step = q.go > 0 || q.wind > 0 || q.act === 'dash' || isYokai(q.kind) ? Math.sin(q.phase * 1.6) * 0.6 : 0;
      switch (q.kind) {
        case 'tori': tori(m, p, step); break;
        case 'ushi': ushi(m, p, step); break;
        case 'hitsuji': hitsuji(m, p, step); break;
        case 'shika': shika(m, p, step); break;
        case 'pengin': pengin(m, p, step); break;
        case 'kani': kani(m, p, step, time + q.id); break;
        case 'tanuki': tanuki(m, p, step); break;
        case 'usagi': usagi(m, p, q.b.ground ? 0 : 0.5); break;
        case 'kasa': kasa(m, p, q, time); break;
        case 'chochin': chochin(m, p, q, time); break;
        case 'hitodama': hitodama(m, p, q, time); break;
        case 'kappa': kappa(m, p, q, step); break;
        case 'nurikabe': nurikabe(m, p, q, step); break;
        case 'gasha': gasha(m, p, q, step); break;
        default: oni(m, p, q, step);
      }
    }
  }
}

/** 4本の足 */
function legs(m: Mesh, p: Pose, x: number, z: number, h: number, w: number, color: number, swing: number): void {
  for (const [a, b, s] of [[-x, z, 1], [x, z, -1], [-x, -z, -1], [x, -z, 1]]) {
    const q = { ...p, x: p.x + a * Math.cos(p.yaw) + b * Math.sin(p.yaw), z: p.z - a * Math.sin(p.yaw) + b * Math.cos(p.yaw) };
    part(m, q, [-w, 0, -w], [w, h, w], color, { rx: swing * s, py: h });
  }
}
function tori(m: Mesh, p: Pose, s: number): void {
  for (const [x, k] of [[-0.08, 1], [0.08, -1]]) part(m, p, [x - 0.02, 0, -0.03], [x + 0.02, 0.2, 0.03], 26, { rx: s * k, py: 0.2 });
  part(m, p, [-0.16, 0.18, -0.24], [0.16, 0.46, 0.18], 31);
  part(m, p, [-0.19, 0.24, -0.16], [0.19, 0.4, 0.1], 25);
  part(m, p, [-0.06, 0.4, -0.34], [0.06, 0.6, -0.2], 25);
  part(m, p, [-0.11, 0.42, 0.1], [0.11, 0.7, 0.3], 31, undefined, 'face_tori');
  part(m, p, [-0.03, 0.7, 0.12], [0.03, 0.78, 0.26], 23);
  part(m, p, [-0.05, 0.52, 0.3], [0.05, 0.57, 0.38], 26);
}
function ushi(m: Mesh, p: Pose, s: number): void {
  legs(m, p, 0.24, 0.42, 0.46, 0.09, 31, s);
  part(m, p, [-0.34, 0.44, -0.62], [0.34, 1.02, 0.5], 31);
  part(m, p, [-0.345, 0.62, -0.4], [0.345, 1.025, 0.02], 1);
  part(m, p, [-0.12, 0.38, -0.36], [0.12, 0.46, -0.1], 10);
  part(m, p, [-0.24, 0.66, 0.44], [0.24, 1.14, 0.84], 31, undefined, 'face_ushi');
  for (const x of [-1, 1]) part(m, p, [x * 0.26 - 0.05, 1.08, 0.56], [x * 0.26 + 0.05, 1.24, 0.66], 28);
  part(m, p, [-0.03, 0.4, -0.7], [0.03, 0.96, -0.62], 1);
}
function hitsuji(m: Mesh, p: Pose, s: number): void {
  legs(m, p, 0.2, 0.32, 0.38, 0.07, 28, s);
  part(m, p, [-0.36, 0.34, -0.54], [0.36, 0.96, 0.42], 25);
  part(m, p, [-0.3, 0.9, -0.46], [0.3, 1.02, 0.34], 31);
  part(m, p, [-0.18, 0.6, 0.36], [0.18, 1.0, 0.68], 28, undefined, 'face_hitsuji');
  part(m, p, [-0.2, 0.92, 0.34], [0.2, 1.06, 0.6], 25);
}
function shika(m: Mesh, p: Pose, s: number): void {
  legs(m, p, 0.16, 0.34, 0.56, 0.05, 30, s);
  part(m, p, [-0.22, 0.54, -0.5], [0.22, 0.92, 0.42], 30);
  for (const [x, z] of [[-0.12, -0.3], [0.1, -0.1], [-0.06, 0.12]]) part(m, p, [x - 0.03, 0.9, z - 0.03], [x + 0.03, 0.93, z + 0.03], 13);
  part(m, p, [-0.11, 0.8, 0.32], [0.11, 1.2, 0.52], 30);
  part(m, p, [-0.14, 1.06, 0.36], [0.14, 1.36, 0.7], 30, undefined, 'face_shika');
  for (const x of [-1, 1]) { part(m, p, [x * 0.1 - 0.025, 1.34, 0.4], [x * 0.1 + 0.025, 1.72, 0.46], 28); part(m, p, [x * 0.19 - 0.09, 1.52, 0.4], [x * 0.19 + 0.09, 1.57, 0.46], 28); }
  part(m, p, [-0.06, 0.8, -0.56], [0.06, 0.94, -0.48], 13);
}
function usagi(m: Mesh, p: Pose, air: number): void {
  part(m, p, [-0.12, 0.04, -0.2], [0.12, 0.28, 0.12], 31, { rx: -air * 0.4, py: 0.1 });
  part(m, p, [-0.1, 0.18, 0.06], [0.1, 0.4, 0.26], 31, undefined, 'face_usagi');
  for (const x of [-0.06, 0.06]) part(m, p, [x - 0.025, 0.38, 0.1], [x + 0.025, 0.64, 0.15], x < 0 ? 31 : 10, { rx: -air * 0.7, py: 0.38 });
  part(m, p, [-0.05, 0.12, -0.26], [0.05, 0.22, -0.18], 31);
  part(m, p, [-0.1, 0, 0.02], [0.1, 0.06, 0.14], 25);
}
function pengin(m: Mesh, p: Pose, s: number): void {
  for (const x of [-0.09, 0.09]) part(m, p, [x - 0.07, 0, -0.06], [x + 0.07, 0.06, 0.16], 26, { rx: x < 0 ? s * 0.5 : -s * 0.5, py: 0.2 });
  part(m, p, [-0.2, 0.05, -0.16], [0.2, 0.58, 0.14], 1);
  part(m, p, [-0.14, 0.07, 0.1], [0.14, 0.54, 0.17], 31);
  for (const x of [-1, 1]) part(m, p, [x * 0.22 - 0.03, 0.18, -0.1], [x * 0.22 + 0.03, 0.54, 0.08], 1, { rx: s * 0.6 * x, py: 0.54 });
  part(m, p, [-0.17, 0.56, -0.15], [0.17, 0.86, 0.17], 1, undefined, 'face_pengin');
  part(m, p, [-0.05, 0.64, 0.16], [0.05, 0.7, 0.28], 26);
}
function kani(m: Mesh, p0: Pose, s: number, time: number): void {
  // よこ向きに歩く
  const p = { ...p0, yaw: p0.yaw + Math.PI / 2 };
  for (const x of [-1, 1]) for (const z of [-0.12, 0, 0.12]) part(m, p, [x * 0.32 - 0.1, 0, z - 0.025], [x * 0.32 + 0.1, 0.14, z + 0.025], 23, { rx: s * (z === 0 ? -0.5 : 0.5), py: 0.16 });
  part(m, p, [-0.28, 0.12, -0.18], [0.28, 0.36, 0.18], 23, undefined, 'face_kani');
  const up = Math.max(0, Math.sin(time * 2.4)) * 0.1;
  for (const x of [-1, 1]) { part(m, p, [x * 0.4 - 0.1, 0.3 + up, 0.02], [x * 0.4 + 0.1, 0.5 + up, 0.22], 16); part(m, p, [x * 0.1 - 0.025, 0.34, 0.08], [x * 0.1 + 0.025, 0.5, 0.13], 1); }
}
function tanuki(m: Mesh, p: Pose, s: number): void {
  legs(m, p, 0.14, 0.18, 0.2, 0.06, 17, s);
  part(m, p, [-0.22, 0.16, -0.32], [0.22, 0.52, 0.22], 30);
  part(m, p, [-0.13, 0.15, -0.1], [0.13, 0.2, 0.18], 25);
  part(m, p, [-0.2, 0.34, 0.16], [0.2, 0.7, 0.46], 30, undefined, 'face_tanuki');
  for (const x of [-0.14, 0.14]) part(m, p, [x - 0.06, 0.68, 0.22], [x + 0.06, 0.8, 0.3], 17);
  part(m, p, [-0.1, 0.24, -0.66], [0.1, 0.46, -0.3], 30, { rx: 0.35 + s * 0.15, py: 0.34 });
  part(m, p, [-0.105, 0.25, -0.68], [0.105, 0.455, -0.54], 17, { rx: 0.35 + s * 0.15, py: 0.34 });
}
function kasa(m: Mesh, p: Pose, q: Mob, time: number): void {
  const lean = q.act === 'charge' ? -0.72 : q.act === 'dash' ? 0.48 : q.wind > 0 ? -0.5 : Math.sin(time * 3 + q.id) * 0.06;
  // 一本足と げた
  part(m, p, [-0.05, 0.1, -0.05], [0.05, 0.6, 0.05], 0);
  part(m, p, [-0.12, 0.04, -0.16], [0.12, 0.1, 0.16], 17);
  // とじた かさ: 上ほど細い
  [[0.36, 0.5, 0.9], [0.28, 0.9, 1.18], [0.19, 1.18, 1.4], [0.09, 1.4, 1.58]].forEach(([r, a, b], k) => part(m, p, [-r, a, -r], [r, b, r], k % 2 ? 29 : 6, { rx: lean, py: 0.5 }, k === 0 ? 'face_kasa' : undefined));
  part(m, p, [-0.03, 1.56, -0.03], [0.03, 1.76, 0.03], 17, { rx: lean, py: 0.5 });
  part(m, p, [-0.07, 0.34, 0.34], [0.07, 0.56, 0.4], 14, { rx: Math.sin(time * 7 + q.id) * 0.2, py: 0.56 });
}
function chochin(m: Mesh, p: Pose, q: Mob, time: number): void {
  const open = q.act === 'aim' ? 0.22 : q.wind > 0 ? 0.16 : 0.04 + Math.max(0, Math.sin(time * 4 + q.id)) * 0.05;
  const lit = { ...p, lamp: q.act === 'aim' ? 2.6 : 2 };
  part(m, p, [-0.2, 0, -0.2], [0.2, 0.1, 0.2], 1);
  part(m, lit, [-0.3, 0.1, -0.3], [0.3, 0.42 - open, 0.3], 26);
  part(m, lit, [-0.32, 0.46 + open, -0.32], [0.32, 0.98 + open, 0.32], 16, undefined, 'face_chochin');
  part(m, p, [-0.22, 0.98 + open, -0.22], [0.22, 1.1 + open, 0.22], 1);
  part(m, lit, [-0.1, 0.34, 0.2], [0.1, 0.42, 0.62], 14, { rx: 0.5 + Math.sin(time * 6) * 0.2, py: 0.4 });
}
/** 青い火の玉。しっぽが ゆらゆら */
function hitodama(m: Mesh, p: Pose, q: Mob, time: number): void {
  const lit = { ...p, lamp: q.act === 'aim' ? 2.6 : 2 };
  const s = Math.sin(time * 5 + q.id);
  const go = q.act === 'aim' ? 0.18 : q.wind > 0 ? 0.12 : 0;
  const wide = q.act === 'aim' ? 0.46 : 0.34;
  part(m, lit, [-0.24, 0.16, -0.22 + go], [0.24, 0.62, 0.24 + go], 18, undefined, 'face_hitodama');
  part(m, lit, [-0.17, 0.6, -0.16], [0.17, 0.8, 0.16], 18, { rx: s * 0.2, py: 0.6 });
  part(m, lit, [-0.1, 0.78, -0.12], [0.1, 0.96, 0.08], 31, { rx: s * 0.45 - 0.2, py: 0.7 });
  part(m, lit, [-0.05, 0.94, -0.1], [0.05, 1.1, 0.02], 31, { rx: s * 0.7 - 0.35, py: 0.7 });
  for (const x of [-wide, wide]) part(m, lit, [x - 0.05, 0.3 + s * x * 0.3, -0.05], [x + 0.05, 0.42 + s * x * 0.3, 0.05], 22);
}
/** みどりの体に、こうら と おさら */
function kappa(m: Mesh, p: Pose, q: Mob, s: number): void {
  const arm = q.act === 'charge' || q.act === 'aim' ? -2.3 : q.act === 'dash' ? -1.4 : q.wind > 0 ? -2.4 : -0.5;
  for (const x of [-0.12, 0.12]) { part(m, p, [x - 0.07, 0.05, -0.07], [x + 0.07, 0.42, 0.07], 4, { rx: x < 0 ? s : -s, py: 0.42 }); part(m, p, [x - 0.1, 0, -0.08], [x + 0.1, 0.06, 0.2], 26, { rx: x < 0 ? s : -s, py: 0.42 }); }
  part(m, p, [-0.22, 0.38, -0.14], [0.22, 0.86, 0.16], 19);
  part(m, p, [-0.15, 0.42, 0.15], [0.15, 0.8, 0.19], 25);
  part(m, p, [-0.27, 0.36, -0.32], [0.27, 0.9, -0.13], 8);
  for (const [y, x] of [[0.46, 0], [0.7, -0.12], [0.7, 0.12]]) part(m, p, [x - 0.08, y - 0.07, -0.34], [x + 0.08, y + 0.09, -0.31], 30);
  for (const x of [-1, 1]) part(m, p, [x * 0.29 - 0.06, 0.42, -0.06], [x * 0.29 + 0.06, 0.84, 0.06], 4, { rx: x < 0 && q.act === 'idle' ? -s : arm, py: 0.8 });
  part(m, p, [-0.25, 0.86, -0.22], [0.25, 1.24, 0.24], 19, undefined, 'face_kappa');
  part(m, p, [-0.12, 0.92, 0.23], [0.12, 1.02, 0.36], 26);
  part(m, p, [-0.31, 1.18, -0.28], [0.31, 1.26, 0.28], 12);
  part(m, p, [-0.2, 1.26, -0.18], [0.2, 1.32, 0.18], 31);
  part(m, p, [-0.16, 1.28, -0.14], [0.16, 1.335, 0.14], 18);
}
/** 歩く石がき。ゆっくりだが かたい */
function nurikabe(m: Mesh, p: Pose, q: Mob, s: number): void {
  const lean = q.act === 'charge' ? -0.32 : q.wind > 0 ? 0.35 : s * 0.05;
  for (const x of [-0.3, 0.3]) part(m, p, [x - 0.14, 0, -0.16], [x + 0.14, 0.24, 0.22], 12, { rx: x < 0 ? s * 0.6 : -s * 0.6, py: 0.24 });
  part(m, p, [-0.62, 0.22, -0.22], [0.62, 1.98, 0.2], 20, { rx: lean, py: 0.22 }, 'face_kabe');
  part(m, p, [-0.66, 1.94, -0.26], [0.66, 2.08, 0.24], 12, { rx: lean, py: 0.22 });
  for (const x of [-0.4, -0.05, 0.36]) part(m, p, [x - 0.09, 2.06, -0.12], [x + 0.09, 2.14, 0.06], 4, { rx: lean, py: 0.22 });
  for (const x of [-1, 1]) part(m, p, [x * 0.72 - 0.1, 0.7, -0.1], [x * 0.72 + 0.1, 1.2, 0.12], 15, { rx: q.act === 'charge' ? -2.2 : q.wind > 0 ? -1.5 : -s * 0.6, py: 1.2 });
}
/** 大きな がいこつ */
function gasha(m: Mesh, p0: Pose, q: Mob, s: number): void {
  const p = { ...p0, size: 2.1 };
  const arm = q.leap ? -2.9 : q.act === 'aim' ? -2.4 : q.wind > 0 ? -2.6 : q.dizzy > 0 ? 0.3 : -0.4 - s * 0.4;
  const [bone, dark] = [7, 28];
  for (const x of [-0.13, 0.13]) { part(m, p, [x - 0.045, 0, -0.045], [x + 0.045, 0.5, 0.045], bone, { rx: x < 0 ? s : -s, py: 0.5 }); part(m, p, [x - 0.08, 0, -0.06], [x + 0.08, 0.07, 0.16], bone, { rx: x < 0 ? s : -s, py: 0.5 }); }
  part(m, p, [-0.2, 0.48, -0.09], [0.2, 0.58, 0.09], bone);
  part(m, p, [-0.04, 0.56, -0.06], [0.04, 1.12, 0.02], dark);
  for (let k = 0; k < 4; k++) { const w = 0.27 - k * 0.025; const y = 1.04 - k * 0.12; part(m, p, [-w, y, -0.12], [w, y + 0.06, -0.06], bone); part(m, p, [-w, y, 0.08], [w, y + 0.06, 0.14], bone); for (const x of [-1, 1]) part(m, p, [x * w - 0.03, y, -0.12], [x * w + 0.03, y + 0.06, 0.14], bone); }
  part(m, { ...p, lamp: q.act === 'aim' ? 3 : 2 }, [-0.08, 0.74, -0.04], [0.08, 0.9, 0.08], 23);
  for (const x of [-1, 1]) { const r = x < 0 && q.act !== 'aim' ? -s * 0.6 : arm; part(m, p, [x * 0.36 - 0.045, 0.54, -0.045], [x * 0.36 + 0.045, 1.1, 0.045], bone, { rx: r, py: 1.08 }); part(m, p, [x * 0.36 - 0.09, 0.4, -0.08], [x * 0.36 + 0.09, 0.56, 0.1], bone, { rx: r, py: 1.08 }); }
  const tip = q.dizzy > 0 ? Math.sin(q.dizzy * 9) * 0.14 : 0;
  part(m, p, [-0.27, 1.12, -0.24], [0.27, 1.62, 0.26], bone, { rx: tip, py: 1.12 }, 'face_gasha');
  part(m, p, [-0.19, 1.04, -0.12], [0.19, 1.14, 0.24], dark, { rx: tip + (q.act === 'aim' ? 0.55 : q.wind > 0 || q.leap ? 0.3 : 0.08), py: 1.14 });
  part(m, p, [-0.29, 1.56, -0.26], [0.29, 1.62, 0.1], dark, { rx: tip, py: 1.12 });
}
function oni(m: Mesh, p0: Pose, q: Mob, s: number): void {
  const big = q.kind === 'ooni';
  const p = { ...p0, size: big ? 2.05 : 1.12 * q.size };
  const skin = big ? 32 : q.kind === 'oni' ? 23 : 24;
  const face = big ? 'face_ooni' : q.kind === 'oni' ? 'face_oni' : 'face_oni_ao';
  const arm = q.leap ? -2.9 : q.act === 'charge' ? -2.85 : q.act === 'dash' ? -1.4 : q.wind > 0 ? -2.6 : q.dizzy > 0 ? 0.3 : -0.5 - s * 0.4;
  part(m, p, [-0.22, 0, -0.12], [-0.03, 0.5, 0.12], skin, { rx: s, py: 0.5 });
  part(m, p, [0.03, 0, -0.12], [0.22, 0.5, 0.12], skin, { rx: -s, py: 0.5 });
  part(m, p, [-0.27, 0.42, -0.17], [0.27, 0.66, 0.17], 33);
  for (const x of [-0.18, 0.02, 0.18]) part(m, p, [x - 0.03, 0.44, -0.175], [x + 0.03, 0.62, 0.175], 1);
  part(m, p, [-0.29, 0.64, -0.17], [0.29, 1.12, 0.17], skin);
  part(m, p, [-0.45, 0.56, -0.1], [-0.29, 1.12, 0.1], skin, { rx: -s, py: 1.06 });
  part(m, p, [0.29, 0.56, -0.1], [0.45, 1.12, 0.1], skin, { rx: arm, py: 1.06 });
  // かなぼう
  part(m, p, [0.31, 0.42, -0.06], [0.43, 0.56, 0.9], 12, { rx: arm, py: 1.06 });
  part(m, p, [0.27, 0.38, 0.5], [0.47, 0.6, 1.02], 12, { rx: arm, py: 1.06 });
  const tip = q.dizzy > 0 ? Math.sin(q.dizzy * 9) * 0.12 : q.act === 'charge' ? -0.15 : q.act === 'dash' ? 0.22 : 0;
  part(m, p, [-0.25, 1.12, -0.22], [0.25, 1.58, 0.24], skin, { rx: tip, py: 1.12 }, face);
  part(m, p, [-0.27, 1.5, -0.25], [0.27, 1.64, 0.2], 1, { rx: tip, py: 1.12 });
  for (const x of big ? [-0.16, 0.16] : [0]) part(m, p, [x - 0.05, 1.62, 0.02], [x + 0.05, 1.86, 0.12], 5, { rx: tip, py: 1.12 });
}
export { drawPerson };
