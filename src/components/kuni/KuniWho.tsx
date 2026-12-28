// くにづくりの「だれの くに？」: ひとりに ひとつの くに。この端末のログインの人・席につないだ人・前に開いた人から選ぶ。
// ほかの人の くにを開くには、その人のパスワードが要る（席のログイン lib/seats.ts）。開いた人は、この端末におぼえておく。
import { useState } from 'react';
import { keepSeat, releaseSeats, signedOutSeats } from '../../lib/seats';
import { createAccount, verifyAccount } from '../../lib/accountLink';
import { useAuthStore } from '../../store/useAuthStore';
import { useGameStore } from '../../store/useGameStore';
import { kuniUid, readKuniCard, useKuniPocket } from '../../store/useKuniPocket';
import type { KuniPerson } from '../../store/useKuniPocket';
import { RANK_NAMES } from '../../game/kuni/basics';
import { useKuniStore } from '../../store/useKuniStore';
import { getUid } from '../../utils/storage';
import { playBad, playCardFlip, playGood } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import Ruby from '../shared/Ruby';
import FlagPic from './FlagPic';
import KuniArt from './KuniArt';
import KuniGlyph from './KuniGlyph';
import { KUNI_TEXT as T, kuniText } from './kuniText';

interface Person { uid: string | null; name: string; own: boolean }

/** 選べる人: この端末の人・対局につないだ人・前に開いた人 */
function usePeople(): Person[] {
  const user = useAuthStore(s => s.user);
  const guest = useAuthStore(s => s.isGuest);
  const people = useKuniPocket(s => s.people);
  const players = useGameStore(s => s.players);
  const uid = getUid();
  const out: Person[] = [{ uid, name: !guest && user?.displayName ? kuniText.whose(user.displayName) : T.whoHere, own: true }];
  const add = (p: KuniPerson) => { if (p.uid !== uid && !out.some(q => q.uid === p.uid)) out.push({ uid: p.uid, name: kuniText.whose(p.name), own: false }); };
  for (const p of players) if (p.uid && !p.isCpu) add({ uid: p.uid, name: p.name });
  people.forEach(add);
  return out;
}

/** before は、人を切りかえる前にすること（いまの島の保存） */
export function WhoList({ locked = null, before, onDone }: { /** ログインが切れて、つなぎなおす人 */ locked?: KuniPerson | null; before?: () => void; onDone: () => void }) {
  const people = usePeople();
  const [ask, setAsk] = useState<{ uid: string | null; name: string } | null>(() => (locked ? { uid: locked.uid, name: locked.name || plainName(locked.uid) } : null));
  const [wait, setWait] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const now = locked ? undefined : kuniUid();

  const go = (uid: string | null) => { before?.(); useKuniPocket.getState().setWho(uid); playGood(); onDone(); };
  const choose = async (p: Person) => {
    if (wait) return;
    if (p.own || !p.uid) { go(null); return; }
    setWait(true);
    const out = await signedOutSeats([p.uid]);
    setWait(false);
    if (out.length) { setAsk({ uid: p.uid, name: plainName(p.uid) }); playCardFlip(); return; }
    useKuniPocket.getState().addPerson({ uid: p.uid, name: plainName(p.uid) });
    go(p.uid);
  };
  const drop = (uid: string) => {
    if (sure !== uid) { setSure(uid); playCardFlip(); return; }
    keepSeat(uid, false);
    // 対局につないでいる人は、釣果の保存に使うので、ここでは外さない（対局が終わったら外れる）
    if (!useGameStore.getState().players.some(p => p.uid === uid)) releaseSeats({ only: uid }).catch(() => {});
    if (kuniUid() === uid) before?.();
    useKuniPocket.getState().dropPerson(uid);
    setSure(null);
  };

  if (ask) return <WhoForm who={ask} onBack={() => setAsk(null)} onOpen={uid => go(uid)} />;
  return (
    <>
      <ul className="mg-who">
        {people.map(p => {
          const card = readKuniCard(p.uid);
          const on = now !== undefined && now === p.uid;
          return (
            <li key={p.uid ?? 'here'}>
              <button type="button" className={on ? 'is-on' : ''} disabled={wait} onClick={() => (on ? onDone() : void choose(p))}>
                <span className="mg-who-pic">{card?.photo ? <img src={card.photo} alt="" draggable={false} /> : <KuniArt />}</span>
                <span className="mg-who-name"><b>{p.name}</b>{card ? <small><FlagPic flag={card.flag} />{card.name}・{RANK_NAMES[card.rank] ?? RANK_NAMES[0]}</small> : <small>{T.whoNone}</small>}</span>
                {on && <em><Icon name="check" size={14} />{T.whoNow}</em>}
              </button>
              {!p.own && p.uid && useKuniPocket.getState().people.some(q => q.uid === p.uid) && <button type="button" className="mg-who-off" onClick={() => drop(p.uid!)}>{sure === p.uid ? `${T.whoOffSure} → ${T.whoOff}` : T.whoOff}</button>}
            </li>
          );
        })}
      </ul>
      <button type="button" className="kn-btn is-wide" onClick={() => { setAsk({ uid: null, name: '' }); playCardFlip(); }}><KuniGlyph name="who" size={20} />{T.whoAdd}</button>
    </>
  );
}

