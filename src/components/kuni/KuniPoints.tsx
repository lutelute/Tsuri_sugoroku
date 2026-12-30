// くにづくり: おてつだいアプリの ポイントを、ひらめきと だいくさんに かえる。
// 見えるのは つないだ くにだけ（おはなしの「おてつだい」）。つなぐ入口は、くにの ようす の「おうちの ひとへ」。
import { useEffect, useState } from 'react';
import { CREW } from '../../game/kuni/crew';
import { useKuniStore } from '../../store/useKuniStore';
import { kuniUid } from '../../store/useKuniPocket';
import { usePointLink } from '../../hooks/usePointLink';
import { cleanUrl, clearPending, draw, isInvited, listPeople, namesFor, namesInUse, readBalance, readLink, readPending, savedUrl, writeLink } from '../../lib/otetsudai';
import type { PointLink, PointPerson } from '../../lib/otetsudai';
import { playBad, playCardFlip, playFanfare, playGood } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import KuniGlyph from './KuniGlyph';
import { ItemPic, SheetHead } from './KuniSheets';
import { KUNI_TEXT as T } from './kuniText';

/** つないでいれば引きかえ、いなければ つなぐ画面 */
export function Points() {
  const [link, setLink] = useState<PointLink | null>(readLink);
  return link ? <Exchange link={link} onCut={() => { writeLink(null); setLink(null); }} /> : <Connect onDone={l => { writeLink(l); setLink(l); playGood(); }} />;
}

/** くにの ようす →「おうちの ひとへ」。まだ つないでいない くにから つなぐ */
export function PointSheet({ onClose }: { onClose: () => void }) {
  const linked = usePointLink();
  return (
    <BottomSheet wide label={T.parentTitle} onClose={onClose}>
      <SheetHead title={linked ? T.points : T.parentTitle} lead={linked ? T.pointLead : undefined} onClose={onClose} />
      <Points />
      <div className="h-4" />
    </BottomSheet>
  );
}

/** おうちの人が、いちどだけ つなぐ。端末が覚えているアドレスでは、この くにの持ち主の名前にだけ つながる */
function Connect({ onDone }: { onDone: (l: PointLink) => void }) {
  const uid = kuniUid();
  const [known] = useState(savedUrl);
  const [text, setText] = useState('');
  const [names, setNames] = useState<{ url: string; list: PointPerson[] } | null>(null);
  const [state, setState] = useState<'idle' | 'wait' | 'bad' | 'net' | 'none'>('idle');
  const go = async (address: string, choose: boolean) => {
    const url = cleanUrl(address);
    if (!url) { setState('bad'); return; }
    setState('wait');
    try {
      const all = await listPeople(url, uid);
      if (kuniUid() !== uid) return;
      const me = uid ? all.find(p => p.uid === uid) : undefined;
      if (me) { onDone({ url, user: me.name, label: me.label }); return; }
      const list = choose ? namesFor(all, uid, namesInUse()) : [];
      setNames(list.length ? { url, list } : null);
      setState(list.length ? 'idle' : 'none');
    } catch { setState('net'); }
  };
  const wait = state === 'wait';
  return (
    <div className="kn-points">
      {names ? (
        <>
          <p className="kn-lead">{T.parentWho}</p>
          <div className="kn-who">{names.list.map(p => <button key={p.name} type="button" className="kn-btn" onClick={() => onDone({ url: names.url, user: p.name, label: p.label })}>{p.label}</button>)}</div>
          <p className="kn-lead">{T.parentHid}</p>
        </>
      ) : (
        <>
          <p className="kn-lead">{T.parentWhat}</p>
          {known && (isInvited() || uid) && <button type="button" className="kn-btn is-kin is-wide" disabled={wait} onClick={() => void go(known, isInvited())}>{wait ? T.pointWait : T.parentMine}</button>}
          {!(known && isInvited()) && (
            <>
              <p className="kn-lead">{T.parentLead}</p>
              <label className="kn-name"><input value={text} onChange={e => { setText(e.target.value); setState('idle'); }} inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="https://script.google.com/…/exec" aria-label={T.parentTitle} /></label>
              <button type="button" className="kn-btn is-wide" disabled={wait || !text.trim()} onClick={() => void go(text, true)}>{wait ? T.pointWait : T.parentGo}</button>
            </>
          )}
        </>
      )}
      {state === 'bad' && <p className="kn-hint">{T.parentBad}</p>}
      {state === 'net' && <p className="kn-hint">{T.pointNet}</p>}
      {state === 'none' && <p className="kn-hint">{T.parentNone}</p>}
    </div>
  );
}

