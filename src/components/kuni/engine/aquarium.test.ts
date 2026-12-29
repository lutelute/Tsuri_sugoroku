import { describe, expect, it } from 'vitest';
import { bid } from '../../../game/kuni/blocks';
import { BLUEPRINTS, placeCells } from '../../../game/kuni/blueprints';
import { FISH_KINDS } from '../../../game/kuni/fishArt';
import { findTanks } from '../../../game/kuni/tanks';
import { SEA, SIZE, idx } from '../../../game/kuni/world';
import { Aquarium } from './aquarium';
import type { TankFish } from './aquarium';
import type { Actors } from './actors';

const fx = { puff: () => {} } as unknown as Actors;
const EYE = [48, SEA + 4, 48];
const [GLASS, MIZU, AIR, ISHI] = [bid('glass'), bid('mizu'), 0, bid('ishi')];
interface Seen { x: number; y: number; z: number; len: number; hop: number; tank: number; f: TankFish; copy: number }
const swimmers = (a: Aquarium) => (a as unknown as { swim: Seen[] }).swim;

/** ガラスの はこに 水を入れる（x0..x1, z0..z1 は ガラスをふくむ） */
function box(w: Uint8Array, x0: number, x1: number, z0: number, z1: number, tall = 3): void {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = SEA; y <= SEA + tall; y++) w[idx(x, y, z)] = y === SEA || x === x0 || x === x1 || z === z0 || z === z1 ? GLASS : MIZU;
}
const some = (n: number, each = 1): TankFish[] => FISH_KINDS.slice(0, n).map((f, i) => ({ k: f.id, g: 0, cm: 20 + (i * 37) % 400, n: each }));

describe('すいそうの魚', () => {
  it('どの すいそうにも 魚がいる。同じ魚は、つれた数まで', () => {
    const w = new Uint8Array(SIZE);
    box(w, 10, 30, 10, 20);
    box(w, 40, 44, 40, 43);
    box(w, 60, 63, 60, 63);
    const a = new Aquarium();
    a.set(w, findTanks(w), some(4));
    expect(a.count).toBe(4);
    expect(Math.min(...a.counts)).toBeGreaterThan(0);
    a.set(w, findTanks(w), some(1, 3));
    expect(a.counts).toEqual([1, 1, 1]);
    a.set(w, findTanks(w), some(40, 9));
    expect(a.count).toBeLessThanOrEqual(48);
    expect(Math.min(...a.counts)).toBeGreaterThan(0);
  });

  it('近くに物を置いても・あたらしい魚が つれても、泳いでいる魚は ほかの すいそうへ とばない', () => {
    const w = new Uint8Array(SIZE);
    box(w, 10, 24, 10, 20);
    box(w, 40, 50, 40, 50);
    const a = new Aquarium();
    a.set(w, findTanks(w), some(9));
    const was = swimmers(a).map(s => ({ ...s }));
    box(w, 70, 76, 70, 76);
    a.set(w, findTanks(w), [...some(12).slice(9), ...some(9)]);
    for (const s of was) {
      const now = swimmers(a).find(q => q.f.k === s.f.k && q.copy === s.copy)!;
      expect(now, s.f.k).toBeTruthy();
      expect([now.x, now.y, now.z]).toEqual([s.x, s.y, s.z]);
    }
  });

  it('すいそうを こわしたら、その魚は うかんだままに ならない。島を移ったら いなくなる', () => {
    const w = new Uint8Array(SIZE);
    box(w, 10, 20, 10, 20);
    box(w, 40, 46, 40, 46);
    const a = new Aquarium();
    a.set(w, findTanks(w), some(20));
    for (let x = 10; x <= 20; x++) for (let z = 10; z <= 20; z++) for (let y = SEA; y < SEA + 5; y++) w[idx(x, y, z)] = AIR;
    a.set(w, findTanks(w), some(20));
    for (const s of swimmers(a)) expect(w[idx(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z))]).toBe(MIZU);
    a.clear();
    expect(a.count).toBe(0);
  });

  it('せっけいずの すいそうでは、からだが いつも水の中（トンネルの 空気の所や、ガラスの外へ 出ない）', () => {
    for (const bp of BLUEPRINTS.filter(b => b.book)) {
      const w = new Uint8Array(SIZE);
      for (let x = 0; x < 96; x++) for (let z = 0; z < 96; z++) w[idx(x, SEA - 1, z)] = ISHI;
      for (const c of placeCells(bp, 48, SEA, 48, 0)) w[idx(c.x, c.y, c.z)] = c.b;
      const tanks = findTanks(w);
      if (!tanks.length) continue;
      const a = new Aquarium();
      a.set(w, tanks, some(FISH_KINDS.length));
      expect(a.count, bp.name).toBeGreaterThan(0);
      let hops = 0;
      for (let k = 0; k < 900; k++) {
        a.update(0.05, fx, EYE);
        for (const s of swimmers(a)) {
          const at = (x: number, y: number, z: number) => w[idx(Math.floor(x), Math.floor(y), Math.floor(z))];
          expect(at(s.x, s.y, s.z), `${bp.name} ${s.f.k}`).toBe(MIZU);
          if (s.hop > 0) { hops++; let y = Math.floor(s.y); while (at(s.x, y, s.z) === MIZU) y++; expect([at(s.x, y, s.z), at(s.x, y + 1, s.z)], `${bp.name} はねる`).toEqual([AIR, AIR]); }
        }
      }
      if (bp.id === 'pool') expect(hops).toBeGreaterThan(0);
    }
  });

  it('まどに ふれただけの池・かべの無い水は、すいそうに しない。ガラスを 1まい ぬいても、すいそうのまま', () => {
    const w = new Uint8Array(SIZE);
    for (let x = 10; x <= 20; x++) for (let z = 10; z <= 20; z++) w[idx(x, SEA, z)] = x === 10 || x === 20 || z === 10 || z === 20 ? ISHI : MIZU;
    w[idx(10, SEA, 15)] = bid('mado');
    expect(findTanks(w)).toEqual([]);
    for (let y = SEA; y < SEA + 3; y++) w[idx(50, y, 50)] = MIZU;
    w[idx(50, SEA + 3, 50)] = GLASS;
    expect(findTanks(w)).toEqual([]);
    box(w, 70, 76, 70, 76);
    w[idx(70, SEA + 2, 73)] = AIR;
    expect(findTanks(w)).toHaveLength(1);
  });

  it('まえからの せっけいずの すいそうは、ぜんぶ すいそうと みなす', () => {
    const rooms = Object.fromEntries(BLUEPRINTS.filter(b => b.book).map(bp => {
      const w = new Uint8Array(SIZE);
      for (let x = 0; x < 96; x++) for (let z = 0; z < 96; z++) w[idx(x, SEA - 1, z)] = ISHI;
      for (const c of placeCells(bp, 48, SEA, 48, 0)) w[idx(c.x, c.y, c.z)] = c.b;
      return [bp.id, findTanks(w).map(t => t.room)];
    }));
    expect(rooms).toMatchInlineSnapshot(`
      {
        "kinfun": [],
        "oosuisou": [
          26,
        ],
        "pool": [
          26,
        ],
        "suisou": [
          9,
        ],
        "suizokukan": [
          26,
          9,
          9,
        ],
        "tonneru": [
          26,
        ],
      }
    `);
  });
});
