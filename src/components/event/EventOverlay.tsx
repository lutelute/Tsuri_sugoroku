import { useState, useMemo, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/useGameStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { FISH_DATABASE } from '../../data/fishDatabase';
import type { CaughtFish, Fish } from '../../game/types';
import { eventFishPool } from '../../game/events';
import { random } from '../../utils/random';
import TargetPhase from '../fishing/TargetPhase';
import ReactionPhase from '../fishing/ReactionPhase';
import RhythmPhase from '../fishing/RhythmPhase';
import Button from '../shared/Button';
import Ruby from '../shared/Ruby';
import Stamp from '../fx/Stamp';
import Confetti from '../fx/Confetti';
import ScreenFlash from '../fx/ScreenFlash';
import MoneyTicker from '../fx/MoneyTicker';
import { useReducedMotion } from '../fx/useReducedMotion';
import { playBad, playBite, playCardFlip, playChime, playGood } from '../../utils/sound';
import EventArt from './EventArt';
import { eventArtFor } from './eventArtPick';

// 吉=朱の判子と金の光、凶=墨の判子と朱のフラッシュ＋揺れ、籤=藍の判子
const TYPE_FX = {
  good: { mark: 'good', tone: 'shu', label: 'いいこと', flash: '#fff1c4', accent: '#a92e1d' },
  bad: { mark: 'bad', tone: 'sumi', label: 'こまったこと', flash: '#e34a33', accent: '#2a231c' },
  random: { mark: 'question', tone: 'ai', label: 'なにがおきるかな', flash: '#cfe0ff', accent: '#24496e' },
} as const;

/** 伏せたカードが自動でめくれるまでの間 */
const AUTO_FLIP_MS = 520;

type EventUIState = 'card' | 'fighting' | 'result';
type MiniGameType = 'target' | 'reaction' | 'rhythm';

/** 手に入れた魚の名前（同じ魚は「×2」とまとめる） */
function gainedNames(list: CaughtFish[]): string {
  const counts = new Map<string, number>();
  for (const c of list) counts.set(c.fishId, (counts.get(c.fishId) ?? 0) + 1);
  return [...counts].map(([id, n]) => `${FISH_DATABASE.find(f => f.id === id)?.name ?? id}${n > 1 ? `×${n}` : ''}`).join('・');
}

function isFishEvent(effect: { kind: string }): boolean {
  return effect.kind === 'random_fish' || effect.kind === 'multi_fish';
}

export default function EventOverlay() {
  const { currentEvent, applyEventCard, setTurnPhase, players, currentPlayerIndex } = useGameStore(
    useShallow(s => ({
      currentEvent: s.currentEvent,
      applyEventCard: s.applyEventCard,
      setTurnPhase: s.setTurnPhase,
      players: s.players,
      currentPlayerIndex: s.currentPlayerIndex,
    })),
  );
  const player = players[currentPlayerIndex];
  const reduced = useReducedMotion();
  const fastPlay = useSettingsStore(s => s.fastPlay);

  const [uiState, setUIState] = useState<EventUIState>('card');
  const [fightWon, setFightWon] = useState(false);
  const [gained, setGained] = useState<CaughtFish[]>([]);
  const [nonFishApplied, setNonFishApplied] = useState(false);
  const [flipped, setFlipped] = useState(false);

  // 伏せた札を少し見せてから自動でめくる（タップでもすぐめくれる）
  useEffect(() => {
    const wait = reduced ? 0 : fastPlay ? Math.round(AUTO_FLIP_MS * 0.4) : AUTO_FLIP_MS;
    const t = window.setTimeout(() => setFlipped(true), wait);
    return () => clearTimeout(t);
  }, [reduced, fastPlay]);

  // 札がめくれた音
  useEffect(() => {
    if (flipped) playCardFlip();
  }, [flipped]);

  // 魚イベント用: 対戦魚とミニゲーム種類をランダム決定（初回レンダー時に確定）
  const { fightFish, miniGame } = useMemo(() => {
    if (!currentEvent || !isFishEvent(currentEvent.effect)) {
      return { fightFish: null as Fish | null, miniGame: 'target' as MiniGameType };
    }
    const effect = currentEvent.effect as { rarity?: Fish['rarity'] };
    const rarity = effect.rarity ?? 'common';
    // 手に入る魚と同じ候補（現在地で釣れる魚）から選ぶ。勝てばこの魚がそのまま魚籠に入る
    const st = useGameStore.getState();
    const node = st.players[st.currentPlayerIndex]?.currentNode ?? '';
    const pool = eventFishPool(rarity, node);
    const fish = pool.length > 0 ? pool[Math.floor(random() * pool.length)] : null;
    const games: MiniGameType[] = ['target', 'reaction', 'rhythm'];
    const game = games[Math.floor(random() * games.length)];
    return { fightFish: fish, miniGame: game };
  }, [currentEvent]);

  if (!currentEvent) return null;

  const fx = TYPE_FX[currentEvent.type] || TYPE_FX.random;
  const fishEvent = isFishEvent(currentEvent.effect);
  const moneyEvent = currentEvent.effect.kind === 'money';

  const handleApply = () => {
    if (fishEvent && fightFish) {
      // 魚イベント → ファイト開始
      playBite();
      setUIState('fighting');
    } else {
      // 非魚イベント → 即座に適用
      applyEventCard();
      setNonFishApplied(true);
      if (currentEvent.type === 'good') playGood();
      else if (currentEvent.type === 'bad') playBad();
      else playChime();
    }
  };

  const handleFightSuccess = () => {
    setGained(applyEventCard(fightFish?.id)?.gained ?? []);
    setFightWon(true);
    setUIState('result');
  };

  const handleFightFail = () => {
    setFightWon(false);
    setUIState('result');
  };

  const handleClose = () => {
    // 移動イベントでゴールに到達した場合はターン終了へ（ゴール演出を出す）
    const p = useGameStore.getState().players[currentPlayerIndex];
    setTurnPhase(p?.hasFinished ? 'turn_end' : 'action_choice');
  };

  // ファイト中
  if (uiState === 'fighting' && fightFish) {
    return (
      <div className="fixed inset-0 z-40 bg-gradient-to-b from-ai-700 via-ai-800 to-ai-950">
        {/* ヘッダー */}
        <div className="absolute top-0 left-0 right-0 p-4 z-10">
          <div className="text-center">
            <p className="text-xs text-amber-300/80 font-medium">魚と勝負</p>
            <p className="text-lg font-bold text-white"><Ruby>{fightFish.name}</Ruby><Ruby>が現れた！</Ruby></p>
          </div>
        </div>

        <div className="pt-16 h-full">
          {miniGame === 'target' && (
            <TargetPhase
              fish={fightFish}
              equipment={player.equipment}
              onSuccess={handleFightSuccess}
              onFail={handleFightFail}
            />
          )}
          {miniGame === 'reaction' && (
            <ReactionPhase
              fish={fightFish}
              equipment={player.equipment}
              onSuccess={handleFightSuccess}
              onFail={handleFightFail}
            />
          )}
          {miniGame === 'rhythm' && (
            <RhythmPhase
              fish={fightFish}
              equipment={player.equipment}
              onSuccess={handleFightSuccess}
              onFail={handleFightFail}
            />
          )}
        </div>
      </div>
    );
  }

  // ファイト結果
  if (uiState === 'result') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
        {fightWon && <Confetti variant="festive" mode="burst" count={44} seed={currentPlayerIndex + 11} originY="40%" />}
        <ScreenFlash color={fightWon ? '#fff1c4' : '#7fa9cd'} opacity={0.35} />
        <div className={`fx-card-front fd-card ${fightWon ? 'is-good' : 'is-bad'} animate-bounce-in p-7 max-w-sm w-[90%] text-center ${fightWon ? '' : 'fx-shake'}`}>
          <div className="flex justify-center mb-3">
            <Stamp tone={fightWon ? 'shu' : 'sumi'} size={72} delay={150}>{fightWon ? '勝ち' : '残念'}</Stamp>
          </div>
          <h3 className="font-brush text-3xl mb-2 text-[#2a2118]">
            <Ruby>{fightWon ? '釣れた！' : '逃げられた...'}</Ruby>
          </h3>
          <p className="text-[#4a3a28] mb-6 text-sm leading-relaxed">
            {fightWon
              ? gained.length > 0
                ? <><Ruby>{gainedNames(gained)}</Ruby><Ruby>を手に入れた！</Ruby></>
                : <><Ruby>{currentEvent.name}</Ruby><Ruby>の魚を手に入れた！</Ruby></>
              : <Ruby>魚に逃げられてしまった…次こそ！</Ruby>}
          </p>
          <Button onClick={handleClose} cap="Enter" variant="primary" size="md" className="w-full">
            OK
          </Button>
        </div>
      </div>
    );
  }

  // カード表示（通常フロー）: 伏せた札 → めくる → 発動で判子
  const applied = nonFishApplied;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      {applied && currentEvent.type === 'good' && <Confetti variant="festive" mode="burst" count={40} seed={currentEvent.name.length + currentPlayerIndex} originY="40%" />}
      {applied && <ScreenFlash color={fx.flash} opacity={currentEvent.type === 'bad' ? 0.32 : 0.4} />}

      <div
        data-guide="event-card"
        className={`w-[90%] max-w-sm md:max-w-lg ${applied && currentEvent.type === 'bad' ? 'fx-shake' : ''}`}
        onClick={!flipped ? () => setFlipped(true) : undefined}
      >
        <div className="fx-flip animate-bounce-in">
          <div className={`fx-flip-inner ${flipped ? 'is-flipped' : ''}`}>
            {/* 表（めくった面）: 高さはこちらで決まる。上半分は札の中身の絵、発動したら絵の隅に判子 */}
            <div className={`fx-flip-face fx-flip-front fx-card-front fd-card is-${currentEvent.type} p-4 pb-5 sm:p-5 text-center`} inert={!flipped}>
              <div className="relative mb-3">
                <EventArt spec={eventArtFor(currentEvent)} tone={currentEvent.type} />
                {applied && (
                  <span className="absolute right-2 bottom-2">
                    <Stamp tone={fx.tone} size={60} delay={80} tilt={-10} mark={fx.mark} />
                  </span>
                )}
              </div>
              <div className="flex items-center justify-center gap-2 mb-2">
                <span className="h-px w-8" style={{ background: fx.accent, opacity: 0.5 }} />
                <span className="text-[11px] tracking-[0.35em] font-mincho" style={{ color: fx.accent }}><Ruby>{fx.label}</Ruby></span>
                <span className="h-px w-8" style={{ background: fx.accent, opacity: 0.5 }} />
              </div>
              <h3 className="font-brush text-3xl leading-tight mb-3 text-[#2a2118]"><Ruby>{currentEvent.name}</Ruby></h3>
              <p className="text-[#4a3a28] mb-4 text-sm leading-relaxed">
                <Ruby>{currentEvent.description}</Ruby>
              </p>

              {moneyEvent && (
                <p className="text-sm text-[#7a5a2a] mb-3 font-mincho">
                  <Ruby>所持金</Ruby>{' '}
                  <MoneyTicker value={player.money} className="font-bold text-[#2a2118]" popClassName="text-base" />
                </p>
              )}

              {fishEvent && (
                <p className="text-xs text-[#9a6f24] mb-3">
                  <Ruby>魚と勝負して、釣り上げよう！</Ruby>
                </p>
              )}

              {!applied ? (
                <Button onClick={handleApply} cap="Enter" variant="gold" size="md" className="w-full">
                  <Ruby>{fishEvent ? '勝負する！' : 'つづける'}</Ruby>
                </Button>
              ) : (
                <Button onClick={handleClose} cap="Enter" variant="primary" size="md" className="w-full">
                  OK
                </Button>
              )}
            </div>

            {/* 裏（伏せた札）: タップですぐめくれる */}
            <button
              type="button"
              className="fx-flip-face fx-flip-back fx-card-back flex flex-col items-center justify-center gap-4 cursor-pointer"
              onClick={() => setFlipped(true)}
              data-cap="Enter"
              inert={flipped}
              aria-label="カードをめくる"
            >
              <Stamp tone={fx.tone} size={78} tilt={-6} silent mark={fx.mark} />
              <span className="font-mincho text-kin-300 tracking-[0.5em] text-sm"><Ruby>何が起きる？</Ruby></span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