function plainName(uid: string | null): string {
  return useKuniPocket.getState().people.find(p => p.uid === uid)?.name ?? useGameStore.getState().players.find(p => p.uid === uid)?.name ?? '';
}

function WhoForm({ who, onBack, onOpen }: { who: { uid: string | null; name: string }; onBack: () => void; onOpen: (uid: string) => void }) {
  const [name, setName] = useState(who.name);
  const [pass, setPass] = useState('');
  const [fresh, setFresh] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await (fresh ? createAccount : verifyAccount)(name, pass);
    setBusy(false);
    if (!r.ok) { setError(r.message); playBad(); return; }
    keepSeat(r.account.uid, true);
    useKuniPocket.getState().addPerson({ uid: r.account.uid, name: r.account.displayName });
    onOpen(r.account.uid);
  };
  return (
    <form className="mg-whoform" onSubmit={e => { e.preventDefault(); void submit(); }}>
      {!who.uid && (
        <div className="kn-tabs" role="tablist">
          {[false, true].map(v => <button key={String(v)} type="button" role="tab" aria-selected={fresh === v} onClick={() => { setFresh(v); setError(null); playCardFlip(); }}>{v ? T.whoNew : T.whoHave}</button>)}
        </div>
      )}
      <p className="kn-lead">{who.uid ? T.whoOut : fresh ? T.whoNewSub : T.whoAddSub}</p>
      <label className="kn-name"><span>{T.whoName}</span><input value={name} onChange={e => setName(e.target.value)} autoCapitalize="none" autoComplete="username" autoCorrect="off" spellCheck={false} enterKeyHint="next" /></label>
      <label className="kn-name"><span>{T.whoPass}</span><input type="password" value={pass} onChange={e => setPass(e.target.value)} autoComplete={fresh ? 'new-password' : 'current-password'} enterKeyHint="go" /></label>
      {error && <p className="mg-error" role="alert"><Ruby>{error}</Ruby></p>}
      <p className="kn-hint is-quiet"><Icon name="info" size={16} />{T.whoKeep}</p>
      <div className="kn-pair">
        <button type="button" className="kn-btn" onClick={onBack}>{T.back}</button>
        <button type="submit" className="kn-btn is-kin" disabled={busy || !name.trim() || !pass}>{busy ? T.whoWait : fresh ? T.whoNewGo : T.whoGo}</button>
      </div>
    </form>
  );
}

export default function WhoSheet({ out = null, before, onClose, onDone }: { /** ログインが切れている、いまの人 */ out?: KuniPerson | null; before?: () => void; onClose: () => void; onDone?: () => void }) {
  return (
    <BottomSheet label={T.who} onClose={onClose}>
      <div className="kn-head"><div><h3 className="font-brush">{T.who}</h3><p>{T.whoLead}</p></div><button type="button" onClick={onClose} aria-label="とじる" className="kn-x"><Icon name="close" size={18} /></button></div>
      <WhoList locked={out} before={before} onDone={() => { (onDone ?? onClose)(); if (out) void useKuniStore.getState().saveNow(); }} />
      <div className="h-4" />
    </BottomSheet>
  );
}
