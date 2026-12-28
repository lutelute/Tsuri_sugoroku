// くにづくり: 動物と ようかいの動きと絵。数や強さは game/kuni/creatures.ts。
// 動物は島をのんびり歩く。ようかいは、歩いている人のまわりの暗い所に出て、近づいて ふりかぶってから たたく。
import { SEA, W, D, H, PLAZA, ZONES, at, idx, topOf, zoneAt } from '../../../game/kuni/world';
import type { World } from '../../../game/kuni/world';
import { BLOCK_BY_ID } from '../../../game/kuni/blocks';
import type { LightMap } from '../../../game/kuni/light';
import { ANIMALS, NIGHT_FROM, PET_REST, YOKAI, isYokai } from '../../../game/kuni/creatures';
import type { AnimalKind, MobKind, YokaiKind } from '../../../game/kuni/creatures';
import { bumps, heightAt, inWater, moveBody, newBody } from './body';
import type { Body } from './body';
import { drawPerson, part } from './actors';
import type { Actors, Pose } from './actors';
import type { Mesh } from './mesher';

export interface Mob {
  id: number;
  kind: MobKind;
  b: Body;
  yaw: number;
  hp: number;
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
  /** おおおに: 目を回している間・跳んでいるか */
  dizzy: number;
  leap: boolean;
}

export interface MobCtx {
  w: World;
  light: LightMap;
  night: boolean;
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
  tori: [0.2, 0.7], ushi: [0.42, 1.2], hitsuji: [0.4, 1.1], shika: [0.32, 1.3], usagi: [0.18, 0.5],
  kasa: [0.32, 1.4], chochin: [0.34, 1.1], oni: [0.36, 1.75], oni_ao: [0.36, 1.75], ooni: [0.8, 3.4],
};
const FAR = 36;
let nextId = 1;

const lampAt = (l: LightMap, x: number, y: number, z: number, map: 'sky' | 'lamp') => (x < 0 || z < 0 || x >= W || z >= D || y < 0 || y >= H ? 0 : l[map][idx(x, y, z)]);

export class Mobs {
  list: Mob[] = [];
  private spawnIn = 3;

  private make(kind: MobKind, x: number, y: number, z: number): Mob {
    const [half, tall] = SIZE[kind];
    const m: Mob = { id: nextId++, kind, b: newBody(x + 0.5, y + 0.02, z + 0.5, half, tall), yaw: Math.random() * 6.28, hp: isYokai(kind) ? YOKAI[kind].hp : 1, hurt: 0, kx: 0, kz: 0, go: 0, wait: Math.random() * 3, phase: 0, cool: 0, wind: 0, dizzy: 0, leap: false };
    this.list.push(m);
    return m;
  }

  /** 島を開いたとき: 動物を草の上に置く */
  reset(w: World): void {
    this.list = [];
    this.spawnIn = 3;
    for (const [k, a] of Object.entries(ANIMALS) as [AnimalKind, (typeof ANIMALS)[AnimalKind]][]) {
      for (let n = 0, tries = 0; n < a.n && tries < 400; tries++) {
        const r = 7 + Math.random() * (k === 'shika' ? 26 : 17);
        const q = Math.random() * 6.28;
        const x = Math.floor(PLAZA[0] + Math.cos(q) * r);
        const z = Math.floor(PLAZA[1] + Math.sin(q) * r);
        if (x < 3 || z < 3 || x >= W - 3 || z >= D - 3) continue;
        const y = topOf(w, x, z);
        const def = BLOCK_BY_ID[at(w, x, y, z)];
        if (y < SEA || y > SEA + 9 || !(def?.key === 'kusa' || def?.shape === 'cross')) continue;
        this.make(k, x, def.shape === 'cross' ? y : y + 1, z);
        n++;
      }
    }
  }

