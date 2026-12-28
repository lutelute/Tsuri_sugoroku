// くにへの入り口: タイトルの横長の札（KuniTitleCard）・ゲーム画面の丸いボタンと「ひろった！」の札（KuniGameButton）・結果発表のボタン。
import { Suspense, lazy, useEffect, useState } from 'react';
import { readKuniCard, useKuniPocket } from '../../store/useKuniPocket';
import { useAuthStore } from '../../store/useAuthStore';
import { useGameStore } from '../../store/useGameStore';
import { RANK_NAMES } from '../../game/kuni/basics';
import { itemName } from '../../game/kuni/blocks';
import type { TurnPhase } from '../../game/types';
import Stamp from '../fx/Stamp';
import Icon from '../shared/Icon';
import FlagPic from './FlagPic';
import KuniArt from './KuniArt';
import { itemIcon } from './engine/icons';
import { useKuniGather } from './useKuniGather';
import KuniGlyph from './KuniGlyph';
import { bigNum } from '../../game/kuni/mugen';
import { KUNI_TEXT as T, kuniText } from './kuniText';

const WhoSheet = lazy(() => import('./KuniWho'));

/** 札の中身。島を閉じたとき（cardSeq）と、ログインが変わったときに読み直す */
function useCard() {
  useKuniPocket(s => s.cardSeq);
  useAuthStore(s => s.user?.uid);
  useKuniPocket(s => s.who);
  return readKuniCard();
}

export function KuniTitleCard({ delay = 0 }: { delay?: number }) {
  const card = useCard();
  const open = useKuniPocket(s => s.openKuni);
  const person = useKuniPocket(s => s.people.find(p => p.uid === s.who));
  const many = useKuniPocket(s => s.people.length > 0);
  const [who, setWho] = useState(false);
  return (
    <div className="mg-tcard">
    <button type="button" onClick={() => open()} aria-label={T.open} className="kn-tcard fx-mode-card fx-rise" style={{ '--d': `${delay}ms` } as React.CSSProperties}>
      {!card && <span className="absolute -top-2.5 -right-2 z-10"><Stamp tone="shu" size={32} delay={delay + 700} tilt={12} silent>新</Stamp></span>}
      <span className="kn-tcard-art">{card?.photo ? <img src={card.photo} alt="" draggable={false} /> : <KuniArt />}</span>
      <span className="kn-tcard-body">
        <span className="hr-mode-title font-brush">{T.title}</span>
        {card ? (
          <span className="kn-tcard-nation">
            <FlagPic flag={card.flag} />
            <span><b>{card.name}</b><small>{RANK_NAMES[card.rank] ?? RANK_NAMES[0]} <Icon name="users" size={13} />{card.people}</small></span>
          </span>
        ) : (
          <span className="hr-mode-desc">{T.desc}</span>
        )}
        <span className="hr-mode-cta font-mincho">{card ? T.go : T.start} ›</span>
      </span>
    </button>
    {many && <button type="button" className="mg-tcard-who" onClick={() => setWho(true)}><KuniGlyph name="who" size={18} />{person ? kuniText.whose(person.name) : T.who}</button>}
    {who && <Suspense fallback={null}><WhoSheet onClose={() => setWho(false)} /></Suspense>}
    </div>
  );
}

/** 地図が見えている段階（この間だけ「ひろった！」の札の時間を進める。店や釣りの画面の裏で消えないように） */
const MAP_PHASES = new Set<TurnPhase>(['idle', 'path_selection', 'action_choice', 'turn_end', 'node_action']);
const NOTE_MS = 4200;

export function KuniGameButton() {
  useKuniGather();
  // いま番の人の くにを開く（CPU の番なら、さっきの人のまま）
  const open = () => { const g = useGameStore.getState(); const p = g.players[g.currentPlayerIndex]; useKuniPocket.getState().openKuni(p && !p.isCpu ? p.uid ?? null : undefined); };
  const note = useKuniPocket(s => s.note);
  const clear = useKuniPocket(s => s.clearNote);
  const visible = useGameStore(s => MAP_PHASES.has(s.turnPhase));
  useEffect(() => {
    if (!note || !visible) return;
    const t = window.setTimeout(() => clear(note.seq), NOTE_MS);
    return () => clearTimeout(t);
  }, [note, visible, clear]);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={open}
        data-guide="kuni"
        className="bg-ai-900/55 hover:bg-ai-700/70 backdrop-blur-sm border border-kin-500/35 rounded-full w-11 h-11 sm:w-14 sm:h-14 flex flex-col items-center justify-center text-washi transition cursor-pointer leading-none"
        title="くにづくり（ひろった そざいで しまを そだてる）"
        aria-label={T.open}
      >
        <Icon name="block" size={20} />
        <span className="qt-menu-label font-mincho">{T.menu}</span>
      </button>
      {note && (
        <button key={note.seq} type="button" onClick={open} className="kn-found-chip">
          <span className="kn-found-chip-t">{note.to ? kuniText.toWhom(note.to) : T.gathered}{note.helped > 0 && <small>{T.helped} +{note.helped}</small>}{note.learnt && <small>{T.learnt}</small>}{note.idea > 0 && <small>{T.idea} +{note.idea}</small>}</span>
          {Object.entries(note.items).slice(0, 5).map(([k, n]) => (
            <span key={k} className="kn-found-chip-i" title={itemName(k)}><img src={itemIcon(k)} width={26} height={26} alt={itemName(k)} draggable={false} />{bigNum(n)}</span>
          ))}
        </button>
      )}
    </div>
  );
}

export function KuniResultButton() {
  const open = useKuniPocket(s => s.openKuni);
  return (
    <button type="button" onClick={() => open()} className="kn-result">
      <Icon name="block" size={22} />
      <span><b>{T.open}</b><small>{T.desc}</small></span>
    </button>
  );
}
