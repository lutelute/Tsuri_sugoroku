// くにづくりの遊ぶ画面: 島（canvas）と、まわりの操作。島の中の見た目と動きは engine、島の中身は useKuniStore。
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BLOCK_BY_ID, BLOCK_BY_KEY, FOOD_BY_KEY, TOOL_KEYS, TOOL_KINDS, addItems, bestTier, countOf, itemName, maxCraft, toolKey } from '../../game/kuni/blocks';
import type { Items, ToolKind } from '../../game/kuni/blocks';
import { BLUEPRINTS, findSpot, fitsHeight, placeCells, planBuild, spotY } from '../../game/kuni/blueprints';
import { TOWN_PLANS } from '../../game/kuni/crew';
import type { Blueprint } from '../../game/kuni/blueprints';
import { D, SEA, W, ZONES, ZONE_NAMES, idx, topOf } from '../../game/kuni/world';
import type { ZoneId } from '../../game/kuni/world';
import { RANKS, TOP_RANK, personLine, personName } from '../../game/kuni/nation';
import { chapterOf, chaptersOf, homeOpen } from '../../game/kuni/story';
import { display, visitors, waitTime } from '../../game/kuni/tsuri';
import type { BaitId, Fish } from '../../game/kuni/tsuri';
import { GLOWS } from '../../game/kuni/fishArt';
import { ANIMALS, HP_MAX, YOKAI, isBoss } from '../../game/kuni/creatures';
import { bigNum, clearKakera, forgeCost, hasPerk, homeCost, isBossFloor, maxHp, oreKakera } from '../../game/kuni/mugen';
import { homeBlueprint, homeFits } from '../../game/kuni/home';
import { putSpot } from '../../game/kuni/put';
import { pitField, pitStep, themeOf } from '../../game/kuni/pit';
import { fireflies, foundSecret, nextRune, relicCount, RUINS, wayToFirefly } from '../../game/kuni/adventure';
import { RUIN_WORKS } from '../../game/kuni/ruinWorks';
import { EVENTS, REGIONS, caveKey, local } from '../../game/kuni/caverns';
import { DRIFTS, airOf, driftLoot, nushiOf, seaKakera, seaOf } from '../../game/kuni/umi';
import { FOLKS, HOME, SIDES, canBuild, clouds, exploreCost, isFriend, landAt, landName, linkKey } from '../../game/kuni/sea';
import type { Land, Side } from '../../game/kuni/sea';

import { ISLES } from '../../game/kuni/isles';
import type { Nation } from '../../game/kuni/save';
import { canMake, digSeconds, findTree, findWater, hasPlace, homeBill, onKuniChange, seaOpen, useKuniStore, worldOf } from '../../store/useKuniStore';
import type { Netted, PitRun } from '../../store/useKuniStore';
import { kuniUid, readKuniCard, useKuniPocket } from '../../store/useKuniPocket';
import { useReducedMotion } from '../fx/useReducedMotion';
import { playBad, playBlockBreak, playBlockPlace, playBite, playBubble, playBuild, playCardFlip, playCast, playCatch, playChime, playDigTick, playFanfare, playGood, playHanabi, playHook, playLineBreak, playMiss, playNibble, playOuch, playPoof, playReelTick, playShell, playSplash, playSwish, playTaiko, playTension, playWhack } from '../../utils/sound';
import Confetti from '../fx/Confetti';
import Stamp from '../fx/Stamp';
import Icon from '../shared/Icon';
import FlagPic from './FlagPic';
import { KuniEngine } from './engine/engine';
import type { Aim, BoatStep, EngineEvents, LandLook, PitGuide, SeaAct, SeaStep, Tool, ViewMode } from './engine/engine';
import { SWIM_MAX } from './engine/aquarium';
import type { CastSpot, FishStep } from './engine/angler';
import { FishBar, FishPanel, FishPic, FishSheet } from './KuniFish';
import type { CastState } from './KuniFish';
import { Kakera, MugenSheet } from './KuniMugen';
import { AdventureSheet, Relic, RuinTop } from './KuniAdventure';
import { Cap } from './KuniKeys';
import { DousaOffer, DousaPanel, DousaSheet } from './KuniDousa';
import { ALL_DOUSA, dousaOf, planDousa, readDousa, saveDousa, turned } from './dousa';
import type { DousaId, DousaWay } from './dousa';
import { usePc } from './usePc';
import { hasMouse, isChord, isTyping, keyOf } from '../../utils/keys';
import { AirBar, NetList, NushiCard, SeaPad, SeaTop } from './KuniUmi';
import type { NetCard } from './KuniUmi';
import { BagSheet, CraftSheet, ItemPic, LackList, NationSheet, PlaceHint, PlanSheet } from './KuniSheets';
import { ChapterCard, QuestList, StorySheet } from './KuniStory';
import type { StoryTab } from './KuniStory';
import { PointSheet } from './KuniPoints';
import { usePointLink } from '../../hooks/usePointLink';
import KuniGlyph from './KuniGlyph';
import { FolkCard, SeaSheet, SeaTags } from './KuniSea';
import type { FamilyPick, SeaCell } from './KuniSea';
import { SaveMark } from './KuniSave';
import { blueprintPicture, bossFace, itemIcon, setMixIcons, tilePicture, toolIcon } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';
import type { MugenTab } from './kuniText';

type SheetId = 'craft' | 'plan' | 'nation' | 'bag' | 'story' | 'mugen' | 'sea' | 'fish' | 'keys' | 'point' | 'adventure' | null;
/** キーで ひらく紙。同じキーで とじる */
const SHEET_KEYS: Partial<Record<string, Exclude<SheetId, null>>> = { e: 'bag', c: 'craft', b: 'plan', g: 'mugen', m: 'sea', h: 'keys' };
/** ほる道具 */
const DIGGERS: readonly ToolKind[] = ['tsuru', 'ono', 'suki'];
interface GhostState { bp: Blueprint; x: number; y: number; z: number; rot: number; /** じぶんの いえ（そざいは いらない） */ home?: boolean }
/** あなから もどったときの札 */
interface PitEnd { floor: number; gained: number; cleared: number; record: boolean; faint: boolean; /** うみの そこから */ sea: boolean }
interface Gain { id: number; key: string; n: number }
interface Talk { k: number; kind: 'person' | 'cat'; text: string }
/** 画面の中央に少しだけ出す大きな文 */
interface Banner { id: number; text: string; sub?: string }

/** 置く・こわす音の高さ（かたい物ほど高い） */
const HARD: Record<string, number> = { ishigaki: 0.9, tetsu_b: 1, kin_b: 1, kawara: 0.8, glass: 1, tsuchi: 0.1, kusa: 0.1, suna: 0.15, happa: 0.3, sakura: 0.3, yuki: 0.2, ita: 0.5, maruta: 0.45, mizu: 0.05 };
const hardness = (id: number) => { const d = BLOCK_BY_ID[id]; return HARD[d?.key ?? ''] ?? (d?.by === 'tsuru' ? 0.9 : d?.by === 'suki' ? 0.15 : 0.5); };
/** 手引きの指を、いつも出しておく章（その後は、おねがいを押したときだけ） */
const GUIDED = 3;
const TORCHES = new Set(['taimatsu', 'chochin', 'andon', 'toro', 'hikari_b', 'hikari_kinoko']);
let gainId = 0;
/** やっている れんしゅう（ids の at ばんめ。n は できた数、all は はじめから ぜんぶ） */
interface DousaRun { ids: DousaId[]; at: number; ok: boolean; n: number; all: boolean }
/** 「できた！」を見せてから、つぎへ 行くまで */
const DOUSA_NEXT_MS = 1000;
const readDousas = () => ({ pc: readDousa('pc'), touch: readDousa('touch') });
// まぜブロックの絵は、画面が描き直す前に いまの島の物へ そろえる
setMixIcons(useKuniStore.getState().nation?.mugen.mix ?? []);
useKuniStore.subscribe(s => setMixIcons(s.nation?.mugen.mix ?? []));
/** 穴に落ちて、つぎの かいが見えるまで（幕がおりた所で、中身を入れかえる） */
const CURTAIN = { swap: 420, open: 1750 } as const;
// ----- いまいる島 -----
const landOf = (n: Nation): Land => n.lands.find(l => l.id === n.at) ?? n.lands[0];
const bedOf = (n: Nation) => (n.bedAt === n.at ? n.bed : null);
/** 島ごとの、いきものと 住人の見た目 */
function lookOf(n: Nation): LandLook {
  const l = landOf(n);
  const folk = l.folk ? FOLKS[l.folk] : null;
  return { home: l.id === HOME, animals: l.kind === 'home' ? null : ISLES[l.kind].animals, folk: folk && { fur: folk.fur, face: folk.face } };
}
/** 海図（島の場所・雲・つながり）を描画へ */
const sendSea = (e: KuniEngine, n: Nation) => e.setSea(n.lands, seaOpen(n) ? clouds(n.lands) : [], n.links, n.at, worldOf);
/** 住人の数を描画へ。ほかの島では、その島の いえの分だけ */
function sendPeople(e: KuniEngine): void {
  const s = useKuniStore.getState();
  if (!s.nation || !s.census || !s.here) return;
  const l = landOf(s.nation);
  e.syncPeople({ ...s.here, people: l.id === HOME && s.nation.lands.length === 1 ? s.census.people : l.folk || l.uid ? s.here.homes : Math.min(s.here.homes, s.census.people) }, s.nation.rank, l.folk || l.uid ? 0 : s.nation.fish);
}
/** ほかの島へ飛んで、見えるまで（そのあとで、ひろげる・つなぐ を見せる） */
const ARRIVE_MS = 1100;

/** 手引きで「ここに置いてみよう」と指す所（広場の、すこし手前） */
const SPOT = [46, 58] as const;

