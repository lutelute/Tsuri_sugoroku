// くにづくりの下から出る画面: つくる・せっけいず・くにのようす・もちもの。
import { useState } from 'react';
import { BLOCKS, BLOCK_BY_KEY, FOODS, FOOD_BY_KEY, MATERIALS, RECIPES, RECIPE_BY_OUT, TOOL_KEYS, TOOL_KINDS, bestTier, countOf, itemName, maxCraft, planCraft, toolKey } from '../../game/kuni/blocks';
import type { Items, Recipe } from '../../game/kuni/blocks';
import { bigNum } from '../../game/kuni/mugen';
import { BLUEPRINTS, blueprintCost, workOf } from '../../game/kuni/blueprints';
import { KIND_COUNT } from '../../game/kuni/fishArt';
import { kindsOf } from '../../game/kuni/tsuri';
import { speciesFor, townFor, wishOf } from '../../game/kuni/crew';
import type { Blueprint } from '../../game/kuni/blueprints';
import { RANKS, TOP_RANK } from '../../game/kuni/nation';
import { NAME_MAX } from '../../game/kuni/save';
import { AFTER_HOME, bpOpen, gateOpen, learned } from '../../game/kuni/story';
import { canMake, hasPlace, useKuniStore } from '../../store/useKuniStore';
import { useGuideStore } from '../../store/useGuideStore';
import { useAuthStore } from '../../store/useAuthStore';
import { kuniUid, useKuniPocket } from '../../store/useKuniPocket';
import type { KuniPerson } from '../../store/useKuniPocket';
import { usePointLink } from '../../hooks/usePointLink';
import { playBad, playBuild, playGood } from '../../utils/sound';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import FlagEditor from './FlagEditor';
import FlagPic from './FlagPic';
import { blueprintPicture, itemIcon } from './engine/icons';
import KuniGlyph from './KuniGlyph';
import WhoSheet from './KuniWho';
import { SavePanel } from './KuniSave';
import { CRAFT_TABS, KUNI_TEXT as T, kuniText } from './kuniText';
import type { CraftTab } from './kuniText';

export function ItemPic({ k, size = 40 }: { k: string; size?: number }) {
  return <img src={itemIcon(k)} width={size} height={size} alt="" draggable={false} className="kn-item" />;
}

/** 材料の札（足りなければ朱） */
export function Need({ k, have, need, ok = false }: { k: string; have: number; need: number; /** 途中の物も作れば足りる */ ok?: boolean }) {
  return (
    <span className={`kn-need ${ok || have >= need ? '' : 'is-short'}`}>
      <ItemPic k={k} size={22} />
      <span>{itemName(k)}</span>
      <b>{bigNum(have)}/{need}</b>
    </span>
  );
}

export function LackList({ items }: { items: Items }) {
  return (
    <span className="kn-needs">
      {Object.entries(items).map(([k, n]) => (
        <span key={k} className="kn-need is-short"><ItemPic k={k} size={22} /><span>{itemName(k)}</span><b>あと {n}</b></span>
      ))}
    </span>
  );
}

/** 足りない物のうち、かまどや さぎょうだいを置けば作れる物があるときの ひとこと */
export function PlaceHint({ items }: { items: Items }) {
  const nation = useKuniStore(s => s.nation);
  const census = useKuniStore(s => s.census);
  if (!nation || !census) return null;
  const at = new Set(Object.keys(items).map(k => RECIPE_BY_OUT.get(k)).filter((r): r is Recipe => !!r && !hasPlace(nation, census, r)).map(r => r.at));
  if (!at.size) return null;
  return <span className="kn-row-lock"><KuniGlyph name="lock" size={14} />{at.has('kama') ? T.needKama : T.needDai}</span>;
}
export function CrewCount({ n }: { n: number }) {
  return <span className="kn-ideas is-crew" aria-label={kuniText.crewOf(n)}><ItemPic k="daiku" size={24} /><b>{bigNum(n)}</b></span>;
}

/** つくる物の分け方（できあがる物で決まる） */
function craftTab(r: Recipe): CraftTab {
  if (TOOL_KEYS.has(r.out)) return 'dougu';
  if (FOOD_BY_KEY.has(r.out)) return 'taberu';
  const def = BLOCK_BY_KEY.get(r.out);
  if (!def) return 'zairyo';
  if (r.out === 'sagyoudai' || r.out === 'kamado' || r.out === 'taimatsu') return 'dougu';
  if (r.out === 'ita') return 'zairyo';
  return def.cat === 'kurashi' ? 'kurashi' : def.cat === 'shizen' || def.cat === 'chika' ? 'shizen' : def.cat === 'tateru' ? 'tateru' : 'kazari';
}

