// くにづくりの釣り: 釣っている間の操作・つれた札・えさ・さかなの ずかん。
// 何が釣れるかは game/kuni/tsuri、動きは engine/angler。ここは見せて、押したことを伝えるだけ。
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { ARTS, FISH_COLORS, FISH_KINDS, GLOWS, KIND_BY_ID, KIND_COUNT, PLACES } from '../../game/kuni/fishArt';
import type { FishKind, PlaceId } from '../../game/kuni/fishArt';
import { BAITS, SHOW_MAX, cmText, fishKey, fishName, hasGlow, kindsOf, nextStep, pairsOf } from '../../game/kuni/tsuri';
import type { BaitId, BookStep, Fish } from '../../game/kuni/tsuri';
import { BLUEPRINTS } from '../../game/kuni/blueprints';
import { countOf } from '../../game/kuni/blocks';
import { bigNum } from '../../game/kuni/mugen';
import { useKuniStore } from '../../store/useKuniStore';
import type { Catch } from '../../store/useKuniStore';
import { playCardFlip, playChime } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Confetti from '../fx/Confetti';
import KuniGlyph from './KuniGlyph';
import { ItemPic, SheetHead } from './KuniSheets';
import { FishStage } from './engine/fishStage';
import { blueprintPicture, fishIcon } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';

/** 釣りの いまの所。gone は にげられた（まだ近くにいる）、leap は はねている間 */
export type CastStep = 'wait' | 'bite' | 'gone' | 'cut' | 'fight' | 'leap' | 'show';
export interface CastState { step: CastStep; fish: Fish; bait: BaitId; got: Catch | null }

const FACE = { wait: T.fiWait, bite: T.fiBite, gone: T.fiGone, cut: T.fiCut, fight: '', leap: T.fiLeap, show: '' } as const;

/** 釣っている間、下の枠の代わりに出す操作 */
export function FishPanel({ cast, fightRef, onHook, onReel, onQuit, onAgain }: { cast: CastState; /** ひきあいの枠。糸の のこりと はりは、毎コマ --line と --tense に書く（React を通さない） */ fightRef: RefObject<HTMLDivElement | null>; onHook: () => void; onReel: (on: boolean) => void; onQuit: () => void; onAgain: () => void }) {
  const { step, fish, got } = cast;
  if (step === 'show' && got) return <CatchCard fish={fish} got={got} onQuit={onQuit} onAgain={onAgain} />;
  if (step === 'fight') return (
    <div ref={fightRef} className="fi-panel is-fight">
      <p className="fi-say"><span className="is-calm">{T.fiPull}</span><span className="is-wild">{T.fiWild}</span></p>
      <div className="fi-gauge" aria-hidden="true"><KuniGlyph name="fish" size={24} /><i><b className="is-line" /></i><KuniGlyph name="rod" size={24} /></div>
      <div className="fi-gauge is-tense" aria-hidden="true"><small>{T.fiTense}</small><i><b className="is-pull" /></i></div>
      <button type="button" className="fi-big" onPointerDown={e => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 取れなくても動く */ } onReel(true); }} onPointerUp={() => onReel(false)} onPointerCancel={() => onReel(false)} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onReel(true); } }} onKeyUp={() => onReel(false)} onContextMenu={e => e.preventDefault()}><Reel />{T.fiReel}</button>
    </div>
  );
  return (
    <div className={`fi-panel is-${step}`}>
      <p className="fi-say" role="status">{FACE[step]}</p>
      <div className="fi-row">
        {step !== 'leap' && <button type="button" className="kn-btn" onClick={onQuit}>{T.quit}</button>}
        {step !== 'leap' && <button type="button" className="fi-big" data-kuni="hook" disabled={step === 'gone' || step === 'cut'} onPointerDown={onHook} onClick={e => { if (e.detail === 0) onHook(); }}><KuniGlyph name="rod" size={30} />{T.fiHook}</button>}
      </div>
    </div>
  );
}
/** まわる リールの絵 */
const Reel = () => <svg className="fi-reel" viewBox="0 0 40 40" width={38} height={38} aria-hidden="true"><circle cx="20" cy="20" r="15" fill="#fffaf0" stroke="#2a2118" strokeWidth="3" /><circle cx="20" cy="20" r="4" fill="#2a2118" /><path d="M20 20 31 12M20 20 9 28" stroke="#2a2118" strokeWidth="3" strokeLinecap="round" /><circle cx="31.500" cy="11.500" r="4.500" fill="#c8402a" stroke="#2a2118" strokeWidth="2" /></svg>;

