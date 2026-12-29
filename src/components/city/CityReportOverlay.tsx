// まちづくり: 月末の市政レポート（収支・人口・発展/衰退・災害・ニュース）
// 瓦版の紙面のように、行が順に刷り上がり、収入と人口が数え上がる。
import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/useGameStore';
import { calendarLabel, BUILDING_INFO, getTownInfo, RECOVERY } from '../../game/city';
import type { CityPlayerReport } from '../../game/city';
import type { Player } from '../../game/types';
import Button from '../shared/Button';
import Ruby from '../shared/Ruby';
import RecoveryIcon from './RecoveryMark';
import Stamp from '../fx/Stamp';
import ScreenFlash from '../fx/ScreenFlash';
import { useCountUp } from '../fx/useCountUp';
import { playBad, playCardFlip } from '../../utils/sound';

const ROW_STAGGER_MS = 140;

function ReportRow({ r, player, index, top }: { r: CityPlayerReport; player: Player | undefined; index: number; top: boolean }) {
  const d = 250 + index * ROW_STAGGER_MS;
  const income = useCountUp(r.income, 900, 0, d);
  const pop = useCountUp(r.population, 900, Math.max(0, r.population - r.populationDelta), d);
  return (
    // スマホ幅でも名前が潰れないよう、1段目に名前と収入、2段目に維持費・人口・発展を並べる
    <div className="fx-rise border-b border-[#e0d0ac] py-1.5 text-[#2a2118]" style={{ '--d': `${d}ms` } as CSSProperties}>
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: player?.color }} />
        <span className="font-bold font-mincho truncate">{player?.name}</span>
        {top && (
          <span
            className="fx-stamp shrink-0 rounded px-1.5 py-0.5 text-[11px]"
            style={{ animationDelay: `${d + 700}ms`, rotate: '-8deg', borderWidth: 2 }}
          >
            <Ruby>一番かせいだ</Ruby>
          </span>
        )}
        <span className="ml-auto shrink-0 text-right tabular-nums text-[#1f6b3a] font-bold">+¥{income.toLocaleString()}</span>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-4 text-[11px] text-[#6b5a44]">
        <span className="whitespace-nowrap"><Ruby>維持費</Ruby> <b className="tabular-nums text-[#a92e1d]">{r.upkeep ? `−¥${r.upkeep.toLocaleString()}` : '—'}</b></span>
        <span className="whitespace-nowrap">
          <Ruby>人口</Ruby> <b className="tabular-nums text-[#2a2118]">{pop.toLocaleString()}</b>
          {r.populationDelta !== 0 && (
            <span className={`ml-0.5 ${r.populationDelta > 0 ? 'text-[#1f6b3a]' : 'text-[#a92e1d]'}`}>
              ({r.populationDelta > 0 ? '+' : ''}{r.populationDelta})
            </span>
          )}
        </span>
        <span className="whitespace-nowrap">
          <Ruby>レベルアップ</Ruby>{' '}
          {r.grown > 0 && (
            <span className="fx-pop font-bold text-[12px] text-[#1f6b3a]" style={{ '--d': `${d + 500}ms`, textShadow: '0 0 8px rgba(47,158,110,0.45)' } as CSSProperties}>
              ▲{r.grown}
            </span>
          )}
          {r.declined > 0 && (
            <span className="fx-pop text-[#a92e1d] ml-1" style={{ '--d': `${d + 600}ms` } as CSSProperties}>▼{r.declined}</span>
          )}
          {(r.vacated ?? 0) > 0 && (
            <span className="fx-pop ml-1" title="空き家になった建物（訪れて直せる）" style={{ '--d': `${d + 650}ms` } as CSSProperties}><Ruby>空き家</Ruby>{r.vacated}</span>
          )}
          {r.grown === 0 && r.declined === 0 && !(r.vacated ?? 0) && <span className="text-[#9a8a70]">—</span>}
        </span>
        {/* 町長と条例の内訳（収入・維持費に含まれている） */}
        {(r.mayorTax ?? 0) > 0 && (
          <span className="whitespace-nowrap" title="町長としてもらった町の税金（収入に入っている）"><Ruby>町の税金</Ruby> <b className="tabular-nums text-[#1f6b3a]">+¥{(r.mayorTax ?? 0).toLocaleString()}</b></span>
        )}
        {(r.taxPaid ?? 0) > 0 && (
          <span className="whitespace-nowrap" title="ほかの町長に払った町の税金（維持費に入っている）"><Ruby>払った税金</Ruby> <b className="tabular-nums text-[#a92e1d]">−¥{(r.taxPaid ?? 0).toLocaleString()}</b></span>
        )}
        {(r.ordinanceCost ?? 0) > 0 && (
          <span className="whitespace-nowrap" title="町長として払った、町の決まりのお金（維持費に入っている）"><Ruby>町の決まり</Ruby> <b className="tabular-nums text-[#a92e1d]">−¥{(r.ordinanceCost ?? 0).toLocaleString()}</b></span>
        )}
      </div>
    </div>
  );
}

