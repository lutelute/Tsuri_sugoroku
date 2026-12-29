import { useMemo, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { catchForecast } from '../../game/catchForecast';
import { computeAllStats } from '../../game/city';
import { fisheryOf } from '../../game/fishMarket';
import type { BoardNode } from '../../game/types';
import type { RankedPath } from '../../game/pathAdvice';
import CatchChances from '../fishing/CatchChances';
import Ruby from '../shared/Ruby';
import Icon from '../shared/Icon';

interface Spot {
  node: BoardNode;
  i: number;
  steps: number;
  ranked?: RankedPath;
}

// 分かれ道の表示だけを並べ替える。移動には必ず元の経路番号を使う。
export default function FishingPaths({ spots, onSelect }: { spots: Spot[]; onSelect: (i: number) => void }) {
  const [goal, setGoal] = useState<'unseen' | 'rare'>('unseen');
  const equipment = useGameStore(s => s.players[s.currentPlayerIndex]?.equipment);
  const seen = useGameStore(s => s.encyclopedias[s.currentPlayerIndex]);
  const city = useGameStore(s => s.city);
  const choices = useMemo(() => {
    if (!equipment) return [];
    const stats = city ? computeAllStats(city) : null;
    return spots.map(spot => {
      const id = spot.node.id;
      const water = city ? fisheryOf(city, id, stats?.get(id)) : null;
      const forecast = catchForecast(spot.node, equipment, seen ?? {}, water?.select);
      return { ...spot, forecast, water };
    }).sort((a, b) => (b.forecast?.[goal] ?? 0) - (a.forecast?.[goal] ?? 0)
      || (b.forecast?.unseenCount ?? 0) - (a.forecast?.unseenCount ?? 0));
  }, [city, equipment, goal, seen, spots]);

  return (
    <section aria-label="釣り場くらべ" className="space-y-2">
      <div className="flex gap-1">
        {(['unseen', 'rare'] as const).map(k => (
          <button type="button" key={k} onClick={() => setGoal(k)} aria-pressed={goal === k}
            className={`min-h-10 flex-1 text-xs cursor-pointer rounded-lg font-bold ${goal === k ? 'bg-kin-300 text-ai-950' : 'bg-ai-800 text-washi'}`}>
            <Ruby>{k === 'unseen' ? '新しい魚が多い順' : 'レアが多い順'}</Ruby>
          </button>
        ))}
      </div>
      <p className="text-[11px] text-washi/80">
        <Ruby>今の道具と「おまかせ」で、最初の1匹に食いつく確率。行き先を押すと進むよ。</Ruby>
      </p>
      {choices.map(({ i, node, forecast, water, ranked, steps }, n) => (
        <button key={i} type="button" onClick={() => onSelect(i)} data-cap={n < 9 ? n + 1 : undefined}
          className="block w-full px-3 py-2.5 text-left bg-ai-800/70 hover:bg-ai-700 border border-kin-400/30 rounded-xl cursor-pointer">
          <span className="flex items-center gap-1.5 text-xs text-washi">
            <Icon name="fish" size={17} className="text-kin-300" />
            <b className="font-mincho text-sm"><Ruby>{node.name}</Ruby></b>
            {water && <Ruby>{water.label}</Ruby>}
            <span className="ml-auto">{steps}マス</span>
          </span>
          {forecast ? <>
            <span className="text-[11px] text-washi/80">
              <Ruby>{`${forecast.total}種類のうち、まだ見ていない魚は${forecast.unseenCount}種類`}</Ruby>
            </span>
            <CatchChances forecast={forecast} />
          </> : <span className="text-xs text-washi/70"><Ruby>道具を確認しよう</Ruby></span>}
          {ranked?.warns.map(w => <span key={w.kind} className="block mt-1 text-xs text-shu-200"><Ruby>{w.label}</Ruby></span>)}
        </button>
      ))}
    </section>
  );
}
