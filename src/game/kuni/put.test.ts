import { describe, expect, it } from 'vitest';
import { AIR, BLOCK_BY_KEY } from './blocks';
import { SIZE, idx } from './world';
import type { Hit } from './world';
import { putSpot } from './put';
import type { Stander } from './put';

const id = (k: string) => BLOCK_BY_KEY.get(k)!.id;
/** たいらな じめん（y=20 まで 土） */
const flat = () => { const w = new Uint8Array(SIZE).fill(AIR); for (let x = 30; x < 50; x++) for (let z = 30; z < 50; z++) for (let y = 15; y <= 20; y++) w[idx(x, y, z)] = id('tsuchi'); return w; };
const top = (x: number, z: number): Hit => ({ x, y: 20, z, nx: 0, ny: 1, nz: 0, b: id('tsuchi'), dist: 2 });
const me = (yaw: number): Stander => ({ x: 40.5, y: 21, z: 40.5, half: 0.28, tall: 1.7, yaw });

describe('置く所', () => {
  it('じめんを押すと、その上に入る', () => {
    expect(putSpot(flat(), top(42, 40), 'sagyoudai', me(0))).toEqual({ x: 42, y: 21, z: 40, no: null });
  });
  it('足もとを見て置いても、向いている ほうの となりに入る', () => {
    expect(putSpot(flat(), top(40, 40), 'sagyoudai', me(0))).toEqual({ x: 40, y: 21, z: 41, no: null });
    expect(putSpot(flat(), top(40, 40), 'sagyoudai', me(Math.PI / 2))).toEqual({ x: 41, y: 21, z: 40, no: null });
    expect(putSpot(flat(), top(40, 40), 'sagyoudai', me(Math.PI))).toEqual({ x: 40, y: 21, z: 39, no: null });
  });
  it('前が かべなら 横へ。ぐるりと ふさがれていたら、わけが分かる', () => {
    const w = flat();
    for (const k of [1, 2]) w[idx(40, 21, 40 + k)] = id('ishi');
    const s = putSpot(w, top(40, 40), 'sagyoudai', me(0));
    expect([s.no, s.z]).toEqual([null, 40]);
    expect(Math.abs(s.x - 40)).toBe(1);
    for (let x = 38; x <= 42; x++) for (let z = 38; z <= 42; z++) if (x !== 40 || z !== 40) for (const y of [20, 21]) w[idx(x, y, z)] = id('ishi');
    expect(putSpot(w, top(40, 40), 'sagyoudai', me(0)).no).toBe('me');
  });
  it('じめんが いる物は、宙を押しても ま下の じめんに おりる', () => {
    const w = flat();
    for (let y = 21; y < 25; y++) w[idx(44, y, 40)] = id('maruta');
    const side: Hit = { x: 44, y: 23, z: 40, nx: -1, ny: 0, nz: 0, b: id('maruta'), dist: 3 };
    expect(putSpot(w, side, 'hata', me(0))).toEqual({ x: 43, y: 21, z: 40, no: null });
    // ふつうの ブロックは、横に つけられる
    expect(putSpot(w, side, 'ita', me(0))).toEqual({ x: 43, y: 23, z: 40, no: null });
  });
  it('空から見ているときは、体は じゃまを しない', () => {
    expect(putSpot(flat(), top(40, 40), 'sagyoudai', null)).toEqual({ x: 40, y: 21, z: 40, no: null });
  });
});
