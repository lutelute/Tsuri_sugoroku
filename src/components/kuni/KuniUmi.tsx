// くにづくりの「うみの そこ」: もぐる所を えらぶ画面・泳いでいる間の操作・いきの棒・あみで すくった魚・ぬしの札。
// 決まりは game/kuni/umi、動きは engine（swim と reef）。ここは見せて、押したことを伝えるだけ。
import type { ReactNode, RefObject } from 'react';
import { bestTier } from '../../game/kuni/blocks';
import { BLUEPRINTS } from '../../game/kuni/blueprints';
import { KIND_BY_ID, KIND_COUNT } from '../../game/kuni/fishArt';
import { bigNum } from '../../game/kuni/mugen';
import { cmText, fishName, kindsOf } from '../../game/kuni/tsuri';
import { PER_SEA, airOf, seaOf, startDepths } from '../../game/kuni/umi';
import { useKuniStore } from '../../store/useKuniStore';
import type { Netted, PitRun } from '../../store/useKuniStore';
import Confetti from '../fx/Confetti';
import Icon from '../shared/Icon';
import { FishPic } from './KuniFish';
import KuniGlyph from './KuniGlyph';
import { ItemPic } from './KuniSheets';
import type { SeaAct } from './engine/engine';
import { blueprintPicture, facePicture, toolIcon } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';

/** 1ぴき1ぴきの札に つける番号 */
export interface NetCard { id: number; got: Netted }

const rgb = (c: readonly number[], k = 1) => `rgb(${c.map(v => Math.round(Math.min(1, v * k) * 255)).join(' ')})`;

// ===== もぐる所を えらぶ =====

/** いきの つづく秒数から、その ふかさの たいへんさ（0 らくらく 〜 3 とても てごわい） */
const levelOf = (air: number): number => (air >= 70 ? 0 : air >= 42 ? 1 : air >= 22 ? 2 : 3);

