// くにづくりの「つよく」: かけらで どうぐを きょうか・いえを おおきく・むげんの あなへ・まぜまぜ。
// どれにも終わりがない。数は mugen.ts、まぜ方は mix.ts、あなは pit.ts。ここは見せて、押したことをストアへ伝えるだけ。
import { useMemo, useState } from 'react';
import { BLOCKS, FOODS, MATERIALS, TIERS, TOOL_KINDS, TOOL_NAMES, bestTier, countOf, itemName } from '../../game/kuni/blocks';
import type { ToolKind } from '../../game/kuni/blocks';
import { DAMAGE } from '../../game/kuni/creatures';
import { PERKS, bigNum, digBoost, foeHp, forgeCost, forgeRun, hasPerk, homeCost, hurtAt, maxHp, nextPerk, power, restRate, starsOf, startFloors, stoneTime, titleOf, yieldOf } from '../../game/kuni/mugen';
import type { Mugen } from '../../game/kuni/mugen';
import { homeBlueprint, homeName, homeNeeds } from '../../game/kuni/home';
import { homeOpen } from '../../game/kuni/story';
import { luckOf, sizeMul } from '../../game/kuni/tsuri';
import { MIX_COUNT, ingredient, mixName, starsOfMix } from '../../game/kuni/mix';
import { themeOf } from '../../game/kuni/pit';
import { airOf } from '../../game/kuni/umi';
import { SEA } from '../../game/kuni/world';
import { homeBill, useKuniStore } from '../../store/useKuniStore';
import { playBad, playBuild, playCardFlip, playChime, playFanfare, playGood, playWhack } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import KuniGlyph from './KuniGlyph';
import { blueprintPicture, bossFace, facePicture, mixIcon, toolIcon } from './engine/icons';
import { ItemPic, Need, SheetHead, Tabs } from './KuniSheets';
import { SeaTab } from './KuniUmi';
import { KUNI_TEXT as T, MUGEN_TABS, kuniText } from './kuniText';
import type { MugenTab } from './kuniText';

export function Kakera({ n, short = false, plus = false }: { n: number; /** 足りない */ short?: boolean; plus?: boolean }) {
  return <span className={`mg-kakera ${short ? 'is-short' : ''}`} aria-label={`${itemName('kakera')} ${bigNum(n)}`}><ItemPic k="kakera" size={24} /><b>{plus && '+'}{bigNum(n)}</b></span>;
}
/** ひとまわりした印 */
const Stars = ({ n }: { n: number }) => (n > 0 ? <em className="mg-stars">{n > 5 ? `★${n}` : '★'.repeat(n)}</em> : null);
/** よくなる所を「いま → つぎ」で見せる */
const Rise = ({ name, now, next }: { name: string; now: string; next: string }) => <li><span>{name}</span><b>{now}</b>{now !== next && <><KuniGlyph name="arrow" size={14} /><b className="is-next">{next}</b></>}</li>;
const mightText = (v: number): string => (v < 100 ? v.toFixed(1) : bigNum(v));

interface Props {
  tab: MugenTab;
  onTab: (t: MugenTab) => void;
  onClose: () => void;
  /** いえを建てる所を えらぶ */
  onSettle: () => void;
  onDive: (floor: number) => void;
  /** うみの そこへ */
  onSea: (depth: number) => void;
  /** もぐりかぶとを つくりに行く */
  onKabuto: () => void;
  /** あなの中（どうぐの きょうかだけ できる） */
  inPit: boolean;
}