function Exchange({ link, onCut }: { link: PointLink; onCut: () => void }) {
  const [balance, setBalance] = useState<number | null>(null);
  const [n, setN] = useState(1);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [held, setHeld] = useState(() => readPending() !== null);
  const [tries, setTries] = useState(0);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    let off = false;
    readBalance(link).then(b => { if (!off) { setBalance(b); setMsg(null); } }, () => { if (!off) setMsg(T.pointNet); });
    return () => { off = true; };
  }, [link, tries]);
  const have = Math.max(0, balance ?? 0);
  const amount = Math.max(1, Math.min(n, have));
  const go = async () => {
    setBusy(true);
    setSure(false);
    const owner = kuniUid();
    const r = await draw(link, amount);
    // 待っている間に 別の人の くにへ かわったら、控えを残しておく（その人が次に開いたとき、同じ番号で受け取る）
    if (kuniUid() !== owner) return;
    if (r.ok) {
      useKuniStore.getState().credit(r.token, r.amount);
      clearPending();
      setBalance(r.balance);
      setN(1);
      setMsg(null);
      playFanfare();
    } else if (r.reason === 'short') { setBalance(r.balance); setMsg(T.pointShort); playBad(); } else { setMsg(T.pointNet); playBad(); }
    setHeld(readPending() !== null);
    setBusy(false);
  };
  return (
    <div className="kn-points">
      <div className="kn-bank">
        <KuniGlyph name="helper" size={34} />
        <p><small>{link.label}{'\u3000'}{T.pointHave}</small><b>{balance === null ? '…' : have}</b></p>
      </div>
      {msg && <p className="kn-hint">{msg}</p>}
      {held ? (
        <><p className="kn-lead">{T.pointHold}</p><button type="button" className="kn-btn is-kin is-wide" disabled={busy} onClick={() => void go()}>{busy ? T.pointWait : T.retry}</button></>
      ) : balance === null ? (
        msg ? <button type="button" className="kn-btn is-wide" onClick={() => { setMsg(null); setTries(v => v + 1); }}>{T.retry}</button> : <p className="kn-lead">{T.pointWait}</p>
      ) : have < 1 ? <p className="kn-lead">{T.pointZero}</p> : (
        <>
          <div className="kn-count">
            {[-10, -1].map(d => <button key={d} type="button" className="kn-btn" disabled={busy || amount <= 1} onClick={() => { setN(Math.max(1, amount + d)); setSure(false); playCardFlip(); }}>{d}</button>)}
            <p><b>{amount}</b><Icon name="chevron" size={18} className="-rotate-90" /><KuniGlyph name="idea" size={30} /><b>{amount}</b><ItemPic k="daiku" size={32} /><b>{amount * CREW.point}</b></p>
            {[1, 10].map(d => <button key={d} type="button" className="kn-btn" disabled={busy || amount >= have} onClick={() => { setN(Math.min(have, amount + d)); setSure(false); playCardFlip(); }}>+{d}</button>)}
          </div>
          {sure ? (
            <div className="kn-sure"><p>{T.pointSure}</p><div className="kn-pair"><button type="button" className="kn-btn" onClick={() => setSure(false)}>{T.quit}</button><button type="button" className="kn-btn is-kin" onClick={() => void go()}>{T.pointYes}</button></div></div>
          ) : <button type="button" className="kn-btn is-kin is-wide" disabled={busy} onClick={() => setSure(true)}>{busy ? T.pointWait : T.pointGo}</button>}
        </>
      )}
      {!held && !busy && (cut ? (
        <div className="kn-sure"><p>{T.parentCutSure}</p><div className="kn-pair"><button type="button" className="kn-btn" onClick={() => setCut(false)}>{T.quit}</button><button type="button" className="kn-btn is-kin" onClick={onCut}>{T.parentCut}</button></div></div>
      ) : <button type="button" className="kn-cut" onClick={() => setCut(true)}>{T.parentCut}</button>)}
    </div>
  );
}