export function SeaTab({ onDive, onCraft }: { onDive: (depth: number) => void; onCraft: () => void }) {
  const nation = useKuniStore(s => s.nation);
  if (!nation) return null;
  const { deep, plus } = nation.mugen;
  const has = bestTier(nation.items, 'kabuto');
  const tier = Math.max(has, nation.free ? 1 : 0);
  if (!tier) return (
    <div className="um-none">
      <SeaArt depth={1} big />
      <p><img src={toolIcon('kabuto', 1, 0)} alt="" draggable={false} />{T.umNeed}</p>
      <button type="button" className="kn-btn is-kin is-wide" data-kuni="um-craft" onClick={onCraft}><KuniGlyph name="craft" size={22} />{T.umMake}</button>
    </div>
  );
  const depths = startDepths(deep);
  const list = [...new Set([...depths.slice(-5).reverse(), 1])];
  const soon = depths[depths.length - 1] + PER_SEA;
  const works = BLUEPRINTS.filter(b => b.deep && b.deep > deep).sort((a, b) => a.deep! - b.deep!)[0];
  return (
    <>
      {deep > 0 && <p className="mg-best">{T.best}<b>{kuniText.depth(deep)}</b></p>}
      {works && <p className="um-next"><img src={blueprintPicture(works)} alt="" draggable={false} /><span>{kuniText.deepOpen(works.deep!)}<b>{works.name}</b></span></p>}
      <ul className="mg-floors um-floors">
        <li className="is-soon"><SeaArt depth={soon} /><p><b>{kuniText.depth(soon)}〜</b><small>{T.soon}</small></p><KuniGlyph name="lock" size={24} /></li>
        {list.map((d, i) => {
          const air = airOf(d, tier, plus.kabuto);
          const l = levelOf(air);
          return (
            <li key={d}>
              <button type="button" data-kuni={i === 0 ? 'um-dive' : undefined} className={i === 0 ? 'is-deep' : ''} onClick={() => onDive(d)}>
                <SeaArt depth={d} />
                <p><b>{kuniText.depth(d)}〜</b><small>{seaOf(d).name}</small></p>
                <em className={`is-l${l}`}>{T.hardness[l]}<small>{kuniText.breath(air)}</small></em>
                <span className="mg-go">{T.umDive}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="kn-hint is-quiet"><Icon name="info" size={16} />{T.umHint}</p>
    </>
  );
}

/** その海の景色: 水の色・底・くらげ・そこに いる魚・ぬし（まだ会っていなければ かげ） */
function SeaArt({ depth, big = false }: { depth: number; big?: boolean }) {
  const book = useKuniStore(s => s.nation?.tsuri.book);
  const t = seaOf(depth);
  return (
    <span className={`mg-floor-art um-art ${big ? 'is-big' : ''}`} aria-hidden="true" style={{ backgroundImage: `linear-gradient(${rgb(t.up)}, ${rgb(t.fog, 1.15)} 62%, ${rgb(t.fog, 0.8)})` }}>
      <i style={{ backgroundImage: `url(${facePicture(t.sand, 'top')})` }} />
      <span className="um-art-lone"><FishPic k={t.school[0]} g={0} size={big ? 74 : 40} /><FishPic k={t.school[1]} g={0} size={big ? 60 : 34} /></span>
      <span className={`um-art-boss ${book?.[t.nushi] ? '' : 'is-dark'}`}><FishPic k={t.nushi} g={0} size={big ? 150 : 76} /></span>
    </span>
  );
}

// ===== 泳いでいる間 =====

const GOAL = { shells: T.umShells, nushi: T.umNushi } as const;

/** 上の札: もどる・ふかさ・めあて */
export function SeaTop({ run, side, onOut }: { run: PitRun; side: ReactNode; onOut: () => void }) {
  const { pit, left, open } = run;
  const nushi = pit.sea?.nushi;
  return (
    <div className="kn-top">
      <button type="button" className="kn-round" onClick={onOut} aria-label={T.pitOut}><KuniGlyph name="out" size={22} /><small>{T.pitOut}</small></button>
      <div className="mg-plate um-plate">
        <p className="mg-plate-floor"><b className="font-brush">{kuniText.depth(pit.floor)}</b><small>{pit.theme.name}</small></p>
        <p className={`mg-plate-goal ${open ? 'is-open' : ''}`} role="status">
          {open ? <KuniGlyph name="arrow" size={20} /> : nushi ? <FishPic k={nushi.k} g={0} size={34} /> : <ItemPic k="shinju" size={26} />}
          <span>{open ? T.umOpen : pit.goal === 'nushi' ? GOAL.nushi : GOAL.shells}{!open && nushi && <small>{T.umNushiTip}</small>}</span>
          {!open && <em key={left}>{kuniText.left(left)}</em>}
        </p>
      </div>
      <div className="kn-side">{side}</div>
    </div>
  );
}

const ACT = {
  net: { text: T.umNet, icon: <NetIcon /> },
  shell: { text: T.umShell, icon: <ItemPic k="shinju" size={40} /> },
  chest: { text: T.umChest, icon: <ItemPic k="takara" size={40} /> },
  touch: { text: T.umTouch, icon: <KuniGlyph name="hand" size={38} /> },
} as const;

/** 右手: 大きなボタン（場面で かわる）と、うえ・した。左手の輪は stick */
export function SeaPad({ stick, act, onAct, onUp, onDown }: { stick: ReactNode; act: SeaAct; onAct: () => void; onUp: (on: boolean) => void; onDown: (on: boolean) => void }) {
  const hold = (on: (v: boolean) => void) => ({ onPointerDown: () => on(true), onPointerUp: () => on(false), onPointerCancel: () => on(false), onPointerLeave: () => on(false) });
  return (
    <div className="kn-pad um-pad">
      {stick}
      <div className="um-hand">
        <button type="button" key={act} className={`um-act is-${act}`} data-kuni="um-act" onPointerDown={onAct} onClick={e => { if (e.detail === 0) onAct(); }}>{ACT[act].icon}<b>{ACT[act].text}</b></button>
        <div className="um-lift">
          <button type="button" aria-label={T.umUp} {...hold(onUp)}><KuniGlyph name="arrow" size={26} /><small>{T.umUp}</small></button>
          <button type="button" className="is-down" aria-label={T.umDown} {...hold(onDown)}><KuniGlyph name="arrow" size={26} /><small>{T.umDown}</small></button>
        </div>
      </div>
    </div>
  );
}
function NetIcon() {
  return <svg viewBox="0 0 48 48" width={42} height={42} aria-hidden="true"><path d="M7 41 22 26" stroke="#2a2118" strokeWidth="7" strokeLinecap="round" /><path d="M7 41 22 26" stroke="#c98a3c" strokeWidth="3.6" strokeLinecap="round" /><circle cx="30" cy="18" r="13.500" fill="rgba(255,255,255,.55)" stroke="#2a2118" strokeWidth="3.4" /><path d="M20 12 40 25M19 21l17 9M25 6l17 11M24 29 36 6M18 23 28 5M32 31l9-17" stroke="#2e5e8c" strokeWidth="1.500" /></svg>;
}

/** のこりの いき。棒の長さは毎コマ --air に書く（React を通さない） */
export function AirBar({ barRef, low, vent }: { barRef: RefObject<HTMLDivElement | null>; low: boolean; vent: boolean }) {
  return (
    <div ref={barRef} className={`um-air ${vent ? 'is-vent' : low ? 'is-low' : ''}`} role="status" aria-label={vent ? T.umBack : low ? T.umLow : T.umAir}>
      <span><i /><i /><i /></span>
      <b>{T.umAir}</b>
      <em><i /></em>
      {(vent || low) && <small>{vent ? T.umBack : T.umLow}</small>}
    </div>
  );
}

/** あみで すくった魚が、右から ならぶ */
export function NetList({ list }: { list: readonly NetCard[] }) {
  const kinds = useKuniStore(s => (s.nation ? kindsOf(s.nation.tsuri) : 0));
  if (!list.length) return null;
  return (
    <ul className="um-got" aria-live="polite">
      {list.map(({ id, got }) => (
        <li key={id} className={got.fresh || (got.shine && got.fish.g > 0) ? 'is-new' : ''}>
          <FishPic k={got.fish.k} g={got.fish.g} size={58} />
          <p>
            {(got.fresh || (got.shine && got.fish.g > 0) || got.record) && <em>{got.fresh ? `${T.fiFresh} ${kinds}/${KIND_COUNT}` : got.shine && got.fish.g > 0 ? T.fiShine : T.fiRecord}</em>}
            <b>{fishName(got.fish)}</b><small>{cmText(got.fish.cm)}</small>
          </p>
        </li>
      ))}
    </ul>
  );
}

/** ぬしと なかよくなった札 */
export function NushiCard({ got, onClose }: { got: Netted; onClose: () => void }) {
  const kind = KIND_BY_ID.get(got.fish.k)!;
  return (
    <div className="kn-over" role="dialog" aria-modal="true" aria-label={T.umFriend}>
      <Confetti count={60} variant="kin" mode="rain" />
      <div className="kn-card washi-card um-nushi">
        <span className="um-nushi-pic"><FishPic k={got.fish.k} g={0} size={190} /></span>
        <h3 className="font-brush">{T.umFriend}</h3>
        <p className="kn-card-p"><b>{kind.name}</b><br />{cmText(got.fish.cm)}{got.fresh && <><br />{T.umFriendSub}</>}</p>
        <ul className="kn-gift">{Object.entries(got.items).filter(([, n]) => n > 0).map(([k, n]) => <li key={k}><ItemPic k={k} size={38} /><b>+{bigNum(n)}</b></li>)}{got.idea > 0 && <li><KuniGlyph name="idea" size={38} /><b>+{got.idea}</b></li>}</ul>
        <button type="button" className="kn-btn is-kin is-wide" onClick={onClose}>{T.yay}</button>
      </div>
    </div>
  );
}