export default function CityReportOverlay() {
  const { report, players, ack, turn, maxTurns } = useGameStore(
    useShallow(s => ({ report: s.cityReport, players: s.players, ack: s.acknowledgeCityReport, turn: s.turn, maxTurns: s.settings.maxTurns })),
  );
  // 市政だよりが届く紙の音。被害が出た月は少し遅れて凶の音
  const damaged = !!report?.disasters.some(d => d.damages.length > 0);
  useEffect(() => {
    if (!report) return;
    playCardFlip();
    if (!damaged) return;
    const t = window.setTimeout(playBad, 700);
    return () => clearTimeout(t);
  }, [report, damaged]);

  if (!report) return null;
  const cal = calendarLabel(report.turn);
  const next = calendarLabel(turn);
  const left = maxTurns > 0 ? maxTurns - turn + 1 : null;
  const nets = report.players.map(r => r.income - r.upkeep);
  const best = Math.max(...nets);
  const topIndex = best > 0 && nets.filter(n => n === best).length === 1 ? nets.indexOf(best) : -1;
  const hasDisaster = report.disasters.some(d => d.damages.length > 0);
  const afterRows = 250 + report.players.length * ROW_STAGGER_MS;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      {hasDisaster && <ScreenFlash color="#e34a33" opacity={0.25} />}
      {/* 本文だけスクロールし、「次の月へ」は下に固定 */}
      <div className="washi-card animate-bounce-in rounded-2xl w-[94%] max-w-md max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {/* 紙面の題字 */}
        <div className="relative text-center mb-3 pb-2 border-b-2 border-double border-[#9a6f24]/50">
          <p className="text-[11px] tracking-[0.3em] text-[#7a5a2a]"><Ruby>町のニュース</Ruby></p>
          <h3 className="font-brush text-3xl text-[#2a2118] leading-tight">
            {cal.year}<Ruby>年目</Ruby> {cal.month}<Ruby>月のまとめ</Ruby>
          </h3>
          {left !== null && (
            <p className="text-xs text-[#6b5a44] mt-0.5">
              <Ruby>次は</Ruby>{next.year}<Ruby>年目</Ruby>{next.month}<Ruby>月</Ruby>・<Ruby>残り</Ruby><span className="tabular-nums">{left}</span><Ruby>か月</Ruby>
            </p>
          )}
          <span className="absolute -right-1 -top-1">
            <Stamp tone="shu" size={40} delay={180} tilt={10}>まとめ</Stamp>
          </span>
        </div>

        <div className="flex justify-between text-[11px] text-[#6b5a44] border-b border-[#c9b48a] pb-1">
          <span><Ruby>名前</Ruby></span>
          <span><Ruby>今月の収入</Ruby></span>
        </div>
        <div className="mb-3" data-guide="city-report">
          {report.players.map((r, i) => (
            <ReportRow key={i} r={r} player={players[i]} index={i} top={i === topIndex} />
          ))}
        </div>

        {report.disasters.map((d, i) => (
          <div key={i} className="fx-rise mb-2" style={{ '--d': `${afterRows + i * 120}ms` } as CSSProperties}>
          <div
            className={`rounded-lg bg-[#a92e1d]/10 border border-[#a92e1d]/30 p-2 ${d.damages.length > 0 ? 'fx-shake' : ''}`}
            style={{ animationDelay: `${afterRows + i * 120 + 250}ms` }}
          >
            <p className="flex items-center gap-1.5 text-sm font-bold text-[#a92e1d] font-mincho">
              <span className="fx-stamp is-sumi shrink-0 rounded px-1 text-[11px]" style={{ borderWidth: 2, animationDelay: `${afterRows + i * 120 + 150}ms` }}><Ruby>災害</Ruby></span>
              <span><Ruby>{d.title}</Ruby>（<Ruby>{d.area}</Ruby>）</span>
            </p>
            {d.damages.length === 0 ? (
              <p className="text-xs text-[#6b5a44]"><Ruby>こわれた建物はなかった</Ruby></p>
            ) : (
              <ul className="text-[11px] text-[#4a3a28] max-h-24 overflow-y-auto">
                {d.damages.map((x, j) => (
                  <li key={j}>
                    <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: players[x.owner]?.color }} />
                    <Ruby>{getTownInfo(x.nodeId)?.name ?? x.nodeId}</Ruby>の<Ruby>{BUILDING_INFO[x.kind].name}</Ruby>が{x.destroyed ? '全部こわれた' : '一部がこわれた'}
                  </li>
                ))}
              </ul>
            )}
          </div>
          </div>
        ))}

        {/* 見舞金（全壊した建物の持ち主へ。保険で戻った建物は対象外） */}
        {report.players.some(r => (r.aid ?? 0) > 0) && (
          <div
            className="fx-rise mb-2 rounded-lg bg-[#1f6b3a]/10 border border-[#1f6b3a]/30 p-2"
            style={{ '--d': `${afterRows + report.disasters.length * 120 + 60}ms` } as CSSProperties}
          >
            <p className="flex items-center gap-1.5 text-sm font-bold text-[#1f6b3a] font-mincho">
              <RecoveryIcon size={16} />
              <Ruby>見舞金</Ruby>
              <span className="text-[10px] font-normal text-[#6b5a44]"><Ruby>全部こわれた建物の建設費の</Ruby>{Math.round(RECOVERY.aidRate * 100)}%</span>
            </p>
            <ul className="text-[11px] text-[#4a3a28]">
              {report.players.map((r, i) =>
                (r.aid ?? 0) > 0 ? (
                  <li key={i} className="flex items-center gap-1">
                    <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: players[i]?.color }} />
                    <span className="truncate">{players[i]?.name}</span>
                    <span className="ml-auto tabular-nums font-bold text-[#1f6b3a]">+¥{(r.aid ?? 0).toLocaleString()}</span>
                  </li>
                ) : null,
              )}
            </ul>
          </div>
        )}

        {report.headlines.length > 0 && (
          <ul className="mb-3 text-xs text-[#4a3a28] space-y-0.5">
            {report.headlines.map((h, i) => (
              <li key={i} className="fx-rise flex items-start gap-1.5" style={{ '--d': `${afterRows + 200 + i * 90}ms` } as CSSProperties}>
                <span className="mt-[3px] w-1.5 h-1.5 rotate-45 shrink-0 bg-[#c63a26]" aria-hidden="true" />
                <span><Ruby>{h}</Ruby></span>
              </li>
            ))}
          </ul>
        )}

        </div>
        <div className="shrink-0 border-t border-[#9a6f24]/25 px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
          <Button onClick={ack} cap="Enter" variant="primary" size="md" className="w-full min-h-11 font-mincho tracking-widest"><Ruby>次の月へ</Ruby></Button>
        </div>
      </div>
    </div>
  );
}