export function MugenSheet({ tab, onTab, onClose, onSettle, onDive, onSea, onKabuto, inPit }: Props) {
  const have = useKuniStore(s => countOf(s.nation?.items ?? {}, 'kakera'));
  const now = inPit ? 'dougu' : tab;
  return (
    <BottomSheet wide label={T.strong} onClose={onClose}>
      <SheetHead title={T.strong} lead={{ dougu: T.forgeLead, ie: T.homeLead, ana: T.pitLead, umi: T.umLead, maze: T.mixLead }[now]} onClose={onClose}><Kakera n={have} /></SheetHead>
      {!inPit && <Tabs tabs={MUGEN_TABS} on={now} onPick={t => { onTab(t); playCardFlip(); }} />}
      {now === 'dougu' ? <Forge /> : now === 'ie' ? <HomeTab onSettle={onSettle} /> : now === 'ana' ? <PitTab onDive={onDive} /> : now === 'umi' ? <SeaTab onDive={onSea} onCraft={onKabuto} /> : <MixTab />}
      <div className="h-4" />
    </BottomSheet>
  );
}

// ===== どうぐ =====

const PERK_SWITCH: readonly ToolKind[] = ['tsuru', 'ono', 'suki'];

function Forge() {
  const nation = useKuniStore(s => s.nation);
  if (!nation) return null;
  const { plus, wide } = nation.mugen;
  const canWide = PERK_SWITCH.some(k => hasPerk(k, plus[k], 'wide') || hasPerk(k, plus[k], 'grove'));
  return (
    <>
      <ul className="mg-forge">{TOOL_KINDS.map(k => <ForgeCard key={k} kind={k} />)}</ul>
      {canWide && (
        <button type="button" className={`kn-toggle ${wide ? 'is-on' : ''}`} aria-pressed={wide} onClick={() => { useKuniStore.getState().setWide(!wide); playCardFlip(); }}>
          <span><b>{T.wide}</b><small>{T.wideSub}</small></span><i aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function ForgeCard({ kind }: { kind: ToolKind }) {
  const nation = useKuniStore(s => s.nation)!;
  const [hit, setHit] = useState<{ id: number; up: boolean } | null>(null);
  const have = countOf(nation.items, 'kakera');
  const tier = bestTier(nation.items, kind);
  const plus = nation.mugen.plus[kind];
  const cost = forgeCost(plus);
  const run = forgeRun(have, plus, 100);
  const next = nextPerk(kind, plus);
  const from = [0, ...PERKS[kind].map(p => p.at), Math.floor(plus / 10) * 10].filter(a => a <= plus).reduce((a, b) => Math.max(a, b), 0);
  const forge = (n: number) => {
    const before = plus;
    const up = useKuniStore.getState().forge(kind, n);
    if (!up) { playBad(); return; }
    const big = before < next.at && before + up >= next.at;
    playWhack();
    if (big) playFanfare(); else playGood();
    setHit(h => ({ id: (h?.id ?? 0) + 1, up: big }));
  };
  return (
    <li className={`mg-tool ${tier ? '' : 'is-none'}`}>
      <div className="mg-tool-pic">
        <img key={hit?.id ?? 0} src={toolIcon(kind, Math.max(1, tier), plus)} alt="" draggable={false} className={hit ? 'is-hit' : ''} />
        {hit && <i key={`s${hit.id}`} className={`mg-spark ${hit.up ? 'is-big' : ''}`} aria-hidden="true" />}
      </div>
      <div className="mg-tool-body">
        <p className="mg-tool-name">{titleOf(plus)} {tier ? `${TIERS[tier]} ` : ''}{TOOL_NAMES[kind]}<Stars n={starsOf(plus)} /><strong key={plus}>+{plus}</strong></p>
        {tier ? (
          <>
            <ul className="mg-rise">
              {kind === 'katana'
                ? <Rise name={T.might} now={mightText(DAMAGE[tier] * power(plus))} next={mightText(DAMAGE[tier] * power(plus + 1))} />
                : kind === 'sao'
                  ? <><Rise name={T.fiSize} now={`${sizeMul(plus).toFixed(1)}ばい`} next={`${sizeMul(plus + 1).toFixed(1)}ばい`} /><Rise name={T.fiRare} now={`${luckOf(tier, plus).toFixed(2)}ばい`} next={`${luckOf(tier, plus + 1).toFixed(2)}ばい`} /></>
                  : kind === 'kabuto'
                  ? <Rise name={T.umAirLong} now={kuniText.breath(airOf(Math.max(1, nation.mugen.deep), tier, plus))} next={kuniText.breath(airOf(Math.max(1, nation.mugen.deep), tier, plus + 1))} />
                  : <><Rise name={T.speed} now={`${digBoost(plus).toFixed(1)}ばい`} next={`${digBoost(plus + 1).toFixed(1)}ばい`} /><Rise name={T.amount} now={`${yieldOf(plus)}ばい`} next={`${yieldOf(plus)}ばい`} /></>}
            </ul>
            <p className="mg-perk"><span>{kuniText.untilPerk(next.at - plus)}<b>{next.text}</b></span><i aria-hidden="true"><b style={{ transform: `scaleX(${(plus - from) / Math.max(1, next.at - from)})` }} /></i></p>
            <div className="mg-act">
              <button type="button" className="kn-btn is-kin" data-kuni={`forge-${kind}`} disabled={have < cost} onClick={() => forge(1)}>{T.forge}<Kakera n={cost} short={have < cost} /></button>
              {run.n > 1 && <button type="button" className="kn-btn" onClick={() => forge(run.n)}>{T.craftMany} +{run.n}</button>}
            </div>
          </>
        ) : <p className="mg-perk">{T.noTool}</p>}
      </div>
    </li>
  );
}

// ===== いえ =====

function HomeTab({ onSettle }: { onSettle: () => void }) {
  const nation = useKuniStore(s => s.nation);
  const census = useKuniStore(s => s.census);
  const [up, setUp] = useState(0);
  if (!nation || !census) return null;
  const have = countOf(nation.items, 'kakera');
  const home = nation.mugen.home;
  const lv = home?.lv ?? 0;
  const cost = homeCost(lv);
  const y = home?.y ?? SEA;
  const locked = !homeOpen(nation);
  const bill = homeBill(nation, census, lv);
  const lack = locked || !bill.ok;
  return (
    <div className="mg-home">
      <div className="mg-home-pics">
        {home && <figure><img key={up} src={blueprintPicture(homeBlueprint(lv, y))} alt="" draggable={false} className={up ? 'is-hit' : ''} /><figcaption>{kuniText.homeLv(lv)}<b>{homeName(lv)}</b></figcaption></figure>}
        {home && <KuniGlyph name="arrow" size={34} />}
        <figure className="is-next"><img src={blueprintPicture(homeBlueprint(lv + 1, y))} alt="" draggable={false} /><figcaption>{kuniText.homeLv(lv + 1)}<b>{homeName(lv + 1)}</b></figcaption></figure>
      </div>
      <ul className="mg-rise is-home">
        <Rise name={T.heart} now={`${maxHp(lv) / 2}`} next={`${maxHp(lv + 1) / 2}`} />
        <Rise name={T.resting} now={bigNum(Math.round(restRate(lv) * 60))} next={bigNum(Math.round(restRate(lv + 1) * 60))} />
      </ul>
      {!nation.free && !locked && <span className="kn-needs mg-home-needs">{Object.entries(homeNeeds(lv)).map(([k, n]) => <Need key={k} k={k} have={countOf(nation.items, k)} need={n} ok={!bill.missing[k]} />)}</span>}
      {locked && <p className="kn-hint"><KuniGlyph name="lock" size={16} />{T.homeLock}</p>}
      <div className="mg-act">
        <button
          type="button" className="kn-btn is-kin" data-kuni="home-up" disabled={lack}
          onClick={() => { if (!home) { onSettle(); return; } if (useKuniStore.getState().raiseHome()) { playBuild(); playFanfare(); setUp(v => v + 1); } else playBad(); }}
        >{home ? T.homeUp : T.homeNew}<Kakera n={cost} short={have < cost} /></button>
        {home && <button type="button" className="kn-btn" onClick={onSettle}>{T.homeMove}</button>}
      </div>
      <p className="kn-hint is-quiet"><Icon name="info" size={16} />{T.homeHint}</p>
    </div>
  );
}

// ===== あな =====

/** その かいが、いまの つよさで どれくらい たいへんか（0 らくらく 〜 3 とても てごわい） */
function levelOf(m: Mugen, tiers: { katana: number; tsuru: number }, floor: number): number {
  const hits = foeHp(floor, 3) / ((DAMAGE[tiers.katana] ?? 1) * (tiers.katana ? power(m.plus.katana) : 1));
  const home = m.home?.lv ?? 0;
  const lives = maxHp(home) / hurtAt(floor, home, 2);
  const dig = stoneTime(floor, tiers.tsuru, m.plus.tsuru);
  const hard = Math.max(hits / 3, 2.9 / lives, dig / 4);
  return hard < 0.6 ? 0 : hard < 1.3 ? 1 : hard < 3 ? 2 : 3;
}

function PitTab({ onDive }: { onDive: (floor: number) => void }) {
  const nation = useKuniStore(s => s.nation);
  if (!nation) return null;
  const m = nation.mugen;
  const tiers = { katana: bestTier(nation.items, 'katana'), tsuru: bestTier(nation.items, 'tsuru') };
  const floors = startFloors(Math.max(1, m.best));
  // いちばん深い所から 5つと、いちばん上
  const list = [...new Set([...floors.slice(-5).reverse(), 1])];
  const soon = floors[floors.length - 1] + 5;
  return (
    <>
      {m.best > 0 && <p className="mg-best">{T.best}<b>{kuniText.floor(m.best)}</b></p>}
      <ul className="mg-floors">
        <li className="is-soon"><FloorArt floor={soon} /><p><b>{kuniText.floor(soon)}〜</b><small>{T.soon}</small></p><KuniGlyph name="lock" size={24} /></li>
        {list.map((f, i) => {
          const l = levelOf(m, tiers, f);
          return (
            <li key={f}>
              <button type="button" data-kuni={i === 0 ? 'dive' : undefined} className={i === 0 ? 'is-deep' : ''} onClick={() => onDive(f)}>
                <FloorArt floor={f} />
                <p><b>{kuniText.floor(f)}〜</b><small>{themeOf(f).name}</small></p>
                <em className={`is-l${l}`}>{T.hardness[l]}</em>
                <span className="mg-go">{T.dive}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="kn-hint is-quiet"><Icon name="info" size={16} />{T.pitHint}</p>
    </>
  );
}

/** その かいの景色: 壁と床の絵をならべた帯。5かい先の ぬし の顔も見せる */
function FloorArt({ floor }: { floor: number }) {
  const t = themeOf(floor);
  return (
    <span className="mg-floor-art" aria-hidden="true" style={{ backgroundImage: `url(${facePicture(t.wall, 'side')})` }}>
      <i style={{ backgroundImage: `url(${facePicture(t.floor, 'top')})` }} />
      <ItemPic k={t.lamps[0]} size={34} />
      <img src={bossFace(floor + 4)} alt="" />
    </span>
  );
}

// ===== まぜまぜ =====

/** ずかんに いちどに出す数 */
const BOOK = 48;

function MixTab() {
  const nation = useKuniStore(s => s.nation);
  const [pair, setPair] = useState<readonly [string | null, string | null]>([null, null]);
  const [side, setSide] = useState<0 | 1>(0);
  const [got, setGot] = useState<{ id: number; code: string; fresh: boolean; kakera: number } | null>(null);
  const [full, setFull] = useState(false);
  const [more, setMore] = useState(1);
  const items = nation?.items;
  const slots = nation?.mugen.mix;
  const list = useMemo(() => {
    if (!items || !slots) return [];
    const all = [...BLOCKS.map(b => b.key), ...MATERIALS.map(q => q.key as string), ...FOODS.map(f => f.key)];
    return all.filter(k => countOf(items, k) > 0 && ingredient(k, slots)).sort((a, b) => Number(b.startsWith('mix')) - Number(a.startsWith('mix')));
  }, [items, slots]);
  if (!nation || !items || !slots) return null;
  const left = (k: string) => countOf(items, k) - pair.filter(q => q === k).length;
  const pickOne = (k: string) => {
    if (left(k) < 1 && !nation.free) { playBad(); return; }
    setGot(null);
    setPair(p => (side === 0 ? [k, p[1]] : [p[0], k]));
    setSide(s => (s === 0 ? 1 : 0));
    playCardFlip();
  };
  const go = () => {
    const [a, b] = pair;
    if (!a || !b) return;
    const r = useKuniStore.getState().mixUp(a, b);
    if (r === 'full') { setFull(true); playBad(); return; }
    if (!r) { playBad(); return; }
    setFull(false);
    setGot(g => ({ id: (g?.id ?? 0) + 1, code: r.code, fresh: r.fresh, kakera: r.kakera }));
    if (r.fresh) playFanfare(); else playChime();
    // 足りなくなったら枠を空ける。まだあれば、つづけて まぜられる
    const now = useKuniStore.getState().nation?.items ?? {};
    setPair(p => { const x = p[0] && countOf(now, p[0]) > 0 ? p[0] : null; const y = p[1] && countOf(now, p[1]) - (p[1] === x ? 1 : 0) > 0 ? p[1] : null; return nation.free ? p : [x, y]; });
  };
  const found = nation.mugen.found;
  const slot = (k: 0 | 1, name: string) => (
    <button type="button" className={`mg-slot ${side === k ? 'is-on' : ''}`} aria-pressed={side === k} onClick={() => { setSide(k); if (pair[k]) setPair(p => (k === 0 ? [null, p[1]] : [p[0], null])); playCardFlip(); }}>
      {pair[k] ? <ItemPic k={pair[k]!} size={58} /> : <i aria-hidden="true">？</i>}
      <small>{name}</small>
    </button>
  );
  return (
    <>
      <div className="mg-mix">
        {slot(0, T.mixColor)}<b aria-hidden="true">＋</b>{slot(1, T.mixShape)}
        <button type="button" className="kn-btn is-kin" data-kuni="mix-go" disabled={!pair[0] || !pair[1]} onClick={go}>{T.mixGo}</button>
        <div className="mg-made">
          {got ? (
            <div key={got.id} className={got.fresh ? 'is-new' : ''}>
              <i className="mg-spark is-big" aria-hidden="true" />
              <img src={mixIcon(got.code)} alt="" draggable={false} />
              <p>{got.fresh && <small>{T.mixNew}</small>}<b>{mixName(got.code)}</b><Stars n={starsOfMix(got.code)} /><span>×4{got.kakera > 0 && <Kakera n={got.kakera} plus />}</span></p>
            </div>
          ) : <p className="mg-made-none">{full ? T.mixFull : T.mixHow}</p>}
        </div>
      </div>
      {list.length ? (
        <ul className="kn-bag mg-bag">
          {list.map(k => <li key={k}><button type="button" className={`kn-bag-item ${pair.includes(k) ? 'is-on' : ''}`} disabled={left(k) < 1 && !nation.free} onClick={() => pickOne(k)}><ItemPic k={k} size={40} /><b>{nation.free ? '∞' : bigNum(left(k))}</b><span>{itemName(k)}</span></button></li>)}
        </ul>
      ) : <p className="kn-lead">{T.noItem}</p>}
      <h4 className="kn-h4">{T.mixBook} <small className="mg-count">{found.length} / {bigNum(MIX_COUNT)}</small></h4>
      {found.length === 0 ? <p className="kn-lead">{T.mixNone}</p> : (
        <ul className="mg-book">{[...found].reverse().slice(0, BOOK * more).map(c => <li key={c}><img src={mixIcon(c)} alt="" loading="lazy" draggable={false} /><span>{mixName(c)}</span><Stars n={starsOfMix(c)} /></li>)}</ul>
      )}
      {found.length > BOOK * more && <button type="button" className="kn-btn is-wide" onClick={() => setMore(v => v + 1)}>{T.more}</button>}
    </>
  );
}
