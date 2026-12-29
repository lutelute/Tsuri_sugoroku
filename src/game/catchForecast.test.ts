import { afterEach, describe, expect, it } from 'vitest';
import { NODE_MAP } from '../data/boardNodes';
import { resetRandomSource, setRandomSource } from '../utils/random';
import { createInitialEquipment } from './equipment';
import { catchForecast, chanceText } from './catchForecast';
import { fishOdds } from './fishing';

const spot = NODE_MAP.get('choshi')!;
afterEach(resetRandomSource);

describe('釣り場くらべ', () => {
  it('同じ道具の抽選確率を図鑑で分け、次の乱数を消費しない', () => {
    const eq = createInitialEquipment();
    setRandomSource(() => { throw new Error('予報で抽選してはいけない'); });
    const odds = fishOdds(spot.id, spot.region, eq, spot.type === 'fishing_special');
    const seen = Object.fromEntries(odds.slice(1).map(o => [o.fish.id, true]));
    const forecast = catchForecast(spot, eq, seen)!;
    expect(forecast.unseenCount).toBe(1);
    expect(forecast.unseen).toBeCloseTo(odds[0].weight / odds.reduce((a, o) => a + o.weight, 0));
    expect(catchForecast(spot, eq, {})?.unseen).toBe(1);
    expect(catchForecast(spot, eq, { ...seen, [odds[0].fish.id]: true })?.unseen).toBe(0);
  });
  it('仕掛け・船・釣り場の状態の制限を同時に反映する', () => {
    const eq = createInitialEquipment();
    expect(catchForecast(spot, eq, {}, undefined, 'kazu')?.rare).toBe(0);
    expect(catchForecast(spot, eq, {}, { commonOnly: true }, 'boat')?.rare).toBe(0);
    expect(catchForecast(spot, eq, {}, undefined, 'oomono')!.rare).toBeGreaterThan(catchForecast(spot, eq, {})!.rare);
    expect(catchForecast(spot, eq, {}, undefined, 'boat')?.rare).toBe(1);
  });
  it('釣りざおがないときと釣り場以外では予報を出さない', () => {
    const eq = createInitialEquipment();
    expect(catchForecast(NODE_MAP.get('tokyo')!, eq, {})).toBeNull();
    eq.equipped.rod = null;
    expect(catchForecast(spot, eq, {})).toBeNull();
  });
  it('小さい可能性をゼロや確定と表示しない', () => {
    expect([0, 0.001, 0.457, 0.9999, 1].map(chanceText)).toEqual(['0%', '1%未満', '46%', '99%超', '100%']);
  });
});
