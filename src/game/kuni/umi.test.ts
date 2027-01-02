// うみの そこ: どの ふかさ・どの種でも、泳いで貝とうずしおへ行けて、いきが足りる海ができるか
import { describe, expect, it } from 'vitest';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import { KIND_BY_ID } from './fishArt';
import { floorScale } from './mugen';
import { BUMP, SEAS, SEA_LID, TOUCHES, airOf, chestKakera, createDive, isNushiDepth, pearls, seaKakera, seaLoot, seaOf, shellKakera, startDepths, swimField, swimSpeed } from './umi';
import type { Dive } from './umi';
import { D, H, SIZE, W, at, idx, posOf } from './world';

const DEPTHS = [1, 2, 3, 4, 6, 7, 8, 10, 12, 13, 15, 16, 18, 19, 21, 22, 31];
const dives = new Map<string, Dive>();
const dive = (d: number, seed = 1): Dive => { const k = `${d}/${seed}`; let p = dives.get(k); if (!p) { p = createDive(d, seed); dives.set(k, p); } return p; };
const beside = (field: Uint8Array, [x, y, z]: readonly [number, number, number]) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => field[idx(x + a, y + b, z + c)] > 0);

describe('うみの そこ', () => {
  it('海の決まり: 魚とブロックが実在し、ぬしは3つごと', () => {
    expect(new Set(SEAS.map(s => s.id)).size).toBe(SEAS.length);
    for (const s of SEAS) {
      for (const k of [...s.school, ...s.lone, s.nushi]) expect(KIND_BY_ID.has(k), `${s.id} ${k}`).toBe(true);
      for (const b of [s.sand, s.patch, s.rock, s.vein, ...s.deco, ...s.lamps]) expect(bid(b), `${s.id} ${b}`).toBeGreaterThan(0);
      expect(s.name).toMatch(/^[ぁ-んァ-ヶー ]+$/);
    }
    // うみの そこの魚は、どれも どこかの海にいる
    const all = new Set(SEAS.flatMap(s => [...s.school, ...s.lone, s.nushi]));
    expect([...KIND_BY_ID.values()].filter(k => k.place === 'soko' && !all.has(k.id)).map(k => k.id)).toEqual([]);
    expect([1, 2, 3, 4, 21, 22].map(d => seaOf(d).id)).toEqual(['u_sango', 'u_sango', 'u_sango', 'u_mori', 'u_hi', 'u_sango']);
    expect([1, 3, 6, 7].map(isNushiDepth)).toEqual([false, true, true, false]);
    expect(startDepths(0)).toEqual([1]);
    expect(startDepths(8)).toEqual([1, 4, 7]);
  });

  it.each(DEPTHS)('ふかさ %i: 貝・たからばこ・あわ・うずしおへ泳いで行ける', depth => {
    for (const seed of [1, 2, 3]) {
      const p = dive(depth, seed);
      const { sea } = p;
      const where = `${depth}/${seed}`;
      const field = swimField(p.world, p.start);
      expect(p.goal).toBe(isNushiDepth(depth) ? 'nushi' : 'shells');
      expect(sea.shells.length, where).toBe(isNushiDepth(depth) ? 0 : 3 + Math.min(3, Math.floor(depth / 4)));
      expect(new Set(sea.shells).size, where).toBe(sea.shells.length);
      for (const i of sea.shells) { expect(p.world[i], where).toBe(bid('kai')); expect(beside(field, posOf(i)), where).toBe(true); }
      expect(p.world[sea.chest], where).toBe(bid('takara'));
      expect(beside(field, posOf(sea.chest)), where).toBe(true);
      expect(field[idx(...p.exit)], where).toBe(1);
      for (const [x, y, z] of sea.vents) { expect(at(p.world, x, y, z), where).toBe(AIR); expect(field[idx(x, y, z)], where).toBe(1); }
      expect(Math.hypot(p.start[0] - p.exit[0], p.start[2] - p.exit[2]), where).toBeGreaterThan(30);
      // はじめの所は まわりが あいている
      for (const [a, b, c] of [[0, 0, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) expect(at(p.world, p.start[0] + a, p.start[1] + b, p.start[2] + c), where).toBe(AIR);
      // 泳げる所は 箱の外へ もれない
      let open = 0;
      for (let i = 0; i < SIZE; i++) if (field[i]) { open++; const [x, y, z] = posOf(i); if (x < 10 || x > W - 11 || z < 10 || z > D - 11 || y >= SEA_LID) throw new Error(`${where}: ${x},${y},${z}`); }
      expect(open, where).toBeGreaterThan(30000);
      expect(SEA_LID + 5).toBeLessThan(H);
      for (const s of sea.shoals) { expect(KIND_BY_ID.has(s.k)).toBe(true); expect(BLOCK_BY_ID[at(p.world, s.x, s.y, s.z)]?.solid ?? 0, where).toBe(0); }
    }
  });

  it('同じ種なら同じ海。サメは 3より深い所から。ようかいを出さない くにでは いない', () => {
    expect(Buffer.compare(createDive(4, 9).world, createDive(4, 9).world)).toBe(0);
    expect(dive(1).sea.sharks.length + dive(1).sea.jellies.length).toBe(0);
    expect(dive(7).sea.sharks.length).toBeGreaterThan(0);
    const calm = createDive(7, 1, { yokai: false });
    expect(calm.sea.sharks.length + calm.sea.jellies.length).toBe(0);
    expect(dive(6).sea.nushi?.k).toBe('sennen');
    expect(dive(6).sea.sharks.length).toBe(0);
  });

  it('いきは、はじめの かぶとで 80びょう。つよくするほど 長く、深いほど 短い', () => {
    expect(airOf(1, 0, 0)).toBe(0);
    expect(airOf(1, 1, 0)).toBeCloseTo(80);
    expect(airOf(10, 1, 0)).toBeLessThan(20);
    expect(airOf(10, 1, 18)).toBeCloseTo(80);
    for (let d = 1; d < 60; d++) expect(airOf(d + 1, 2, 10)).toBeLessThanOrEqual(airOf(d, 2, 10));
    for (let p = 0; p < 60; p++) expect(airOf(20, 3, p + 1)).toBeGreaterThanOrEqual(airOf(20, 3, p));
    // はじめの海は、いちばん遠い うずしおまで まっすぐ泳いで、いきの 4ぶんの1より少ない
    for (const seed of [1, 2, 3]) { const p = dive(1, seed); expect(Math.hypot(p.start[0] - p.exit[0], p.start[2] - p.exit[2]) / swimSpeed(false)).toBeLessThan(20); }
    expect(BUMP.shark).toBeLessThan(0.2);
    expect(TOUCHES).toBe(3);
  });

  it('もらえる物は、深いほど多い', () => {
    for (const f of [shellKakera, seaKakera, chestKakera]) { expect(f(1)).toBeGreaterThan(0); expect(f(31)).toBeGreaterThan(f(1)); }
    expect(seaKakera(3)).toBeGreaterThan(seaKakera(4));
    expect(floorScale(1)).toBe(1);
    expect(pearls(1)).toBe(1);
    for (let d = 1; d < 40; d++) for (const r of [0, 0.5, 0.99]) for (const [k, n] of Object.entries(seaLoot(d, () => r))) { expect(k.length).toBeGreaterThan(0); expect(n).toBeGreaterThan(0); }
  });
});