export default function KuniPlay({ onClose }: { onClose: () => void }) {
  const nation = useKuniStore(s => s.nation)!;
  const census = useKuniStore(s => s.census);
  const undoCount = useKuniStore(s => s.undoCount);
  const rankUp = useKuniStore(s => s.rankUp);
  const chapterUp = useKuniStore(s => s.chapterUp);
  const questUp = useKuniStore(s => s.questUp);
  const arrived = useKuniStore(s => s.arrived);
  const rested = useKuniStore(s => s.rested);
  const learnt = useKuniStore(s => s.learnt);
  const moved = useKuniStore(s => s.moved);
  const greet = useKuniStore(s => s.greet);
  const notice = useKuniStore(s => s.notice);
  const run = useKuniStore(s => s.pit);
  const pit = run?.pit ?? null;
  const pitLight = run?.light ?? null;
  const pitOpen = !!run?.open;
  const reduced = useReducedMotion();
  const ships = useKuniStore(s => s.ships);
  const isleSeq = useKuniStore(s => s.isleSeq);

  const [seaAt, setSeaAt] = useState<SeaCell | null>(null);
  const [hunt, setHunt] = useState<string | null>(null);
  const [ruinHint, setRuinHint] = useState(false);
  const [relic, setRelic] = useState<{ got: Items; fresh: boolean } | null>(null);
  const [far, setFar] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const [friend, setFriend] = useState<{ name: string; items: Items } | null>(null);
  const [riding, setRiding] = useState(false);
  /** ふね: near は 岸で だせる、on は のっている */
  const [boat, setBoat] = useState<'none' | 'near' | 'on'>('none');
  const [tool, setTool] = useState<Tool>('dig');
  // 手: えらんだ ほる道具・ほっている物に合わせて もちかえた道具（すこしたつと もどる）
  const [grip, setGrip] = useState<ToolKind>('tsuru');
  const [auto, setAuto] = useState<ToolKind | null>(null);
  const autoRef = useRef(0);
  const [foe, setFoe] = useState(false);
  const [aim, setAim] = useState<Aim>(null);
  const pc = usePc();
  /** マウスだけの機械（指で さわれない）では、棒と ジャンプの ボタンを出さない */
  const [pcOnly] = useState(() => hasMouse() && !matchMedia('(any-pointer: coarse)').matches);
  // うごきの れんしゅう
  const way: DousaWay = pc ? 'pc' : 'touch';
  const [dousa, setDousa] = useState<DousaRun | null>(null);
  const [did, setDid] = useState(readDousas);
  const [slot, setSlot] = useState(0);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const [night, setNight] = useState(false);
  const [sheet, setSheet] = useState<SheetId>(null);
  const linked = usePointLink();
  const [storyTab, setStoryTab] = useState<StoryTab>('story');
  const [ghost, setGhost] = useState<GhostState | null>(null);
  const [tip, setTip] = useState<{ id: number; text: string; good?: boolean } | null>(null);
  const [gains, setGains] = useState<Gain[]>([]);
  const [talk, setTalk] = useState<Talk | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(true);
  const [hintId, setHintId] = useState<string | null>(null);
  const [hp, setHp] = useState(HP_MAX);
  const [hurt, setHurt] = useState(0);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [works, setWorks] = useState(0);
  const [sleeping, setSleeping] = useState(0);
  const [locked, setLocked] = useState(false);
  const [loot, setLoot] = useState<{ items: Items; idea: number; boss?: boolean } | null>(null);
  // つり: なげてから見せるまでの ようす・えさ・まだ つれていない魚（やめて なげなおしても 同じ魚が来る）
  const [cast, setCast] = useState<CastState | null>(null);
  const [bait, setBait] = useState<BaitId>('none');
  const [craftWant, setCraftWant] = useState<string | undefined>();
  const [mugenTab, setMugenTab] = useState<MugenTab>('dougu');
  const [curtain, setCurtain] = useState<{ floor: number; gain: number; sea: boolean; ruin?: Land['kind'] } | null>(null);
  // うみの そこ: 大きなボタンの はたらき・いきの ようす・あみで すくった魚・ぬしの札
  const [seaAct, setSeaAct] = useState<SeaAct>('net');
  const [breath, setBreath] = useState({ low: false, vent: false });
  const [netted, setNetted] = useState<NetCard[]>([]);
  const [nushi, setNushi] = useState<Netted | null>(null);
  const [pitEnd, setPitEnd] = useState<PitEnd | null>(null);
  const [intro, setIntro] = useState(() => nation.chapter === 0 && Object.keys(nation.log).length === 0);

  const holder = useRef<HTMLDivElement>(null);
  const engine = useRef<KuniEngine | null>(null);
  const talkRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const heldRef = useRef<HTMLImageElement>(null);
  const slashRef = useRef<SVGSVGElement>(null);
  const numsRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const pendRef = useRef<{ fish: Fish; where: string; bait: BaitId } | null>(null);
  const spotRef = useRef<CastSpot | null>(null);
  const fightBox = useRef<HTMLDivElement>(null);
  const airRef = useRef<HTMLDivElement>(null);
  const tickRef = useRef(0);
  const wheelRef = useRef(0);
  /** 歩いて渡っているところか（そうでなければ、飛んでいく） */
  const walkedRef = useRef(false);
  const actRef = useRef(0);
  const dousaBar = useRef<HTMLElement>(null);
  const dousaTimer = useRef(0);
  /** れんしゅうの すすみ（p）と、前のコマの ようす */
  const dousaRef = useRef({ p: 0, on: false, x: 0, z: 0, yaw: 0, hops: 0, bag: false });
  /** 幕の出し入れの時計・めをまわして もどるところか・道しるべの控え */
  const curtainRef = useRef<number[]>([]);
  const faintRef = useRef(false);
  const guideRef = useRef<{ at: number; v: PitGuide | null }>({ at: 0, v: null });
  /** engine からの知らせの受け手。毎回いちばん新しい中身を呼ぶ */
  const ev = useRef<EngineEvents | null>(null);

  const pick = nation.bar[slot] ?? '';
  const def = BLOCK_BY_KEY.get(pick);
  const food = FOOD_BY_KEY.has(pick);
  const hpMax = maxHp(nation.mugen.home?.lv ?? 0);
  const land = landOf(nation);
  const mine = canBuild(land);
  const bugs = useMemo(() => mine ? fireflies(land, nation.world, !!nation.log[caveKey(land)]) : [], [mine, land, nation]);
  const activeBug = bugs.find(b => b.id === hunt && !nation.log[b.id]);
  // 坂の折れ目で引き返さないよう、実際に歩ける道をホタルから逆にたどる
  const trail = useMemo(() => activeBug ? pitField(nation.world, activeBug.at, 3, activeBug.cave?.event === 'mine') : null, [activeBug, nation.world]);
  const card = !!notice || !!arrived || !!ships || !!loot || !!friend || !!pitEnd || !!nushi || !!relic || intro || (works === 0 && !cast && (!!chapterUp || !!rankUp));
  const busy = card || !!sheet || !!curtain;

  const say = useCallback((text: string, good = false) => setTip({ id: ++gainId, text, good }), []);
  const showGain = useCallback((items: Items) => {
    const add = Object.entries(items).map(([key, n]) => ({ id: ++gainId, key, n }));
    setGains(g => [...g, ...add].slice(-5));
    window.setTimeout(() => setGains(g => g.filter(x => !add.some(a => a.id === x.id))), 1500);
  }, []);
  /** いま使った道具を、手に見せる */
  const showTool = useCallback((kind: ToolKind) => {
    setAuto(kind);
    clearTimeout(autoRef.current);
    autoRef.current = window.setTimeout(() => setAuto(null), 1400);
  }, []);
  useEffect(() => () => clearTimeout(autoRef.current), []);
  const swing = useCallback((slash = false) => {
    if (reduced) return;
    if (!slash) { heldRef.current?.animate([{ transform: 'none' }, { transform: 'translate(-46px, 18px) rotate(-38deg)' }, { transform: 'none' }], { duration: 230, easing: 'ease-out' }); return; }
    // かたな: 右上から 左下へ 大きく ふりぬく
    requestAnimationFrame(() => heldRef.current?.animate([{ transform: 'none' }, { transform: 'translate(24px, -46px) rotate(22deg)', offset: 0.18 }, { transform: 'translate(-46vw, 40px) rotate(-96deg)', offset: 0.52 }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,.7,.3,1)' }));
    slashRef.current?.animate([{ opacity: 0, transform: 'rotate(26deg) scale(.86)' }, { opacity: 1, transform: 'rotate(0deg) scale(1)', offset: 0.4 }, { opacity: 0, transform: 'rotate(-22deg) scale(1.06)' }], { duration: 260, easing: 'ease-out' });
  }, [reduced]);

  // ===== 島の描画を用意する（canvas は毎回作る。作り直しのとき、前の描画の残りとぶつからないように） =====
  // 片づけのときに写真を撮るので、画面から外れる前に動く useLayoutEffect を使う
  useLayoutEffect(() => {
    const box = holder.current;
    if (!box) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'kn-canvas';
    canvas.setAttribute('aria-label', 'ブロックの しま');
    const owner = kuniUid();
    box.appendChild(canvas);
    const e = new KuniEngine(canvas, {
      dig: h => ev.current?.dig(h) ?? null,
      onBreak: h => ev.current?.onBreak(h),
      onHard: h => ev.current?.onHard(h),
      onDigTick: h => ev.current?.onDigTick(h),
      onPlace: h => ev.current?.onPlace(h),
      spot: h => ev.current?.spot(h) ?? null,
      onUse: h => ev.current?.onUse(h) ?? false,
      onSwing: foe => ev.current?.onSwing(foe),
      onFoe: near => ev.current?.onFoe(near),
      onSame: h => ev.current?.onSame(h),
      onAim: a => ev.current?.onAim(a),
      onWalker: (k, kind) => ev.current?.onWalker(k, kind),
      onPet: (kind, gives) => ev.current?.onPet(kind, gives),
      onHunt: kind => ev.current?.onHunt(kind),
      onSurprise: k => ev.current?.onSurprise(k),
      onStrike: (kind, won, big) => ev.current?.onStrike(kind, won, big),
      onDamage: (x, y, n, crit) => ev.current?.onDamage(x, y, n, crit),
      onHp: (v, bad) => ev.current?.onHp(v, bad),
      onFaint: () => ev.current?.onFaint(),
      onDrop: () => ev.current?.onDrop(),
      onZone: z => ev.current?.onZone(z),
      onMorning: () => ev.current?.onMorning(),
      onNight: v => ev.current?.onNight(v),
      onWorks: v => ev.current?.onWorks(v),
      onCross: id => ev.current?.onCross(id) ?? false,
      onLand: (id, gx, gz) => ev.current?.onLand(id, gx, gz),
      onRide: on => ev.current?.onRide(on),
      onCast: s => ev.current?.onCast(s),
      onFish: s => ev.current?.onFish(s),
      onSea: s => ev.current?.onSea(s),
      onBoat: s => ev.current?.onBoat(s),
      onFrame: () => ev.current?.onFrame(),
    }, reduced);
    engine.current = e;
    const start = () => {
      const s = useKuniStore.getState();
      if (!s.nation || !s.light || !s.census) return;
      e.load(s.nation.world, s.light, s.nation.flag, bedOf(s.nation), lookOf(s.nation));
      e.setMixes(s.nation.mugen.mix);
      sendSea(e, s.nation);
      sendPeople(e);
      if (s.pit) e.enterPit(s.pit.pit, s.pit.light);
    };
    start();
    const off = onKuniChange(c => {
      if (c.style === 'load') { start(); return; }
      if (c.style === 'move') {
        const n = useKuniStore.getState().nation;
        if (!n) return;
        e.move(n.at, n.world, c.light, bedOf(n), lookOf(n), walkedRef.current, n.lands);
        walkedRef.current = false;
        sendSea(e, n);
        sendPeople(e);
        return;
      }
      // まぜたばかりの物も、置いた所の絵が正しく出るように
      const mixes = useKuniStore.getState().nation?.mugen.mix;
      if (mixes) e.setMixes(mixes);
      e.apply(c.style, c.changes, c.light, c.dirty, !!c.pit);
      if (c.pit) return;
      sendPeople(e);
    });
    const onLock = () => setLocked(document.pointerLockElement === canvas);
    document.addEventListener('pointerlockchange', onLock);
    if (import.meta.env.DEV) (window as unknown as { __kuni?: unknown }).__kuni = { engine: e, store: useKuniStore, pocket: useKuniPocket, zones: ZONES, works: BLUEPRINTS, findSpot };
    return () => {
      off();
      document.removeEventListener('pointerlockchange', onLock);
      // タイトルの札に使う写真を撮ってから閉じる
      const s = useKuniStore.getState();
      const photo = e.photo(560, 300) || (readKuniCard(owner)?.photo ?? '');
      if (s.nation) useKuniPocket.getState().saveCard({ name: s.nation.name, flag: s.nation.flag, rank: s.nation.rank, people: s.census?.people ?? 0, photo, plans: s.nation.plans }, owner);
      e.dispose();
      canvas.remove();
      engine.current = null;
    };
  }, [reduced]);

  useEffect(() => { engine.current?.setFlag(nation.flag); }, [nation.flag]);
  useEffect(() => { if (engine.current) engine.current.actors.fireflies = bugs.filter(b => !nation.log[b.id]); }, [bugs, nation.log, reduced]);
  useEffect(() => {
    const e = engine.current;
    if (!e || e.inPit()) return;
    for (const b of e.actors.fireflies) {
      if (b.cave?.event === 'rescue') e.mobs.encounter(REGIONS[land.kind].animal, ...local(b.cave, 0, 0, 3), nation.world);
    }
  }, [land.kind, land.id, mine, nation.world, reduced]);
  useEffect(() => { engine.current?.setMode(mode); }, [mode]);
  useEffect(() => { engine.current?.setPaused(busy); }, [busy]);
  // あなの中では、おく・つるは できない
  const using: Tool = pit && tool !== 'sword' ? 'dig' : tool;
  useEffect(() => { engine.current?.setTool(using); }, [using, reduced]);
  useEffect(() => { engine.current?.setBed(nation.bedAt === nation.at ? nation.bed : null); }, [nation.bed, nation.bedAt, nation.at]);
  // 島を見つけた・つないだ・よその島が読めた・海図が ひらいたとき
  const { lands, links } = nation;
  const chart = seaOpen(nation);
  useEffect(() => { const n = useKuniStore.getState().nation; if (engine.current && n) { sendSea(engine.current, n); sendPeople(engine.current); } }, [lands, links, isleSeq, chart]);
  // ずかんが ふえた分だけ、海の魚も ふえる
  useEffect(() => { if (engine.current) sendPeople(engine.current); }, [nation.fish]);
  // かぞくの くには、開いたときに中身を読む（読むだけ）
  useEffect(() => { for (const l of useKuniStore.getState().nation?.lands ?? []) if (l.uid && !worldOf(l.id)) void useKuniStore.getState().fetchFamily(l.id); }, []);
  useEffect(() => () => clearTimeout(actRef.current), []);
  // ほぞんで困ったことが起きたら、その場で知らせる（くわしくは、くにの ふだの中）
  const saveState = useKuniStore(s => s.save.state);
  useEffect(() => {
    const text = saveState === 'blocked' ? T.saveBlocked : saveState === 'signedout' ? T.saveOut : saveState === 'full' ? T.saveFull : null;
    if (text) say(text);
  }, [saveState, say]);
  // すいそうの魚と、手に持つ さお
  const { tsuri } = nation;
  const sao = bestTier(nation.items, 'sao');
  useEffect(() => { engine.current?.setTankFish(display(tsuri, SWIM_MAX).map(f => ({ ...f, cm: tsuri.book[f.k][1], n: tsuri.book[f.k][0] }))); }, [tsuri, reduced]);
  useEffect(() => { engine.current?.setRod(tool === 'fish' && !pit ? sao : 0); }, [tool, pit, sao, cast]);
  const bossGone = (nation.log['win:ooni'] ?? 0) > 0;
  // れんしゅうの間は、ようかいを出さない
  const practising = !!dousa;
  useEffect(() => () => clearTimeout(dousaTimer.current), []);
  useEffect(() => { engine.current?.setRule(nation.yokai && !practising, nation.chapter, !bossGone, land.kind, mine); engine.current?.setDrill(practising); }, [nation.yokai, nation.chapter, bossGone, practising, land.kind, mine, reduced]);
  const katana = bestTier(nation.items, 'katana');
  /** 手にとれる かたな。まだ無い人にも、れんしゅうの間だけ 貸す */
  const borrowed = !!pit?.ruin && pit.foes.length > 0 && !katana;
  const blade = katana || (dousa?.ids[dousa.at] === 'sword' || borrowed ? 1 : 0);
  const { plus } = nation.mugen;
  const torch = TORCHES.has(pick) && (nation.free || countOf(nation.items, pick) > 0);
  useEffect(() => {
    engine.current?.setHands(borrowed ? 1 : katana, torch, plus.katana, { sweep: hasPerk('katana', plus.katana, 'sweep'), crit: hasPerk('katana', plus.katana, 'crit'), drain: hasPerk('katana', plus.katana, 'drain') });
  }, [katana, borrowed, torch, plus.katana]);
  useEffect(() => { engine.current?.setMixes(nation.mugen.mix); }, [nation.mugen.mix]);
  const homeLv = nation.mugen.home?.lv ?? 0;
  useEffect(() => { engine.current?.setBody(hpMax, homeLv); }, [hpMax, homeLv]);

  const fune = countOf(nation.items, 'fune') > 0 || nation.free;
  useEffect(() => { engine.current?.setBoat(fune); }, [fune]);
  const sailing = boat === 'on' && !pit;
  const canAdventure = mine && !cast && !ghost && !riding && !sailing && !dousa && !far;
  // もぐりかぶと: いきの秒数は、かぶとの つよさと ふかさで決まる（海に入る前に わたす）
  const kabuto = Math.max(bestTier(nation.items, 'kabuto'), nation.free ? 1 : 0);
  const depth = pit?.sea ? pit.floor : 0;
  useEffect(() => {
    if (depth) engine.current?.setGear({ air: airOf(depth, kabuto, plus.kabuto), swift: hasPerk('kabuto', plus.kabuto, 'swift'), net: hasPerk('kabuto', plus.kabuto, 'net'), calm: hasPerk('kabuto', plus.kabuto, 'calm') });
  }, [depth, kabuto, plus.kabuto]);

  // ===== むげんの あな・うみの そこ =====
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    guideRef.current = { at: 0, v: null };
    if (pit && pitLight) {
      setMode('walk');
      e.enterPit(pit, pitLight);
      // めあてに合う道具を、はじめから もつ
      if (!pit.sea) setTool(pit.ruin ? (nextRune(pit) === undefined && pit.foes.length ? 'sword' : 'dig') :
        pit.goal !== 'stones' && bestTier(useKuniStore.getState().nation?.items ?? {}, 'katana') ? 'sword' : 'dig');
    } else if (e.inPit()) e.leavePit(faintRef.current);
  }, [pit, pitLight]);
  useEffect(() => {
    if (!pitOpen) return;
    engine.current?.openPit();
    guideRef.current.at = 0;
    playFanfare();
    setBanner({ id: ++gainId, text: pit?.ruin ? (pit.foes.length ? 'ばんにんに かった！' : 'もんが ひらいた！') : pit?.sea ? T.umOpened : T.pitOpened });
  }, [pitOpen, pit]);
  useEffect(() => () => { curtainRef.current.forEach(clearTimeout); curtainRef.current = []; }, []);
  /** 幕をおろして、その間に つぎの かいへ入れかえる */
  const drop = (floor: number, gain: number, sea: boolean, act: () => void, ruin?: Land['kind']) => {
    if (curtainRef.current.length) return;
    setSheet(null);
    setGhost(null);
    setPitEnd(null);
    setNetted([]);
    setCurtain({ floor, gain, sea, ruin });
    if (sea) { playSplash(); playBubble(5); } else playPoof();
    curtainRef.current = [
      window.setTimeout(act, CURTAIN.swap),
      window.setTimeout(() => { curtainRef.current = []; setCurtain(null); }, CURTAIN.open),
    ];
  };
  const dive = (floor: number) => drop(floor, 0, false, () => useKuniStore.getState().enterPit(floor));
  const enterRuin = (fight: boolean) => {
    setRuinHint(false);
    setHunt(null);
    setBanner(null);
    setTip(null);
    drop(1, 0, false, () => useKuniStore.getState().enterRuin(fight), land.kind);
  };
  const plunge = (d: number) => { setCast(null); drop(d, 0, true, () => useKuniStore.getState().enterSea(d)); };
  const leave = (faint: boolean) => {
    const r = useKuniStore.getState().pit;
    if (!r || curtainRef.current.length) return;
    faintRef.current = faint;
    setSheet(null);
    if (r.pit.ruin) {
      setRelic(null);
      setBanner(null);
      if (!katana) setTool('dig');
      if (faint) say('めが まわった… しるしは そのままだよ');
      else if (r.pit.world[idx(...r.pit.exit)]) say('また つづきから あそべるよ', true);
    } else setPitEnd({ floor: r.pit.floor, gained: r.gained, cleared: r.cleared, record: r.pit.floor > r.best0, faint, sea: !!r.pit.sea });
    setNetted([]);
    useKuniStore.getState().leavePit();
    if (r.gained > 0) playGood();
  };

  // 見本（せっけいず）と、いま建てられるか
  const ghostPlan = !ghost ? null : ghost.home ? { ok: homeFits(nation.world, { lv: Math.max(1, homeLv), x: ghost.x, y: ghost.y, z: ghost.z, rot: ghost.rot }), reason: 'outside' as const, missing: undefined } : planBuild(nation.world, nation.items, ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot, nation.free, r => !census || hasPlace(nation, census, r));
  const ghostOk = !!ghostPlan?.ok;
  useEffect(() => {
    engine.current?.setGhost(ghost ? placeCells(ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot) : null, ghostOk);
  }, [ghost, ghostOk]);

  // ===== うごきの れんしゅう =====
  /** at ばんめを はじめる。もう無ければ おわり */
  const goDousa = (d: DousaRun, at: number) => {
    clearTimeout(dousaTimer.current);
    dousaRef.current = { p: 0, on: false, x: 0, z: 0, yaw: 0, hops: 0, bag: false };
    dousaBar.current?.style.setProperty('--p', '0');
    // 貸した かたなは かえす
    if (!katana) setTool(t => (t === 'sword' ? 'dig' : t));
    if (at < d.ids.length) { setDousa({ ...d, at, ok: false }); return; }
    setDousa(null);
    if (!d.all) setSheet('keys');
    else if (d.n === d.ids.length) { playFanfare(); setBanner({ id: ++gainId, text: T.dousaAllOk, sub: T.dousaAgain }); } else say(T.dousaAgain, true);
  };
  const startDousa = (ids: readonly DousaId[]) => {
    saveDousa(way, []);
    setDid(readDousas());
    setSheet(null);
    setGhost(null);
    setTalk(null);
    setHintId(null);
    if (cast) endCast();
    if (tool === 'fish') setTool('dig');
    if (engine.current?.isFar()) { engine.current.visit(); setFound(null); }
    setMode('walk');
    playCardFlip();
    goDousa({ ids: planDousa(ids, nation.bar.some(k => BLOCK_BY_KEY.has(k) && (nation.free || countOf(nation.items, k) > 0))), at: 0, ok: false, n: 0, all: ids.length > 1 }, 0);
  };
  const quitDousa = () => { clearTimeout(dousaTimer.current); setDousa(null); if (!katana) setTool(t => (t === 'sword' ? 'dig' : t)); say(T.dousaAgain, true); };
  const laterDousa = () => { saveDousa(way, []); setDid(readDousas()); say(T.dousaAgain, true); };
  const skipDousa = () => { if (dousa && !dousa.ok) { playCardFlip(); goDousa(dousa, dousa.at + 1); } };
  /** その動きを n だけ した。足りたら「できた！」を見せて、つぎへ */
  const tick = (id: DousaId, n = 1) => {
    if (!dousa || dousa.ok || dousa.ids[dousa.at] !== id) return;
    const r = dousaRef.current;
    const { need } = dousaOf(id);
    r.p += n;
    dousaBar.current?.style.setProperty('--p', Math.max(0, Math.min(1, r.p / need)).toFixed(3));
    if (r.p < need) return;
    // 描き直す前に もういちど 来ても、2つ進まないように
    r.p = -Infinity;
    dousaBar.current?.style.setProperty('--p', '1');
    const d = { ...dousa, ok: true, n: dousa.n + 1 };
    setDousa(d);
    playChime();
    saveDousa(way, [id]);
    setDid(readDousas());
    dousaTimer.current = window.setTimeout(() => goDousa(d, d.at + 1), DOUSA_NEXT_MS);
  };

  /** 道具を手に持つ。まだ無い かたなは、つくる紙を ひらく */
  const holdTool = (kind: ToolKind) => {
    if (kind === 'sao') { fishTool(); return; }
    if (kind === 'kabuto') { openMugen('umi'); return; }
    playCardFlip();
    setAuto(null);
    if (kind !== 'katana') { setGrip(kind); setTool('dig'); return; }
    if (blade) setTool('sword'); else { setCraftWant('katana1'); setSheet('craft'); }
  };
  /** 手もとの わくの物を持つ。タップ・数字キー・ホイール・もちものの どれで選んでも、ここを通る */
  const holdSlot = (i: number, k = nation.bar[i] ?? '') => {
    setSlot(i);
    const kind = TOOL_KEYS.has(k) ? (k.slice(0, -1) as ToolKind) : null;
    if (kind) { holdTool(kind); return; }
    playCardFlip();
    setAuto(null);
    setTool(k ? 'place' : 'dig');
    if (BLOCK_BY_KEY.has(k)) tick('hold');
  };
  const eat = () => {
    if (hp >= hpMax) { say(T.full, true); return; }
    const heal = useKuniStore.getState().eat(pick);
    if (heal) { engine.current?.cure(heal); playGood(); } else say(T.empty);
  };

  // ===== 手引き（おねがいの やり方を、指と矢印で） =====
  const chapter = chapterOf(nation);
  const canSail = seaOpen(nation);
  const open = chapter?.quests.filter(q => !nation.done.includes(q.id)) ?? [];
  // おねがいの物（さぎょうだい など）を 手に もっていたら、それを 置くのが先
  const inHand = using === 'place' && def && countOf(nation.items, pick) > 0 ? open.find(q => q.at === 'craft' && q.pick === pick) : undefined;
  const asked = open.find(q => q.id === hintId) ?? inHand ?? (nation.chapter < GUIDED ? open[0] : undefined);
  // 地下へ行く おねがいの道しるべは、押さなくても出しておく
  const away = nation.at !== HOME;
  const quest = asked ?? (away ? undefined : open.find(q => q.at && q.at in ZONE_NAMES));
  const quiet = card || sleeping > 0;
  /** かけらで できることが あるか（ボタンに印を付ける） */
  const kakera = countOf(nation.items, 'kakera');
  const canForge = TOOL_KINDS.find(k => bestTier(nation.items, k) > 0 && kakera >= forgeCost(plus[k]));
  const canStrong = !!canForge || (homeOpen(nation) && kakera >= homeCost(homeLv) && !!census && homeBill(nation, census, homeLv).ok);
  // はじめて きょうかできるように なったら、いちどだけ 指でおしえる
  const firstForge = canForge && nation.chapter > 0 && TOOL_KINDS.every(k => !plus[k]) && !pit && !quiet && !ghost ? canForge : null;
  // はじめて 海へ出られるように なったら、ちずの使い方を 指でおしえる
  const firstSea = canSail && nation.lands.length === 1 && kakera >= exploreCost(1) && !pit && !quiet && !ghost && !firstForge;
  // はじめての つり: さおを つくる → 持つ → みずを おす
  const firstFish = nation.chapter > 0 && !tsuri.n && !pit && !quiet && !ghost && !firstForge && !firstSea && !cast && !far && (sao > 0 || (!!census && maxCraft(nation.items, 'sao1', 1, q => canMake(nation, census, q)) > 0));
  // はじめての うみの そこ: かぶとを つくる → もぐる
  const firstDive = nation.chapter > 1 && tsuri.n > 2 && !nation.mugen.deep && !pit && !quiet && !ghost && !firstForge && !firstSea && !firstFish && !cast && !far && (kabuto > 0 || (!!census && maxCraft(nation.items, 'kabuto1', 1, q => canMake(nation, census, q)) > 0));
  // はじめての ふね: つくる → みずべへ → だす（もぐった ことが あれば）
  const firstBoat = nation.chapter > 1 && nation.mugen.deep > 0 && !nation.log.boat && !pit && !quiet && !ghost && !firstForge && !firstSea && !firstFish && !cast && !far && !away && (fune || (!!census && maxCraft(nation.items, 'fune', 1, q => canMake(nation, census, q)) > 0));
  // 海の中の手引き: 貝を ひらく → あみで すくう
  const seaLesson = !pit?.sea || pitOpen ? 0 : !nation.log.shell ? 1 : !nation.log.ami ? 2 : 0;
  const cloudOn = !!seaAt && !landAt(nation.lands, seaAt[0], seaAt[1]);
  // はじめての人・前から遊んでいる人に、いちどだけ さそう
  const offer = !activeBug && !dousa && !did[way].seen && mine && !pit && !far && !cast && !ghost && !sailing && !riding && !quiet && !curtain;
  /** れんしゅうで 指をさす所（マウスで見まわしている間は 押せないので、ささない） */
  const dousaHand = (): string | null => {
    if (!dousa || dousa.ok || pcOnly || sheet || quiet) return null;
    const block = nation.bar.findIndex(k => BLOCK_BY_KEY.has(k) && (nation.free || countOf(nation.items, k) > 0));
    switch (dousa.ids[dousa.at]) {
      case 'walk': case 'run': return 'stick';
      case 'jump': return 'jump';
      case 'dig': return using === 'dig' ? null : 'dig';
      case 'hold': return block < 0 ? null : `slot-${block}`;
      case 'place': return using === 'place' || block < 0 ? null : `slot-${block}`;
      case 'sword': return using === 'sword' ? 'hit' : 'sword';
      case 'bag': return 'bag';
      default: return null;
    }
  };
  const want: string | null = dousa ? dousaHand()
    : offer && !sheet ? 'dousa'
    : found && far && !sheet && !quiet ? 'sea-visit'
    : activeBug && !pit && !busy && canAdventure ? 'firefly'
    : firstSea && (!sheet || sheet === 'sea') ? (!sheet ? 'sea' : cloudOn ? 'sea-find' : 'sea-cloud')
    : cast || (sailing && !sheet) ? null
    : pit?.ruin && !ruinHint ? null
    : pit && !quiet && !sheet && !curtain ? (seaLesson === 1 && (seaAct === 'shell' || seaAct === 'chest') ? 'um-act' : 'pit') : pit || quiet ? null
    : firstFish && (!sheet || (sheet === 'craft' && !sao)) ? (sheet ? 'craft-sao1' : tool === 'fish' && sao ? 'water' : 'rod')
    : firstForge && (!sheet || sheet === 'mugen') ? (sheet ? `forge-${firstForge}` : 'mugen')
    : firstDive && (!sheet || sheet === 'mugen' || (sheet === 'craft' && !kabuto)) ? (sheet === 'craft' ? 'craft-kabuto1' : !sheet ? (kabuto ? 'mugen' : 'craft') : mugenTab !== 'umi' ? 'tab-umi' : kabuto ? 'um-dive' : 'um-craft')
    : firstBoat && (!sheet || (sheet === 'craft' && !fune)) ? (sheet ? 'craft-fune' : !fune ? 'craft' : mode === 'orbit' ? 'walk' : boat === 'near' ? 'boat' : 'water')
    : !quest ? null
    : ghost ? 'build'
    : quest.at === 'craft' ? (quest.pick && BLOCK_BY_KEY.has(quest.pick) && countOf(nation.items, quest.pick) > 0 ? (sheet ? null : 'place!') : sheet === 'craft' ? `craft-${quest.pick}` : sheet ? null : 'craft')
    : quest.at === 'plan' ? (sheet === 'plan' ? (quest.pick ? `bp-${quest.pick}` : null) : sheet ? null : 'plan')
    : quest.at === 'sea' ? (sheet ? null : 'sea')
    : sheet ? null
    : away && quest.at && quest.at in ZONE_NAMES ? 'sea'
    : quest.at === 'tree' || !quest.at ? quest.at ?? null
    : quest.at === 'place' ? 'place!' : `zone:${quest.at}`;

  /** 毎コマ: ふきだし・指・道しるべの矢印を、島の中の物に合わせて動かす */
  const onFrame = () => {
    const e = engine.current;
    if (!e) return;
    if (!busy && !pit && canAdventure && mode === 'walk') {
      for (const b of e.actors.fireflies) {
        if (e.stepsTo(b.at) > (b.cave?.event === 'mine' ? 1 : 2)) continue;
        const got = useKuniStore.getState().catchFirefly(b.id);
        if (!got) continue;
        playChime();
        e.actors.puff(b.at[0] + 0.5, b.at[1] + 1, b.at[2] + 0.5, 16, 24, { drag: true, spread: 2, up: 1.4, size: 0.13, lit: 2 });
        showGain(got);
        if (b.cave?.event === 'guard' && nation.yokai) {
          const region = REGIONS[land.kind];
          for (const d of [-1, 1]) e.mobs.encounter(region.foes[d === -1 ? 0 : 1], ...local(b.cave, 2*d, 0, 3), nation.world);
        }
        setBanner({ id: ++gainId, sub: b.name, text: b.cave ? EVENTS[b.cave.event][1] : 'ホタルを みつけた！' });
        if (b.id === hunt) setHunt(null);
      }
    }
    // 見わたしている間は、島の名札を出す
    const isFar = e.isFar();
    if (isFar !== far) setFar(isFar);
    if (tagsRef.current) for (const el of tagsRef.current.children as unknown as HTMLElement[]) {
      const p = e.landSpot(Number(el.dataset.gx), Number(el.dataset.gz));
      el.style.visibility = p ? 'visible' : 'hidden';
      if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%) scale(${Math.max(0.62, Math.min(1, 330 / p.far)).toFixed(2)})`;
    }
    if (talkRef.current && talk) {
      const p = e.walkerHead(talk.k, talk.kind);
      talkRef.current.style.visibility = p ? 'visible' : 'hidden';
      if (p) talkRef.current.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    }
    // れんしゅう: 見まわした・歩いた・跳んだ・もちものを とじた
    if (dousa) {
      const r = dousaRef.current;
      const q = e.pose();
      if (r.on) { tick('look', turned(r.yaw, q.yaw)); { const far = Math.min(1, Math.hypot(q.x - r.x, q.z - r.z)); tick('walk', far); if (q.run) tick('run', far); } if (q.hops > r.hops) tick('jump'); }
      if (r.bag && sheet !== 'bag') tick('bag');
      Object.assign(dousaRef.current, { x: q.x, z: q.z, yaw: q.yaw, hops: q.hops, on: true, bag: sheet === 'bag' });
    }
    if (airRef.current) airRef.current.style.setProperty('--air', e.airLeft().toFixed(3));
    const hand = handRef.current;
    const arrow = arrowRef.current;
    // ひきあい: 糸の のこりと はりを そのまま棒に出す
    const f = e.fight;
    if (f && fightBox.current) {
      fightBox.current.classList.toggle('is-wild', f.wild);
      fightBox.current.classList.toggle('is-hot', f.tense > 0.66);
      fightBox.current.style.setProperty('--line', (1 - f.left).toFixed(3));
      fightBox.current.style.setProperty('--tense', f.tense.toFixed(3));
      const now = performance.now();
      if (e.angler.pull && now - tickRef.current > (f.wild ? 210 : 120)) { tickRef.current = now; playReelTick(); }
    }
    if (!hand || !arrow) return;
    let at: { x: number; y: number } | null = null;
    let to: { x: number; y: number; turn: number | null } | null = null;
    if (want === 'tree') {
      // 木をこわす道具になっていなければ、先に「ほる」を指す
      if (tool !== 'dig') at = centerOf('dig');
      else {
        const t = nearTree(nation.world, nation.placed + nation.gathered + Object.values(nation.log).length);
        if (t) {
          const p = e.pointer(t[0] + 0.5, (mode === 'walk' ? t[1] + 1.5 : topOf(nation.world, t[0], t[2]) + 0.6), t[2] + 0.5, 60);
          if (p.turn === null) at = p; else to = p;
        }
      }
    } else if (want === 'place!') {
      if (def?.key !== quest?.pick || tool !== 'place') at = centerOf(`slot-${nation.bar.indexOf(quest?.pick ?? '')}`) ?? centerOf('bag');
      else if (mode === 'walk') at = pcOnly ? null : e.ahead();
      else if (mode === 'orbit') at = e.project(SPOT[0] + 0.5, topOf(nation.world, SPOT[0], SPOT[1]) + 1, SPOT[1] + 0.5);
    } else if (want === 'firefly' && activeBug) {
      const me = e.stander();
      if (!me) at = centerOf('walk');
      else {
        const from: [number, number, number] = [me.x, me.y, me.z];
        const p = (trail && pitStep(trail, from, 5, nation.world)) ?? wayToFirefly(from, activeBug);
        to = e.pointer(p[0] + 0.5, p[1] + 1.2, p[2] + 0.5, 74);
        const n = arrow.querySelector('small');
        if (n) n.textContent = kuniText.steps(Math.max(1, (trail?.[idx(...p)] ?? 0) - 1 + e.stepsTo(p)));
      }
    } else if (want?.startsWith('zone:')) {
      if (mode === 'orbit') at = centerOf('walk');
      else {
        const p = e.way(want.slice(5) as ZoneId);
        to = e.pointer(p[0] + 0.5, p[1] + 1.6, p[2] + 0.5, 74);
        const n = arrow.querySelector('small');
        if (n) n.textContent = kuniText.steps(e.stepsTo(p));
      }
    } else if (want === 'pit') {
      const g = guideRef.current;
      const t = performance.now();
      if (t - g.at > 260) { g.at = t; g.v = e.pitGuide(); }
      // すぐ そばの ようかいや 石には出さない（見えているので、じゃまになる）
      if (g.v && (pit?.ruin ? g.v.steps > 2 : g.v.what === 'exit' ? g.v.steps > (pit?.sea ? 3 : 1) : g.v.steps > (pit?.sea ? 4 : 5))) {
        to = e.pointer(g.v.p[0] + 0.5, g.v.p[1] + 1.3, g.v.p[2] + 0.5, 74);
        const n = arrow.querySelector('small');
        if (n) n.textContent = pit?.sea ? kuniText.meters(g.v.steps) : kuniText.steps(g.v.steps);
      }
    } else if (want === 'water') {
      const p = nearWater(nation.world);
      if (p && mode === 'orbit') at = e.project(p[0] + 0.5, SEA, p[2] + 0.5);
      if (p && !at) to = e.pointer(p[0] + 0.5, SEA + 0.6, p[2] + 0.5, 74);
      const n = arrow.querySelector('small');
      if (n) n.textContent = '';
    } else if (want) at = centerOf(want);
    // すくった魚の札に かさなる所では 出さない
    if (to && netted.length && to.x < 250) to = null;
    hand.style.visibility = at ? 'visible' : 'hidden';
    if (at) hand.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    arrow.style.visibility = to ? 'visible' : 'hidden';
    if (to) {
      // 左の輪や下の枠に重ならない高さに留める
      arrow.style.transform = `translate(${Math.round(to.x)}px, ${Math.round(Math.min(to.y, window.innerHeight * 0.52))}px)`;
      // 見えている所には下向き、画面の外なら そちら向き
      (arrow.firstElementChild as HTMLElement).style.transform = `rotate(${to.turn === null ? Math.PI / 2 : to.turn}rad)`;
    }
  };

  // ===== しまじま =====
  const landOf2 = (id: string) => useKuniStore.getState().nation?.lands.find(l => l.id === id);
  const arriveAt = (id: string) => {
    const n = useKuniStore.getState().nation;
    const l = landOf2(id);
    if (!n || !l) return;
    setTalk(null);
    setHunt(null);
    setFound(null);
    setHintId(null);
    setCast(null);
    setBanner({ id: ++gainId, text: landName(l, n.lands, n.name), sub: T.seaArrive });
  };
  /** その島へ行く。まだ読めていなければ、知らせて false */
  const go = (id: string): boolean => {
    setSheet(null);
    setGhost(null);
    const s = useKuniStore.getState();
    if (s.nation?.at === id) { engine.current?.visit(); setFound(null); return true; }
    walkedRef.current = false;
    if (!s.travel(id)) {
      playBad();
      if (landOf2(id)?.uid) void s.fetchFamily(id).then(ok => { if (ok) go(id); else say(T.seaFamilyOut); }); else say(T.seaAway);
      return false;
    }
    playPoof();
    arriveAt(id);
    return true;
  };
  /** その島へ行ってから する（ひろげる・まちを そだてる・つなぐ） */
  const actAt = (id: string, act: () => void) => {
    const was = useKuniStore.getState().nation?.at;
    if (mode === 'walk') setMode('orbit');
    if (!go(id)) return;
    clearTimeout(actRef.current);
    actRef.current = window.setTimeout(act, was === id ? 350 : ARRIVE_MS);
  };
  const find = (gx: number, gz: number) => {
    const s = useKuniStore.getState();
    const id = s.explore(gx, gz);
    const n = useKuniStore.getState().nation;
    const e = engine.current;
    if (!id || !n || !e) { playBad(); return; }
    showIsle(e, n, id, T.seaFound, T.seaFoundFolk);
  };
  /** 見つけた島が 海から あらわれるのを、空から見る */
  const showIsle = (e: KuniEngine, n: Nation, id: string, text: string, folkText: string) => {
    const l = n.lands.find(q => q.id === id)!;
    setSheet(null);
    setMode('orbit');
    sendSea(e, n);
    e.rise(id);
    e.overview(l);
    setFound(id);
    playFanfare();
    setBanner({ id: ++gainId, text: landName(l, n.lands, n.name), sub: l.folk ? folkText : text });
  };
  const family = (p: FamilyPick, gx: number, gz: number) => {
    const id = useKuniStore.getState().addFamily(p, gx, gz);
    const n = useKuniStore.getState().nation;
    if (id && n && engine.current) showIsle(engine.current, n, id, T.seaFound, T.seaFound); else playBad();
  };
  const grow = (id: string) => actAt(id, () => {
    const r = useKuniStore.getState().growIsle();
    if (r === 'ok') { playBuild(); playFanfare(); setBanner({ id: ++gainId, text: T.seaGrown }); } else { playBad(); say(r === 'full' ? T.seaFull : T.empty); }
  });
  const raise = (id: string) => actAt(id, () => {
    const r = useKuniStore.getState().raiseTown();
    if (typeof r === 'string') { playBad(); say(r === 'full' ? T.seaTownFull : T.empty); return; }
    playBuild();
    say(kuniText.built(r.name), true);
    engine.current?.focus(r.at[0], r.at[1] + 1, r.at[2], 34);
  });
  const connect = (id: string, side: Side) => actAt(id, () => {
    const n = useKuniStore.getState().nation;
    const r = useKuniStore.getState().link(side);
    if (!n || r !== 'ok') { playBad(); return; }
    const l = landOf(n);
    const to = landAt(n.lands, l.gx + SIDES[side][0], l.gz + SIDES[side][1]);
    const e = engine.current;
    if (to) e?.stale(to.id);
    const [x, z] = [[W - 14, D / 2], [W / 2, D - 14], [14, D / 2], [W / 2, 14]][side];
    e?.focus(x, SEA + 1, z, 58);
    playBuild();
    playFanfare();
    const train = (useKuniStore.getState().nation?.links[linkKey(l.gx, l.gz, side)] ?? 0) > 1;
    setBanner({ id: ++gainId, text: train ? T.seaTrained : T.seaLinked });
    if (train) window.setTimeout(() => say(T.seaTrainHow, true), 2700);
  });
  const give = () => {
    const before = useKuniStore.getState().nation;
    const r = useKuniStore.getState().giveFolk();
    const after = useKuniStore.getState().nation;
    if (!before || !after || (r !== 'ok' && r !== 'friend')) { playBad(); return; }
    const items: Items = {};
    for (const k of Object.keys(after.items)) { const d = countOf(after.items, k) - countOf(before.items, k); if (d > 0) items[k] = d; }
    if (r === 'friend') { playFanfare(); setFriend({ name: landName(landOf(after), after.lands, after.name), items }); } else { playGood(); say(`${T.seaThanks}`, true); showGain(items); }
  };
  const openSea = (cell: SeaCell | null = null) => { setSeaAt(cell); setSheet('sea'); setGhost(null); playCardFlip(); };

  // ===== つり =====
  const fishTool = () => {
    playCardFlip();
    if (!sao) { setCraftWant('sao1'); setSheet('craft'); return; }
    setTool('fish');
    // 空から見ているときは、近くの水まで動く
    const e = engine.current;
    if (tool === 'fish' || mode === 'walk' || !e) return;
    const near = e.center();
    const p = findWater(nation.world, near);
    if (p && Math.hypot(p[0] - near[0], p[2] - near[1]) > 5) e.focus(p[0], SEA, p[2], 24);
  };
  const throwAt = (spot: CastSpot | null) => {
    const e = engine.current;
    if (!e || !sao) return;
    if (!spot) { playBad(); say(mode === 'walk' ? T.fiFar : T.fiNoWater); return; }
    // なげなおしても、つれるまでは 同じ魚（よい魚が出るまで なげなおす、をしなくて すむように）
    const where = `${nation.at}:${spot.lava}:${spot.under}`;
    const p = pendRef.current;
    const fish = p && p.where === where && p.bait === bait ? p.fish : useKuniStore.getState().fishFor({ lava: spot.lava, depth: spot.depth, under: spot.under, night }, bait);
    if (!fish) { playBad(); return; }
    pendRef.current = { fish, where, bait };
    spotRef.current = spot;
    setTalk(null);
    setHintId(null);
    e.cast(spot, fish, waitTime(sao), sao, plus.sao);
    setCast({ step: 'wait', fish, bait, got: null });
    playCast();
  };
  const endCast = () => { engine.current?.endFishing(); setCast(null); };
  /** 釣れた: ずかんと持ち物に入れる（見せるのは、はねて 目の前に来てから） */
  const landed = () => {
    if (!cast) return;
    const got = useKuniStore.getState().catchFish(cast.fish, cast.bait);
    pendRef.current = null;
    if (cast.bait !== 'none' && countOf(useKuniStore.getState().nation?.items ?? {}, `esa_${cast.bait}`) <= 0 && !nation.free) setBait('none');
    setCast({ ...cast, step: 'leap', got });
    playSplash();
    playCatch();
  };
  const onFish = (step: FishStep) => {
    const go2 = (s: CastState['step']) => setCast(c => (c ? { ...c, step: s } : c));
    if (step === 'splash') playSplash();
    else if (step === 'near') go2('wait');
    else if (step === 'nibble') playNibble();
    else if (step === 'bite') { playBite(); navigator.vibrate?.(60); go2('bite'); }
    else if (step === 'early') { playMiss(); say(T.fiEarly); }
    else if (step === 'hook') { playHook(true); go2('fight'); }
    else if (step === 'wild') { playTension(); navigator.vibrate?.(30); }
    else if (step === 'gone') { playMiss(); go2('gone'); }
    else if (step === 'cut') { playLineBreak(); go2('cut'); }
    else if (step === 'got') landed();
    else {
      const level = cast ? GLOWS[cast.fish.g].level : 0;
      if (level >= 3 || cast?.got?.steps.some(q => q.bp)) playFanfare(); else playGood();
      if (level >= 1) playChime();
      go2('show');
    }
  };

  // ===== 島で起きたこと =====
  const st = useKuniStore.getState;
  /** 新しい せっけいずが ひらいたら 大きく知らせる */
  const opened = (list: readonly Netted[]) => {
    const bp = BLUEPRINTS.find(b => list.some(q => q.steps.some(s => s.bp === b.id)));
    if (bp) { playFanfare(); setBanner({ id: ++gainId, text: bp.name, sub: T.fiOpen }); }
  };
  const onBoat = (s: BoatStep) => {
    if (s.t === 'near') setBoat(b => (b === 'on' ? b : s.on ? 'near' : 'none'));
    else if (s.t === 'on') { setBoat('on'); setTalk(null); setHintId(null); if (tool !== 'fish') setTool('dig'); playSplash(); st().reward(['boat'], {}); setBanner({ id: ++gainId, text: T.boatSail }); }
    else if (s.t === 'off') { setBoat('none'); playSplash(); }
    else if (s.t === 'pick') {
      const got = driftLoot(s.kind, st().nation?.mugen.deep ?? 0);
      st().reward(['nagare'], got);
      playGood();
      playBubble(3);
      showGain(got);
      say(kuniText.picked(DRIFTS.find(d => d.id === s.kind)!.name), true);
    } else if (s.cloud) openSea([s.gx, s.gz]); else say(T.boatEdge);
  };
  const onSea = (s: SeaStep) => {
    const e = engine.current;
    if (!e) return;
    if (s.t === 'act') setSeaAct(s.act);
    else if (s.t === 'air') { setBreath(b => ({ ...b, low: s.low })); if (s.low) { playBad(); navigator.vibrate?.(40); } }
    else if (s.t === 'vent') { setBreath(b => ({ ...b, vent: s.on })); if (s.on) playBubble(6); }
    else if (s.t === 'bump') { setHurt(++gainId); playOuch(); navigator.vibrate?.(60); say(s.kind === 'shark' ? T.umShark : T.umJelly); }
    else if (s.t === 'open') {
      const chest = BLOCK_BY_ID[st().pit?.pit.world[idx(s.x, s.y, s.z)] ?? 0]?.use === 'chest';
      const got = chest ? st().pitChest(s.x, s.y, s.z) : st().openShell(s.x, s.y, s.z);
      if (!got) return;
      playShell();
      e.popShell(s.x, s.y, s.z);
      showGain(got);
    } else if (s.t === 'touch') {
      const got = st().touchNushi();
      playChime();
      playBubble(5);
      if (got) { playFanfare(); setNushi(got); } else say(T.umTouched, true);
    } else {
      const list = st().netFish(s.fish);
      if (!list.length) { playSwish(); if (!nation.log.ami) say(T.umMiss); return; }
      const best = Math.max(0, ...list.map(q => GLOWS[q.fish.g].level));
      if (best >= 3) playFanfare(); else playCatch();
      if (best > 0) playChime();
      setNetted(q => [...q, ...list.map(got => ({ id: ++gainId, got }))].slice(-4));
      const sum = list.reduce<Items>((m, q) => addItems(m, q.items), {});
      showGain(Object.fromEntries(Object.entries(sum).slice(0, 3)));
      opened(list);
    }
  };
  const handlers: EngineEvents = {
    dig: h => { const s = st(); if (!s.pit && !mine) return null; return s.pit ? s.pitDigTime(h.x, h.y, h.z) : s.nation ? digSeconds(s.nation, h.x, h.y, h.z) : null; },
    onDigTick: h => {
      const by = BLOCK_BY_ID[h.b]?.by;
      if (by && bestTier(nation.items, by)) showTool(by);
      playDigTick(hardness(h.b));
      swing();
    },
    onBreak: h => {
      setTalk(null);
      const face = [h.nx, h.ny, h.nz] as const;
      if (st().pit) {
        const r = st().pitBreak(h.x, h.y, h.z, face);
        if (!r) return;
        if (r.star) { playChime(); engine.current?.actors.puff(h.x + 0.5, h.y + 0.6, h.z + 0.5, 16, 18, { drag: true, spread: 1.8, up: 1.6, size: 0.13, lit: 2 }); } else playBlockBreak(hardness(h.b));
        showGain(r.got);
        return;
      }
      const got = st().breakAt(h.x, h.y, h.z, face);
      if (!got) return;
      playBlockBreak(hardness(h.b));
      showGain(got);
      tick('dig');
    },
    onHard: h => {
      const d = BLOCK_BY_ID[h.b];
      playBad();
      swing();
      if (st().pit?.pit.ruin) { say('きんいろの ひびが ある いわを ほろう'); return; }
      if (!mine && !st().pit) { say(land.uid ? T.seaFamilyLook : T.seaNeedFriend); return; }
      say(d?.by && !d.fixed ? kuniText.needTool(d.by, d.tier) : T.hard);
    },
    onPlace: h => {
      const n = st().nation;
      const e = engine.current;
      if (!n || !e) return;
      setTalk(null);
      if (st().pit) { if (food) eat(); else { playBad(); say(T.pitNoPlace); } return; }
      if (!mine && !food) { playBad(); say(land.uid ? T.seaFamilyLook : T.seaNeedFriend); return; }
      if (!h && !food) { playBad(); say(def ? T.tooFar : T.choose); return; }
      if (ghost && h) {
        const x = h.x + h.nx;
        const z = h.z + h.nz;
        const y = spotY(ghost.bp, Math.max(SEA, h.ny === 1 ? h.y + 1 : h.y));
        setGhost({ ...ghost, x, y, z, bp: ghost.home ? homeBlueprint(Math.max(1, homeLv), y) : ghost.bp });
        playCardFlip();
        return;
      }
      if (food || !h) { eat(); return; }
      if (!def) { playBad(); say(T.choose); return; }
      if (!n.free && countOf(n.items, pick) <= 0) { playBad(); say(T.empty); return; }
      const { x, y, z, no } = putSpot(n.world, h, pick, e.stander());
      if (!no && st().place(x, y, z, pick)) {
        playBlockPlace(hardness(def.id));
        e.flash(x, y, z);
        swing();
        const last = !n.free && countOf(n.items, pick) <= 1;
        tick('place', last ? dousaOf('place').need : 1);
        // さいごの ひとつを 置いたら、ほる道具に もどす（空の手で 押しても、なにも おこらないので）
        if (last) setTool('dig');
      } else { playBad(); say(no === 'me' ? T.putMe : no === 'ground' || no === 'wall' ? T.putGround : T.cannot); }
    },
    spot: h => {
      const n = st().nation;
      const e = engine.current;
      return n && e && def && !food && mine && (n.free || countOf(n.items, pick) > 0) ? putSpot(n.world, h, pick, e.stander()) : null;
    },
    onUse: h => {
      const use = BLOCK_BY_ID[h.b]?.use;
      const e = engine.current;
      if (!use || !e) return false;
      const temple = st().pit?.pit;
      if (temple?.ruin) {
        const result = st().useRuin(idx(h.x, h.y, h.z));
        if (!result) { say('もんの えと おなじ しるしを へやで さがそう'); return true; }
        if (result.action === 'wrong' || result.action === 'locked') {
          playBad();
          say(result.action === 'wrong' ? 'じゅんばんが ちがうよ。もんの えを みよう' : 'さきに ばんにんを おいはらおう');
          return true;
        }
        swing();
        guideRef.current.at = 0;
        e.actors.puff(h.x + 0.5, h.y + 1, h.z + 0.5, 16, 20, { drag: true, spread: 2, up: 2, size: 0.14, lit: 2 });
        if (result.action === 'light') {
          playChime();
          if (nextRune(temple) === undefined && temple.foes.length) {
            setTool('sword');
            setBanner({ id: ++gainId, text: 'もんが ひらいた！', sub: borrowed ? 'きの かたなを かりたよ' : 'ばんにんが まっているよ' });
          } else if (nextRune(temple) !== undefined) say('しるしが ひかった！', true);
        } else if (result.got) {
          playFanfare();
          setBanner(null);
          if (result.action === 'secret') {
            showGain(result.got);
            say('かくしべやの たからだ！', true);
          } else setRelic({ got: result.got, fresh: !nation.log[`treasure:${land.kind}`] });
        }
        return true;
      }
      if (use === 'rune') return false;
      if (st().pit) {
        const got = use === 'chest' ? st().pitChest(h.x, h.y, h.z) : null;
        if (!got) return false;
        if (st().pit?.pit.cache === idx(h.x,h.y,h.z)) say('ひみつの たからぐらを みつけた！', true);
        swing();
        playFanfare();
        e.actors.puff(h.x + 0.5, h.y + 1, h.z + 0.5, 5, 24, { drag: true, spread: 2, up: 2, size: 0.14, lit: 2 });
        showGain(got);
        return true;
      }
      swing();
      if (use === 'door') { st().toggleDoor(h.x, h.y, h.z); playBlockPlace(0.35); }
      else if (use === 'craft') { setSheet('craft'); playCardFlip(); }
      else if (use === 'drum') { playTaiko(); e.actors.puff(h.x + 0.5, h.y + 1.1, h.z + 0.5, 16, 5, { drag: true, spread: 1.4, up: 1.4, size: 0.14 }); }
      else if (use === 'firework') { playHanabi(); e.firework(h.x, h.y, h.z); }
      else if (use === 'chest') {
        const got = st().openChest(h.x, h.y, h.z);
        if (got) { playFanfare(); e.actors.puff(h.x + 0.5, h.y + 1, h.z + 0.5, 5, 24, { drag: true, spread: 2, up: 2, size: 0.14 }); setLoot(got); }
      } else {
        st().setBed(h.x, h.y, h.z);
        if (e.isNight()) { setSleeping(++gainId); playChime(); e.setNight(false); } else { playGood(); say(T.bedSet, true); }
      }
      return true;
    },
    onSwing: at => {
      if (!at) { swing(); return; }
      if (katana) showTool('katana');
      playSwish();
      swing(true);
      if (using === 'sword') tick('sword');
    },
    onFoe: setFoe,
    onAim: setAim,
    onSame: h => {
      const key = BLOCK_BY_ID[h.b]?.key ?? '';
      const at = nation.bar.indexOf(key);
      if (at >= 0) { holdSlot(at); return; }
      if (!BLOCK_BY_KEY.has(key) || BLOCK_BY_KEY.get(key)?.hidden || !(nation.free || countOf(nation.items, key) > 0)) { playBad(); return; }
      useKuniStore.getState().setBar(slot, key);
      holdSlot(slot, key);
    },
    onWalker: (k, kind) => {
      const n = st().nation;
      const c = st().census;
      if (!n || !c) return;
      playCardFlip();
      const folk = land.folk ? FOLKS[land.folk] : null;
      setTalk({ k, kind, text: folk ? `${personName(k)}「${kuniText.folkSay(folkLine(k, isFriend(land)), folk.end)}」` : kind === 'cat' ? T.cat : `${personName(k)}「${personLine(k, n.rank, c, night)}」` });
    },
    onPet: (kind, gives) => {
      playCardFlip();
      say(`${ANIMALS[kind].name}「${ANIMALS[kind].say}」`, true);
      if (gives) { st().reward(['pet'], ANIMALS[kind].gift); showGain(ANIMALS[kind].gift); }
    },
    onHunt: kind => {
      playPoof();
      const got = { niku: kind === 'ushi' || kind === 'shika' ? 2 : 1 };
      st().reward(['hunt', `hunt:${kind}`], got);
      showGain(got);
      say('ほねつきにくを てにいれた！', true);
    },
    onSurprise: k => {
      playCardFlip();
      setTalk({ k, kind: 'person', text: `${personName(k)}「わっ！ びっくりした！」` });
    },
    onStrike: (kind, won, big) => {
      playWhack();
      if (!won) return;
      playPoof();
      if (st().pit) { const got = st().pitWin(kind, big); if (isBoss(kind)) playFanfare(); showGain(got); return; }
      const y = YOKAI[kind];
      const m = st().nation?.mugen;
      const got = { ...y.drop, kakera: m ? oreKakera(m) * (kind === 'ooni' ? 30 : 2) : 2 };
      st().reward(['win', y.log], got);
      if (kind === 'ooni') { playFanfare(); setLoot({ items: got, idea: 0, boss: true }); } else showGain(got);
    },
    onDamage: (x, y, n, crit) => {
      const box = numsRef.current;
      if (!box) return;
      const el = document.createElement('b');
      el.textContent = bigNum(n);
      if (crit) el.className = 'is-crit';
      el.style.left = `${Math.round(x + (Math.random() - 0.5) * 26)}px`;
      el.style.top = `${Math.round(y)}px`;
      el.addEventListener('animationend', () => el.remove());
      box.appendChild(el);
      while (box.childElementCount > 14) box.firstElementChild?.remove();
    },
    onHp: (v, bad) => { setHp(v); if (bad) { setHurt(++gainId); playOuch(); navigator.vibrate?.(40); } },
    onFaint: () => { if (st().pit) leave(true); else say(T.faint); },
    onDrop: () => { const r = st().pit; if (r && !r.pit.ruin) drop(r.pit.floor + 1, (r.pit.sea ? seaKakera : clearKakera)(r.pit.floor), !!r.pit.sea, () => { useKuniStore.getState().pitNext(); }); },
    onZone: z => {
      if (!z) return;
      const first = st().visit(z);
      setBanner({ id: ++gainId, text: ZONE_NAMES[z], sub: first ? T.found : undefined });
      if (first) playGood();
    },
    onMorning: () => {
      const n = st().nation;
      const guests = n ? visitors(n.tsuri, st().census?.tank ?? 0) : 0;
      const got = st().morning();
      if (Object.keys(got).length) showGain(got);
      say(guests ? kuniText.guests(guests) : T.morning, true);
    },
    onCross: id => {
      if (st().pit) return false;
      walkedRef.current = true;
      if (st().travel(id)) { arriveAt(id); return true; }
      walkedRef.current = false;
      if (landOf2(id)?.uid) void st().fetchFamily(id);
      say(T.seaComing);
      return false;
    },
    onLand: (id, gx, gz) => { if (ghost) return; if (id) go(id); else { setSeaAt([gx, gz]); setSheet('sea'); playCardFlip(); } },
    onRide: on => { setRiding(on); if (on) { playFanfare(); setBanner({ id: ++gainId, text: T.seaRide }); } else playGood(); },
    onNight: v => { setNight(v); if (v) say(T.nightCome, true); },
    onWorks: setWorks,
    onCast: throwAt,
    onFish,
    onSea,
    onBoat,
    onFrame,
  };
  useEffect(() => { ev.current = handlers; });

  // ===== 時間で消える物 =====
  const fishing = !!cast;
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 2600); return () => clearTimeout(t); }, [tip]);
  useEffect(() => { if (!netted.length) return; const t = window.setTimeout(() => setNetted([]), 3600); return () => clearTimeout(t); }, [netted]);
  useEffect(() => { if (!talk) return; const t = window.setTimeout(() => setTalk(null), 3800); return () => clearTimeout(t); }, [talk]);
  useEffect(() => { if (!banner) return; const t = window.setTimeout(() => setBanner(null), 2600); return () => clearTimeout(t); }, [banner]);
  useEffect(() => { if (!sleeping) return; const t = window.setTimeout(() => setSleeping(0), 2600); return () => clearTimeout(t); }, [sleeping]);
  useEffect(() => {
    // 釣っている間は、魚に重ならないように 待つ
    if (!questUp || fishing) return;
    playGood();
    const t = window.setTimeout(() => useKuniStore.getState().clearQuestUp(), 3400);
    return () => clearTimeout(t);
  }, [questUp, fishing]);
  const cheer = works === 0 && !cast && (!!rankUp || !!chapterUp);
  useEffect(() => { if (cheer) playFanfare(); }, [cheer]);

  // ===== 操作 =====
  const startPlan = (bp: Blueprint, home = false) => {
    setSheet(null);
    const e = engine.current;
    // はじめの置き場所: いま見ている所に近い、空いた平らな所
    const rot = e?.facing() ?? 0;
    const near = e?.center() ?? [48, 53];
    const spot = findSpot(nation.world, bp, rot, near) ?? { x: near[0], y: spotY(bp, Math.max(SEA, topOf(nation.world, near[0], near[1]) + 1)), z: near[1], rot };
    setGhost({ bp: home ? homeBlueprint(Math.max(1, homeLv), spot.y) : bp, ...spot, home });
    // 建てる所は、空から見て決める
    if (mode === 'walk') setMode('orbit');
    window.setTimeout(() => engine.current?.focus(spot.x, spot.y + 1, spot.z, bp.big || bp.id === 'shiro' || (bp.book && bp.id !== 'suisou') ? 44 : 28), mode === 'walk' ? 60 : 0);
  };
  const buildNow = () => {
    if (!ghost) return;
    const s = useKuniStore.getState();
    const r = ghost.home ? s.settle(ghost.x, ghost.y, ghost.z, ghost.rot) : s.build(ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot);
    if (r === 'ok') { playBuild(); setGhost(null); say(T.hurry, true); } else { playBad(); say(r === 'outside' ? T.outside : T.lack); }
  };
  /** もちものから: 道具は そのまま手に。おく物・たべものは、いまの わくに入れて持つ */
  const toBar = (key: string) => {
    if (TOOL_KEYS.has(key)) {
      setSheet(null);
      holdTool(key.slice(0, -1) as ToolKind);
      say(kuniText.holding(itemName(key)), true);
      return;
    }
    useKuniStore.getState().setBar(slot, key);
    holdSlot(slot, key);
  };
  const toggleWalk = () => { setGhost(null); setMode(m => (m === 'walk' ? 'orbit' : 'walk')); playCardFlip(); };
  const openStory = (tab: StoryTab) => { setStoryTab(tab); setSheet('story'); };

  // 手に持っている物の絵。ほる・たたくときは、いま使っている道具
  const tierOf = (k: ToolKind) => (k === 'katana' ? blade : bestTier(nation.items, k));
  const own = (k: ToolKind | null): ToolKind | null => (k && tierOf(k) ? k : null);
  const heldTool: ToolKind | null = depth || using === 'fish' ? null : own(auto) ?? (using === 'sword' ? own('katana') : using === 'dig' ? own(grip) ?? DIGGERS.find(k => own(k)) ?? null : null);
  const heldKey = heldTool ? toolKey(heldTool, tierOf(heldTool)) : using === 'place' && pick && (nation.free || countOf(nation.items, pick) > 0) ? pick : '';

  const openMugen = (tab: MugenTab) => { setMugenTab(tab); setPitEnd(null); setSheet('mugen'); };

  // ===== キーとホイール（パソコン） =====
  const onKey = (e: KeyboardEvent) => {
    if (isTyping(e.target) || isChord(e) || e.repeat || curtain) return;
    const k = keyOf(e);
    const e3 = engine.current;
    // 札が出ているとき: Enter・スペースで「やったー」
    if (card) {
      if (k !== 'enter' && k !== 'space') return;
      const b = [...document.querySelectorAll<HTMLButtonElement>('.kn-over .kn-btn.is-kin:not([disabled])')].pop();
      if (b && document.activeElement !== b) { e.preventDefault(); b.click(); }
      return;
    }
    const to = SHEET_KEYS[k];
    if (k === 'j') {
      if (sheet === 'adventure') setSheet(null);
      else if (!sheet && pit?.ruin) setRuinHint(v => !v);
      else if (!sheet && !pit && canAdventure) setSheet('adventure');
      return;
    }
    if (sheet) { if (to) { e.preventDefault(); if (sheet === to) setSheet(null); else if (!pit) setSheet(to); } return; }
    // さいごに押した ボタンが、スペースや Enter で もういちど押されないように
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    if (dousa && (k === 'enter' || k === 'h')) { e.preventDefault(); if (k === 'h') quitDousa(); else skipDousa(); return; }
    if (offer && k === 'enter') { e.preventDefault(); startDousa(ALL_DOUSA); return; }
    if (k === 'h') { setSheet('keys'); return; }
    if (ghost) {
      if (k === 'r') { setGhost({ ...ghost, rot: (ghost.rot + 1) % 4 }); playCardFlip(); }
      else if (k === 'enter') { if (ghostOk) buildNow(); else playBad(); }
      else if (k === 'escape') setGhost(null);
      return;
    }
    if (depth) { if (k === 'e' || k === 'f') e3?.doAct(); return; }
    if (cast) { if (k === 'escape') endCast(); return; }
    if (k === 'q') { holdTool(using === 'sword' || !blade ? grip : 'katana'); return; }
    const n = Number(k);
    if (n >= 1 && n <= nation.bar.length) { if (!pit || FOOD_BY_KEY.has(nation.bar[n - 1])) holdSlot(n - 1); return; }
    if (pit) { if (k === 'g') openMugen('dougu'); return; }
    if (k === 'f') { if (boat !== 'none') e3?.useBoat(); }
    else if (k === 'r') holdTool('sao');
    else if (k === 'v') toggleWalk();
    else if (k === 'z') { useKuniStore.getState().undo(); playCardFlip(); }
    else if (k === 'g') openMugen(mugenTab);
    else if (k === 'm') openSea();
    else if (to) { setSheet(to); playCardFlip(); }
  };
  const onWheel = (e: WheelEvent) => {
    if (busy || ghost || cast || depth || mode !== 'walk' || Math.abs(e.deltaY) < 4) return;
    const now = performance.now();
    // トラックパッドは こまかく何回も来るので、間をあける
    if (now - wheelRef.current < 70) return;
    wheelRef.current = now;
    // ほる道具 → かたな → わくの 1〜9 → はじめへ。空の わくは とばす
    const ring: (number | 'dig' | 'sword')[] = ['dig', ...(blade ? ['sword' as const] : []), ...nation.bar.flatMap((k, i) => (k && (!pit || FOOD_BY_KEY.has(k)) ? [i] : []))];
    const at = ring.indexOf(using === 'dig' || using === 'fish' ? 'dig' : using === 'sword' ? 'sword' : slot);
    const next = ring[(Math.max(0, at) + Math.sign(e.deltaY) + ring.length) % ring.length];
    if (next === 'dig') holdTool(grip); else if (next === 'sword') holdTool('katana'); else holdSlot(next);
  };
  /** 手: ほる道具と かたな */
  const hands = <>
    <button type="button" data-kuni="dig" aria-pressed={using === 'dig'} onClick={() => holdTool(grip)}>{own(grip) ? <img src={toolIcon(grip, bestTier(nation.items, grip), plus[grip])} alt="" draggable={false} /> : <KuniGlyph name="pick" />}{T.dig}{using !== 'dig' && <Cap k="Q" />}</button>
    <button type="button" data-kuni="sword" className={blade ? '' : 'is-none'} aria-pressed={using === 'sword'} onClick={() => holdTool('katana')}><img src={toolIcon('katana', Math.max(1, katana), plus.katana)} alt="" draggable={false} />{T.sword}{using === 'dig' && blade > 0 && <Cap k="Q" />}</button>
  </>;
  const keyRef = useRef({ onKey, onWheel });
  useEffect(() => { keyRef.current = { onKey, onWheel }; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => keyRef.current.onKey(e);
    const wheel = (e: WheelEvent) => keyRef.current.onWheel(e);
    window.addEventListener('keydown', key);
    window.addEventListener('wheel', wheel, { passive: true });
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('wheel', wheel); };
  }, []);

  return (
    <div className={`kn-play ${pit ? 'is-pit' : ''} ${depth ? 'is-sea' : ''} ${mode === 'walk' ? 'is-walk' : ''} ${night ? 'is-night' : ''} ${pc ? 'is-pc' : ''} ${pcOnly ? 'is-mouse' : ''} ${dousa ? 'is-dousa' : ''}`}>
      <div ref={holder} className="kn-stage" />
      {hurt > 0 && <i key={`h${hurt}`} className="kn-hurt" aria-hidden="true" />}
      {mode === 'walk' && heldKey && !ghost && <img ref={heldRef} src={heldTool ? toolIcon(heldTool, Number(heldKey.slice(-1)), plus[heldTool]) : itemIcon(heldKey)} alt="" key={heldKey} className={`kn-held ${heldTool ? 'is-tool' : ''}`} draggable={false} />}
      {mode === 'walk' && !depth && <svg ref={slashRef} className="kn-slash" viewBox="0 0 400 300" aria-hidden="true"><path d="M372 24C300 30 120 96 34 262 130 158 262 92 372 24Z" fill="#fffdf2" /><path d="M372 24C290 48 150 118 34 262 150 150 270 88 372 24Z" fill="#8fe3f2" opacity=".75" /></svg>}

      {/* 上: もどる・くにの札・おはなし（あなの中では、かいの札と めあて） */}
      {run?.pit.sea ? <SeaTop run={run} onOut={() => leave(false)} side={<><Kakera n={kakera} /><button type="button" className={`kn-round mg-strong ${canStrong ? 'is-ready' : ''}`} onClick={() => openMugen('dougu')} aria-label={T.strong}><KuniGlyph name="strong" /><small>{T.strong}</small></button></>} /> : run ? <PitTop run={run} kakera={kakera} strong={canStrong} onOut={() => leave(false)} onStrong={() => openMugen('dougu')} hint={ruinHint} toggle={() => setRuinHint(v => !v)} /> : <div className="kn-top">
        <button type="button" className="kn-round" onClick={onClose} aria-label={T.back}><Icon name="home" size={22} /><small>{T.back}</small></button>
        <div className="kn-plate-wrap">
          <button type="button" className="kn-plate" onClick={() => setSheet('nation')}>
            <FlagPic flag={nation.flag} />
            <span className="kn-plate-body"><b>{away ? landName(land, nation.lands, nation.name) : nation.name}</b><small><em>{RANKS[nation.rank].name}</em><Icon name="users" size={13} />{census?.people ?? 0}</small></span>
            <SaveMark />
          </button>
          {canAdventure && <div className="av-entry">
            <button type="button" onClick={() => { playCardFlip(); setSheet('adventure'); }}><Relic kind={land.kind} size={27} />ぼうけん<Cap k="J" /></button>
            {activeBug && <button type="button" onClick={() => setHunt(null)} aria-label="ホタルの あんないを やめる">{activeBug.name}<Icon name="close" size={14} /></button>}
          </div>}
          {!ghost && !far && !cast && !isFriend(land) && <FolkCard n={nation} l={land} onGive={give} />}
          {!ghost && !far && !cast && isFriend(land) && !land.uid && (
            <div className="kn-next">
              <div className="kn-next-head">
                <button type="button" onClick={() => setGoalsOpen(v => !v)} aria-expanded={goalsOpen}><b>{chapter ? chapter.name : T.story}</b><Icon name="chevron" size={14} className={goalsOpen ? 'rotate-180' : ''} /></button>
                <button type="button" className="kn-ideas" onClick={() => openStory('invent')} aria-label={`${T.ideas} ${nation.idea}`}><KuniGlyph name="idea" size={20} /><b>{nation.idea}</b></button>
              </div>
              {goalsOpen && <QuestList small hint={asked?.id} onHint={id => { setHintId(v => (v === id ? null : id)); playCardFlip(); }} />}
            </div>
          )}
        </div>
        {!cast && <div className="kn-side">
          <button type="button" className="kn-round do-open" onClick={() => { setSheet('keys'); playCardFlip(); }} aria-label={T.dousaTitle}><KuniGlyph name="dousa" /><small>{T.dousa}</small><Cap k="H" /></button>
          <button type="button" className="kn-round" onClick={() => { useKuniStore.getState().undo(); playCardFlip(); }} disabled={!undoCount} aria-label={T.undo}><KuniGlyph name="undo" /><small>{T.undo}</small></button>
          <button type="button" className={`kn-round ${firstSea ? 'se-ready' : ''}`} data-kuni="sea" onClick={() => openSea()} aria-label={T.sea}><KuniGlyph name="sea" /><small>{T.seaShort}</small></button>
          <button type="button" className="kn-round" onClick={() => openStory('story')} aria-label={T.story}><KuniGlyph name="story" /><small>{T.story}</small></button>
          {mode === 'orbit' && <button type="button" className="kn-round" onClick={() => engine.current?.setNight(!night)} aria-pressed={night} aria-label={night ? T.day : T.night}><KuniGlyph name={night ? 'sun' : 'moon'} /><small>{night ? T.day : T.night}</small></button>}
          {mode === 'orbit' && <button type="button" className="kn-round" onClick={() => { engine.current?.resetView(); setFound(null); }} aria-label={T.view}><KuniGlyph name="view" /><small>{T.view}</small></button>}
        </div>}
      </div>}

      {dousa && !sheet && !quiet && <DousaPanel ids={dousa.ids} at={dousa.at} ok={dousa.ok} way={way} lent={!katana && blade > 0} bar={dousaBar} onSkip={skipDousa} onQuit={quitDousa} />}
      {far && !run && !ghost && <div ref={tagsRef} className="se-tags"><SeaTags n={nation} onPick={go} /></div>}
      <div ref={arrowRef} className="kn-arrow" aria-hidden="true" style={{ visibility: 'hidden' }}><span><KuniGlyph name="arrow" size={40} /></span><small /></div>
      {/* 下から出る紙は body に描かれるので、指も外に出して、紙の上のボタンも指せるようにする */}
      {createPortal(<div ref={handRef} className="kn-hand" aria-hidden="true" style={{ visibility: 'hidden' }}><i /><KuniGlyph name="hand" size={44} /></div>, document.body)}

      {talk && <div ref={talkRef} className="kn-talk" style={{ visibility: 'hidden' }} role="status"><span>{talk.text}</span></div>}
      <ul className="kn-gains" aria-live="polite">{gains.map(g => <li key={g.id}><ItemPic k={g.key} size={30} />+{bigNum(g.n)}</li>)}</ul>
      <div ref={numsRef} className="mg-nums" aria-hidden="true" />
      {depth > 0 && <NetList list={netted} />}
      {banner && <div key={banner.id} className="kn-banner font-brush" role="status">{banner.sub && <small>{banner.sub}</small>}{banner.text}</div>}
      {questUp && !card && !pit && !curtain && !cast && (
        <div key={`q${questUp.seq}`} className="kn-quest" role="status">
          <img src={tilePicture('face_kame')} width={44} height={44} alt="" />
          <p><b>{T.questDone}</b>{questUp.quests[0].text}</p>
          <em><KuniGlyph name="idea" size={24} />+{questUp.quests.reduce((s, q) => s + q.idea, 0)}</em>
        </div>
      )}
      {works > 0 && <p className="kn-works"><KuniGlyph name="craft" size={18} />{kuniText.works(works)}</p>}

      {/* 下: 歩く輪・知らせ・手引き・手もとの枠と道具（見本を出している間は「たてる」） */}
      <div className="kn-dock">
        {depth > 0 && <SeaPad stick={<Stick onMove={(x, y) => engine.current?.setStick(x, y)} />} act={seaAct} onAct={() => engine.current?.doAct()} onUp={on => engine.current?.hop(on)} onDown={on => engine.current?.sink(on)} />}
        {seaLesson > 0 && !tip && !quiet && !curtain && <div className="kn-lesson" role="status"><span className="kn-lesson-t">{seaLesson === 1 ? T.umLesson1 : T.umLesson2}<small>{seaLesson === 1 ? T.umLesson1How : T.umLesson2How}</small></span></div>}
        {mode === 'walk' && !riding && !cast && !depth && (
          <div className="kn-pad">
            {pcOnly ? <i /> : <Stick run onMove={(x, y, run) => engine.current?.setStick(x, y, run)} />}
            <div className="um-hand">
              {boat !== 'none' && !pit && <button type="button" className={`um-boat ${sailing ? 'is-on' : ''}`} data-kuni="boat" onClick={() => engine.current?.useBoat()}>{sailing ? <KuniGlyph name="walk" size={28} /> : <ItemPic k="fune" size={40} />}<b>{sailing ? T.boatOff : T.boat}</b></button>}
              {!sailing && !pcOnly && (using === 'sword' || foe) && <button type="button" className="kn-hit" data-kuni="hit" onPointerDown={() => engine.current?.slash(true)} onPointerUp={() => engine.current?.slash(false)} onPointerCancel={() => engine.current?.slash(false)} onPointerLeave={() => engine.current?.slash(false)} onContextMenu={e => e.preventDefault()}>{blade ? <img src={toolIcon('katana', blade, plus.katana)} width={44} height={44} alt="" draggable={false} /> : <KuniGlyph name="hand" size={36} />}<b>{T.hit}</b></button>}
              {!sailing && <button type="button" className="kn-jump" data-kuni="jump" onPointerDown={() => engine.current?.hop(true)} onPointerUp={() => engine.current?.hop(false)} onPointerCancel={() => engine.current?.hop(false)} onPointerLeave={() => engine.current?.hop(false)} hidden={pcOnly}>{T.jump}</button>}
            </div>
          </div>
        )}
        {tip && <p key={tip.id} className={`kn-tip ${tip.good ? 'is-good' : ''}`} role="status">{tip.text}</p>}
        {offer && !tip && <DousaOffer onStart={() => startDousa(ALL_DOUSA)} onLater={laterDousa} />}
        {!activeBug && !offer && !dousa && (asked || firstSea || firstFish || firstDive || firstBoat) && !quiet && !sailing && !ghost && !tip && !pit && !far && !cast && (tool !== 'fish' || !tsuri.n) && isFriend(land) && !land.uid && !(tool === 'fish' && sao > 0) && (
          <div className="kn-lesson" role="status">
            <span className="kn-lesson-t">{firstSea ? T.seaLesson : firstFish ? (sao ? T.fiLesson2 : T.fiLesson) : firstDive ? T.umLesson : firstBoat ? (fune ? T.boatLesson2 : T.boatLesson) : asked?.text}<small>{firstSea ? T.seaLessonHow : firstFish ? T.fiLessonHow : firstDive ? T.umLessonHow : firstBoat ? T.boatLessonHow : asked && kuniText.how(asked.how, pc)}</small></span>
          </div>
        )}
        {!mine && !pit && !far && !tip && !quiet && tool !== 'fish' && <p className="se-look"><Icon name="info" size={16} />{land.uid ? T.seaFamilyLook : T.seaNeedFriend}</p>}
        {tool === 'fish' && sao > 0 && !cast && !ghost && !far && !pit && <FishBar bait={bait} onBait={setBait} onBook={() => setSheet('fish')} />}
        {depth ? <AirBar barRef={airRef} low={breath.low} vent={breath.vent} /> : cast ? (
          <FishPanel cast={cast} fightRef={fightBox} onHook={() => engine.current?.hook()} onReel={on => engine.current?.reel(on)} onQuit={endCast} onAgain={() => throwAt(spotRef.current)} />
        ) : ghost ? (
          <div className="kn-ghostbar">
            <p>{ghost.home ? T.homeHere : ghost.bp.name}<small>{ghostPlan && !ghostPlan.ok ? (ghostPlan.reason === 'outside' || !fitsHeight(ghost.bp, ghost.y) ? T.outside : T.lack) : T.planMove}</small></p>
            {ghostPlan && !ghostPlan.ok && ghostPlan.missing && <><LackList items={ghostPlan.missing} /><PlaceHint items={ghostPlan.missing} /></>}
            <div className="kn-ghostbar-act">
              <button type="button" className="kn-btn" onClick={() => setGhost(null)}>{T.quit}</button>
              <button type="button" className="kn-btn" onClick={() => { setGhost({ ...ghost, rot: (ghost.rot + 1) % 4 }); playCardFlip(); }}><KuniGlyph name="turn" size={18} />{T.turn}</button>
              <button type="button" className="kn-btn is-kin" data-kuni="build" disabled={!ghostOk} onClick={buildNow}>{T.build}</button>
            </div>
          </div>
        ) : far && !pit ? (
          <div className="kn-ghostbar se-bar">
            <p>{T.seaTap}</p>
            <div className="kn-ghostbar-act">
              <button type="button" className="kn-btn" onClick={() => go(nation.at)}>{T.seaBack}</button>
              <button type="button" className="kn-btn" onClick={() => openSea()}><KuniGlyph name="sea" size={20} />{T.seaShort}</button>
              {found && landOf2(found) && <button type="button" className="kn-btn is-kin" data-kuni="sea-visit" onClick={() => go(found)}><KuniGlyph name="walk" size={20} />{T.seaGo}</button>}
            </div>
          </div>
        ) : (
          <div className="kn-bottom">
            {mode === 'walk' && !sailing && <Hearts hp={hp} max={hpMax} />}
            {!sailing && <div className="kn-strip" role="listbox" aria-label={T.bag}>
              {!pit && <button type="button" role="option" aria-selected={tool === 'fish'} data-kuni="rod" className={`kn-slot is-rod ${tool === 'fish' ? 'is-on' : ''} ${sao ? '' : 'is-out'}`} onClick={fishTool} aria-label={T.fish}><img src={toolIcon('sao', Math.max(1, sao), plus.sao)} width={44} height={44} alt="" draggable={false} className="kn-item" /><span>{T.fish}</span><Cap k="R" /></button>}
              {nation.bar.map((k, i) => (
                <button key={i} type="button" role="option" aria-selected={slot === i && using === 'place'} data-kuni={`slot-${i}`} className={`kn-slot ${slot === i ? (using === 'place' ? 'is-on' : 'is-next') : ''} ${k && !nation.free && !TOOL_KEYS.has(k) && !countOf(nation.items, k) ? 'is-out' : ''}`} onClick={() => (k ? holdSlot(i) : (setSlot(i), setSheet('bag')))} title={k ? itemName(k) : undefined} aria-label={k ? itemName(k) : T.bag}>
                  {k && <ItemPic k={k} size={44} />}
                  {k && !TOOL_KEYS.has(k) && <b>{nation.free && BLOCK_BY_KEY.has(k) ? '∞' : bigNum(countOf(nation.items, k))}</b>}
                  {k && <span>{itemName(k)}</span>}
                  <Cap k={String(i + 1)} />
                </button>
              ))}
              {!pit && <button type="button" className="kn-slot is-bag" data-kuni="bag" onClick={() => setSheet('bag')}><Icon name="creel" size={26} /><span>{T.bag}</span><Cap k="E" /></button>}
            </div>}
            {sailing ? <div className="kn-tools">
              <button type="button" className="kn-tool" aria-pressed={tool === 'fish'} onClick={() => { if (tool === 'fish') { setTool('dig'); playCardFlip(); } else fishTool(); }}><KuniGlyph name="rod" />{T.fish}</button>
              <button type="button" className="kn-tool" onClick={() => openMugen('umi')}><KuniGlyph name="dive" />{T.umDive}</button>
              <button type="button" className="kn-tool" data-kuni="craft" onClick={() => setSheet('craft')}><KuniGlyph name="craft" />{T.craft}</button>
              <button type="button" className="kn-tool" data-kuni="walk" onClick={toggleWalk}><KuniGlyph name="bird" />{T.fly}</button>
              <button type="button" className={`kn-tool mg-strong ${canStrong ? 'is-ready' : ''}`} data-kuni="mugen" onClick={() => openMugen(mugenTab)}><KuniGlyph name="strong" />{T.strong}</button>
            </div> : pit ? <div className="kn-tools"><div className={`kn-seg ${food ? 'is-3' : ''}`}>{hands}{food && <button type="button" onClick={eat}><ItemPic k={pick} size={26} />{T.eat}</button>}</div></div> : <div className="kn-tools">
              <div className="kn-seg is-3">
                {hands}
                {food
                  ? <button type="button" data-kuni="place" onClick={eat}><ItemPic k={pick} size={26} />{T.eat}</button>
                  : <button type="button" data-kuni="place" aria-pressed={tool === 'place'} onClick={() => (def ? holdSlot(slot) : setSheet('bag'))}>{def ? <ItemPic k={pick} size={26} /> : <Icon name="block" size={22} />}{T.place}</button>}
              </div>
              <button type="button" className="kn-tool" data-kuni="craft" onClick={() => setSheet('craft')}><KuniGlyph name="craft" />{T.craft}<Cap k="C" /></button>
              <button type="button" className="kn-tool" data-kuni="plan" onClick={() => setSheet('plan')}><KuniGlyph name="plan" />{T.plan}<Cap k="B" /></button>
              <button type="button" className="kn-tool" data-kuni="walk" onClick={toggleWalk}><KuniGlyph name={mode === 'walk' ? 'bird' : 'walk'} />{mode === 'walk' ? T.fly : T.walk}<Cap k="V" /></button>
              <button type="button" className={`kn-tool mg-strong ${canStrong ? 'is-ready' : ''}`} data-kuni="mugen" onClick={() => openMugen(mugenTab)}><KuniGlyph name="strong" />{T.strong}<Cap k="G" /></button>
            </div>}
          </div>
        )}
      </div>
      {locked && !ghost && <i className={`kn-cross ${aim ? `is-${aim}` : ''}`} aria-hidden="true" />}
      {pcOnly && mode === 'walk' && !locked && !busy && !ghost && !cast && !offer && <p className={pit?.ruin || activeBug ? 'ky-grab av-grab' : 'ky-grab'}>{T.grab}</p>}
      {sleeping > 0 && <div key={`s${sleeping}`} className="kn-sleep font-brush" role="status"><span>{T.sleepy}</span></div>}
      {import.meta.env.DEV && <button type="button" className="kn-dev" onClick={e => { const s = useKuniStore.getState(); if (e.altKey) s.devKakera(); else if (e.shiftKey) s.devChapter(); else if (e.metaKey) s.devFish(); else { s.devGive(); say('DEV: +200', true); } }} onContextMenu={e => { e.preventDefault(); if (e.altKey) useKuniStore.getState().devSea(); else useKuniStore.getState().devTown(); }} title="押すと素材を200ずつ・Shift で つぎの章・Alt で かけら1000倍・Command で さかなの ずかん・右クリックで見本の町・Alt と右クリックで しまじま">DEV</button>}

      {sheet === 'craft' && <CraftSheet want={craftWant ?? (firstFish && !sao ? 'sao1' : firstDive && !kabuto ? 'kabuto1' : firstBoat && !fune ? 'fune' : asked?.at === 'craft' ? asked.pick : undefined)} onClose={() => { setSheet(null); setCraftWant(undefined); }} onMade={k => { if (k.startsWith('kabuto')) { setCraftWant(undefined); openMugen('umi'); return; } if (k.startsWith('sao')) { setSheet(null); setCraftWant(undefined); setTool('fish'); return; } if (TOOL_KEYS.has(k)) {
        // できたばかりの道具は、すぐ手に持つ
        if (k.startsWith('katana')) setTool('sword'); else { setGrip(k.slice(0, -1) as ToolKind); setTool('dig'); }
        say(kuniText.holding(itemName(k)), true);
        return;
      } if (BLOCK_BY_KEY.has(k)) { const i = useKuniStore.getState().nation?.bar.indexOf(k) ?? -1; if (i >= 0) setSlot(i); else useKuniStore.getState().setBar(slot, k); setTool('place');
        // さぎょうだい・かまどのように、ひとつ あれば いい物は、紙を とじて すぐ 置けるように する
        if (BLOCK_BY_KEY.get(k)?.use || asked?.pick === k) { setSheet(null); setCraftWant(undefined); say(kuniText.putIt(itemName(k), pc), true); }
      } }} />}
      {sheet === 'plan' && <PlanSheet big={asked?.at === 'plan' && !asked.pick} onClose={() => setSheet(null)} onPick={startPlan} onBook={() => setSheet('fish')} />}
      {sheet === 'fish' && <FishSheet onClose={() => setSheet(null)} />}
      {sheet === 'nation' && <NationSheet onPoint={() => setSheet('point')} onClose={() => setSheet(null)} />}
      {sheet === 'bag' && <BagSheet onClose={() => setSheet(null)} onPick={toBar} slot={slot} onSlot={setSlot} />}
      {sheet === 'adventure' && <AdventureSheet n={nation} land={land} bugs={bugs} onClose={() => setSheet(null)} onEnter={enterRuin}
        onHunt={id => { const c = bugs.find(b => b.id === id)?.cave; setHunt(id); setSheet(null); setMode('walk'); say(c ? EVENTS[c.event][0] : 'ホタルに ちかづこう', true); }}
        onMap={l => openSea(l ? [l.gx, l.gz] : null)} />}
      {sheet === 'mugen' && <MugenSheet tab={mugenTab} onTab={setMugenTab} inPit={!!pit} onClose={() => setSheet(null)} onSettle={() => startPlan(homeBlueprint(Math.max(1, homeLv), SEA), true)} onDive={dive} onSea={plunge} onKabuto={() => { setCraftWant('kabuto1'); setSheet('craft'); }} />}
      {sheet === 'keys' && <DousaSheet way={way} done={did[way].done} can={mine && !pit && !sailing && !riding} sea={depth > 0} onStart={startDousa} onClose={() => setSheet(null)} />}
      {sheet === 'sea' && <SeaSheet at={seaAt} onClose={() => { setSheet(null); setSeaAt(null); }} onPick={c => setSeaAt(c)} onFind={find} onGo={go} onGrow={grow} onTown={raise} onLink={connect} onFamily={family} onView={() => { setSheet(null); setMode('orbit'); engine.current?.overview(); }} />}
      {sheet === 'point' && <PointSheet onClose={() => setSheet(null)} />}
      {sheet === 'story' && <StorySheet tab={storyTab} onClose={() => setSheet(null)} />}

      {/* 知らせ: 別の端末の島・すごろくの素材・たからばこ・章が進んだ・段が上がった */}
      {notice ? (
        <Card onClose={() => useKuniStore.getState().clearNotice()}><p className="kn-card-p">{T[notice]}</p></Card>
      ) : intro ? (
        <ChapterCard to={0} gift={null} onClose={() => { setIntro(false); setMode('walk'); }} />
      ) : arrived ? (
        <Card onClose={() => useKuniStore.getState().clearArrived()}>
          {rested > 0 && <><p className="kn-card-p">{T.rested}</p><GiftList items={{ kakera: rested }} /></>}
          {greet && <><h3 className="font-brush">{T.greet}</h3><p className="kn-card-p">{linked ? T.greetHowHelp : T.greetHow}</p></>}
          {moved > 0 && <><h3 className="font-brush">{kuniText.moved(moved)}</h3><p className="kn-card-p">{T.movedHow}</p></>}
          {learnt.length > 0 && <><h3 className="font-brush">{T.learnt}</h3><p className="kn-card-p">{T.learntLead}</p><ul className="kn-newbp">{learnt.flatMap(k => TOWN_PLANS[k] ?? []).map(id => BLUEPRINTS.find(b => b.id === id)!).map(b => <li key={b.id}><img src={blueprintPicture(b)} alt="" draggable={false} />{b.name}</li>)}</ul></>}
          {Object.entries(arrived).some(([k, n]) => k !== 'kakera' || n > rested) && <>{!greet && <p className="kn-card-p">{T.arrived}</p>}<GiftList items={{ ...arrived, ...(arrived.kakera ? { kakera: arrived.kakera - rested } : {}) }} /></>}
        </Card>
      ) : ships ? (
        <Card onClose={() => useKuniStore.getState().clearShips()}>
          <p className="kn-card-p">{T.seaShips}</p>
          <div className="se-boat" aria-hidden="true"><KuniGlyph name="sea" size={54} /></div>
          <GiftList items={ships} />
        </Card>
      ) : friend ? (
        <Card onClose={() => setFriend(null)}>
          {land.folk && <img src={tilePicture(FOLKS[land.folk].face)} width={96} height={96} alt="" className="kn-kame" />}
          <h3 className="font-brush">{T.seaFriend}</h3>
          <p className="kn-card-p">{friend.name}<br />{T.seaFriendSub}</p>
          <GiftList items={friend.items} idea={3} />
        </Card>
      ) : nushi ? (
        <NushiCard got={nushi} onClose={() => { setNushi(null); opened([nushi]); }} />
      ) : relic ? (
        <div className="kn-over" role="dialog" aria-modal="true">
          <div className="kn-card washi-card av-win">
            <div className="av-medal"><Relic kind={land.kind} size={86} /></div>
            <h3 className="font-brush">{RUINS[land.kind].relic}</h3>
            <p className="kn-card-p">{relic.fresh ? 'あたらしい たからを みつけた！' : 'いせきを たんけんした！'} {relicCount(nation.log)}/{Object.keys(RUINS).length}</p>
            <GiftList items={relic.got} />
            {relic.fresh && RUIN_WORKS.filter(b => b.relics === relicCount(nation.log)).map(b => <p key={b.id} className="av-unlock"><img src={blueprintPicture(b)} alt="" width="60" />{b.name}の せっけいずが ひらいた！</p>)}
            <button type="button" className="kn-btn is-kin is-wide" onClick={() => leave(false)}>しまへ もどる</button>
            {!foundSecret(nation.log, land) && <button type="button" className="kn-btn is-wide" onClick={() => { setRelic(null); setRuinHint(true); }}>かくしべやを さがす</button>}
          </div>
        </div>
      ) : pitEnd ? (
        <PitEndCard end={pitEnd} onClose={() => setPitEnd(null)} onAgain={() => openMugen(pitEnd.sea ? 'umi' : 'ana')} onForge={() => openMugen('dougu')} />
      ) : loot ? (
        <Card onClose={() => setLoot(null)}>
          {loot.boss ? <><img src={tilePicture('face_ooni')} width={96} height={96} alt="" className="kn-kame" /><h3 className="font-brush">{T.bossWin}</h3><p className="kn-card-p">{T.bossWinSub}</p></> : <h3 className="font-brush">{T.chest}</h3>}
          <GiftList items={loot.items} idea={loot.idea} />
        </Card>
      ) : works === 0 && !cast && chapterUp ? (
        <ChapterCard to={chapterUp.to} gift={chaptersOf(nation)[chapterUp.to - 1]?.gift ?? null} onClose={() => { setHintId(null); useKuniStore.getState().clearChapterUp(); }} />
      ) : works === 0 && !cast && rankUp ? (
        <RankUp to={rankUp.to} onClose={() => useKuniStore.getState().clearRankUp()} />
      ) : null}
      {curtain && <Curtain {...curtain} />}
    </div>
  );
}

const FOLK_FIRST = ['ようこそ！', 'きみは だれ', 'おねがいが あるんだ', 'うみを こえて きたの'] as const;
const FOLK_LATER = ['また きてね', 'すきに たてて いいよ', 'なかよし だね', 'ここは いい しま'] as const;
const folkLine = (k: number, friend: boolean): string => (friend ? FOLK_LATER : FOLK_FIRST)[k % 4];

/** 手引きが指す木。島が変わったときだけ探し直す */
let waterMemo: { world: Uint8Array | null; at: [number, number, number] | null } = { world: null, at: null };
/** 手引きが指す、広場から いちばん近い水 */
function nearWater(world: Uint8Array): [number, number, number] | null {
  if (waterMemo.world !== world) waterMemo = { world, at: findWater(world) };
  return waterMemo.at;
}
let treeMemo: { stamp: number; world: Uint8Array | null; at: [number, number, number] | null } = { stamp: -1, world: null, at: null };
function nearTree(world: Uint8Array, stamp: number): [number, number, number] | null {
  if (treeMemo.world !== world || treeMemo.stamp !== stamp) treeMemo = { stamp, world, at: findTree(world) };
  return treeMemo.at;
}

/** data-kuni の付いた操作のまんなか（画面の外・隠れているときは null） */
function centerOf(name: string): { x: number; y: number } | null {
  const el = document.querySelector<HTMLElement>(`[data-kuni="${name}"]`);
  if (!el) return null;
  const b = el.getBoundingClientRect();
  if (!b.width || b.top > window.innerHeight - 10 || b.bottom < 0) return null;
  return { x: b.left + b.width / 2, y: b.top + b.height * 0.55 };
}

const HEART = 'M8 15 2.2 8.9A3.6 3.6 0 0 1 8 4.4a3.6 3.6 0 0 1 5.8 4.5Z';
/** げんき。ハート1つで 2 */
function Hearts({ hp, max }: { hp: number; max: number }) {
  return (
    <div className="kn-hearts" role="img" aria-label={`${hp}/${max}`}>
      {Array.from({ length: Math.ceil(max / 2) }, (_, k) => {
        const v = Math.max(0, Math.min(2, hp - k * 2));
        return (
          <svg key={k} viewBox="0 0 16 17" width={24} height={25} aria-hidden="true" className={hp <= 3 ? 'is-low' : ''}>
            <path d={HEART} fill="#3a2a2a" stroke="#fff7dc" strokeWidth="1.6" strokeLinejoin="round" />
            {v > 0 && <path d={HEART} fill="#e34a33" style={v === 1 ? { clipPath: 'inset(0 50% 0 0)' } : undefined} />}
          </svg>
        );
      })}
    </div>
  );
}

const GOAL = { foes: T.pitFoes, stones: T.pitStones, boss: T.pitBoss, shells: T.umShells, nushi: T.umNushi, relic: 'いせきの たから' } as const;
/** あなの中の上の札: もどる・なんかい・めあて・かけら */
function PitTop({ run, kakera, strong, onOut, onStrong, hint, toggle }: { run: PitRun; kakera: number; strong: boolean; onOut: () => void; onStrong: () => void; hint: boolean; toggle: () => void }) {
  const { pit, left, open } = run;
  const boss = isBossFloor(pit.floor) ? bossFace(pit.floor) : null;
  return (
    <div className="kn-top">
      <button type="button" className="kn-round" onClick={onOut} aria-label={T.pitOut}><KuniGlyph name="out" size={22} /><small>{T.pitOut}</small></button>
      {pit.ruin ? <RuinTop run={run} hint={hint} toggle={toggle} /> : <div className="mg-plate">
        <p className="mg-plate-floor"><b className="font-brush">{kuniText.floor(pit.floor)}</b><small>{pit.theme.name}</small></p>
        <p className={`mg-plate-goal ${open ? 'is-open' : ''}`} role="status">
          {open ? <KuniGlyph name="arrow" size={20} /> : boss ? <img src={boss} alt="" /> : pit.goal === 'stones' ? <ItemPic k="kakera" size={24} /> : <img src={tilePicture('face_oni')} alt="" />}
          <span>{open ? T.pitOpen : GOAL[pit.goal]}{!open && pit.goal === 'boss' && <small>{T.pitBossTip}</small>}</span>
          {!open && pit.goal !== 'boss' && <em key={left}>{kuniText.left(left)}</em>}
        </p>
      </div>}
      <div className="kn-side">
        <Kakera n={kakera} />
        <button type="button" className={`kn-round mg-strong ${strong ? 'is-ready' : ''}`} onClick={onStrong} aria-label={T.strong}><KuniGlyph name="strong" /><small>{T.strong}</small></button>
      </div>
    </div>
  );
}
/** つぎの かいへ落ちる幕 */
function Curtain({ floor, gain, sea, ruin }: { floor: number; gain: number; sea: boolean; ruin?: Land['kind'] }) {
  const boss = !sea && isBossFloor(floor) ? bossFace(floor) : null;
  const nushi = sea ? nushiOf(floor) : null;
  return (
    <div className={`mg-curtain ${sea ? 'is-sea' : ''}`} role="status">
      <i aria-hidden="true" />
      <p className="font-brush">{ruin ? 'ちかへ' : sea ? kuniText.depth(floor) : kuniText.floor(floor)}</p>
      <small>{ruin ? RUINS[ruin].name : (sea ? seaOf(floor) : themeOf(floor)).name}</small>
      {boss && <img src={boss} alt="" />}
      {nushi && <FishPic k={nushi} g={0} size={150} />}
      {gain > 0 && <Kakera n={gain} plus />}
    </div>
  );
}
function PitEndCard({ end, onClose, onAgain, onForge }: { end: PitEnd; onClose: () => void; onAgain: () => void; onForge: () => void }) {
  return (
    <div className="kn-over" role="dialog" aria-modal="true">
      <div className="kn-card washi-card mg-end">
        {end.record && <Stamp tone="shu" size={84} delay={250} tilt={-10}>{T.pitRecord}</Stamp>}
        <h3 className="font-brush">{end.faint ? (end.sea ? T.umFaint : T.pitFaint) : T.pitEnd}</h3>
        {end.sea && end.faint && <p className="kn-card-p">{T.umFaintSub}</p>}
        <p className={`mg-end-floor font-brush ${end.sea ? 'um-end' : ''}`}>{end.sea ? kuniText.depth(end.floor) : kuniText.floor(end.floor)}</p>
        <p className="kn-card-p">{T.pitGot}</p>
        <Kakera n={end.gained} plus />
        <button type="button" className="kn-btn is-kin is-wide" onClick={onForge}>{end.sea ? T.umForge : T.pitForge}</button>
        <div className="kn-pair"><button type="button" className="kn-btn" onClick={onClose}>{T.pitOut}</button><button type="button" className="kn-btn" onClick={onAgain}>{T.pitAgain}</button></div>
      </div>
    </div>
  );
}

function GiftList({ items, idea = 0 }: { items: Items; idea?: number }) {
  return <ul className="kn-gift">{Object.entries(items).filter(([, n]) => n > 0).map(([k, n]) => <li key={k}><ItemPic k={k} size={38} /><b>+{bigNum(n)}</b></li>)}{idea > 0 && <li><KuniGlyph name="idea" size={38} /><b>+{idea}</b></li>}</ul>;
}

function Card({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="kn-over" role="dialog" aria-modal="true">
      <div className="kn-card washi-card">
        {children}
        <button type="button" className="kn-btn is-kin is-wide" onClick={onClose}>{T.yay}</button>
      </div>
    </div>
  );
}

function RankUp({ to, onClose }: { to: number; onClose: () => void }) {
  const r = RANKS[to];
  return (
    <div className="kn-over is-rank" role="dialog" aria-modal="true" aria-label={kuniText.rankUp(r.name)}>
      <Confetti count={70} variant={to === TOP_RANK ? 'kin' : 'sakura'} mode="rain" />
      <div className="kn-card washi-card">
        <Stamp tone="shu" size={92} delay={200}>{'★'.repeat(Math.min(3, to))}</Stamp>
        <h3 className="font-brush">{kuniText.rankUp(r.name)}</h3>
        {Object.keys(r.gift).length > 0 && <><h4 className="kn-h4">{T.gift}</h4><GiftList items={addItems({}, r.gift)} /></>}
        {to === TOP_RANK && <p className="kn-card-p"><b>{T.free}</b><br />{T.freeSub}</p>}
        <button type="button" className="kn-btn is-kin is-wide" onClick={onClose}>{T.yay}</button>
      </div>
    </div>
  );
}

/** 歩くときの左の輪 */
/** 左下の丸。run なら、はしまで たおすと はしる（ふちが 金になる） */
function Stick({ onMove, run = false }: { onMove: (x: number, y: number, run: boolean) => void; run?: boolean }) {
  const knob = useRef<HTMLElement>(null);
  const active = useRef(false);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const R = b.width / 2;
    let x = (e.clientX - b.left - R) / (R * 0.7);
    let y = (e.clientY - b.top - R) / (R * 0.7);
    const l = Math.hypot(x, y);
    // はしの ほんの すこし内がわから はしる。いちど はしったら、すこし もどしても つづく
    const fast = run && -y / l > 0.3 && l > (e.currentTarget.classList.contains('is-run') ? 1.05 : 1.25);
    e.currentTarget.classList.toggle('is-run', fast);
    if (l > 1) { x /= l; y /= l; }
    const far = R * (fast ? 0.72 : 0.55);
    if (knob.current) knob.current.style.transform = `translate(${x * far}px, ${y * far}px)`;
    onMove(l < 0.18 ? 0 : x, l < 0.18 ? 0 : -y, fast);
  };
  const end = () => {
    active.current = false;
    if (knob.current) { knob.current.style.transform = ''; knob.current.parentElement?.classList.remove('is-run'); }
    onMove(0, 0, false);
  };
  return (
    <div
      className="kn-stick"
      data-kuni="stick"
      onPointerDown={e => { active.current = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 取れなくても動く */ } move(e); }}
      onPointerMove={e => { if (active.current) move(e); }}
      onPointerUp={end}
      onPointerCancel={end}
      aria-hidden="true"
    >
      <i ref={knob} />
    </div>
  );
}
