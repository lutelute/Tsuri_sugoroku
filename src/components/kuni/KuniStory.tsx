// くにづくり: おはなし（章・おねがい・村のおねがい）、はつめい、おてつだいポイントの引きかえ。章が進んだときの札もここ。
import { useEffect, useState } from 'react';
import { itemName } from '../../game/kuni/blocks';
import type { Items } from '../../game/kuni/blocks';
import { INVENTIONS, LAST_CHAPTER, askOf, askReady, chapterOf, chaptersOf, newIn, skipCost } from '../../game/kuni/story';
import type { Quest } from '../../game/kuni/story';
import { CREW } from '../../game/kuni/crew';
import { personName } from '../../game/kuni/nation';
import { useKuniStore } from '../../store/useKuniStore';
import { useAuthStore } from '../../store/useAuthStore';
import { kuniUid } from '../../store/useKuniPocket';
import { cleanUrl, clearPending, draw, listPeople, readBalance, readLink, readPending, savedUrl, writeLink } from '../../lib/otetsudai';
import type { PointLink, PointPerson } from '../../lib/otetsudai';
import { playBad, playCardFlip, playFanfare, playGood } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Confetti from '../fx/Confetti';
import Icon from '../shared/Icon';
import KuniGlyph from './KuniGlyph';
import { IdeaCount, ItemPic, SheetHead, Tabs } from './KuniSheets';
import { blueprintPicture, tilePicture } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';

export type StoryTab = 'story' | 'invent' | 'points';
const TABS = [{ id: 'story', name: T.story }, { id: 'invent', name: T.invent }, { id: 'points', name: T.points }] as const;

/** いまの章の おねがい。small は画面の上に出す小さい物 */
export function QuestList({ small = false, hint, onHint }: { small?: boolean; hint?: string | null; onHint?: (id: string) => void }) {
  const nation = useKuniStore(s => s.nation);
  const census = useKuniStore(s => s.census);
  const ch = nation ? chapterOf(nation) : undefined;
  if (!nation || !census || !ch) return null;
  return (
    <ul className={`kn-goals ${small ? 'is-small' : ''}`}>
      {ch.quests.map(q => {
        const done = nation.done.includes(q.id);
        const now = done ? q.need : q.now(nation, census);
        const body = (
          <>
            <span className="kn-goal-t">{small && !done && onHint && <Icon name="info" size={13} />}{q.text}</span>
            <span className="kn-goal-n">{done ? <Icon name="check" size={14} strokeWidth={2.4} /> : kuniText.progress(now, q.need)}</span>
            <i aria-hidden="true"><b style={{ transform: `scaleX(${Math.min(1, now / q.need)})` }} /></i>
          </>
        );
        return (
          <li key={q.id} className={`${done ? 'is-done' : ''} ${hint === q.id ? 'is-hint' : ''}`}>
            {small && onHint && !done ? <button type="button" onClick={() => onHint(q.id)}>{body}</button> : body}
            {!small && !done && <QuestMore q={q} idea={nation.idea} />}
          </li>
        );
      })}
    </ul>
  );
}
function QuestMore({ q, idea }: { q: Quest; idea: number }) {
  const cost = skipCost(q);
  return (
    <span className="kn-quest-more">
      <span>{q.how}</span>
      <em><KuniGlyph name="idea" size={16} />+{q.idea}</em>
      {idea >= cost && <button type="button" onClick={() => { if (useKuniStore.getState().skipQuest(q.id)) playGood(); }}>{T.skipQuest}<KuniGlyph name="idea" size={16} />{cost}</button>}
    </span>
  );
}

export function Kame({ size = 64 }: { size?: number }) {
  return <img src={tilePicture('face_kame')} width={size} height={size} alt="" draggable={false} className="kn-kame" />;
}

export function StorySheet({ tab: first = 'story', onClose }: { tab?: StoryTab; onClose: () => void }) {
  const nation = useKuniStore(s => s.nation);
  const [tab, setTab] = useState<StoryTab>(first);
  if (!nation) return null;
  return (
    <BottomSheet wide label={T.story} onClose={onClose}>
      <SheetHead title={tab === 'story' ? T.story : tab === 'invent' ? T.invent : T.points} lead={tab === 'invent' ? T.inventLead : tab === 'points' ? T.pointLead : undefined} onClose={onClose}><IdeaCount n={nation.idea} /></SheetHead>
      <Tabs tabs={TABS} on={tab} onPick={setTab} />
      {tab === 'story' ? <Tale /> : tab === 'invent' ? <Inventions /> : <Points />}
      <div className="h-4" />
    </BottomSheet>
  );
}

