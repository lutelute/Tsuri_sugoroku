// まちづくり: 町の区画パネル。建設・再開発・買収と、寄り道（釣り/釣具店/祭り/湯治）への入口。
import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/useGameStore';
import { NODE_MAP } from '../../data/boardNodes';
import {
  getTownInfo, computeAllStats, plotIncome, poweredTownsWithBuildings, upgradeCost, acquireCost, renovateCost,
  isUpgradable, monopolyOwner, effectiveLandValue, BUILDING_INFO, TOWN_CLASS_INFO, MAX_BUILDING_LEVEL,
  CITY_ACTIONS_PER_VISIT, CITY_ECONOMY, TIER_LABEL, calendarLabel, recoveryMonthsLeft, RECOVERY,
} from '../../game/city';
import type { BuildingKind, TownStats } from '../../game/city';
import { previewUpgrade, previewAcquire } from '../../game/cityAdvice';
import { cpuLine } from '../../data/cpuPersonas';
import { BuildOptions, PlotActionPreview, TownNeedsLine, EarnedChip } from './BuildPreview';
import type { EarnedNote } from './BuildPreview';
import BuildingGlyph from './BuildingGlyph';
import RecoveryIcon from './RecoveryMark';
import CardPlayBar from './CardPlayBar';
import { CardIcon } from './CardHand';
import CardShop from './CardShop';
import SpecialtyCard from './SpecialtyCard';
import TownTraitBadges from './TownTraitBadges';
import TownScene from './TownScene';
import TownMoves from './TownMoves';
import type { TownMove } from '../../game/cityAdvice';
import { useSettingsStore } from '../../store/useSettingsStore';
import TownFishBand from './TownFishBand';
import MayorSection from './MayorSection';
import RailSection from './RailSection';
import { hasCardShop } from '../../game/cityCards';
import Button from '../shared/Button';
import Icon from '../shared/Icon';
import Ruby from '../shared/Ruby';
import { playBuild, playStamp } from '../../utils/sound';
import { useReducedMotion } from '../fx/useReducedMotion';

/** 祭りの提灯の小さな印（絵文字の代わり） */
function LanternIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <rect x="5.5" y="1" width="5" height="1.6" rx="0.5" fill="#1a1510" />
      <ellipse cx="8" cy="8" rx="5.2" ry="5.4" fill="#e34a33" />
      <path d="M3.4 6.4h9.2M3 8.2h10M3.4 10h9.2" stroke="#a92e1d" strokeWidth="0.6" />
      <rect x="5.5" y="13.2" width="5" height="1.6" rx="0.5" fill="#1a1510" />
    </svg>
  );
}

function DemandBar({ label, value }: { label: string; value: number }) {
  const v = Math.max(-2, Math.min(2, value));
  const h = Math.abs(v) / 2; // 0..1
  const pos = v >= 0;
  return (
    <div className="flex flex-col items-center gap-0.5" title={`${label}の必要度 ${value > 0 ? '+' : ''}${value}`}>
      <div className="relative w-3 h-10 bg-ai-950/60 rounded-sm border border-kin-500/20 overflow-hidden">
        <div className="absolute left-0 right-0 top-1/2 h-px bg-washi/30" />
        <div
          className={`absolute left-0 right-0 ${pos ? 'bg-emerald-400' : 'bg-shu-500'}`}
          style={pos ? { bottom: '50%', height: `${h * 50}%` } : { top: '50%', height: `${h * 50}%` }}
        />
      </div>
      <span className="text-[10px] text-washi/70"><Ruby>{label}</Ruby></span>
    </div>
  );
}

function Stat({ label, value, tone = 'text-washi' }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="bg-ai-950/40 rounded-lg px-2 py-1 border border-kin-500/15 min-w-0">
      <div className="text-[10px] text-washi/50 leading-tight"><Ruby>{label}</Ruby></div>
      <div className={`text-sm font-bold tabular-nums leading-tight ${tone}`}>{value}</div>
    </div>
  );
}

