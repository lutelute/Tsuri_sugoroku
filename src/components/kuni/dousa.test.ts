import { beforeEach, describe, expect, it } from 'vitest';
import { ALL_DOUSA, DOUSA, dousaOf, planDousa, readDousa, saveDousa, turned } from './dousa';

// node で走るので、控えの置き場所は ここで用意する
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
});

describe('うごきの れんしゅう', () => {
  it('どれも、パソコンと ゆびの やり方が 書いてある', () => {
    expect(new Set(ALL_DOUSA).size).toBe(DOUSA.length);
    for (const d of DOUSA) { expect(d.pc).not.toBe(''); expect(d.touch).not.toBe(''); expect(d.need).toBeGreaterThan(0); }
    // ゆびの やり方に、キーや マウスの話を 出さない
    for (const d of DOUSA) expect(d.touch).not.toMatch(/キー|マウス|クリック|ホイール/);
  });
  it('ブロックを 持っていない人は、先に ほってから 置く', () => {
    expect(planDousa(['place'], false)).toEqual(['dig', 'place']);
    expect(planDousa(['place'], true)).toEqual(['place']);
    expect(planDousa(ALL_DOUSA, false)).toEqual(ALL_DOUSA);
    expect(ALL_DOUSA.indexOf('dig')).toBeLessThan(ALL_DOUSA.indexOf('hold'));
    // ほる回数だけ ブロックが 手に入るので、置く回数に 足りる
    expect(dousaOf('dig').need).toBeGreaterThanOrEqual(dousaOf('place').need);
  });
  it('向きは、ひとまわりの つなぎ目でも 小さく数える', () => {
    expect(turned(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2, 5);
    expect(turned(0, 1)).toBeCloseTo(1, 5);
  });
  it('できた物は、パソコンと ゆびで 別に おぼえ、こわれた控えでも 開ける', () => {
    expect(readDousa('pc')).toEqual({ seen: false, done: [] });
    saveDousa('pc', ['dig']);
    saveDousa('pc', ['look']);
    expect(readDousa('pc')).toEqual({ seen: true, done: ['look', 'dig'] });
    expect(readDousa('touch').seen).toBe(false);
    store.set('tsuri_kuni_dousa', '{"pc":{"done":"x"},"touch":3}');
    expect(readDousa('pc')).toEqual({ seen: false, done: [] });
    expect(readDousa('touch')).toEqual({ seen: false, done: [] });
  });
});
