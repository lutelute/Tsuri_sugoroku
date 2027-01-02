// くにづくりの「うみの ちず」: 島をならべた海図・見つける・ひろげる・まちを そだてる・つなぐ・よその国の おねがい。
// 数と決まりは game/kuni/sea.ts。ここは見せて、押したことを KuniPlay へ伝えるだけ。
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { countOf, itemName } from '../../game/kuni/blocks';
import { bigNum, reachOf } from '../../game/kuni/mugen';
import { ISLES, landArea } from '../../game/kuni/isles';
import { clears, RUINS, seals } from '../../game/kuni/adventure';
import { FOLKS, FRIEND_ASKS, HOME, LINK_NAMES, SIDES, canBuild, clouds, exploreCost, folkAsk, growCost, isFriend, joined, landAt, landName, linkCost, linkKey, nextTitle, seaIncome, seaTitle, territory, townCost } from '../../game/kuni/sea';
import type { Land, Side } from '../../game/kuni/sea';
import type { Nation } from '../../game/kuni/save';
import { isleState, seaOpen, useKuniStore, worldOf } from '../../store/useKuniStore';
import { kuniUid, readKuniCard, useKuniPocket } from '../../store/useKuniPocket';
import { useAuthStore } from '../../store/useAuthStore';
import { getUid } from '../../utils/storage';
import { playCardFlip } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import FlagPic from './FlagPic';
import KuniGlyph from './KuniGlyph';
import { Kakera } from './KuniMugen';
import { ItemPic, SheetHead } from './KuniSheets';
import { landPicture, tilePicture } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';

export type SeaCell = readonly [number, number];
export interface FamilyPick { uid: string; name: string; flag: string }

// ===== 島の絵（中身が変わったときだけ描き直す） =====

const pictures = new Map<string, { stamp: string; src: string }>();
const stampOf = (l: Land, n: Nation): string => `${l.tag}|${l.sum.area}|${l.town}|${l.size}|${l.id === n.at || l.id === HOME ? n.placed + n.gathered + Object.values(n.log).reduce((a, b) => a + b, 0) : ''}`;
/** 開いている島から1つずつ、間をあけて描く（たくさんあっても引っかからないように） */
function usePictures(n: Nation): ReadonlyMap<string, { src: string }> {
  const seq = useKuniStore(s => s.isleSeq);
  const [, tick] = useState(0);
  useEffect(() => {
    let timer = 0;
    const me = n.lands.find(l => l.id === n.at);
    const todo = n.lands.filter(l => pictures.get(l.id)?.stamp !== stampOf(l, n)).sort((a, b) => Math.hypot(a.gx - (me?.gx ?? 0), a.gz - (me?.gz ?? 0)) - Math.hypot(b.gx - (me?.gx ?? 0), b.gz - (me?.gz ?? 0)));
    const next = () => {
      const l = todo.shift();
      if (!l) return;
      const w = worldOf(l.id);
      if (w) { pictures.set(l.id, { stamp: stampOf(l, n), src: landPicture(w) }); tick(v => v + 1); }
      timer = window.setTimeout(next, 16);
    };
    next();
    return () => clearTimeout(timer);
  }, [n, seq]);
  return pictures;
}

const nameOf = (l: Land, n: Nation): string => landName(l, n.lands, n.name);
const descOf = (l: Land): string => (l.uid || l.kind === 'home' ? '' : ISLES[l.kind].desc);

interface Props {
  /** はじめに えらんでおくマス */
  at: SeaCell | null;
  onClose: () => void;
  onPick: (c: SeaCell) => void;
  onFind: (gx: number, gz: number) => void;
  onGo: (id: string) => void;
  onGrow: (id: string) => void;
  onTown: (id: string) => void;
  onLink: (id: string, side: Side) => void;
  onFamily: (p: FamilyPick, gx: number, gz: number) => void;
  onView: () => void;
}

const CELL = 104;

