import type { BoardNode, FishingRig, PlayerEquipment } from './types';
import { fishOdds, mergeSelectOpts, RARITY_RANK, RIGS } from './fishing';
import type { FishSelectOpts } from './fishing';
import { getEquippedItem } from './equipment';

export type FishingMethod = FishingRig | 'boat';

/** 図鑑の１種と釣り場全体で同じ仕掛け・漁場・船の補正を使う。 */
export function methodOdds(node: BoardNode, equipment: PlayerEquipment, method: FishingMethod, select?: FishSelectOpts) {
  if (node.type !== 'fishing' && node.type !== 'fishing_special') return [];
  if (!getEquippedItem(equipment, 'rod')) return [];
  const boat = method === 'boat';
  const opts = mergeSelectOpts(RIGS[boat ? 'futsu' : method].select, select);
  return fishOdds(node.id, node.region, equipment, node.type === 'fishing_special', boat, opts);
}

export interface CatchForecast {
  unseen: number;
  rare: number;
  unseenCount: number;
  total: number;
}

// 最初にかかる1匹の抽選だけを比較する。ミニゲームの成否・大漁の追加分は含めない。
export function catchForecast(
  node: BoardNode, equipment: PlayerEquipment, seen: Record<string, boolean>,
  select?: FishSelectOpts, method: FishingMethod = 'futsu',
): CatchForecast | null {
  const odds = methodOdds(node, equipment, method, select);
  let totalWeight = 0, unseenWeight = 0, rareWeight = 0, unseenCount = 0;
  for (const { fish, weight } of odds) {
    totalWeight += weight;
    if (!seen[fish.id]) {
      unseenCount++;
      unseenWeight += weight;
    }
    if (RARITY_RANK[fish.rarity] >= RARITY_RANK.rare) rareWeight += weight;
  }
  if (!totalWeight) return null;
  return {
    unseen: unseenWeight / totalWeight, rare: rareWeight / totalWeight,
    unseenCount, total: odds.length,
  };
}

export function chanceText(share: number): string {
  if (share > 0 && share < 0.01) return '1%未満';
  if (share > 0.99 && share < 1) return '99%超';
  return Math.round(share * 100) + '%';
}
