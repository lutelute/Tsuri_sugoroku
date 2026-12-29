// 町の画面のいちばん上: 「おすすめの工事」（2つまで）。1回押せばその工事をする。
// どれを出すかは game/cityAdvice.ts の townMoves、文は adviceText.ts。
import { useMemo } from 'react';
import type { CityState } from '../../game/city';
import { townMoves } from '../../game/cityAdvice';
import type { TownMove } from '../../game/cityAdvice';
import { getSpecialty } from '../../game/citySpecialties';
import { gainText, goodReason, moveTitle, paybackText, reasonText } from './adviceText';
import BuildingGlyph from './BuildingGlyph';
import SpecialtyIcon from './SpecialtyIcon';
import Ruby from '../shared/Ruby';

interface TownMovesProps {
  city: CityState;
  nodeId: string;
  playerIndex: number;
  money: number;
  turn: number;
  monthsLeft: number;
  onMove: (m: TownMove) => void;
}

export default function TownMoves({ city, nodeId, playerIndex, money, turn, monthsLeft, onMove }: TownMovesProps) {
  const moves = useMemo(() => townMoves(city, nodeId, playerIndex, money, turn, monthsLeft), [city, nodeId, playerIndex, money, turn, monthsLeft]);
  const specialty = getSpecialty(nodeId);
  if (!moves.length) {
    return <p className="rounded-lg border border-kin-500/25 bg-ai-900/50 px-3 py-2 text-xs text-washi/70"><Ruby>今のお金でできる、おすすめの工事はないよ。お金をためよう。</Ruby></p>;
  }
  return (
    <section aria-label="おすすめの工事">
      <p className="mb-1 text-xs text-washi/60"><Ruby>おすすめの工事</Ruby>（<Ruby>押すとすぐできる</Ruby>）</p>
      <div className={`grid gap-1.5 ${moves.length > 1 ? 'sm:grid-cols-2' : ''}`}>
        {moves.map((m, k) => {
          const good = goodReason(m);
          return (
            <button
              key={`${m.type}-${m.plot}`}
              type="button"
              onClick={() => onMove(m)}
              data-guide={k === 0 ? 'town-best' : undefined}
              className={`ad-card min-h-14 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left shadow-lg active:scale-[0.98] transition cursor-pointer ${k === 0 ? 'is-best' : ''}`}
            >
              <span className="shrink-0">{m.kind ? <BuildingGlyph kind={m.kind} level={m.type === 'upgrade' ? Math.min(3, (city.towns[nodeId].plots[m.plot]?.level ?? 1) + 1) : city.towns[nodeId].plots[m.plot]?.level ?? 1} size={38} /> : specialty && <SpecialtyIcon icon={specialty.icon} size={36} />}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-mincho text-[15px] font-bold"><Ruby>{moveTitle(m, specialty?.name)}</Ruby></span>
                <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] font-bold">
                  <span className="text-[#1f6b3f] whitespace-nowrap"><Ruby>{gainText(m.gain)}</Ruby></span>
                  <span className="opacity-75 whitespace-nowrap"><Ruby>{paybackText(m.payback, m.verdict)}</Ruby></span>
                  {good && <span className="text-[#a92e1d] whitespace-nowrap"><Ruby>{reasonText(good)}</Ruby></span>}
                </span>
              </span>
              <span className="shrink-0 rounded-lg bg-[#3a2a0e] px-2 py-1 text-xs font-bold tabular-nums text-kin-300">¥{m.cost.toLocaleString()}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