export function SeaSheet(p: Props) {
  const nation = useKuniStore(s => s.nation);
  const c = useKuniStore(s => s.here);
  // いまいる島の広さは、開いたときに数える（一覧に書くのは、ほかの島へ行くとき）
  const n = useMemo(() => nation && { ...nation, lands: nation.lands.map(l => (l.id === nation.at && !l.uid ? { ...l, sum: { ...l.sum, area: landArea(nation.world), homes: c?.homes ?? 0 } } : l)) }, [nation, c]);
  if (!n) return null;
  return (
    <BottomSheet wide label={T.sea} onClose={p.onClose}>
      <SheetHead title={T.sea} lead={T.seaLead} onClose={p.onClose}><Kakera n={countOf(n.items, 'kakera')} /></SheetHead>
      {seaOpen(n) ? <Chart {...p} n={n} /> : <p className="kn-hint"><KuniGlyph name="lock" size={18} />{T.seaLock}</p>}
      <div className="h-4" />
    </BottomSheet>
  );
}

function Chart({ n, at, onPick, onFind, onGo, onGrow, onTown, onLink, onFamily, onView }: Props & { n: Nation }) {
  const here = n.lands.find(l => l.id === n.at) ?? n.lands[0];
  const [cell, setCell] = useState<SeaCell>(at ?? [here.gx, here.gz]);
  const fog = useMemo(() => clouds(n.lands), [n.lands]);
  const pics = usePictures(n);
  const box = useRef<HTMLDivElement>(null);
  const all = [...n.lands.map((l): SeaCell => [l.gx, l.gz]), ...fog];
  const x0 = Math.min(...all.map(c => c[0]));
  const z0 = Math.min(...all.map(c => c[1]));
  const cols = Math.max(...all.map(c => c[0])) - x0 + 1;
  const rows = Math.max(...all.map(c => c[1])) - z0 + 1;
  const land = landAt(n.lands, cell[0], cell[1]);
  const no = Math.max(0, ...n.lands.map(l => l.no)) + 1;
  const cost = exploreCost(no);
  const rich = countOf(n.items, 'kakera') >= cost;
  const count = joined(n.lands).length;
  const next = nextTitle(count);
  const income = seaIncome(n.lands, n.links, reachOf(n.mugen));

  // 選んだマスが まんなかに来るように
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.scrollLeft = (cell[0] - x0 + 0.5) * CELL - el.clientWidth / 2;
    el.scrollTop = (cell[1] - z0 + 0.5) * CELL - el.clientHeight / 2;
    // 開いたときだけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (c: SeaCell) => { setCell(c); onPick(c); playCardFlip(); };
  const place = (gx: number, gz: number) => ({ left: (gx - x0) * CELL, top: (gz - z0) * CELL, width: CELL, height: CELL });
  return (
    <>
      <div className="se-title">
        <p className="font-brush">{seaTitle(count)}</p>
        <span>{kuniText.isles(count)}</span>
        <span>{T.seaSize} {bigNum(territory(n.lands))}</span>
        {income.kakera > 0 && <span className="se-income">{T.seaIncome}<Kakera n={income.kakera} plus /></span>}
        {next && <i aria-hidden="true"><b style={{ transform: `scaleX(${count / next.at})` }} /></i>}
        {next && <small>{kuniText.seaNext(next.at - count, next.name)}</small>}
      </div>
      <div ref={box} className="se-chart">
        <div className="se-sea" style={{ width: cols * CELL, height: rows * CELL }}>
          {Object.entries(n.links).map(([key, v]) => {
            const m = /^(-?\d+),(-?\d+),([xz])$/.exec(key);
            if (!m) return null;
            const [gx, gz] = [Number(m[1]) - x0, Number(m[2]) - z0];
            const wide = m[3] === 'x';
            return <i key={key} className={`se-link ${wide ? '' : 'is-tall'} ${v > 1 ? 'is-rail' : ''}`} style={wide ? { left: (gx + 0.5) * CELL, top: (gz + 0.5) * CELL, width: CELL } : { left: (gx + 0.5) * CELL, top: (gz + 0.5) * CELL, height: CELL }} aria-hidden="true">{v > 1 && <b />}</i>;
          })}
          {fog.map(([gx, gz]) => (
            <button key={`${gx},${gz}`} type="button" className={`se-cloud ${cell[0] === gx && cell[1] === gz ? 'is-on' : ''} ${rich ? 'is-ready' : ''}`} style={place(gx, gz)} data-kuni={gx === here.gx + 1 && gz === here.gz ? 'sea-cloud' : undefined} onClick={() => pick([gx, gz])} aria-label={T.seaCloud}>
              <svg viewBox="0 0 64 48" aria-hidden="true"><path d="M10 34h44v6H10zM6 26h52v8H6zM14 18h36v8H14zM22 10h18v8H22z" fill="#fff" /><path d="M10 38h44v4H10zM6 32h52v4H6z" fill="#cfe0ea" /></svg>
              {rich && <b>?</b>}
            </button>
          ))}
          {n.lands.map(l => {
            const pic = pics.get(l.id)?.src;
            const on = cell[0] === l.gx && cell[1] === l.gz;
            return (
              <button key={l.id} type="button" className={`se-land ${on ? 'is-on' : ''}`} style={place(l.gx, l.gz)} onClick={() => pick([l.gx, l.gz])} aria-label={nameOf(l, n)}>
                {pic ? <img src={pic} alt="" draggable={false} /> : <i className="se-blank" style={{ background: l.kind === 'home' ? '#7cb85a' : ISLES[l.kind].color }} />}
                {l.id === n.at && <em>{T.seaHere}</em>}
                {!isFriend(l) && <em className="is-ask"><KuniGlyph name="helper" size={13} />{l.asks}/{FRIEND_ASKS}</em>}
                <span>{l.uid && l.flag ? <FlagPic flag={l.flag} /> : null}{nameOf(l, n)}</span>
              </button>
            );
          })}
        </div>
      </div>
      {land ? <LandPanel key={land.id} n={n} l={land} pic={pics.get(land.id)?.src} {...{ onGo, onGrow, onTown, onLink }} /> : (
        <div className="se-panel is-cloud">
          <div className="se-panel-head"><span className="se-q" aria-hidden="true">?</span><p><b>{T.seaCloud}</b><small>{T.seaCloudSub}</small></p></div>
          <button type="button" className="kn-btn is-kin is-wide" data-kuni="sea-find" disabled={!rich} onClick={() => onFind(cell[0], cell[1])}><KuniGlyph name="view" size={20} />{T.seaFind}<Kakera n={cost} short={!rich} /></button>
          <Families n={n} onPick={f => onFamily(f, cell[0], cell[1])} />
        </div>
      )}
      <button type="button" className="kn-btn is-wide" onClick={onView}><KuniGlyph name="bird" size={20} />{T.seaView}</button>
    </>
  );
}

