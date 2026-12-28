// くにづくり: すごろくの進み具合を見て、止まったマスの素材・釣った魚・まちづくりの工事（だいくさんと せっけいず）・年度末の称号（ひらめき）を拾う。
// ゲームのストアには手を入れない（見るだけ）。拾った物は useKuniPocket にためて、島を開いたときに入れる。
import { useEffect } from 'react';
import { NODE_MAP } from '../../data/boardNodes';
import { FISH_DATABASE } from '../../data/fishDatabase';
import type { FishRarity, GameState, Player } from '../../game/types';
import type { CityState } from '../../game/city';
import type { Items } from '../../game/kuni/blocks';
import { gatherAt, gatherFish, gatherTown } from '../../game/kuni/gather';
import { AWARD_IDEA, IDEA_KEY } from '../../game/kuni/crew';
import { helpers } from '../../game/kuni/nation';
import { useGameStore } from '../../store/useGameStore';
import { readKuniCard, useKuniPocket } from '../../store/useKuniPocket';
import type { KuniPerson } from '../../store/useKuniPocket';
import { getUid } from '../../utils/storage';

type Watched = Pick<GameState, 'screen' | 'turnPhase' | 'players' | 'currentPlayerIndex' | 'turn'> & Partial<Pick<GameState, 'city' | 'cityYearEnd'>>;
export interface Found { items: Items; label: string; helped: number; tick: boolean; /** アカウントにつないだ席の人（その人の くにへ とどける） */ to?: KuniPerson }

let rarityOf: Map<string, FishRarity> | null = null;

const personOf = (p: Player): KuniPerson | undefined => (p.uid ? { uid: p.uid, name: p.name } : undefined);

/** 2つの状態を見くらべて、拾った物を返す（人の番だけ。CPU の分は拾わない）。help は、その人の くにの てつだいの数 */
export function foundBetween(prev: Watched, now: Watched, help: (to?: KuniPerson) => number): Found[] {
  if (prev.screen !== 'game' || now.screen !== 'game') return [];
  const out: Found[] = [];
  if (prev.turnPhase === 'node_action' && now.turnPhase !== 'node_action' && prev.turn === now.turn && prev.currentPlayerIndex === now.currentPlayerIndex) {
    const p = now.players[now.currentPlayerIndex];
    const node = p && !p.isCpu ? NODE_MAP.get(p.currentNode) : undefined;
    if (node) out.push({ ...gatherAt(node, help(personOf(p)), now.turn), tick: true, to: personOf(p) });
  }
  if (prev.players !== now.players && prev.players.length === now.players.length) {
    now.players.forEach((p, i) => {
      const fresh = p.isCpu || prev.players[i].id !== p.id ? [] : p.caughtFish.slice(prev.players[i].caughtFish.length);
      if (!fresh.length) return;
      rarityOf ??= new Map(FISH_DATABASE.map(f => [f.id, f.rarity]));
      out.push({ items: gatherFish(fresh.map(f => rarityOf!.get(f.fishId) ?? 'common')), label: '', helped: 0, tick: false, to: personOf(p) });
    });
  }
  const human = (i: number): Player | undefined => (now.players[i]?.isCpu ? undefined : now.players[i]);
  if (prev.city && now.city && prev.city !== now.city) {
    for (const [i, kinds] of worksBetween(prev.city, now.city)) {
      const p = human(i);
      if (p) out.push({ items: gatherTown(kinds), label: '', helped: 0, tick: false, to: personOf(p) });
    }
  }
  if (now.cityYearEnd && !prev.cityYearEnd) {
    now.players.forEach((_, i) => {
      const p = human(i);
      const won = now.cityYearEnd!.titles.filter(t => t.playerIndex === i && t.prize >= 0).length;
      if (p && won) out.push({ items: { [IDEA_KEY]: won * AWARD_IDEA }, label: '', helped: 0, tick: false, to: personOf(p) });
    });
  }
  return out;
}

/** まちづくりで、あたらしく建った物と しいた線路（持ち主の席 → 種類の並び）。買い取りは数えない */
export function worksBetween(prev: CityState, now: CityState): Map<number, string[]> {
  const out = new Map<number, string[]>();
  const add = (owner: number, kind: string) => out.set(owner, [...(out.get(owner) ?? []), kind]);
  for (const [id, town] of Object.entries(now.towns)) {
    const was = prev.towns[id];
    if (was === town) continue;
    town.plots.forEach((q, k) => { if (q && q.kind !== was?.plots[k]?.kind) add(q.owner, q.kind); });
  }
  if (now.rails && now.rails !== prev.rails) for (const [id, owner] of Object.entries(now.rails)) if (prev.rails?.[id] === undefined) add(owner, 'rail');
  return out;
}

export function useKuniGather(): void {
  useEffect(() => useGameStore.subscribe((now, prev) => {
    if (now.turnPhase === prev.turnPhase && now.players === prev.players && now.city === prev.city && now.cityYearEnd === prev.cityYearEnd) return;
    for (const f of foundBetween(prev, now, to => helpers(readKuniCard(to?.uid ?? getUid())?.people ?? 0))) useKuniPocket.getState().receive(f.items, f.label, f.helped, f.tick, f.to);
  }), []);
}