/** めずらしさの ほし（5 は ぬし） */
const Rank = ({ n }: { n: number }) => <span className="fi-rank" role="img" aria-label={`${n}/5`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>;
export const FishPic = ({ k, g, size = 64 }: { k: string; g: number; size?: number }) => <img src={fishIcon(k, g)} alt="" draggable={false} className="fi-pic" style={{ width: size, height: size }} />;
const GlowName = ({ g }: { g: number }) => (GLOWS[g].level ? <span className={`fi-glow is-${GLOWS[g].id}`} style={{ borderColor: FISH_COLORS[GLOWS[g].a] }}>{GLOWS[g].name}</span> : null);

function CatchCard({ fish, got, onQuit, onAgain }: { fish: Fish; got: Catch; onQuit: () => void; onAgain: () => void }) {
  const kind = KIND_BY_ID.get(fish.k)!;
  const glow = GLOWS[fish.g];
  const kinds = useKuniStore(s => (s.nation ? kindsOf(s.nation.tsuri) : 0));
  const works = got.steps.map(s => BLUEPRINTS.find(b => b.id === s.bp)).filter(b => b !== undefined);
  return (
    <>
      {(glow.level >= 5 || works.length > 0) && createConfetti}
      <div className="fi-catch washi-card" role="dialog" aria-label={fishName(fish)}>
        <p className="fi-marks">
          {got.fresh ? <em>{T.fiFresh}</em> : got.shine && glow.level > 0 ? <em>{T.fiShine}</em> : got.record ? <em className="is-ai">{T.fiRecord}</em> : null}
          {got.n > 1 && <em className="is-kin">{T.fiTwin}</em>}
        </p>
        <h3 className={`fi-name font-brush is-${glow.id}`}>{fishName(fish)}</h3>
        <p className="fi-facts"><b>{cmText(fish.cm)}</b><Rank n={kind.rank} /><GlowName g={fish.g} /></p>
        <ul className="kn-gift is-row">
          {Object.entries(got.items).filter(([, n]) => n > 0).map(([k, n]) => <li key={k}><ItemPic k={k} size={30} /><b>+{bigNum(n)}</b></li>)}
          {got.idea > 0 && <li><KuniGlyph name="idea" size={30} /><b>+{got.idea}</b></li>}
          <li><KuniGlyph name="book" size={28} /><b>{kinds}/{KIND_COUNT}</b></li>
        </ul>
        {works.map(b => <p key={b.id} className="fi-open"><img src={blueprintPicture(b)} alt="" draggable={false} /><span><small>{T.fiOpen}</small><b>{b.name}</b></span></p>)}
        <div className="kn-pair">
          <button type="button" className="kn-btn" onClick={onQuit}>{T.fiEnd}</button>
          <button type="button" className="kn-btn is-kin" onClick={onAgain}><KuniGlyph name="rod" size={22} />{T.fiAgain}</button>
        </div>
      </div>
    </>
  );
}
const createConfetti = <Confetti count={60} variant="kin" mode="rain" />;

/** さおを持って、まだ なげていないとき: やり方・えさ・ずかん */
export function FishBar({ bait, onBait, onBook }: { bait: BaitId; onBait: (b: BaitId) => void; onBook: () => void }) {
  const nation = useKuniStore(s => s.nation);
  if (!nation) return null;
  const now = BAITS.find(b => b.id === bait) ?? BAITS[0];
  return (
    <div className="fi-bar">
      <p>{T.fiHow}<small>{now.desc || T.fiHowSub}</small></p>
      <div className="fi-baits" role="group" aria-label={T.fiBait}>
        {BAITS.map(b => {
          const n = countOf(nation.items, b.item);
          return <button key={b.id} type="button" aria-pressed={b.id === bait} disabled={!!b.item && !nation.free && n <= 0} aria-label={b.item ? `${b.name} ${n}` : T.fiNoBait} onClick={() => { onBait(b.id); playCardFlip(); }}>{b.item ? <><ItemPic k={b.item} size={30} /><b>{nation.free ? '∞' : bigNum(n)}</b></> : <span>{T.fiNoBait}</span>}</button>;
        })}
        <button type="button" className="is-book" data-kuni="fishbook" onClick={onBook} aria-label={T.fiBook}><KuniGlyph name="book" size={26} /><b>{kindsOf(nation.tsuri)}/{KIND_COUNT}</b></button>
      </div>
    </div>
  );
}

// ===== さかなの ずかん =====

const PLACE_IDS = Object.keys(PLACES) as PlaceId[];
/** いちばん めずらしい かがやき */
const bestGlow = (mask: number): number => GLOWS.reduce((b, g, i) => ((mask & (1 << i)) && g.level >= GLOWS[b].level ? i : b), 0);

/** つぎの ごほうびまでの棒 */
function StepBar({ step, kinds }: { step: BookStep; kinds: number }) {
  const bp = BLUEPRINTS.find(b => b.id === step.bp);
  return (
    <p className="fi-step">
      {bp ? <img src={blueprintPicture(bp)} alt="" draggable={false} /> : <KuniGlyph name="idea" size={36} />}
      <span>{kuniText.fishNext(step.at - kinds, bp ? bp.name : `${T.ideas} ${step.idea}`)}<i aria-hidden="true"><b style={{ transform: `scaleX(${kinds / step.at})` }} /></i></span>
    </p>
  );
}

export function FishSheet({ onClose, start }: { onClose: () => void; /** さいしょに開く魚 */ start?: string }) {
  const nation = useKuniStore(s => s.nation);
  const room = useKuniStore(s => s.census?.tank ?? 0);
  const [sel, setSel] = useState<FishKind | null>(() => (start ? KIND_BY_ID.get(start) ?? null : null));
  if (!nation) return null;
  const t = nation.tsuri;
  const kinds = kindsOf(t);
  const step = nextStep(t);
  if (sel) return <BottomSheet label={sel.name} onClose={onClose}><FishDetail key={sel.id} kind={sel} room={room} onBack={() => setSel(null)} onClose={onClose} /></BottomSheet>;
  return (
    <BottomSheet wide label={T.fiBook} onClose={onClose}>
      <SheetHead title={T.fiBook} lead={T.fiBookLead} onClose={onClose}><span className="kn-ideas" aria-label={kuniText.fishKinds(kinds)}><KuniGlyph name="book" size={22} /><b>{kinds}/{KIND_COUNT}</b></span></SheetHead>
      {step && <StepBar step={step} kinds={kinds} />}
      <p className="kn-lead">{kuniText.fishPairs(pairsOf(t))}{room > 0 && <span>{kuniText.tankRoom(room)}</span>}</p>
      {PLACE_IDS.map(at => {
        const list = FISH_KINDS.filter(f => f.at === at);
        const have = list.filter(f => t.book[f.id]).length;
        return (
          <section key={at} className="fi-place">
            <h4 className="kn-h4">{PLACES[at]}<small>{have}/{list.length}</small></h4>
            <ul className="fi-grid">
              {list.map(f => {
                const row = t.book[f.id];
                const g = row ? bestGlow(row[2]) : 0;
                return (
                  <li key={f.id}>
                    <button type="button" className={`fi-cell ${row ? '' : 'is-none'}`} disabled={!row} style={row && GLOWS[g].level ? { borderColor: FISH_COLORS[GLOWS[g].a] } : undefined} onClick={() => { setSel(f); playCardFlip(); }}>
                      <FishPic k={f.id} g={g} size={72} />
                      <b className={row && f.name.length > 7 ? 'is-long' : undefined}>{row ? f.name : '？？？'}</b>
                      {row && t.show.some(k => k.startsWith(`${f.id}.`)) && <i aria-hidden="true"><KuniGlyph name="tank" size={16} /></i>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <div className="h-4" />
    </BottomSheet>
  );
}

function FishDetail({ kind, room, onBack, onClose }: { kind: FishKind; room: number; onBack: () => void; onClose: () => void }) {
  const t = useKuniStore(s => s.nation!.tsuri);
  const row = t.book[kind.id];
  const [g, setG] = useState(() => bestGlow(row?.[2] ?? 1));
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<FishStage | null>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const s = new FishStage(box.current, 2.1);
    stage.current = s;
    setFlat(!s.ok);
    return () => { s.stop(); stage.current = null; };
  }, []);
  useEffect(() => {
    const a = ARTS[kind.art];
    stage.current?.show([{ k: kind.id, g, x: 0, y: 0, len: Math.min(2.1, (1.35 * a.w) / a.h) }]);
  }, [kind, g]);
  if (!row) return null;
  const key = fishKey({ k: kind.id, g });
  const on = t.show.includes(key);
  return (
    <>
      <SheetHead title={fishName({ k: kind.id, g })} onClose={onClose} />
      <div ref={box} className={`fi-stage is-${GLOWS[g].id}`}>{flat && <FishPic k={kind.id} g={g} size={170} />}</div>
      <div className="fi-glows" role="group" aria-label={T.fiGlows}>
        {GLOWS.map((q, i) => {
          const has = hasGlow(t, kind.id, i);
          return <button key={q.id} type="button" disabled={!has} aria-pressed={i === g} aria-label={has ? q.name : '？'} onClick={() => { setG(i); playChime(); }} style={has ? { borderColor: FISH_COLORS[q.a] } : undefined}>{has ? <FishPic k={kind.id} g={i} size={40} /> : <KuniGlyph name="lock" size={16} />}</button>;
        })}
      </div>
      <dl className="kn-stats is-three">
        <div><dt>{T.fiCount}</dt><dd>{bigNum(row[0])}</dd></div>
        <div><dt>{T.fiMost}</dt><dd>{cmText(row[1])}</dd></div>
        <div><dt>{T.fiRare}</dt><dd><Rank n={kind.rank} /></dd></div>
      </dl>
      <p className="kn-hint is-quiet"><KuniGlyph name="sea" size={18} />{kuniText.livesIn(PLACES[kind.at])}</p>
      <button type="button" className={`kn-toggle ${on ? 'is-on' : ''}`} aria-pressed={on} disabled={!on && t.show.length >= SHOW_MAX} onClick={() => { useKuniStore.getState().toggleShow(key); playCardFlip(); }}>
        <span><b>{T.fiShow}</b><small>{room > 0 ? T.fiShowSub : T.fiShowNone}</small></span><i aria-hidden="true" />
      </button>
      <button type="button" className="kn-btn is-wide" onClick={onBack}>{T.fiBack}</button>
      <div className="h-4" />
    </>
  );
}
