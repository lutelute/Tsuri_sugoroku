// くにづくり: すごろくで止まったマスから、何の素材を拾うか。マスの種類の分と、その地方の名物の分がある。
// ゲームの乱数（utils/random）は使わない。使うと、釣りやカードの出方が変わってしまう。
import type { BoardNode, FishRarity, NodeType, Region, RouteTheme } from '../types';
import type { Items } from './blocks';
import { addItems } from './blocks';
import { CREW, PLAN_KEY, TOWN_PLANS } from './crew';

/** 地方の名物（土地の素材） */
export const REGION_GIFT: Record<Region, { items: Items; label: string }> = {
  hokkaido: { items: { maruta: 2 }, label: 'きたの もりの まるた' },
  tohoku: { items: { tetsu: 1 }, label: 'なんぶの てつ' },
  kanto: { items: { nuno: 1 }, label: 'きりゅうの ぬの' },
  chubu: { items: { kami: 2 }, label: 'えちぜんの かみ' },
  kinki: { items: { take: 3 }, label: 'きょうとの たけ' },
  chugoku: { items: { nendo: 2 }, label: 'びぜんの つち' },
  shikoku: { items: { nuno: 1 }, label: 'あわの あいぞめの ぬの' },
  kyushu: { items: { sekitan: 2 }, label: 'ちくほうの せきたん' },
};

const NODE_GIFT: Record<Exclude<NodeType, 'route'>, Items> = {
  start: { maruta: 2 },
  goal: { kin: 3 },
  fishing: { suna: 2, nendo: 1 },
  fishing_special: { suna: 2, tetsu: 1 },
  shop: { nuno: 1, kami: 1 },
  event_good: { kami: 1, nuno: 1 },
  event_bad: { sekitan: 2 },
  event_random: { hana: 2, sekitan: 1 },
  rest: { ishi: 3, sekitan: 1 },
  capital: { kin: 1, nuno: 1, kami: 1 },
};
const ROUTE_GIFT: Record<RouteTheme | 'none', Items> = {
  mountain: { ishi: 3, tetsu: 1 },
  sea: { suna: 3 },
  river: { nendo: 2, suna: 1 },
  town: { ita: 3 },
  none: { maruta: 1, happa: 2 },
};

/** 住人の手伝いで増える分（足りなくなりやすい順に回す） */
const HELP_ORDER = ['maruta', 'nendo', 'nuno', 'sekitan', 'kami', 'suna', 'tetsu', 'ishi'];

export interface Gathered {
  items: Items;
  /** 地方の名物の言い方 */
  label: string;
  /** 住人が手伝って増えた数 */
  helped: number;
}

export function gatherAt(node: Pick<BoardNode, 'type' | 'region' | 'routeTheme'>, help: number, turn: number): Gathered {
  const base = node.type === 'route' ? ROUTE_GIFT[node.routeTheme ?? 'none'] : NODE_GIFT[node.type];
  const gift = REGION_GIFT[node.region];
  let items = addItems(base, gift.items);
  for (let k = 0; k < help; k++) items = addItems(items, { [HELP_ORDER[(turn + k) % HELP_ORDER.length]]: 1 });
  return { items, label: gift.label, helped: help };
}

/** まちづくりの工事の分: だいくさんと、その建物の せっけいずの たね */
export function gatherTown(kinds: readonly string[]): Items {
  let items: Items = { daiku: kinds.length * CREW.build };
  for (const k of kinds) if (k in TOWN_PLANS) items = addItems(items, { [PLAN_KEY + k]: 1 });
  return items;
}

/** 釣った魚の分。伝説と幻の魚は、おなかから金が出る */
export function gatherFish(rarities: FishRarity[]): Items {
  const gold = rarities.filter(r => r === 'legendary' || r === 'mythical').length;
  return gold ? { sakana: rarities.length, kin: gold } : { sakana: rarities.length };
}