export default function CityOverlay() {
  const { city, players, currentPlayerIndex, cityActionsThisTurn, cityBonusActions, capitalDoneThisTurn, cityBuild, cityUpgrade, cityAcquire, cityRenovate, setTurnPhase } = useGameStore(
    useShallow(s => ({
      city: s.city,
      players: s.players,
      currentPlayerIndex: s.currentPlayerIndex,
      cityActionsThisTurn: s.cityActionsThisTurn,
      cityBonusActions: s.cityBonusActions,
      capitalDoneThisTurn: s.capitalDoneThisTurn,
      cityBuild: s.cityBuild,
      cityUpgrade: s.cityUpgrade,
      cityAcquire: s.cityAcquire,
      cityRenovate: s.cityRenovate,
      setTurnPhase: s.setTurnPhase,
    })),
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [showShop, setShowShop] = useState(false);
  const advice = useSettingsStore(s => s.adviceEnabled);
  const buyCityCard = useGameStore(s => s.buyCityCard);
  const cityBuySpecialty = useGameStore(s => s.cityBuySpecialty);
  const cityEnact = useGameStore(s => s.cityEnact);
  const cityLayRail = useGameStore(s => s.cityLayRail);
  const turn = useGameStore(s => s.turn);
  const handSize = useGameStore(s => s.cityCards?.hands[s.currentPlayerIndex]?.length ?? 0);
  const [error, setError] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const actionRef = useRef<HTMLDivElement>(null);
  // 見込み札（損得係）: 残りの月数と、建てた直後に数秒だけ出す「来月から 月に +¥…」の札
  const maxTurns = useGameStore(s => s.settings.maxTurns);
  const monthsLeft = maxTurns > 0 ? Math.max(1, maxTurns - turn + 1) : 24;
  const [earned, setEarned] = useState<EarnedNote | null>(null);
  useEffect(() => {
    if (!earned) return;
    const t = window.setTimeout(() => setEarned(null), 4500);
    return () => clearTimeout(t);
  }, [earned]);
  const noteEarned = (gain: number, kind: BuildingKind | null, quote?: EarnedNote['quote']) => setEarned({ gain, kind, quote, seq: Date.now() });

  // 区画を選んだら、建てる/再開発の操作が見える位置まで寄せる（スマホでは区画の下が画面外になりやすい）
  useEffect(() => {
    if (selected === null) return;
    actionRef.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [selected, reduced]);

  const player = players[currentPlayerIndex];
  const nodeId = player?.currentNode ?? '';
  const node = NODE_MAP.get(nodeId);
  const info = getTownInfo(nodeId);
  const stats = useMemo(() => (city ? computeAllStats(city) : null), [city]);
  if (!city || !info || !node || !stats) return null;

  const town = city.towns[nodeId];
  const st: TownStats = stats.get(nodeId)!;
  const actionsMax = CITY_ACTIONS_PER_VISIT + cityBonusActions;
  const actionsLeft = actionsMax - cityActionsThisTurn;
  const mono = monopolyOwner(town);
  const sel = selected !== null ? town.plots[selected] : undefined;
  const tier = town.tier ?? 0;
  const land = effectiveLandValue(nodeId, town);
  const inspected = (city.inspections ?? []).some(x => x.nodeId === nodeId && x.playerIndex === currentPlayerIndex);
  // 復興特需（災害の後の6か月）: 建設・再開発・空き家の修理が割引き
  const recoveryLeft = recoveryMonthsLeft(town);
  const recoveryOff = Math.round((1 - RECOVERY.costMul) * 10);

  const act = (fn: () => string | null, onDone?: () => void) => {
    const err = fn();
    setError(err);
    if (!err) {
      setSelected(null);
      onDone?.();
    }
  };

  const incomeOf = (idx: number) => {
    const p = town.plots[idx];
    if (!p) return 0;
    return plotIncome(p, nodeId, st, p.kind === 'power' ? poweredTownsWithBuildings(city, nodeId) : 0);
  };

  // おすすめの工事: 1回押せばその工事をする
  const doMove = (m: TownMove) => {
    if (m.type === 'build') act(() => cityBuild(m.plot, m.kind!), () => { playBuild(); noteEarned(m.gain, m.kind); });
    else if (m.type === 'upgrade') act(() => cityUpgrade(m.plot), () => { playBuild(); noteEarned(m.gain, null); });
    else if (m.type === 'renovate') act(() => cityRenovate(m.plot), playBuild);
    else if (m.type === 'specialty') act(() => cityBuySpecialty(), playStamp);
    else buyOut(m.plot, m.gain);
  };
  /** 買い取る。買い取られた CPU のひとことは、お知らせを増やさずこの札に添える */
  const buyOut = (plot: number, gain: number | null) => {
    const victim = players[town.plots[plot]?.owner ?? -1];
    const line = victim ? cpuLine(victim, 'acquired', turn + plot) : null;
    const quote = victim && line ? { name: victim.name, color: victim.color, line } : undefined;
    act(() => cityAcquire(plot), () => { playStamp(); if (gain !== null) noteEarned(gain, null, quote); });
  };

  const hasShop = node.type === 'shop' || !!node.shopTier;
  const isCapital = node.type === 'capital' && !!node.capitalEventId;
  const isRest = node.type === 'rest';

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px]">
      {/* 本文だけをスクロールし、「町を出る」は下に固定（スマホの縦・横どちらでも常に押せる） */}
      <div className="panel-ai fx-rise rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg md:max-w-2xl lg:max-w-5xl max-h-[94dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden relative">
        <button
          onClick={() => setTurnPhase('action_choice')}
          aria-label="閉じる"
          className="absolute top-2 right-2 z-10 w-10 h-10 flex items-center justify-center bg-ai-800/70 border border-kin-500/30 rounded-full text-washi/70 hover:text-washi transition cursor-pointer"
        >
          <Icon name="close" size={16} />
        </button>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-3">

        {/* 見出し */}
        <div className="pr-11">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-mincho text-xl font-bold text-kin-300"><Ruby>{info.name}</Ruby></h3>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-kin-500/20 border border-kin-500/35 text-kin-200">
              <Ruby>{TOWN_CLASS_INFO[info.cls].name}</Ruby>
            </span>
            {tier > 0 && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-shu-600/30 border border-shu-400/50 text-shu-100 font-mincho" title="人口が増えると町レベルが上がり、土地が増えて、土地の値段も上がる">
                <Ruby>町レベル</Ruby> {TIER_LABEL[tier]}
              </span>
            )}
            <span className="text-[11px] text-washi/55" title="高いほど、建てるお金も建物の価値も高くなる（町レベル・幸福度・公害で変わる）">
              <Ruby>土地の値段</Ruby> ×{land.toFixed(2)}
              {Math.abs(land - info.landValue) >= 0.01 && (
                <span className={land > info.landValue ? 'text-emerald-300' : 'text-shu-400'}> {land > info.landValue ? '▲' : '▼'}</span>
              )}
            </span>
            {mono !== null && (
              <span className="text-[11px] px-2 py-0.5 rounded-full border" style={{ borderColor: players[mono]?.color, color: players[mono]?.color }}>
                {players[mono]?.name}<Ruby>の独占</Ruby>（<Ruby>収入</Ruby>{CITY_ECONOMY.monopolyMul}<Ruby>倍</Ruby>）
              </span>
            )}
            {inspected && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-700/30 border border-emerald-400/40 text-emerald-200" title="次の月末、この町のあなたの建物は育ちやすい">
                <Ruby>見回りずみ</Ruby>
              </span>
            )}
            {recoveryLeft > 0 && (
              <span
                data-guide="recovery"
                className="text-[11px] px-2 py-0.5 rounded-full bg-kin-500/25 border border-kin-400/55 text-kin-100 font-mincho inline-flex items-center gap-1"
                title={`建設・レベルアップ・空き家の修理が${recoveryOff}割引き。住宅とお店の必要度も上がる`}
              >
                <RecoveryIcon size={14} />
                <Ruby>復興中</Ruby> <Ruby>あと</Ruby><span className="tabular-nums">{recoveryLeft}</span><Ruby>か月</Ruby>（{recoveryOff}<Ruby>割引き</Ruby>）
              </span>
            )}
          </div>
          <p className="text-[11px] text-washi/50 mt-0.5"><Ruby>{node.description ?? ''}</Ruby></p>
          {/* 町の特色（古都・港湾都市など。data/cityTraits.ts） */}
          <TownTraitBadges nodeId={nodeId} />
        </div>

        {/* 並べ方: スマホと iPad 縦は1列（絵 → 選んだ区画の操作 → 町の状態 → 区画の台帳 → 名産 → そのほか）。
            幅 1024px 以上（iPad 横・PC）は2列で、左に絵と操作と町の状態、右に台帳と名産とそのほか */}
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-5 lg:items-start">
        <div className="space-y-3 min-w-0">

        {/* 街並みの絵（町の絵係）。建物と空き地を押すと区画を選べる。案内（plots / plot-empty）はこの絵を指す */}
        <TownScene
          city={city}
          nodeId={nodeId}
          players={players}
          turn={turn}
          stats={st}
          selected={selected}
          onSelect={i => { setSelected(selected === i ? null : i); setError(null); }}
          guide
        />

        {/* おすすめの工事（区画を選んでいる間は、その区画の操作に場所をゆずる） */}
        {advice && selected === null && actionsLeft > 0 && (
          <TownMoves city={city} nodeId={nodeId} playerIndex={currentPlayerIndex} money={player.money} turn={turn} monthsLeft={monthsLeft} onMove={doMove} />
        )}

        {/* 選択中の区画の操作 */}
        {selected !== null && sel === null && (
          <div ref={actionRef} data-guide="build-options" className="fx-rise space-y-1.5 scroll-mb-3">
            <p className="text-xs text-washi/60"><Ruby>何を建てる？</Ruby>（<Ruby>所持金</Ruby> ¥{player.money.toLocaleString()}）</p>
            {/* 見込み札（損得係）: 月にいくら入り、何か月で元が取れるか。いちばん良い物に「おすすめ」 */}
            <BuildOptions
              city={city}
              nodeId={nodeId}
              plotIndex={selected}
              playerIndex={currentPlayerIndex}
              money={player.money}
              turn={turn}
              monthsLeft={monthsLeft}
              canAct={actionsLeft > 0}
              discountTenths={recoveryLeft > 0 ? recoveryOff : 0}
              onBuild={(k, gain) => act(() => cityBuild(selected, k), () => { playBuild(); noteEarned(gain, k); })}
            />
          </div>
        )}

        {selected !== null && sel && (
          <div ref={actionRef} className="fx-rise rounded-lg border border-kin-500/25 bg-ai-900/50 p-2.5 space-y-1.5 scroll-mb-3">
            <div className="flex items-center gap-2">
              <BuildingGlyph kind={sel.kind} level={sel.level} size={32} />
              <div className="min-w-0">
                <p className="text-sm font-bold font-mincho text-washi">
                  <Ruby>{BUILDING_INFO[sel.kind].name}</Ruby>
                  {isUpgradable(sel.kind) && <span className="text-kin-300 text-xs ml-1"><Ruby>レベル</Ruby>{sel.level}</span>}
                  <span className="text-xs ml-2" style={{ color: players[sel.owner]?.color }}>{players[sel.owner]?.name}</span>
                </p>
                <p className="text-[11px] text-washi/55"><Ruby>{BUILDING_INFO[sel.kind].desc}</Ruby></p>
                <p className="text-[11px] text-washi/70"><Ruby>今月の予想</Ruby>: <span className="tabular-nums">{incomeOf(selected) >= 0 ? '+' : ''}¥{incomeOf(selected).toLocaleString()}</span></p>
              </div>
            </div>
            {sel.owner === currentPlayerIndex && sel.vacant ? (
              <Button
                onClick={() => act(() => cityRenovate(selected), playBuild)}
                variant="gold"
                size="sm"
                className="w-full min-h-11"
                disabled={actionsLeft <= 0 || player.money < renovateCost(sel, nodeId, town)}
              >
                <Ruby>空き家を直して、住む人を呼びもどす</Ruby> ¥{renovateCost(sel, nodeId, town).toLocaleString()}
              </Button>
            ) : sel.owner === currentPlayerIndex ? (
              isUpgradable(sel.kind) && sel.level < MAX_BUILDING_LEVEL ? (
                <>
                  <PlotActionPreview city={city} nodeId={nodeId} plotIndex={selected} playerIndex={currentPlayerIndex} mode="upgrade" monthsLeft={monthsLeft} />
                  <Button
                    onClick={() => {
                      const pv = previewUpgrade(city, nodeId, selected, currentPlayerIndex);
                      act(() => cityUpgrade(selected), () => { playBuild(); if (pv) noteEarned(pv.gain, null); });
                    }}
                    variant="primary"
                    size="sm"
                    className="w-full min-h-11"
                    disabled={actionsLeft <= 0 || player.money < upgradeCost(sel, nodeId, town)}
                  >
                    <Ruby>お金をかけてレベルを上げる</Ruby> ¥{upgradeCost(sel, nodeId, town).toLocaleString()}
                  </Button>
                </>
              ) : (
                <p className="text-[11px] text-washi/45 text-center">
                  <Ruby>{isUpgradable(sel.kind) ? 'もう最高レベルだよ' : 'この建物はレベルを上げられないよ'}</Ruby>
                </p>
              )
            ) : (
              <>
                <PlotActionPreview city={city} nodeId={nodeId} plotIndex={selected} playerIndex={currentPlayerIndex} mode="acquire" monthsLeft={monthsLeft} />
                <Button
                  onClick={() => buyOut(selected, previewAcquire(city, nodeId, selected, currentPlayerIndex)?.gain ?? null)}
                  variant="danger"
                  size="sm"
                  className="w-full min-h-11"
                  disabled={actionsLeft <= 0 || player.money < acquireCost(sel, nodeId, town)}
                >
                  <Ruby>買い取る</Ruby> ¥{acquireCost(sel, nodeId, town).toLocaleString()}（<Ruby>お金は持ち主へ</Ruby>）
                </Button>
              </>
            )}
          </div>
        )}

        {error && <p className="fx-rise text-xs text-shu-200 text-center bg-shu-700/25 border border-shu-500/40 rounded-lg px-3 py-1.5" role="alert"><Ruby>{error}</Ruby></p>}
        {/* 見込み札（損得係）: 建てた直後の「来月から 月に +¥…」 */}
        {earned && !error && <EarnedChip key={earned.seq} note={earned} />}

        {/* 町の状態 */}
        <div className="flex gap-2 items-stretch">
          <div className="grid grid-cols-2 min-[420px]:grid-cols-4 gap-1.5 flex-1">
            <Stat label="人口" value={`${st.population.toLocaleString()}人`} />
            <Stat label="幸福度" value={Math.max(0, st.happiness).toFixed(1)} tone={st.happiness >= 6 ? 'text-emerald-300' : st.happiness >= 3 ? 'text-washi' : 'text-shu-400'} />
            <Stat label="公害" value={st.pollution.toFixed(1)} tone={st.pollution >= 4 ? 'text-shu-400' : 'text-washi'} />
            <Stat label="電力" value={st.powered ? '送電中' : 'なし'} tone={st.powered ? 'text-kin-300' : 'text-shu-400'} />
          </div>
          <div className="flex gap-1.5 bg-ai-950/40 rounded-lg px-2 py-1 border border-kin-500/15" aria-label="必要度">
            <DemandBar label="住宅" value={st.demand.r} />
            <DemandBar label="お店" value={st.demand.c} />
            <DemandBar label="工場" value={st.demand.i} />
          </div>
        </div>
        {/* 見込み札（損得係）: この町に足りないもの */}
        <TownNeedsLine city={city} nodeId={nodeId} />

        {/* 魚市場の帯（釣り係。釣り場の町だけ）。釣りへの入口はここ */}
        <TownFishBand nodeId={nodeId} onFish={() => setTurnPhase('fishing_choice')} />

        </div>
        <div className="space-y-3 min-w-0">

        {/* 区画 */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-washi/60"><Ruby>土地</Ruby>（<Ruby>タップで選択</Ruby>）</span>
            <span className={`text-xs ${actionsLeft > 0 ? 'text-kin-300' : 'text-washi/40'}`}>
              <Ruby>工事</Ruby> <span className="tabular-nums">{actionsLeft}</span>/<span className="tabular-nums">{actionsMax}</span> <Ruby>回</Ruby>
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {town.plots.map((p, i) => {
              const owner = p ? players[p.owner] : null;
              const isSel = selected === i;
              return (
                <button
                  key={i}
                  onClick={() => { setSelected(isSel ? null : i); setError(null); }}
                  data-cap={i < 9 ? i + 1 : undefined}
                  className={`relative h-[74px] rounded-lg border transition cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                    isSel ? 'ring-2 ring-kin-300 bg-ai-600/60' : 'bg-ai-900/50 hover:bg-ai-700/60'
                  }`}
                  style={{ borderColor: owner ? owner.color : 'rgba(212,168,67,0.2)' }}
                >
                  {p ? (
                    <>
                      {p.vacant && <span className="absolute inset-0 rounded-lg bg-ai-950/55" aria-hidden="true" />}
                      {p.vacant && (
                        <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 z-10 text-[9px] px-1.5 rounded bg-washi/85 text-sumi font-bold"><Ruby>空き家</Ruby></span>
                      )}
                      {!p.vacant && (p.lowMonths ?? 0) > 0 && (
                        <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 z-10 text-[8.5px] px-1 rounded bg-shu-600/85 text-white whitespace-nowrap" title="必要度が低いままだと空き家になる。この町に来れば、残りの月数が元に戻る">
                          <Ruby>あと</Ruby>{CITY_ECONOMY.vacancyMonths - (p.lowMonths ?? 0)}<Ruby>か月で空き家</Ruby>
                        </span>
                      )}
                      <BuildingGlyph kind={p.kind} level={p.level} size={30} className={p.vacant ? 'grayscale opacity-60' : ''} />
                      <span className="text-[10px] text-washi/85 font-mincho leading-none"><Ruby>{BUILDING_INFO[p.kind].name}</Ruby></span>
                      {isUpgradable(p.kind) && (
                        <span className="text-[9px] text-kin-300 leading-none tracking-tighter">
                          {'★'.repeat(p.level)}{'☆'.repeat(MAX_BUILDING_LEVEL - p.level)}
                        </span>
                      )}
                      <span className="absolute top-0.5 left-1 w-2 h-2 rounded-full" style={{ backgroundColor: owner?.color }} />
                      <span className={`absolute top-0.5 right-1 text-[9px] tabular-nums ${incomeOf(i) >= 0 ? 'text-emerald-300/90' : 'text-shu-400'}`}>
                        {incomeOf(i) >= 0 ? '+' : ''}{incomeOf(i)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-washi/25 text-2xl leading-none">＋</span>
                      <span className="text-[10px] text-washi/40"><Ruby>空き地</Ruby></span>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 名産（県庁と、名物で知られる町だけ。名産のないマスでは何も出ない） */}
        <SpecialtyCard
          nodeId={nodeId}
          owners={city.specialties ?? {}}
          players={players}
          currentPlayerIndex={currentPlayerIndex}
          money={player.money}
          month={calendarLabel(turn).month}
          onBuy={() => act(() => cityBuySpecialty())}
          disabled={actionsLeft <= 0}
        />

        {/* 町長と条例（建物のある町だけ） */}
        <MayorSection
          city={city}
          nodeId={nodeId}
          players={players}
          currentPlayerIndex={currentPlayerIndex}
          money={player.money}
          turn={turn}
          onEnact={kind => act(() => cityEnact(kind), playStamp)}
        />

        {/* 鉄道: 隣の中継マスに線路を敷く */}
        <RailSection
          key={nodeId}
          city={city}
          townId={nodeId}
          playerIndex={currentPlayerIndex}
          money={player.money}
          actionsLeft={actionsLeft}
          players={players}
          onLay={routeId => act(() => cityLayRail(routeId), playBuild)}
        />

        {/* カード: 町で使える札（工事券・誘致・地上げ）と売り場 */}
        <CardPlayBar timing="in_town" compact />
        {hasCardShop(nodeId) && (
          <Button onClick={() => setShowShop(true)} variant="secondary" size="sm" className="w-full min-h-11">
            <span className="inline-flex items-center gap-1.5"><CardIcon size={16} /><Ruby>カード売り場</Ruby></span>
          </Button>
        )}
        {showShop && (
          <CardShop
            money={player.money}
            handSize={handSize}
            onBuy={id => { const err = buyCityCard(id); if (err) setError(err); }}
            onClose={() => setShowShop(false)}
          />
        )}

        {/* 寄り道 */}
        {(hasShop || isCapital || isRest) && (
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {hasShop && (
              <Button onClick={() => setTurnPhase('shop')} variant="secondary" size="sm" className="min-h-11">
                <span className="inline-flex items-center gap-1.5"><Icon name="cart" size={15} /><Ruby>釣具店</Ruby></span>
              </Button>
            )}
            {isCapital && !capitalDoneThisTurn && (
              <Button onClick={() => setTurnPhase('capital_event')} variant="secondary" size="sm" className="min-h-11">
                <span className="inline-flex items-center gap-1.5"><LanternIcon /><Ruby>祭りに参加</Ruby></span>
              </Button>
            )}
            {isRest && (
              <Button onClick={() => setTurnPhase('rest')} variant="secondary" size="sm" className="min-h-11">
                <span className="inline-flex items-center gap-1.5"><Icon name="repair" size={15} /><Ruby>温泉で道具を直す</Ruby></span>
              </Button>
            )}
          </div>
        )}

        </div>
        </div>

        </div>

        {/* 下に固定: 工事の残りと「町を出る」。町を出るとそのまま手番を終える（行動選択の確認を挟まない）。
            右上の × は行動選択に戻る逃げ道（地図を見てから町を開き直せる） */}
        <div className="shrink-0 flex items-center gap-3 border-t border-kin-500/25 bg-ai-950/70 px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          <span data-guide="actions-left" className={`shrink-0 text-xs font-mincho ${actionsLeft > 0 ? 'text-kin-300' : 'text-washi/45'}`}>
            <Ruby>工事</Ruby> <span className="tabular-nums text-sm font-bold">{actionsLeft}</span>/<span className="tabular-nums">{actionsMax}</span>
          </span>
          <Button cap="Enter" onClick={() => setTurnPhase('turn_end')} variant="gold" size="md" className="flex-1 min-h-11 font-mincho tracking-widest">
            <Ruby>町を出る</Ruby>
            <span className="text-xs tracking-normal opacity-80 ml-1">（<Ruby>番を終わる</Ruby>）</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