  /** 暗い床をさがして ようかいを出す */
  private spawn(c: MobCtx, me: Body): void {
    const zone = zoneAt(c.w, me.x, me.y, me.z);
    if (!zone && (!c.night || c.chapter < NIGHT_FROM)) return;
    if (zone === 'oni' && c.boss && !this.list.some(m => m.kind === 'ooni')) {
      const q = ZONES[3];
      this.make('ooni', q.x + 1, q.floor + 1, q.z);
      return;
    }
    const now = this.list.filter(m => isYokai(m.kind)).length;
    if (now >= (zone ? (c.chapter < 3 ? 2 : zone === 'oni' ? 4 : 5) : 3)) return;
    for (let t = 0; t < 14; t++) {
      const a = Math.random() * 6.28;
      const r = 9 + Math.random() * 10;
      const x = Math.floor(me.x + Math.cos(a) * r);
      const z = Math.floor(me.z + Math.sin(a) * r);
      for (let dy = 5; dy >= -6; dy--) {
        const y = Math.floor(me.y) + dy;
        if (x < 2 || z < 2 || x >= W - 2 || z >= D - 2 || y < 2 || y >= H - 3) continue;
        if (at(c.w, x, y, z) !== 0 || at(c.w, x, y + 1, z) !== 0 || heightAt(c.w, x, y - 1, z) !== 1 || inWater(c.w, x, y - 1, z)) continue;
        if (lampAt(c.light, x, y, z, 'lamp') > 5 || (lampAt(c.light, x, y, z, 'sky') > 4 && !c.night)) continue;
        const u = Math.random();
        const kind: YokaiKind = c.chapter < 3 ? 'kasa' : zone === 'oni' ? (u < 0.5 ? 'oni' : 'oni_ao') : zone === 'suishou' ? (u < 0.45 ? 'oni_ao' : 'chochin') : u < 0.58 ? 'kasa' : 'chochin';
        const m = this.make(kind, x, y, z);
        c.fx.puff(m.b.x, m.b.y + 0.7, m.b.z, 6, 14, { drag: true, spread: 1.6, up: 0.6, lit: 0.5 });
        return;
      }
    }
  }

  private vanish(c: MobCtx, m: Mob): void {
    c.fx.puff(m.b.x, m.b.y + m.b.tall * 0.5, m.b.z, 31, m.kind === 'ooni' ? 60 : 22, { drag: true, spread: m.kind === 'ooni' ? 5 : 2.4, up: 1, size: 0.24, life: 0.9, lit: 0.8 });
    this.list = this.list.filter(q => q !== m);
  }