export function Tabs<K extends string>({ tabs, on, onPick, mark }: { tabs: readonly { id: K; name: string }[]; on: K; onPick: (id: K) => void; mark?: K }) {
  return (
    <div className="kn-tabs" role="tablist">
      {tabs.map(t => <button key={t.id} type="button" role="tab" aria-selected={on === t.id} data-kuni={`tab-${t.id}`} className={mark === t.id && on !== t.id ? 'is-mark' : ''} onClick={() => onPick(t.id)}>{t.name}</button>)}
    </div>
  );
}

/** want は、手引きで作ってほしい物（その分け方を開いて、いちばん上に出す） */
export function CraftSheet({ onClose, onMade, want }: { onClose: () => void; onMade: (key: string) => void; want?: string }) {
  const nation = useKuniStore(s => s.nation);
  const census = useKuniStore(s => s.census);
  const craft = useKuniStore(s => s.craft);
  const goal = want ? RECIPE_BY_OUT.get(want) : undefined;
  const [tab, setTab] = useState<CraftTab>(goal ? craftTab(goal) : 'dougu');
  if (!nation || !census) return null;
  const { items } = nation;
  const make = (out: string, times: number) => {
    if (craft(out, times)) { playBuild(); onMade(out); } else playBad();
  };
  // 道具は、いま作れるいちばん上の段から1つ先までを出す（4段ぶん並ぶと探しにくい）
  const hideTool = (key: string): boolean => {
    if (!TOOL_KEYS.has(key)) return false;
    const kind = TOOL_KINDS.find(k => key.startsWith(k))!;
    const tier = Number(key.slice(-1));
    const best = bestTier(items, kind);
    return tier <= best || tier > best + 1;
  };
  const list = RECIPES.filter(r => craftTab(r) === tab && !hideTool(r.out)).sort((a, b) => Number(b === goal) - Number(a === goal));
  return (
    <BottomSheet wide label={T.craft} onClose={onClose}>
      <SheetHead title={T.craft} lead={T.craftLead} onClose={onClose} />
      <Tabs tabs={CRAFT_TABS} on={tab} onPick={setTab} mark={goal ? craftTab(goal) : undefined} />
      {tab === 'dougu' && <p className="kn-lead">{T.toolsLead}</p>}
      <ul className="kn-list">
        {list.map(r => {
          const can = canMake(nation, census, r);
          const max = can ? maxCraft(items, r.out, 16, q => canMake(nation, census, q)) : 0;
          const lock = !gateOpen(nation, r) ? T.needIdea : can ? null : r.at === 'dai' ? T.needDai : T.needKama;
          const once = TOOL_KEYS.has(r.out);
          return (
            <li key={r.out} className={`kn-row ${max ? '' : 'is-off'}`}>
              <ItemPic k={r.out} size={46} />
              <div className="kn-row-body">
                <p className="kn-row-title">{itemName(r.out)}{r.n > 1 && <small>×{r.n}</small>}<em>{bigNum(countOf(items, r.out))}</em></p>
                {lock && <p className="kn-row-lock"><KuniGlyph name="lock" size={14} />{lock}</p>}
                <span className="kn-needs">{Object.entries(r.in).map(([k, n]) => <Need key={k} k={k} have={countOf(items, k)} need={n} ok={max > 0} />)}</span>
              </div>
              <div className="kn-row-act">
                <button type="button" className="kn-btn is-kin" data-kuni={`craft-${r.out}`} disabled={!max} onClick={() => make(r.out, 1)}>{T.craftOne}</button>
                {max > 1 && !once && <button type="button" className="kn-btn" onClick={() => make(r.out, max)}>{T.craftMany} ×{max * r.n}</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}

const PLAN_TABS = [{ id: 'usual', name: T.planUsual }, { id: 'big', name: T.planBig }, { id: 'aqua', name: T.planAqua }] as const;
type PlanTab = (typeof PLAN_TABS)[number]['id'];
const planTab = (b: Blueprint): PlanTab => (b.book || b.deep ? 'aqua' : b.big ? 'big' : 'usual');

export function PlanSheet({ onClose, onPick, onBook, big = false }: { onClose: () => void; onPick: (bp: Blueprint) => void; /** さかなの ずかんを開く */ onBook: () => void; big?: boolean }) {
  const linked = usePointLink();
  const nation = useKuniStore(s => s.nation);
  const census = useKuniStore(s => s.census);
  const [tab, setTab] = useState<PlanTab>(big ? 'big' : 'usual');
  // 並びは開いたときのまま（はつめいした札が よそへ動いて 見失わないように）
  const [known] = useState(nation?.known ?? []);
  if (!nation || !census) return null;
  const top = (b: Blueprint) => Number(bpOpen({ ...nation, known }, b));
  const list = BLUEPRINTS.filter(b => planTab(b) === tab).map(bp => ({ bp, open: bpOpen(nation, bp), soon: !bpOpen(nation, bp) && (!!bp.book || !!bp.deep || !!bp.relics || nation.chapter < bp.ch) }));
  const kinds = kindsOf(nation.tsuri);
  // 使える物を先に、まだ先の章の物は最後に
  list.sort((a, b) => top(b.bp) - top(a.bp) || (a.bp.book ?? (a.bp.deep ? 200 + a.bp.deep : a.bp.ch)) - (b.bp.book ?? (b.bp.deep ? 200 + b.bp.deep : b.bp.ch)));
  return (
    <BottomSheet wide label={T.plan} onClose={onClose}>
      <SheetHead title={T.plan} lead={tab === 'big' ? T.bigLead : tab === 'aqua' ? T.aquaLead : linked ? T.planLeadHelp : T.planLead} onClose={onClose}><CrewCount n={countOf(nation.items, 'daiku')} /><IdeaCount n={nation.idea} /></SheetHead>
      <Tabs tabs={PLAN_TABS} on={tab} onPick={setTab} />
      {tab === 'aqua' && <button type="button" className="kn-btn fi-tobook" onClick={onBook}><KuniGlyph name="book" size={24} />{T.fiBook}<b>{kinds}/{KIND_COUNT}</b></button>}
      <ul className="kn-plans">
        {list.map(({ bp, open, soon }) => {
          const plan = nation.free ? { ok: true, missing: {} } : planCraft(nation.items, blueprintCost(bp), r => hasPlace(nation, census, r));
          const work = workOf(bp);
          const town = townFor(bp.id);
          const built = (nation.log[`bp:${bp.id}`] ?? 0) > 0;
          return (
            <li key={bp.id}>
              <button
                type="button"
                data-kuni={`bp-${bp.id}`}
                className={`kn-plan ${soon ? 'is-locked' : !open ? 'is-idea' : plan.ok ? 'is-ready' : ''}`}
                disabled={soon || (!open && nation.idea < bp.cost)}
                onClick={() => {
                  if (open) { onPick(bp); return; }
                  if (useKuniStore.getState().invent(bp.id)) playGood(); else playBad();
                }}
              >
                <span className="kn-plan-pic"><img src={blueprintPicture(bp)} alt="" draggable={false} loading="lazy" />{built && <i aria-hidden="true"><Icon name="check" size={16} strokeWidth={3} /></i>}{open && work > 0 && !nation.free && <em className="kn-plan-crew" aria-label={kuniText.crewOf(work)}><ItemPic k="daiku" size={20} />{work}</em>}</span>
                <span className="kn-plan-title">{bp.name}</span>
                <span className="kn-plan-desc">{soon ? (bp.relics ? `いせきの たから ${bp.relics}しゅるいで ひらくよ` : bp.book ? kuniText.fishNeed(bp.book - kinds) : bp.deep ? `${kuniText.deepOpen(bp.deep)}ひらくよ` : kuniText.fromChapter(bp.ch)) : bp.desc}</span>
                {!soon && !open && <span className={`kn-price ${nation.idea >= bp.cost ? '' : 'is-short'}`}><KuniGlyph name="idea" size={18} />{bp.cost}<b>{T.inventGo}</b></span>}
                {!open && town && nation.chapter >= AFTER_HOME && <span className="kn-plan-town">{kuniText.orTown(town)}</span>}
                {open && !built && !nation.known.includes(bp.id) && bp.cost > 0 && learned(nation, bp) && <span className="kn-plan-town is-on">{T.learntMark}</span>}
                {open && !plan.ok && <><LackList items={plan.missing} /><PlaceHint items={plan.missing} /></>}
                {open && plan.ok && <span className="kn-plan-ok"><Icon name="check" size={14} /> {T.ready}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}

export function IdeaCount({ n }: { n: number }) {
  return <span className="kn-ideas" aria-label={`${T.ideas} ${n}`}><KuniGlyph name="idea" size={22} /><b>{n}</b></span>;
}

/** もちもの: 上に手もとの 9 枠。押した物が、いまの枠に入る */
export function BagSheet({ onClose, onPick, slot, onSlot }: { onClose: () => void; onPick: (key: string) => void; slot: number; onSlot: (k: number) => void }) {
  const nation = useKuniStore(s => s.nation);
  if (!nation) return null;
  const { items, bar, free } = nation;
  const mats = MATERIALS.filter(m => countOf(items, m.key) > 0).map(m => m.key as string);
  const foods = FOODS.filter(f => countOf(items, f.key) > 0).map(f => f.key);
  const tools = TOOL_KINDS.map(k => ({ k, t: bestTier(items, k) })).filter(v => v.t > 0).map(v => toolKey(v.k, v.t));
  const blocks = free ? BLOCKS.filter(b => !b.fixed && !b.hidden && !b.drop && (b.cat !== 'maze' || countOf(items, b.key) > 0)).map(b => b.key) : BLOCKS.filter(b => countOf(items, b.key) > 0).map(b => b.key);
  const cell = (k: string, dead: boolean) => (
    <li key={k}>
      <button type="button" data-kuni={`bag-${k}`} className={`kn-bag-item ${bar.includes(k) ? 'is-on' : ''}`} disabled={dead} onClick={() => onPick(k)}>
        <ItemPic k={k} size={40} />{!TOOL_KEYS.has(k) && <b>{free && !dead ? '∞' : bigNum(countOf(items, k))}</b>}<span>{itemName(k)}</span>
      </button>
    </li>
  );
  return (
    <BottomSheet wide label={T.bag} onClose={onClose}>
      <SheetHead title={T.bag} lead={mats.length + blocks.length + foods.length ? T.bagLead : T.noItem} onClose={onClose} />
      <div className="kn-bagbar">
        {bar.map((k, i) => <button key={i} type="button" aria-pressed={i === slot} className={`kn-slot ${i === slot ? 'is-on' : ''}`} onClick={() => onSlot(i)}>{k && <ItemPic k={k} size={38} />}</button>)}
      </div>
      {([[T.tools, tools, false], [T.food, foods, false], [T.place, blocks, false], [T.lack2, mats, true]] as const).map(([name, list, dead]) => list.length > 0 && (
        <section key={name}><h4 className="kn-h4">{name}</h4><ul className="kn-bag">{list.map(k => cell(k, dead))}</ul></section>
      ))}
    </BottomSheet>
  );
}

export function NationSheet({ onPoint, onClose }: { onPoint: () => void; onClose: () => void }) {
  const linked = usePointLink();
  const nation = useKuniStore(s => s.nation);
  const c = useKuniStore(s => s.census);
  const hasBackup = useKuniStore(s => s.hasBackup);
  const [edit, setEdit] = useState(false);
  const [who, setWho] = useState(false);
  const [name, setName] = useState(nation?.name ?? '');
  const [flag, setFlag] = useState(nation?.flag ?? '');
  if (!nation || !c) return null;
  const st = useKuniStore.getState();

  if (edit) {
    return (
      <BottomSheet label={T.edit} onClose={onClose}>
        <SheetHead title={T.edit} onClose={onClose} />
        <NameField value={name} onChange={setName} />
        <FlagEditor flag={flag} onChange={setFlag} />
        <button type="button" className="kn-btn is-kin is-wide" onClick={() => { st.rename(name); st.setFlag(flag); playGood(); setEdit(false); }}>{T.ok}</button>
      </BottomSheet>
    );
  }

  if (who) return <WhoSheet out={outOf()} before={st.flush} onClose={() => setWho(false)} onDone={onClose} />;

  const hints = [
    c.food <= c.people && c.homes > c.food ? T.needFood : null,
    c.homes <= c.people && c.food > c.homes ? T.needHome : null,
    c.wish <= c.people && Math.min(c.homes, c.food) > c.wish ? T.needWish : null,
    c.noRoof ? kuniText.noRoof(c.noRoof) : null,
    c.dark ? kuniText.dark(c.dark) : null,
  ].filter((h): h is string => h !== null);

  return (
    <BottomSheet label={T.nation} onClose={onClose}>
      <SheetHead title={nation.name} onClose={onClose} flag={nation.flag} />
      <SavePanel onWho={() => setWho(true)} />
      <button type="button" className="mg-whobtn" onClick={() => setWho(true)}><KuniGlyph name="who" size={20} />{T.who}</button>
      <ol className="kn-ranks">
        {RANKS.map((r, i) => (
          <li key={r.id} className={i === nation.rank ? 'is-now' : i < nation.rank ? 'is-done' : ''} aria-current={i === nation.rank ? 'step' : undefined}><i aria-hidden="true" />{r.name}</li>
        ))}
      </ol>
      <h4 className="kn-h4">{nation.rank < TOP_RANK ? `${T.next} ${RANKS[nation.rank + 1].name}` : T.top}</h4>
      <Goals />
      <dl className="kn-stats">
        <div><dt>{T.people}</dt><dd>{c.people}</dd></div>
        <div><dt>{T.homes}</dt><dd>{c.homes}</dd></div>
        <div><dt>{T.food}</dt><dd>{c.food}</dd></div>
        <div><dt>{T.wish}</dt><dd>{c.wish}</dd></div>
      </dl>
      <p className="kn-hint is-quiet"><ItemPic k="sakana" size={20} />{kuniText.nextWish(nation.fish, speciesFor(wishOf(nation.fish) + 1))}</p>
      {hints.map(h => <p key={h} className="kn-hint"><Icon name="info" size={16} />{h}</p>)}
      <p className="kn-hint is-quiet"><Icon name="users" size={16} />{T.helper}</p>
      <button type="button" className={`kn-toggle ${nation.yokai ? 'is-on' : ''}`} aria-pressed={nation.yokai} onClick={() => st.setYokai(!nation.yokai)}>
        <span><b>{T.yokai}</b><small>{T.yokaiSub}</small></span><i aria-hidden="true" />
      </button>
      {nation.rank >= TOP_RANK && (
        <button type="button" className={`kn-toggle ${nation.free ? 'is-on' : ''}`} aria-pressed={nation.free} onClick={() => st.setFree(!nation.free)}>
          <span><b>{T.free}</b><small>{T.freeSub}</small></span><i aria-hidden="true" />
        </button>
      )}
      <div className="kn-pair">
        <button type="button" className="kn-btn" onClick={() => setEdit(true)}>{T.edit}</button>
        <button type="button" className="kn-btn" onClick={() => useGuideStore.getState().openHowTo('kuni')}>{T.howto}</button>
      </div>
      {hasBackup && (
        <button type="button" className="kn-btn is-wide" onClick={() => { st.swapBackup(); onClose(); }}>{T.backup}<small>（{T.backupSub}）</small></button>
      )}
      {!linked && <button type="button" className="kn-cut" onClick={onPoint}>{T.parentTitle}</button>}
      <div className="h-4" />
    </BottomSheet>
  );
}

/** ログインが切れていて、つなぎなおす人 */
function outOf(): KuniPerson | null {
  const { who, people } = useKuniPocket.getState();
  const uid = kuniUid();
  if (!uid || useKuniStore.getState().save.state !== 'signedout') return null;
  return { uid, name: people.find(p => p.uid === uid)?.name ?? (who ? '' : useAuthStore.getState().user?.displayName ?? '') };
}

/** つぎの段までの目標（進み具合の棒） */
export function Goals({ small = false }: { small?: boolean }) {
  const rank = useKuniStore(s => s.nation?.rank ?? 0);
  const c = useKuniStore(s => s.census);
  if (!c || rank >= TOP_RANK) return null;
  return (
    <ul className={`kn-goals ${small ? 'is-small' : ''}`}>
      {RANKS[rank + 1].goals.map(g => {
        const now = g.now(c);
        const done = now >= g.need;
        return (
          <li key={g.id} className={done ? 'is-done' : ''}>
            <span className="kn-goal-t">{g.text}</span>
            <span className="kn-goal-n">{done ? <Icon name="check" size={14} strokeWidth={2.4} /> : kuniText.progress(now, g.need)}</span>
            <i aria-hidden="true"><b style={{ transform: `scaleX(${Math.min(1, now / g.need)})` }} /></i>
          </li>
        );
      })}
    </ul>
  );
}

export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="kn-name">
      <span>{T.nameLabel}</span>
      <input value={value} maxLength={NAME_MAX * 2} onChange={e => onChange(e.target.value)} enterKeyHint="done" autoComplete="off" />
    </label>
  );
}

export function SheetHead({ title, lead, onClose, flag, children }: { title: string; lead?: string; onClose: () => void; flag?: string; children?: React.ReactNode }) {
  return (
    <div className="kn-head">
      {flag !== undefined && <FlagPic flag={flag} />}
      <div>
        <h3 className="font-brush">{title}</h3>
        {lead && <p>{lead}</p>}
      </div>
      {children && <div className="kn-head-side">{children}</div>}
      <button type="button" onClick={onClose} aria-label="とじる" className="kn-x"><Icon name="close" size={18} /></button>
    </div>
  );
}
