import { afterEach, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../../utils/random';
import { BLOCK_BY_KEY, isItemKey } from '../../../game/kuni/blocks';
import { DRIFTS, driftLoot } from '../../../game/kuni/umi';
import { D, PLAZA, SEA, W, at, createWorld } from '../../../game/kuni/world';
import { ISLE_KINDS, createIsle } from '../../../game/kuni/isles';
import { BOAT_SPEED, Boat, berth, floats, shore } from './boat';
import { heightAt } from './body';

const shut = () => false;
const sail = (w: Uint8Array, b: Boat, x: number, z: number, sec: number, open = shut) => { for (let t = 0; t < sec; t += 1 / 60) b.update(w, 1 / 60, x, z, open); };
/** 広場から 岸へ歩いて行けば、ふねを うかべられる */
const fromShore = (w: Uint8Array): [number, number] => {
  for (let r = 1; r < 48; r++) for (let k = 0; k < 24; k++) {
    const [x, z] = [PLAZA[0] + Math.cos(k * 0.262) * r, PLAZA[1] + Math.sin(k * 0.262) * r];
    const p = berth(w, x, z, 5.5);
    if (p) return p;
  }
  throw new Error('海が ない');
};

describe('ふね', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const seeds = [3, 11, 29];

  it('どの島でも 岸から出して、海の上だけを走る', () => {
    for (const seed of seeds) {
      const w = createWorld(seed);
      const rnd = mulberry32(seed);
      const [x, z] = fromShore(w);
      expect(floats(w, x, z)).toBe(true);
      const b = new Boat(x, z, 0);
      for (let k = 0; k < 60; k++) {
        const a = rnd() * 6.28;
        for (let q = 0; q < 40; q++) {
          b.update(w, 1 / 30, Math.sin(a), Math.cos(a), shut);
          expect(floats(w, b.x, b.z)).toBe(true);
          expect(b.x).toBeGreaterThanOrEqual(2 - 1e-6);
          expect(b.x).toBeLessThanOrEqual(W - 2 + 1e-6);
          expect(b.z).toBeGreaterThanOrEqual(2 - 1e-6);
          expect(b.z).toBeLessThanOrEqual(D - 2 + 1e-6);
        }
      }
    }
  });
  it('まっすぐ走ると はやくなり、はなすと とまる', () => {
    const w = createWorld(3);
    // 島の北の はしは、どこも海
    const b = new Boat(20, 3, Math.PI / 2);
    sail(w, b, 1, 0, 3);
    expect(b.v).toBeGreaterThan(BOAT_SPEED * 0.85);
    sail(w, b, 0, 0, 5);
    expect(b.v).toBeLessThan(0.2);
  });
  it('海の はしでは とまって、向きを知らせる。となりに島があれば そのまま出る', () => {
    const w = createWorld(3);
    const b = new Boat(W - 20, 3, Math.PI / 2);
    sail(w, b, 1, 0, 5);
    expect(b.x).toBeCloseTo(W - 2, 3);
    expect(b.edge).toBe(0);
    sail(w, b, 1, 0, 1, side => side === 0);
    expect(b.x).toBeGreaterThan(W);
  });
  it('岸に おしつけると、下りられる所が ある（水の中や 高すぎる所へは 下りない）', () => {
    for (const seed of seeds) {
      const w = createWorld(seed);
      const [x, z] = fromShore(w);
      const b = new Boat(x, z, 0);
      const to = Math.atan2(PLAZA[0] - x, PLAZA[1] - z);
      for (let t = 0; t < 6 && b.push < 0.45; t += 1 / 60) b.update(w, 1 / 60, Math.sin(to), Math.cos(to), shut);
      expect(b.push, `たね ${seed}`).toBeGreaterThan(0.4);
      const p = shore(w, b.x + Math.sin(to) * 1.8, b.z + Math.cos(to) * 1.8);
      expect(p, `たね ${seed}`).not.toBeNull();
      const [px, py, pz] = p!.map(Math.floor);
      expect(py).toBeGreaterThanOrEqual(SEA);
      expect(py).toBeLessThanOrEqual(SEA + 3);
      expect(heightAt(w, px, py - 1, pz)).toBe(1);
      expect(at(w, px, py, pz)).not.toBe(BLOCK_BY_KEY.get('mizu')!.id);
    }
  });
  it('ほかの島でも、岸から ふねを出せる', () => {
    for (const kind of ISLE_KINDS) expect(fromShore(createIsle(kind, 7)), kind).toHaveLength(2);
  });
  it('ながれものが うかんで、ひろうと ある物が もらえる', () => {
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
    const w = createWorld(3);
    const b = new Boat(4, 4, 0);
    sail(w, b, 0, 0, 30);
    expect(b.drifts.length).toBeGreaterThanOrEqual(3);
    for (const d of b.drifts) expect(floats(w, d.x, d.z)).toBe(true);
    const d = b.drifts[0];
    [b.x, b.z] = [d.x + 0.5, d.z];
    const n = b.drifts.length;
    expect(b.update(w, 1 / 60, 0, 0, shut)).toBe(d);
    expect(b.drifts).toHaveLength(n - 1);
    for (const q of DRIFTS) for (const r of [0, 0.35, 0.7, 0.99]) for (const deep of [0, 20]) for (const [k, v] of Object.entries(driftLoot(q.id, deep, () => r))) { expect(isItemKey(k), k).toBe(true); expect(v).toBeGreaterThan(0); }
  });
});