function LandPanel({ n, l, pic, onGo, onGrow, onTown, onLink }: { n: Nation; l: Land; pic?: string } & Pick<Props, 'onGo' | 'onGrow' | 'onTown' | 'onLink'>) {
  const state = isleState(l.id);
  const have = countOf(n.items, 'kakera');
  const here = l.id === n.at;
  const mine = canBuild(l);
  const [grow, town] = [growCost(l), townCost(l)];
  const sides = ([0, 1, 2, 3] as const).flatMap(side => {
    const to = landAt(n.lands, l.gx + SIDES[side][0], l.gz + SIDES[side][1]);
    if (!to || !isFriend(to) || !mine) return [];
    const now = n.links[linkKey(l.gx, l.gz, side)] ?? 0;
    return [{ side, to, now, cost: now < 2 ? linkCost(l, to, now + 1) : 0 }];
  });
  return (
    <div className="se-panel">
      <div className="se-panel-head">
        {pic && <img src={pic} alt="" draggable={false} />}
        <p><b>{nameOf(l, n)}</b><small>{descOf(l)}</small></p>
        {!here && <button type="button" className="kn-btn is-kin" data-kuni="sea-go" disabled={state === 'coming'} onClick={() => onGo(l.id)}><KuniGlyph name="walk" size={20} />{T.seaGo}</button>}
      </div>
      {!l.uid && <p className="av-destination"><ItemPic k="takara" size={26} />{RUINS[l.kind].name}
        <b>{clears(n.log, l) ? 'たから ✓' : `しるし ${seals(n.log, l)}/3`}</b>
      </p>}
      {state !== 'here' && <p className="kn-hint is-quiet"><Icon name="info" size={16} />{state === 'coming' ? T.seaComing : T.seaAway}</p>}
      <dl className="kn-stats se-stats">
        <div><dt>{T.seaSize}</dt><dd>{l.sum.area || '―'}</dd></div>
        <div><dt>{T.seaFolk}</dt><dd>{l.uid ? '―' : l.sum.homes}</dd></div>
        <div><dt>{T.seaTownLv}</dt><dd>{l.uid ? '―' : l.town + 1}</dd></div>
      </dl>
      {!isFriend(l) && <p className="kn-hint"><KuniGlyph name="helper" size={18} />{T.seaNeedFriend}</p>}
      {l.uid && <p className="kn-hint is-quiet"><Icon name="info" size={16} />{T.seaFamilyLook}</p>}
      {mine && (
        <div className="mg-act">
          <button type="button" className="kn-btn" data-kuni={here ? 'sea-grow' : undefined} disabled={have < grow} onClick={() => onGrow(l.id)}><KuniGlyph name="grow" size={20} />{T.seaGrow}<Kakera n={grow} short={have < grow} /></button>
          <button type="button" className="kn-btn" disabled={have < town} onClick={() => onTown(l.id)}><KuniGlyph name="town" size={20} />{T.seaTown}<Kakera n={town} short={have < town} /></button>
        </div>
      )}
      {mine && (sides.length ? (
        <ul className="se-links">
          {sides.map(s => (
            <li key={s.side}>
              <KuniGlyph name={s.now > 1 ? 'train' : 'link'} size={22} />
              <span>{kuniText.toward(nameOf(s.to, n), LINK_NAMES[s.now])}</span>
              {s.now < 2 ? <button type="button" className="kn-btn" disabled={have < s.cost} onClick={() => onLink(l.id, s.side)}>{s.now ? T.seaTrain : T.seaLink}<Kakera n={s.cost} short={have < s.cost} /></button> : <Icon name="check" size={18} />}
            </li>
          ))}
        </ul>
      ) : <p className="kn-hint is-quiet"><Icon name="info" size={16} />{T.seaNoLink}</p>)}
    </div>
  );
}

