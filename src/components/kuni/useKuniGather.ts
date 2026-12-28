// くにづくり: すごろくの進み具合を見て、止まったマスの素材と、釣った魚を拾う。
// ゲームのストアには手を入れない（見るだけ）。拾った物は useKuniPocket にためて、島を開いたときに入れる。
import { useEffect } from 'react';
import { NODE_MAP } from '../../data/boardNodes';
import { FISH_DATABASE } from '../../data/fishDatabase';
import type { FishRarity, GameState } from '../../game/types';
import type { Items } from '../../game/kuni/blocks';
import { gatherAt, gatherFish } from '../../game/kuni/gather';
import { helpers } from '../../game/kuni/nation';
import { useGameStore } from '../../store/useGameStore';
import { readKuniCard, useKuniPocket } from '../../store/useKuniPocket';

type Watched = Pick<GameState, 'screen' | 'turnPhase' | 'players' | 'currentPlayerIndex' | 'turn'>;
export interface Found { items: Items; label: string; helped: number; tick: boolean }

let rarityOf: Map<string, FishRarity> | null = null;

/** 2つの状態を見くらべて、拾った物を返す（人の番だけ。CPU の分は拾わない） */
export function foundBetween(prev: Watched, now: Watched, help: number): Found[] {
  if (prev.screen !== 'game' || now.screen !== 'game') return [];
  const out: Found[] = [];
  if (prev.turnPhase === 'node_action' && now.turnPhase !== 'node_action' && prev.turn === now.turn && prev.currentPlayerIndex === now.currentPlayerIndex) {
    const p = now.players[now.currentPlayerIndex];
    const node = p && !p.isCpu ? NODE_MAP.get(p.currentNode) : undefined;
    if (node) out.push({ ...gatherAt(node, help, now.turn), tick: true });
  }
  if (prev.players !== now.players && prev.players.length === now.players.length) {
    const fresh = now.players.flatMap((p, i) => (p.isCpu || prev.players[i].id !== p.id ? [] : p.caughtFish.slice(prev.players[i].caughtFish.length)));
    if (fresh.length) {
      rarityOf ??= new Map(FISH_DATABASE.map(f => [f.id, f.rarity]));
      out.push({ items: gatherFish(fresh.map(f => rarityOf!.get(f.fishId) ?? 'common')), label: '', helped: 0, tick: false });
    }
  }
  return out;
}

export function useKuniGather(): void {
  useEffect(() => useGameStore.subscribe((now, prev) => {
    if (now.turnPhase === prev.turnPhase && now.players === prev.players) return;
    for (const f of foundBetween(prev, now, helpers(readKuniCard()?.people ?? 0))) useKuniPocket.getState().receive(f.items, f.label, f.helped, f.tick);
  }), []);
}
