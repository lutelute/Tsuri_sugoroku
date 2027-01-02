// 遺跡の宝と一緒に持ち帰る、印の石を使ったせっけいず
import { Plan } from './plan';
import type { Blueprint } from './blueprints';

function gate() {
  const p = new Plan();
  p.fill(-2, 2, 0, 4, 0, 0, 'air');
  for (const x of [-2, 2]) p.fill(x, x, 0, 2, 0, 0, 'ishi');
  p.fill(-3, 3, 3, 3, 0, 0, 'ishi');
  p.set(-1, 3, 0, 'sun_stone');
  p.set(0, 3, 0, 'moon_stone');
  p.set(1, 3, 0, 'star_stone');
  p.fill(-1, 1, 4, 4, 0, 0, 'ishi');
  return p.done();
}

function spring() {
  const p = new Plan();
  p.fill(-3, 3, 0, 0, -3, 3, 'ishi');
  p.fill(-2, 2, 0, 0, -2, 2, 'mizu');
  p.corners(-3, 3, 1, 1, -3, 3, 'suishou');
  p.fill(0, 0, 0, 2, 0, 0, 'ishi');
  p.set(0, 3, 0, 'moon_stone');
  for (const d of [-1, 1]) {
    p.set(2 * d, 1, 0, 'star_stone');
    p.set(0, 1, 2 * d, 'sun_stone');
    p.fill(d, d, 1, 2, 0, 0, 'mizu');
    p.fill(0, 0, 1, 2, d, d, 'mizu');
  }
  return p.done();
}

function tower() {
  const p = new Plan();
  p.fill(-3, 3, 0, 0, -3, 3, 'ishi_renga');
  p.fill(-2, 2, 1, 9, -2, 2, 'air');
  p.corners(-2, 2, 1, 9, -2, 2, 'kuroishi');
  for (const [y, stone] of [[3, 'sun_stone'], [6, 'moon_stone'], [9, 'star_stone']] as const) {
    p.ring(-2, 2, y, y, -2, 2, 'ishi_renga');
    p.corners(-2, 2, y, y, -2, 2, stone);
  }
  p.fill(-2, 2, 10, 10, -2, 2, 'ita');
  p.ring(-2, 2, 11, 11, -2, 2, 'saku');
  p.fill(0, 0, 1, 9, -2, -2, 'maruta');
  p.fill(0, 0, 1, 10, -1, -1, 'hashigo');
  p.set(0, 11, 0, 'todai');
  return p.done();
}

// 13種類の宝がそろった記念。海にも置ける、帆を張った飾り船
function ship() {
  const p = new Plan();
  p.fill(-4, 4, 0, 0, -1, 1, 'kuroita');
  p.fill(-5, 5, 1, 1, -2, 2, 'ita');
  p.ring(-5, 5, 2, 2, -2, 2, 'kuroita');
  p.set(0, 2, 2, 'air');
  for (const d of [-1, 1]) {
    p.fill(6 * d, 6 * d, 2, 3, -1, 1, 'kuroita');
    p.set(6 * d, 4, 0, 'moon_stone');
    for (const z of [-2, 2]) p.set(d * 4, 2, z, 'star_stone');
  }
  p.fill(0, 0, 2, 10, 0, 0, 'maruta');
  p.fill(-4, 4, 8, 8, 0, 0, 'maruta');
  for (let i = 0; i < 5; i++) {
    const z = [1, 2, 2, 2, 1][i];
    p.fill(-3, 3, 4 + i, 4 + i, z, z, 'iro_shiro');
  }
  p.fill(-1, 1, 6, 6, 2, 2, 'iro_aka');
  p.fill(0, 0, 5, 7, 2, 2, 'iro_aka');
  p.set(0, 6, 2, 'sun_stone');
  p.fill(1, 2, 10, 10, 0, 0, 'iro_aka');
  return p.done();
}

export const RUIN_WORKS: readonly (Blueprint & { relics: number })[] = [
  { id: 'star_gate', name: 'ほしの もん', desc: '3つの しるしが ひかる もん', ch: 0, cost: 0, relics: 1, cells: gate() },
  { id: 'moon_spring', name: 'つきの いずみ', desc: 'つきの いしから みずが わくよ', ch: 0, cost: 0, relics: 3, cells: spring() },
  { id: 'sky_tower', name: 'ほしみの とう', desc: 'はしごを のぼって よぞらを みよう', ch: 0, cost: 0, relics: 7, cells: tower() },
  { id: 'star_ship', name: 'ほしの たからぶね', desc: 'うみにも おける きねんの かざりぶね', ch: 0, cost: 0, relics: 13, cells: ship(), float: true },
];