/** おなじ端末で開いたことのある、ほかの人の くに */
function Families({ n, onPick }: { n: Nation; onPick: (p: FamilyPick) => void }) {
  const people = useKuniPocket(s => s.people);
  const own = useAuthStore(s => (s.isGuest ? null : s.user?.displayName ?? null));
  const uid = getUid();
  const list = [...(uid && own ? [{ uid, name: own }] : []), ...people]
    .filter((p, i, a) => p.uid !== kuniUid() && a.findIndex(q => q.uid === p.uid) === i && !n.lands.some(l => l.uid === p.uid))
    .flatMap(p => { const card = readKuniCard(p.uid); return card ? [{ uid: p.uid, name: card.name, flag: card.flag, who: p.name }] : []; });
  if (!list.length) return null;
  return (
    <>
      <h4 className="kn-h4">{T.seaFamily}</h4>
      <ul className="se-family">{list.map(f => <li key={f.uid}><button type="button" className="kn-btn" onClick={() => onPick({ uid: f.uid, name: f.name, flag: f.flag })}><FlagPic flag={f.flag} /><span>{f.name}<small>{f.who}</small></span></button></li>)}</ul>
    </>
  );
}

/** よその国に いるとき、画面の左上に出す おねがい */
export function FolkCard({ n, l, onGive }: { n: Nation; l: Land; onGive: () => void }) {
  const ask = folkAsk(l);
  if (!l.folk || !ask) return null;
  const folk = FOLKS[l.folk];
  const have = countOf(n.items, ask.key);
  return (
    <div className="se-folk">
      <p className="se-folk-top"><img src={tilePicture(folk.face)} alt="" /><b>{folk.name}</b><em>{Array.from({ length: FRIEND_ASKS }, (_, k) => <i key={k} className={k < l.asks ? 'is-on' : ''} />)}</em></p>
      <p className="se-folk-ask"><ItemPic k={ask.key} size={38} /><span>{kuniText.folkSay(kuniText.ask(itemName(ask.key), ask.n), folk.end)}<small>{T.bag} {bigNum(have)}/{ask.n}</small></span></p>
      <button type="button" className="kn-btn is-kin" data-kuni="folk-give" disabled={have < ask.n} onClick={onGive}>{T.seaGive}</button>
    </div>
  );
}

/** 見わたしている間、島の上に出す名札。位置は KuniPlay が毎コマ動かす */
export function SeaTags({ n, onPick }: { n: Nation; onPick: (id: string) => void }) {
  return <>{n.lands.map(l => <button key={l.id} type="button" className={`se-tag ${l.id === n.at ? 'is-here' : ''}`} data-gx={l.gx} data-gz={l.gz} onClick={() => onPick(l.id)}>{nameOf(l, n)}</button>)}</>;
}