function Tale() {
  const nation = useKuniStore(s => s.nation)!;
  const people = useKuniStore(s => s.census?.people ?? 0);
  const ch = chapterOf(nation);
  const ask = askOf(nation, people);
  return (
    <>
      <ol className="kn-road" aria-label={T.story}>
        {chaptersOf(nation).map((c, i) => <li key={c.id} className={i === nation.chapter ? 'is-now' : i < nation.chapter ? 'is-done' : ''} title={i <= nation.chapter ? c.name : undefined} />)}
      </ol>
      {ch ? (
        <>
          <h4 className="kn-h4">{kuniText.chapter(nation.chapter)}{'\u3000'}{ch.name}</h4>
          <div className="kn-tale"><Kame /><p>{ch.tale}</p></div>
          <QuestList />
          <p className="kn-reward"><b>{T.reward}</b>{Object.entries(ch.gift).map(([k, n]) => <span key={k}><ItemPic k={k} size={26} />{n}</span>)}</p>
        </>
      ) : <div className="kn-tale"><Kame /><p>{T.allDone}</p></div>}
      <h4 className="kn-h4">{T.askTitle}</h4>
      {ask ? (
        <div className="kn-ask">
          <ItemPic k={ask.key} size={44} />
          <p><b>{personName(nation.seed % 24)}</b>「{itemName(ask.key)}を {ask.n}こ ほしいな」<small>{kuniText.progress(nation.items[ask.key] ?? 0, ask.n)}</small></p>
          <button type="button" className="kn-btn is-kin" disabled={!askReady(nation, ask)} onClick={() => { if (useKuniStore.getState().giveAsk()) playGood(); }}>{T.askGive}<KuniGlyph name="idea" size={18} />+1</button>
        </div>
      ) : <p className="kn-lead">{T.askNone}</p>}
    </>
  );
}

