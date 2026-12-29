import { describe, expect, it } from 'vitest';
import { BOARD_NODES } from '../../../data/boardNodes';
import { TOWN_POINTS } from './towns';
import { PLACE_POINTS } from './places';
import { pointSpec } from './look';
import { toRubySegments } from '../../../data/furigana';

describe('地図のマスの絵', () => {
  const all = { ...TOWN_POINTS, ...PLACE_POINTS };
  const towns = BOARD_NODES.filter(n => n.type !== 'route');

  it('道のマスのほかは、どのマスにも自分の絵がある（同じ絵を使い回さない）', () => {
    expect(towns.filter(n => !all[n.id]).map(n => n.id)).toEqual([]);
    expect(new Set(towns.map(n => pointSpec(n)!.what)).size).toBe(towns.length);
  });

  it('盤に無い町の絵が残っていない', () => {
    const ids = new Set(towns.map(n => n.id));
    expect(Object.keys(all).filter(id => !ids.has(id))).toEqual([]);
    expect(Object.keys(all)).toHaveLength(Object.keys(TOWN_POINTS).length + Object.keys(PLACE_POINTS).length);
  });

  it('名物の名前は、漢字がすべて ふりがなで読める', () => {
    const missing = ['この町といえば', ...towns.map(n => pointSpec(n)!.what)]
      .flatMap(t => toRubySegments(t).filter(s => !s.r && /[㐀-䶿一-鿿々]/.test(s.t)).map(s => `${s.t}（${t}）`));
    expect(missing).toEqual([]);
  });
});
