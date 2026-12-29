import { useMemo, useState } from 'react';
import { NODE_MAP } from '../../data/boardNodes';
import type { Fish } from '../../game/types';
import { fishGuide, GUIDE_METHODS, guidePercent } from '../../game/fishGuide';
import { RIGS } from '../../game/fishing';
import { boatFishingCost } from '../../game/fishMarket';
import RigGlyph from '../fishing/RigGlyph';
import Icon from '../shared/Icon';
import { useGameStore } from '../../store/useGameStore';
import Ruby from '../shared/Ruby';
import { REGION_LABELS } from './encyclopediaFilter';

export default function FishGuide({ fish, seat }: { fish: Fish; seat?: number }) {
  const player = useGameStore(s => seat == null ? undefined : s.players[seat]);
  const city = useGameStore(s => seat == null ? null : s.city);
  const turn = useGameStore(s => s.turn);
  const [selected, setSelected] = useState(GUIDE_METHODS.indexOf('futsu'));
  const method = GUIDE_METHODS[selected];
  const [byOdds, setByOdds] = useState(false);
  const [all, setAll] = useState(false);
  const spots = useMemo(() => fishGuide(fish, player, city), [fish, player, city]);
  const ranked = spots.map(spot => ({ ...spot, ...spot.methods[selected] })).sort((a, b) =>
    (byOdds ? b.chance - a.chance : 0) || (a.route?.steps ?? Infinity) - (b.route?.steps ?? Infinity));
  const commonTip = ranked[0]?.reason && ranked.every(row => row.reason === ranked[0].reason) ? ranked[0].reason : '';
  return (
    <details className="mt-3 bg-ai-950/55 rounded-xl border border-kin-500/30 px-3 text-xs text-washi">
      <summary className="cursor-pointer text-sm py-3 font-bold text-kin-200"><Ruby>この魚に会える釣り場</Ruby>（{spots.length}）</summary>
      {player ? <>
        <p className="text-washi/75"><Ruby>今の道具で、最初の１匹にこの魚が食いつく確率です。釣り方ごとに、一番高いものを出しています。</Ruby></p>
        <div className="flex gap-1 my-2">
          {['近い順', '釣れやすい順'].map((label, i) => (
            <button key={label} type="button" aria-pressed={byOdds === !!i} onClick={() => setByOdds(!!i)}
              className={'flex-1 min-h-10 rounded-lg ' + (byOdds === !!i ? 'bg-kin-300 text-ai-950 font-bold' : 'bg-ai-800 text-washi')}>
              <Ruby>{label}</Ruby>
            </button>
          ))}
        </div>
        <div role="group" aria-label="釣り方をくらべる" className="grid grid-cols-2 gap-1.5 mb-2">
          {GUIDE_METHODS.map((m, i) => {
            const best = Math.max(0, ...spots.map(s => s.methods[i].chance));
            return <button type="button" key={m} aria-pressed={selected === i} onClick={() => setSelected(i)}
              className={'cursor-pointer rounded-lg flex flex-wrap items-center gap-x-1 border min-h-12 p-1.5 ' +
                (selected === i ? 'bg-emerald-700/30 text-emerald-200 border-emerald-300' : 'bg-ai-900 text-washi border-washi/20')}>
              {m === 'boat' ? <Icon name="boat" size={21} /> : <RigGlyph rig={m} size={22} />}
              <Ruby>{m === 'boat' ? '船釣り' : RIGS[m].name}</Ruby>
              <b className="tabular-nums ml-auto">{best ? guidePercent(best) : '―'}</b>
            </button>;
          })}
        </div>
        <p className="pb-2 text-washi/80" aria-live="polite">
          <Ruby>{method === 'boat'
            ? '船釣りは３回分。今の料金は ¥' + boatFishingCost(city, turn).toLocaleString() + '。'
            : RIGS[method].name + 'は釣り' + RIGS[method].slots + '回分。' + RIGS[method].desc}</Ruby>
        </p>
      </> : <p className="mb-2 text-washi/70"><Ruby>旅の途中で開くと、今いるマスからの道もわかるよ。</Ruby></p>}
      {commonTip && <p className="text-kin-200 pb-2"><Ruby>{commonTip}</Ruby></p>}
      {!spots.length && <p className="pb-3"><Ruby>ふつうの釣り場では見つかりません</Ruby></p>}
      {ranked.slice(0, all ? undefined : 3).map(({ node, route, chance, reason }) => (
        <div key={node.id} className="border-t border-washi/15 py-2">
          <div className="flex items-center gap-2 flex-wrap">
            <b className="font-mincho text-sm"><Ruby>{node.name}</Ruby></b>
            <span className="text-washi/70"><Ruby>{REGION_LABELS[node.region]}</Ruby></span>
            {route && <span>{route.steps ? route.steps + 'マス' : <Ruby>現在地</Ruby>}</span>}
            {chance > 0 && <b className="ml-auto tabular-nums text-emerald-300">{guidePercent(chance)}</b>}
          </div>
          {reason && !commonTip && <p className="text-kin-200"><Ruby>{reason}</Ruby></p>}
          {route && route.steps > 0 && <details>
            <summary className="cursor-pointer py-2 text-ai-200"><Ruby>道順を見る</Ruby></summary>
            <p className="leading-loose"><Ruby>{route.stops.map(id => NODE_MAP.get(id)!.name).join(' → ')}</Ruby></p>
          </details>}
        </div>
      ))}
      {spots.length > 3 && <button type="button" className="w-full min-h-11 text-kin-300" aria-expanded={all}
        onClick={() => setAll(v => !v)}><Ruby>{all ? '３か所に戻す' : 'すべての釣り場を見る'}</Ruby></button>}
    </details>
  );
}
