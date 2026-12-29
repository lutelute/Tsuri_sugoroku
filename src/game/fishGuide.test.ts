import { it, expect, afterEach } from 'vitest';
import { FISH_DATABASE } from '../data/fishDatabase';
import { resetRandomSource, setRandomSource } from '../utils/random';
import { fishGuide, routesFrom, guidePercent } from './fishGuide';
import { createInitialEquipment } from './equipment';
import { fishOdds } from './fishing';

afterEach(resetRandomSource);
it('線路は歩数を消費せず、ゴール経由の近道は使わない', () => {
  expect(routesFrom('start', new Set()).get('wakkanai')).toEqual({ steps: 2, stops: ['start', 'wakkanai'] });
  expect(routesFrom('start', new Set(['r_start_wakkanai'])).get('wakkanai')?.steps).toBe(1);
  expect(routesFrom('goal', new Set()).size).toBe(1);
});
it('図鑑の1匹の確率は釣り場の重みと一致し、抽選を進めない', () => {
  const equipment = createInitialEquipment();
  const fish = FISH_DATABASE.find(f => f.id === 'iwana')!;
  setRandomSource(() => { throw new Error('図鑑で抽選してはいけない'); });
  const here = fishGuide(fish, { equipment, currentNode: 'wakkanai' }).find(s => s.node.id === 'wakkanai')!;
  const odds = fishOdds('wakkanai', 'hokkaido', equipment, false);
  expect(here.route?.steps).toBe(0);
  expect(here.chance).toBeCloseTo(odds.find(o => o.fish.id === fish.id)!.weight / odds.reduce((s,o) => s + o.weight, 0));
  equipment.equipped.rod = null;
  expect(fishGuide(fish, {equipment, currentNode:'start'}).every(row => row.chance === 0 && row.reason.includes('釣りざお'))).toBe(true);
});
it('限定魚の出る釣り場だけを案内し、道具不足とタイトルの図鑑を区別する', () => {
  const fish = FISH_DATABASE.find(f => f.limitedNodes?.includes('amami'))!;
  expect(fishGuide(fish).map(o => o.node.id)).toEqual(['amami']);
  expect(fishGuide(fish)[0].route).toBeUndefined();
  expect(fishGuide(fish, {equipment:createInitialEquipment(), currentNode:'start'})[0].reason).toContain('平均');
});

it('仕掛けごとの候補を分け、道具が足りないときは大物をねらうの条件を知らせる', () => {
  const equipment = createInitialEquipment();
  const spot = fishOdds('choshi', 'kanto', equipment, false);
  const fish = spot.find(o => o.fish.rarity === 'rare')!.fish;
  setRandomSource(() => { throw new Error('抽選してはいけない'); });
  const rows = () => fishGuide(fish, { equipment, currentNode: 'choshi' }).find(s => s.node.id === 'choshi')!.methods;
  const [many, usual, big, boat] = rows();
  expect(many.chance).toBe(0);
  expect(usual.chance).toBeGreaterThan(0);
  expect(big.reason).toMatch(/釣りざお Lv2/);
  expect(boat.chance).toBeGreaterThan(usual.chance);
  equipment.inventory.find(e => e.id === equipment.equipped.rod)!.level = 2;
  const upgraded = rows();
  expect(upgraded[2].chance).toBeGreaterThan(upgraded[1].chance);
  expect(upgraded[2].reason).toBe('');
});

it('小さな確率同士も比較でき、丸めで０や確定にはならない', () => {
  expect([0, 0.00001, 0.0023, 0.0068, 0.999999, 1].map(guidePercent))
    .toEqual(['0%', '0.01%未満', '0.23%', '0.68%', '99.99%超', '100%']);
});
