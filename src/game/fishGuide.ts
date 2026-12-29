import { BOARD_NODES, NODE_MAP } from '../data/boardNodes';
import { getNeighbors } from '../utils/pathfinding';
import { computeAllStats } from './city';
import type { CityState } from './city';
import { getEquipmentLevels } from './equipment';
import { isFishingSpot, fisheryOf } from './fishMarket';
import { rigBlockReason, RIGS, RIG_ORDER } from './fishing';
import { methodOdds } from './catchForecast';
import type { FishingMethod } from './catchForecast';
import { railPassSet } from './railways';
import type { Fish, Player } from './types';

// 通常の移動と同じ隣接関係。線路は歩数ゼロ、ゴールでは旅が終わる。
// 基本のマス数だけを調べ、サイコロの出目やイベントの抽選は行わない。
export function routesFrom(start: string, rails: ReadonlySet<string>) {
  const routes = new Map([[start, { steps: 0, stops: [start] }]]);
  const queue = [start];
  while (queue.length) {
    const from = queue.shift()!;
    if (from === 'goal') continue;
    const path = routes.get(from)!;
    for (const id of getNeighbors(from)) {
      const steps = path.steps + Number(!rails.has(id));
      if ((routes.get(id)?.steps ?? Infinity) <= steps) continue;
      const stops = NODE_MAP.get(id)?.type === 'route' ? path.stops : [...path.stops, id];
      routes.set(id, { steps, stops });
      if (rails.has(id)) queue.unshift(id);
      else queue.push(id);
    }
  }
  return routes;
}

// 旅先の予測なので、手番の消費回数や所持金は制限せず、今の道具で比べる。
export const GUIDE_METHODS: FishingMethod[] = [...RIG_ORDER, 'boat'];

export function guidePercent(chance: number): string {
  if (chance > 0 && chance < 0.0001) return '0.01%未満';
  if (chance > 0.9999 && chance < 1) return '99.99%超';
  return Number((chance * 100).toFixed(2)) + '%';
}

export function fishGuide(fish: Fish, player?: Pick<Player, 'equipment' | 'currentNode'>, city?: CityState | null) {
  const routes = player ? routesFrom(player.currentNode, railPassSet(city?.rails)) : null;
  const stats = player && city ? computeAllStats(city) : null;
  const levels = player && getEquipmentLevels(player.equipment);
  const advice = !levels ? '' : !levels.rod ? 'まずは釣りざおをつけよう'
    : !levels.lure && fish.rarity !== 'common' ? 'ルアーをつけよう'
    : levels.rod + levels.lure + levels.reel < 3 * (fish.minEquipmentLevel - 1)
      ? '道具３つの平均をLv.' + (fish.minEquipmentLevel - 1) + 'まで上げよう' : '';
  const spots = BOARD_NODES.filter(node => isFishingSpot(node.id) &&
    (fish.limitedNodes ? fish.limitedNodes.includes(node.id) : fish.regions.includes(node.region)));
  return spots.map(node => {
    const route = routes?.get(node.id);
    const water = player && city ? fisheryOf(city, node.id, stats?.get(node.id)) : null;
    const methods = GUIDE_METHODS.map(method => {
      const block = player && method !== 'boat'
        ? rigBlockReason(method, player.equipment, RIGS[method].slots) : null;
      const odds = player && !advice && !block && route
        ? methodOdds(node, player.equipment, method, water?.select) : [];
      const weight = odds.find(row => row.fish.id === fish.id)?.weight;
      const chance = weight ? weight / odds.reduce((sum, row) => sum + row.weight, 0) : 0;
      const reason = !player ? '' : !route ? 'ここからは行けません' : advice || block ||
        (chance ? '' : 'この釣り方では今はかかりません');
      return { method, chance, reason };
    });
    const { chance, reason } = methods.find(row => row.method === 'futsu')!;
    return { node, route, chance, reason, methods };
  });
}