  update(dt: number, c: MobCtx): void {
    const { w, me } = c;
    if (me && c.yokai && (this.spawnIn -= dt) <= 0) { this.spawnIn = 1.8 + Math.random() * 1.6; this.spawn(c, me); }
    for (const m of [...this.list]) {
      m.hurt = Math.max(0, m.hurt - dt);
      m.cool = Math.max(0, m.cool - dt);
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
      if (m.b.y < 1) this.vanish(c, m);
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
    if (!me || !c.yokai || d > FAR || Math.abs(me.y - m.b.y) > 22 || (!c.night && sky > 8 && kind !== 'ooni')) { this.vanish(c, m); return; }
    const near = d < (kind === 'ooni' ? 20 : 13) && Math.abs(me.y - m.b.y) < 7;
    let v = 0;
    if (m.dizzy > 0) {
      m.dizzy -= dt;
      if (Math.random() < dt * 7) c.fx.puff(m.b.x, m.b.y + 3.7, m.b.z, 16, 1, { drag: true, spread: 1.2, up: 0.2, size: 0.2 });
    } else if (near) {
      const want = Math.atan2(me.x - m.b.x, me.z - m.b.z);
      const turn = Math.atan2(Math.sin(want - m.yaw), Math.cos(want - m.yaw));
      m.yaw += Math.max(-dt * 5, Math.min(dt * 5, turn));
      const reach = m.b.half + me.half + 0.75;
      if (m.wind > 0) {
        m.wind -= dt;
        if (m.wind <= 0) {
          m.cool = 1.4;
          if (d < reach + 0.45 && Math.abs(me.y - m.b.y) < m.b.tall) c.hit(s.hit, m.b.x, m.b.z);
        }
      } else if (kind === 'ooni' && m.cool <= 0 && m.b.ground && d < 9) {
        // 跳び上がって、地面をたたく
        m.leap = true;
        m.b.vy = 9.5;
        m.b.ground = false;
        m.cool = m.hp < YOKAI.ooni.hp / 2 ? 4.2 : 5;
      } else if (d < reach && m.cool <= 0 && Math.abs(me.y - m.b.y) < m.b.tall) m.wind = kind === 'ooni' ? 0.7 : 0.5;
      else if (d > reach * 0.8) v = s.speed * (m.leap ? 1.7 : 1);
    } else if (m.wait > 0) m.wait -= dt;
    else if (m.go > 0) { m.go -= dt; v = s.speed * 0.4; if (m.go <= 0) m.wait = 1 + Math.random() * 3; } else { m.go = 1 + Math.random() * 2; m.yaw = Math.random() * 6.28; }
    const dx = (Math.sin(m.yaw) * v + m.kx) * dt;
    const dz = (Math.cos(m.yaw) * v + m.kz) * dt;
    m.phase += Math.max(v, 0.6) * dt * 4;
    if (kind === 'chochin') {
      // ふわふわ飛ぶ
      const y = (near && me ? me.y + 0.7 : Math.floor(m.b.y) + 0.6) + Math.sin(m.phase) * 0.25;
      const step = Math.max(-1.6 * dt, Math.min(1.6 * dt, y - m.b.y));
      if (!bumps(w, m.b, m.b.x, m.b.y + step, m.b.z)) m.b.y += step;
      if (!bumps(w, m.b, m.b.x + dx, m.b.y, m.b.z)) m.b.x += dx; else m.b.y += dt;
      if (!bumps(w, m.b, m.b.x, m.b.y, m.b.z + dz)) m.b.z += dz; else m.b.y += dt;
      return;
    }
    const r = moveBody(w, m.b, dx, dz, dt, { jump: kind === 'kasa' && v > 0, power: 5 });
    if (r.stuck && !near) m.yaw += 1.5;
    if (m.leap && m.b.ground) {
      m.leap = false;
      m.dizzy = 2.8;
      for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.28; c.fx.puff(m.b.x + Math.cos(a) * 1.6, m.b.y + 0.2, m.b.z + Math.sin(a) * 1.6, 28, 2, { spread: 2, up: 1.2, lit: 0.8 }); }
      if (me && me.ground && d < 4.6 && Math.abs(me.y - m.b.y) < 2) c.hit(s.hit, m.b.x, m.b.z);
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

  /** ようかいをたたく。おいはらったら true */
  strike(c: MobCtx, m: Mob, dmg: number, fromX: number, fromZ: number): boolean {
    // おおおには かたい。地面をたたいて ふらふらの間だけ、しっかり きく（つづけざまの連打も きかない）
    if (m.kind === 'ooni') { if (m.hurt > 0) return false; m.hp -= m.dizzy > 0 ? dmg : 1; } else m.hp -= dmg;
    m.hurt = 0.28;
    const l = Math.hypot(m.b.x - fromX, m.b.z - fromZ) || 1;
    const push = m.kind === 'ooni' ? 1.4 : 7;
    m.kx = ((m.b.x - fromX) / l) * push;
    m.kz = ((m.b.z - fromZ) / l) * push;
    if (m.kind !== 'ooni') { m.wind = 0; if (m.b.ground) m.b.vy = 3.4; }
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

  draw(m: Mesh, light: LightMap, time: number): void {
    for (const q of this.list) {
      const { x, y, z } = q.b;
      const [i, j, k] = [Math.floor(x), Math.floor(y + 0.6), Math.floor(z)];
      const flash = q.hurt > 0 && Math.floor(q.hurt * 20) % 2 === 0;
      const p: Pose = { x, y, z, yaw: q.yaw, sky: lampAt(light, i, j, k, 'sky') / 15, lamp: flash ? 2 : lampAt(light, i, j, k, 'lamp') / 15 };
      const step = q.go > 0 || q.wind > 0 || isYokai(q.kind) ? Math.sin(q.phase * 1.6) * 0.6 : 0;
      switch (q.kind) {
        case 'tori': tori(m, p, step); break;
        case 'ushi': ushi(m, p, step); break;
        case 'hitsuji': hitsuji(m, p, step); break;
        case 'shika': shika(m, p, step); break;
        case 'usagi': usagi(m, p, q.b.ground ? 0 : 0.5); break;
        case 'kasa': kasa(m, p, q, time); break;
        case 'chochin': chochin(m, p, q, time); break;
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
function kasa(m: Mesh, p: Pose, q: Mob, time: number): void {
  const lean = q.wind > 0 ? -0.5 : Math.sin(time * 3 + q.id) * 0.06;
  // 一本足と げた
  part(m, p, [-0.05, 0.1, -0.05], [0.05, 0.6, 0.05], 0);
  part(m, p, [-0.12, 0.04, -0.16], [0.12, 0.1, 0.16], 17);
  // とじた かさ: 上ほど細い
  [[0.36, 0.5, 0.9], [0.28, 0.9, 1.18], [0.19, 1.18, 1.4], [0.09, 1.4, 1.58]].forEach(([r, a, b], k) => part(m, p, [-r, a, -r], [r, b, r], k % 2 ? 29 : 6, { rx: lean, py: 0.5 }, k === 0 ? 'face_kasa' : undefined));
  part(m, p, [-0.03, 1.56, -0.03], [0.03, 1.76, 0.03], 17, { rx: lean, py: 0.5 });
  part(m, p, [-0.07, 0.34, 0.34], [0.07, 0.56, 0.4], 14, { rx: Math.sin(time * 7 + q.id) * 0.2, py: 0.56 });
}
function chochin(m: Mesh, p: Pose, q: Mob, time: number): void {
  const open = q.wind > 0 ? 0.16 : 0.04 + Math.max(0, Math.sin(time * 4 + q.id)) * 0.05;
  const lit = { ...p, lamp: 2 };
  part(m, p, [-0.2, 0, -0.2], [0.2, 0.1, 0.2], 1);
  part(m, lit, [-0.3, 0.1, -0.3], [0.3, 0.42 - open, 0.3], 26);
  part(m, lit, [-0.32, 0.46 + open, -0.32], [0.32, 0.98 + open, 0.32], 16, undefined, 'face_chochin');
  part(m, p, [-0.22, 0.98 + open, -0.22], [0.22, 1.1 + open, 0.22], 1);
  part(m, lit, [-0.1, 0.34, 0.2], [0.1, 0.42, 0.62], 14, { rx: 0.5 + Math.sin(time * 6) * 0.2, py: 0.4 });
}
function oni(m: Mesh, p0: Pose, q: Mob, s: number): void {
  const big = q.kind === 'ooni';
  const p = { ...p0, size: big ? 2.05 : 1.12 };
  const skin = big ? 32 : q.kind === 'oni' ? 23 : 24;
  const face = big ? 'face_ooni' : q.kind === 'oni' ? 'face_oni' : 'face_oni_ao';
  const arm = q.leap ? -2.9 : q.wind > 0 ? -2.6 : q.dizzy > 0 ? 0.3 : -0.5 - s * 0.4;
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
  const tip = q.dizzy > 0 ? Math.sin(q.dizzy * 9) * 0.12 : 0;
  part(m, p, [-0.25, 1.12, -0.22], [0.25, 1.58, 0.24], skin, { rx: tip, py: 1.12 }, face);
  part(m, p, [-0.27, 1.5, -0.25], [0.27, 1.64, 0.2], 1, { rx: tip, py: 1.12 });
  for (const x of big ? [-0.16, 0.16] : [0]) part(m, p, [x - 0.05, 1.62, 0.02], [x + 0.05, 1.86, 0.12], 5, { rx: tip, py: 1.12 });
}
export { drawPerson };