function Inventions() {
  const nation = useKuniStore(s => s.nation)!;
  const [had] = useState(nation.known); // 並びは開いたときのまま
  const list = INVENTIONS.map(v => ({ v, known: nation.known.includes(v.id), soon: nation.chapter < v.ch }));
  list.sort((a, b) => Number(had.includes(a.v.id)) - Number(had.includes(b.v.id)) || Number(a.soon) - Number(b.soon) || a.v.ch - b.v.ch);
  return (
    <ul className="kn-plans is-ideas">
      {list.map(({ v, known, soon }) => (
        <li key={v.id}>
          <button type="button" className={`kn-plan ${known ? 'is-ready' : soon ? 'is-locked' : 'is-idea'}`} disabled={known || soon || nation.idea < v.cost} onClick={() => { if (useKuniStore.getState().invent(v.id)) playGood(); else playBad(); }}>
            <span className="kn-plan-pic">{v.bp ? <img src={blueprintPicture(v.bp)} alt="" draggable={false} loading="lazy" /> : <ItemPic k={v.pic!} size={76} />}</span>
            <span className="kn-plan-title">{v.name}</span>
            <span className="kn-plan-desc">{soon ? kuniText.fromChapter(v.ch) : v.desc}</span>
            {known ? <span className="kn-plan-ok"><Icon name="check" size={14} /> {T.known}</span> : !soon && <span className={`kn-price ${nation.idea >= v.cost ? '' : 'is-short'}`}><KuniGlyph name="idea" size={18} />{v.cost}<b>{T.inventGo}</b></span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ===== おてつだいポイント =====

function Points() {
  const [link, setLink] = useState<PointLink | null>(readLink);
  return link ? <Exchange link={link} onCut={() => { writeLink(null); setLink(null); }} /> : <Connect onDone={l => { writeLink(l); setLink(l); playGood(); }} />;
}

/** おうちの人が、いちどだけ つなぐ */
function Connect({ onDone }: { onDone: (l: PointLink) => void }) {
  const uid = useAuthStore(s => (s.isGuest ? null : s.user?.uid ?? null));
  const [text, setText] = useState(savedUrl);
  const [people, setPeople] = useState<PointPerson[] | null>(null);
  const [state, setState] = useState<'idle' | 'wait' | 'bad' | 'net'>('idle');
  const go = async () => {
    const url = cleanUrl(text);
    if (!url) { setState('bad'); return; }
    setState('wait');
    try {
      const list = await listPeople(url, uid);
      const me = uid ? list.find(p => p.uid === uid) : undefined;
      if (me) onDone({ url, user: me.name, label: me.label });
      else { setPeople(list); setState('idle'); }
    } catch { setState('net'); }
  };
  return (
    <div className="kn-points">
      <p className="kn-lead"><KuniGlyph name="helper" size={20} />{T.pointZero}。{T.pointRate}</p>
      <h4 className="kn-h4">{T.parentTitle}</h4>
      {people ? (
        <>
          <p className="kn-lead">{T.parentWho}</p>
          <div className="kn-who">{people.map(p => <button key={p.name} type="button" className="kn-btn" onClick={() => onDone({ url: cleanUrl(text)!, user: p.name, label: p.label })}>{p.label}</button>)}</div>
        </>
      ) : (
        <>
          <p className="kn-lead">{T.parentLead}</p>
          <label className="kn-name"><input value={text} onChange={e => { setText(e.target.value); setState('idle'); }} inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="https://script.google.com/…/exec" aria-label={T.parentTitle} /></label>
          <button type="button" className="kn-btn is-kin is-wide" disabled={state === 'wait' || !text.trim()} onClick={() => void go()}>{state === 'wait' ? T.pointWait : T.parentGo}</button>
        </>
      )}
      {state === 'bad' && <p className="kn-hint">{T.parentBad}</p>}
      {state === 'net' && <p className="kn-hint">{T.pointNet}</p>}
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
      {!held && !busy && <button type="button" className="kn-cut" onClick={onCut}>{T.parentCut}</button>}
    </div>
  );
}

// ===== 章が進んだ札・はじめの札 =====

/** to は、これから始まる章。gift は、いま終わった章の おくりもの */
export function ChapterCard({ to, gift, onClose }: { to: number; gift: Items | null; onClose: () => void }) {
  const ch = useKuniStore(s => (s.nation ? chaptersOf(s.nation)[to] : undefined));
  const fresh = to > 0 ? newIn(to) : { ready: [], ideas: [] };
  return (
    <div className="kn-over" role="dialog" aria-modal="true" aria-label={ch?.name ?? T.story}>
      {to > 0 && <Confetti count={to >= LAST_CHAPTER ? 90 : 46} variant={to >= LAST_CHAPTER ? 'kin' : 'sakura'} mode="rain" />}
      <div className="kn-card is-tale washi-card">
        <Kame size={84} />
        {ch ? <><small className="kn-chapter">{kuniText.chapter(to)}</small><h3 className="font-brush">{ch.name}</h3><p className="kn-card-p">{ch.tale}</p></> : <><h3 className="font-brush">{T.yay}</h3><p className="kn-card-p">{T.allDone}</p></>}
        {gift && Object.keys(gift).length > 0 && <><h4 className="kn-h4">{T.reward}</h4><ul className="kn-gift">{Object.entries(gift).map(([k, n]) => <li key={k}><ItemPic k={k} size={34} /><b>+{n}</b></li>)}</ul></>}
        {fresh.ready.length > 0 && <><h4 className="kn-h4">{T.newPlans}</h4><ul className="kn-newbp">{fresh.ready.map(b => <li key={b.id}><img src={blueprintPicture(b)} alt="" draggable={false} />{b.name}</li>)}</ul></>}
        {fresh.ideas.length > 0 && <><h4 className="kn-h4">{T.newIdeas}</h4><ul className="kn-newbp">{fresh.ideas.slice(0, 6).map(v => <li key={v.id}>{v.bp ? <img src={blueprintPicture(v.bp)} alt="" draggable={false} /> : <ItemPic k={v.pic!} size={44} />}{v.name}</li>)}</ul></>}
        <button type="button" className="kn-btn is-kin is-wide" onClick={onClose}>{T.go2}</button>
      </div>
    </div>
  );
}
