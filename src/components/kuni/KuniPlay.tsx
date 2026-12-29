// くにづくりの遊ぶ画面: 島（canvas）と、まわりの操作。島の中の見た目と動きは engine、島の中身は useKuniStore。
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BLOCK_BY_ID, BLOCK_BY_KEY, FOOD_BY_KEY, TOOL_KEYS, TOOL_KINDS, addItems, bestTier, countOf, itemName, maxCraft, toolKey } from '../../game/kuni/blocks';
import type { Items, ToolKind } from '../../game/kuni/blocks';
import { BLUEPRINTS, findSpot, fitsHeight, placeCells, planBuild, spotY } from '../../game/kuni/blueprints';
import { TOWN_PLANS } from '../../game/kuni/crew';
import type { Blueprint } from '../../game/kuni/blueprints';
import { D, SEA, W, ZONES, ZONE_NAMES, topOf } from '../../game/kuni/world';
import type { ZoneId } from '../../game/kuni/world';
import { RANKS, TOP_RANK, personLine, personName } from '../../game/kuni/nation';
import { chapterOf, chaptersOf, homeOpen } from '../../game/kuni/story';
import { display, visitors, waitTime } from '../../game/kuni/tsuri';
import type { BaitId, Fish } from '../../game/kuni/tsuri';
import { GLOWS } from '../../game/kuni/fishArt';
import { ANIMALS, HP_MAX, YOKAI, isBoss } from '../../game/kuni/creatures';
import { bigNum, clearKakera, forgeCost, hasPerk, homeCost, isBossFloor, maxHp, oreKakera } from '../../game/kuni/mugen';
import { homeBlueprint, homeFits } from '../../game/kuni/home';
import { themeOf } from '../../game/kuni/pit';
import { FOLKS, HOME, SIDES, canBuild, clouds, exploreCost, isFriend, landAt, landName, linkKey } from '../../game/kuni/sea';
import type { Land, Side } from '../../game/kuni/sea';

import { ISLES } from '../../game/kuni/isles';
import type { Nation } from '../../game/kuni/save';
import { canMake, digSeconds, findTree, findWater, hasPlace, homeBill, onKuniChange, seaOpen, useKuniStore, worldOf } from '../../store/useKuniStore';
import type { PitRun } from '../../store/useKuniStore';
import { kuniUid, readKuniCard, useKuniPocket } from '../../store/useKuniPocket';
import { useReducedMotion } from '../fx/useReducedMotion';
import { playBad, playBlockBreak, playBlockPlace, playBite, playBuild, playCardFlip, playCast, playCatch, playChime, playDigTick, playFanfare, playGood, playHanabi, playHook, playLineBreak, playMiss, playNibble, playOuch, playPoof, playReelTick, playSplash, playTaiko, playTension, playWhack } from '../../utils/sound';
import Confetti from '../fx/Confetti';
import Stamp from '../fx/Stamp';
import Icon from '../shared/Icon';
import FlagPic from './FlagPic';
import { KuniEngine } from './engine/engine';
import type { EngineEvents, LandLook, PitGuide, Tool, ViewMode } from './engine/engine';
import { SWIM_MAX } from './engine/aquarium';
import type { CastSpot, FishStep } from './engine/angler';
import { FishBar, FishPanel, FishSheet } from './KuniFish';
import type { CastState } from './KuniFish';
import { Kakera, MugenSheet } from './KuniMugen';
import { BagSheet, CraftSheet, ItemPic, LackList, NationSheet, PlaceHint, PlanSheet } from './KuniSheets';
import { ChapterCard, QuestList, StorySheet } from './KuniStory';
import type { StoryTab } from './KuniStory';
import KuniGlyph from './KuniGlyph';
import { FolkCard, SeaSheet, SeaTags } from './KuniSea';
import type { FamilyPick, SeaCell } from './KuniSea';
import { SaveMark } from './KuniSave';
import { blueprintPicture, bossFace, itemIcon, setMixIcons, tilePicture, toolIcon } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';
import type { MugenTab } from './kuniText';

type SheetId = 'craft' | 'plan' | 'nation' | 'bag' | 'story' | 'mugen' | 'sea' | 'fish' | null;
interface GhostState { bp: Blueprint; x: number; y: number; z: number; rot: number; /** じぶんの いえ（そざいは いらない） */ home?: boolean }
/** あなから もどったときの札 */
interface PitEnd { floor: number; gained: number; cleared: number; record: boolean; faint: boolean }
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
  const [far, setFar] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const [friend, setFriend] = useState<{ name: string; items: Items } | null>(null);
  const [riding, setRiding] = useState(false);
  const [tool, setTool] = useState<Tool>('dig');
  const [slot, setSlot] = useState(0);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const [night, setNight] = useState(false);
  const [sheet, setSheet] = useState<SheetId>(null);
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
  const [curtain, setCurtain] = useState<{ floor: number; gain: number } | null>(null);
  const [pitEnd, setPitEnd] = useState<PitEnd | null>(null);
  const [intro, setIntro] = useState(() => nation.chapter === 0 && Object.keys(nation.log).length === 0);

  const holder = useRef<HTMLDivElement>(null);
  const engine = useRef<KuniEngine | null>(null);
  const talkRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const heldRef = useRef<HTMLImageElement>(null);
  const numsRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const pendRef = useRef<{ fish: Fish; where: string; bait: BaitId } | null>(null);
  const spotRef = useRef<CastSpot | null>(null);
  const fightBox = useRef<HTMLDivElement>(null);
  const tickRef = useRef(0);
  /** 歩いて渡っているところか（そうでなければ、飛んでいく） */
  const walkedRef = useRef(false);
  const actRef = useRef(0);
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
  const card = !!notice || !!arrived || !!ships || !!loot || !!friend || !!pitEnd || intro || (works === 0 && !cast && (!!chapterUp || !!rankUp));
  const busy = card || !!sheet || !!curtain;

  const say = useCallback((text: string, good = false) => setTip({ id: ++gainId, text, good }), []);
  const showGain = useCallback((items: Items) => {
    const add = Object.entries(items).map(([key, n]) => ({ id: ++gainId, key, n }));
    setGains(g => [...g, ...add].slice(-5));
    window.setTimeout(() => setGains(g => g.filter(x => !add.some(a => a.id === x.id))), 1500);
  }, []);
  const swing = useCallback(() => {
    if (!reduced) heldRef.current?.animate([{ transform: 'none' }, { transform: 'translate(-46px, 18px) rotate(-38deg)' }, { transform: 'none' }], { duration: 230, easing: 'ease-out' });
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
      onUse: h => ev.current?.onUse(h) ?? false,
      onSwing: () => ev.current?.onSwing(),
      onWalker: (k, kind) => ev.current?.onWalker(k, kind),
      onPet: (kind, gives) => ev.current?.onPet(kind, gives),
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
    if (import.meta.env.DEV) (window as unknown as { __kuni?: unknown }).__kuni = { engine: e, store: useKuniStore, zones: ZONES, works: BLUEPRINTS, findSpot };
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
  useEffect(() => { engine.current?.setMode(mode); }, [mode]);
  useEffect(() => { engine.current?.setPaused(busy); }, [busy]);
  useEffect(() => { engine.current?.setTool(pit ? 'dig' : tool); }, [tool, pit]);
  useEffect(() => { engine.current?.setBed(nation.bedAt === nation.at ? nation.bed : null); }, [nation.bed, nation.bedAt, nation.at]);
  // 島を見つけた・つないだ・よその島が読めたとき
  const { lands, links } = nation;
  useEffect(() => { const n = useKuniStore.getState().nation; if (engine.current && n) { sendSea(engine.current, n); sendPeople(engine.current); } }, [lands, links, isleSeq]);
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
  useEffect(() => { engine.current?.setTankFish(display(tsuri, SWIM_MAX).map(f => ({ ...f, cm: tsuri.book[f.k][1] }))); }, [tsuri, reduced]);
  useEffect(() => { engine.current?.setRod(tool === 'fish' && !pit ? sao : 0); }, [tool, pit, sao, cast]);
  const bossGone = (nation.log['win:ooni'] ?? 0) > 0;
  useEffect(() => { engine.current?.setRule(nation.yokai, nation.chapter, !bossGone); }, [nation.yokai, nation.chapter, bossGone]);
  const katana = bestTier(nation.items, 'katana');
  const { plus } = nation.mugen;
  const torch = TORCHES.has(pick) && (nation.free || countOf(nation.items, pick) > 0);
  useEffect(() => {
    engine.current?.setHands(katana, torch, plus.katana, { sweep: hasPerk('katana', plus.katana, 'sweep'), crit: hasPerk('katana', plus.katana, 'crit'), drain: hasPerk('katana', plus.katana, 'drain') });
  }, [katana, torch, plus.katana]);
  useEffect(() => { engine.current?.setMixes(nation.mugen.mix); }, [nation.mugen.mix]);
  const homeLv = nation.mugen.home?.lv ?? 0;
  useEffect(() => { engine.current?.setBody(hpMax, homeLv); }, [hpMax, homeLv]);

  // ===== むげんの あな =====
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    guideRef.current = { at: 0, v: null };
    if (pit && pitLight) { setMode('walk'); e.enterPit(pit, pitLight); } else if (e.inPit()) e.leavePit(faintRef.current);
  }, [pit, pitLight]);
  useEffect(() => {
    if (!pitOpen) return;
    engine.current?.openPit();
    guideRef.current.at = 0;
    playFanfare();
    setBanner({ id: ++gainId, text: T.pitOpened });
  }, [pitOpen, pit]);
  useEffect(() => () => { curtainRef.current.forEach(clearTimeout); curtainRef.current = []; }, []);
  /** 幕をおろして、その間に つぎの かいへ入れかえる */
  const drop = (floor: number, gain: number, act: () => void) => {
    if (curtainRef.current.length) return;
    setSheet(null);
    setGhost(null);
    setPitEnd(null);
    setCurtain({ floor, gain });
    playPoof();
    curtainRef.current = [
      window.setTimeout(act, CURTAIN.swap),
      window.setTimeout(() => { curtainRef.current = []; setCurtain(null); }, CURTAIN.open),
    ];
  };
  const dive = (floor: number) => drop(floor, 0, () => useKuniStore.getState().enterPit(floor));
  const leave = (faint: boolean) => {
    const r = useKuniStore.getState().pit;
    if (!r || curtainRef.current.length) return;
    faintRef.current = faint;
    setSheet(null);
    setPitEnd({ floor: r.pit.floor, gained: r.gained, cleared: r.cleared, record: r.pit.floor > r.best0, faint });
    useKuniStore.getState().leavePit();
    if (r.gained > 0) playGood();
  };

  // 見本（せっけいず）と、いま建てられるか
  const ghostPlan = !ghost ? null : ghost.home ? { ok: homeFits(nation.world, { lv: Math.max(1, homeLv), x: ghost.x, y: ghost.y, z: ghost.z, rot: ghost.rot }), reason: 'outside' as const, missing: undefined } : planBuild(nation.world, nation.items, ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot, nation.free, r => !census || hasPlace(nation, census, r));
  const ghostOk = !!ghostPlan?.ok;
  useEffect(() => {
    engine.current?.setGhost(ghost ? placeCells(ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot) : null, ghostOk);
  }, [ghost, ghostOk]);

  const choose = (i: number) => {
    setSlot(i);
    const k = nation.bar[i] ?? '';
    if (BLOCK_BY_KEY.has(k)) setTool('place'); else if (TOOL_KEYS.has(k)) setTool(k.startsWith('sao') ? 'fish' : 'dig');
    playCardFlip();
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
  const asked = open.find(q => q.id === hintId) ?? (nation.chapter < GUIDED ? open[0] : undefined);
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
  const cloudOn = !!seaAt && !landAt(nation.lands, seaAt[0], seaAt[1]);
  const want: string | null = found && far && !sheet && !quiet ? 'sea-visit'
    : firstSea && (!sheet || sheet === 'sea') ? (!sheet ? 'sea' : cloudOn ? 'sea-find' : 'sea-cloud')
    : cast ? null
    : pit && !quiet && !sheet && !curtain ? 'pit' : pit || quiet ? null
    : firstFish && (!sheet || (sheet === 'craft' && !sao)) ? (sheet ? 'craft-sao1' : tool === 'fish' && sao ? 'water' : 'rod')
    : firstForge && (!sheet || sheet === 'mugen') ? (sheet ? `forge-${firstForge}` : 'mugen')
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
      else if (mode === 'orbit') at = e.project(SPOT[0] + 0.5, topOf(nation.world, SPOT[0], SPOT[1]) + 1, SPOT[1] + 0.5);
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
      if (g.v && (g.v.what === 'exit' ? g.v.steps > 1 : g.v.steps > 5)) {
        to = e.pointer(g.v.p[0] + 0.5, g.v.p[1] + 1.3, g.v.p[2] + 0.5, 74);
        const n = arrow.querySelector('small');
        if (n) n.textContent = kuniText.steps(g.v.steps);
      }
    } else if (want === 'water') {
      const p = nearWater(nation.world);
      if (p && mode === 'orbit') at = e.project(p[0] + 0.5, SEA, p[2] + 0.5);
      if (p && !at) to = e.pointer(p[0] + 0.5, SEA + 0.6, p[2] + 0.5, 74);
      const n = arrow.querySelector('small');
      if (n) n.textContent = '';
    } else if (want) at = centerOf(want);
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
  const handlers: EngineEvents = {
    dig: h => { const s = st(); if (!s.pit && !mine) return null; return s.pit ? s.pitDigTime(h.x, h.y, h.z) : s.nation ? digSeconds(s.nation, h.x, h.y, h.z) : null; },
    onDigTick: h => { playDigTick(hardness(h.b)); swing(); },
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
    },
    onHard: h => {
      const d = BLOCK_BY_ID[h.b];
      playBad();
      swing();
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
      if (ghost) {
        const x = h.x + h.nx;
        const z = h.z + h.nz;
        const y = spotY(ghost.bp, Math.max(SEA, h.ny === 1 ? h.y + 1 : h.y));
        setGhost({ ...ghost, x, y, z, bp: ghost.home ? homeBlueprint(Math.max(1, homeLv), y) : ghost.bp });
        playCardFlip();
        return;
      }
      if (food) { eat(); return; }
      if (!def) { playBad(); say(T.choose); return; }
      if (!n.free && countOf(n.items, pick) <= 0) { playBad(); say(T.empty); return; }
      const here = BLOCK_BY_ID[h.b];
      const soft = here?.shape === 'cross' || here?.shape === 'liquid';
      const [x, y, z] = soft ? [h.x, h.y, h.z] : [h.x + h.nx, h.y + h.ny, h.z + h.nz];
      if (def.solid > 0 && e.blocksMe(x, y, z)) return;
      if (st().place(x, y, z, pick)) {
        playBlockPlace(hardness(def.id));
        e.flash(x, y, z);
        swing();
      } else { playBad(); say(T.cannot); }
    },
    onUse: h => {
      const use = BLOCK_BY_ID[h.b]?.use;
      const e = engine.current;
      if (!use || !e) return false;
      if (st().pit) {
        const got = use === 'chest' ? st().pitChest(h.x, h.y, h.z) : null;
        if (!got) return false;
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
    onSwing: swing,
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
    onDrop: () => { const r = st().pit; if (r) drop(r.pit.floor + 1, clearKakera(r.pit.floor), () => { useKuniStore.getState().pitNext(); }); },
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
    onFrame,
  };
  useEffect(() => { ev.current = handlers; });

  // ===== 時間で消える物 =====
  const fishing = !!cast;
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 2600); return () => clearTimeout(t); }, [tip]);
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

  // ===== キーとホイール（パソコン） =====
  useEffect(() => {
    if (busy) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input,textarea')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= nation.bar.length) { setSlot(n - 1); if (BLOCK_BY_KEY.has(nation.bar[n - 1])) setTool('place'); }
      else if (e.key === 'e') setSheet('bag');
      else if (e.key === 'c') setSheet('craft');
    };
    const wheel = (e: WheelEvent) => {
      if (mode !== 'walk' || Math.abs(e.deltaY) < 4) return;
      const d = Math.sign(e.deltaY);
      setSlot(s => (s + d + nation.bar.length) % nation.bar.length);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('wheel', wheel, { passive: true });
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('wheel', wheel); };
  }, [busy, mode, nation.bar]);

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
  const toBar = (key: string) => {
    useKuniStore.getState().setBar(slot, key);
    if (BLOCK_BY_KEY.has(key)) setTool('place');
    playCardFlip();
  };
  const toggleWalk = () => { setGhost(null); setMode(m => (m === 'walk' ? 'orbit' : 'walk')); playCardFlip(); };
  const openStory = (tab: StoryTab) => { setStoryTab(tab); setSheet('story'); };

  // 手に持っている物の絵: ほるときは、さいごに使った道具
  const handTool = TOOL_KINDS.filter(k => k !== 'sao').map(k => ({ k, t: bestTier(nation.items, k) })).find(v => v.t > 0);
  // あなの中では、めあてに合う道具を持つ
  const pitTool: ToolKind = pit && pit.goal !== 'stones' && katana ? 'katana' : 'tsuru';
  const heldKey = pit ? (bestTier(nation.items, pitTool) ? toolKey(pitTool, bestTier(nation.items, pitTool)) : '') : tool === 'fish' ? '' : tool === 'dig' || !pick || TOOL_KEYS.has(pick) ? (handTool ? toolKey(handTool.k, handTool.t) : '') : nation.free || countOf(nation.items, pick) > 0 ? pick : '';

  const heldTool = TOOL_KEYS.has(heldKey) ? (heldKey.slice(0, -1) as ToolKind) : null;
  const openMugen = (tab: MugenTab) => { setMugenTab(tab); setPitEnd(null); setSheet('mugen'); };

  return (
    <div className={`kn-play ${pit ? 'is-pit' : ''} ${mode === 'walk' ? 'is-walk' : ''} ${night ? 'is-night' : ''}`}>
      <div ref={holder} className="kn-stage" />
      {hurt > 0 && <i key={`h${hurt}`} className="kn-hurt" aria-hidden="true" />}
      {mode === 'walk' && heldKey && !ghost && <img ref={heldRef} src={heldTool ? toolIcon(heldTool, Number(heldKey.slice(-1)), plus[heldTool]) : itemIcon(heldKey)} alt="" className={`kn-held ${TOOL_KEYS.has(heldKey) ? 'is-tool' : ''}`} draggable={false} />}

      {/* 上: もどる・くにの札・おはなし（あなの中では、かいの札と めあて） */}
      {run ? <PitTop run={run} kakera={kakera} strong={canStrong} onOut={() => leave(false)} onStrong={() => openMugen('dougu')} /> : <div className="kn-top">
        <button type="button" className="kn-round" onClick={onClose} aria-label={T.back}><Icon name="home" size={22} /><small>{T.back}</small></button>
        <div className="kn-plate-wrap">
          <button type="button" className="kn-plate" onClick={() => setSheet('nation')}>
            <FlagPic flag={nation.flag} />
            <span className="kn-plate-body"><b>{away ? landName(land, nation.lands, nation.name) : nation.name}</b><small><em>{RANKS[nation.rank].name}</em><Icon name="users" size={13} />{census?.people ?? 0}</small></span>
            <SaveMark />
          </button>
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
          <button type="button" className="kn-round" onClick={() => { useKuniStore.getState().undo(); playCardFlip(); }} disabled={!undoCount} aria-label={T.undo}><KuniGlyph name="undo" /><small>{T.undo}</small></button>
          <button type="button" className={`kn-round ${firstSea ? 'se-ready' : ''}`} data-kuni="sea" onClick={() => openSea()} aria-label={T.sea}><KuniGlyph name="sea" /><small>{T.seaShort}</small></button>
          <button type="button" className="kn-round" onClick={() => openStory('story')} aria-label={T.story}><KuniGlyph name="story" /><small>{T.story}</small></button>
          {mode === 'orbit' && <button type="button" className="kn-round" onClick={() => engine.current?.setNight(!night)} aria-pressed={night} aria-label={night ? T.day : T.night}><KuniGlyph name={night ? 'sun' : 'moon'} /><small>{night ? T.day : T.night}</small></button>}
          {mode === 'orbit' && <button type="button" className="kn-round" onClick={() => { engine.current?.resetView(); setFound(null); }} aria-label={T.view}><KuniGlyph name="view" /><small>{T.view}</small></button>}
        </div>}
      </div>}

      {far && !run && !ghost && <div ref={tagsRef} className="se-tags"><SeaTags n={nation} onPick={go} /></div>}
      <div ref={arrowRef} className="kn-arrow" aria-hidden="true" style={{ visibility: 'hidden' }}><span><KuniGlyph name="arrow" size={40} /></span><small /></div>
      {/* 下から出る紙は body に描かれるので、指も外に出して、紙の上のボタンも指せるようにする */}
      {createPortal(<div ref={handRef} className="kn-hand" aria-hidden="true" style={{ visibility: 'hidden' }}><i /><KuniGlyph name="hand" size={44} /></div>, document.body)}

      {talk && <div ref={talkRef} className="kn-talk" style={{ visibility: 'hidden' }} role="status"><span>{talk.text}</span></div>}
      <ul className="kn-gains" aria-live="polite">{gains.map(g => <li key={g.id}><ItemPic k={g.key} size={30} />+{bigNum(g.n)}</li>)}</ul>
      <div ref={numsRef} className="mg-nums" aria-hidden="true" />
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
        {mode === 'walk' && !riding && !cast && (
          <div className="kn-pad">
            <Stick onMove={(x, y) => engine.current?.setStick(x, y)} />
            <button type="button" className="kn-jump" onPointerDown={() => engine.current?.hop(true)} onPointerUp={() => engine.current?.hop(false)} onPointerCancel={() => engine.current?.hop(false)} onPointerLeave={() => engine.current?.hop(false)}>{T.jump}</button>
          </div>
        )}
        {tip && <p key={tip.id} className={`kn-tip ${tip.good ? 'is-good' : ''}`} role="status">{tip.text}</p>}
        {(asked || firstSea || firstFish) && !quiet && !ghost && !tip && !pit && !far && !cast && (tool !== 'fish' || !tsuri.n) && isFriend(land) && !land.uid && !(tool === 'fish' && sao > 0) && (
          <div className="kn-lesson" role="status">
            <span className="kn-lesson-t">{firstSea ? T.seaLesson : firstFish ? (sao ? T.fiLesson2 : T.fiLesson) : asked?.text}<small>{firstSea ? T.seaLessonHow : firstFish ? T.fiLessonHow : asked?.how}</small></span>
          </div>
        )}
        {!mine && !pit && !far && !tip && !quiet && tool !== 'fish' && <p className="se-look"><Icon name="info" size={16} />{land.uid ? T.seaFamilyLook : T.seaNeedFriend}</p>}
        {tool === 'fish' && sao > 0 && !cast && !ghost && !far && !pit && <FishBar bait={bait} onBait={setBait} onBook={() => setSheet('fish')} />}
        {cast ? (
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
            {mode === 'walk' && <Hearts hp={hp} max={hpMax} />}
            <div className="kn-strip" role="listbox" aria-label={T.bag}>
              {!pit && <button type="button" role="option" aria-selected={tool === 'fish'} data-kuni="rod" className={`kn-slot is-rod ${tool === 'fish' ? 'is-on' : ''} ${sao ? '' : 'is-out'}`} onClick={fishTool} aria-label={T.fish}><img src={toolIcon('sao', Math.max(1, sao), plus.sao)} width={44} height={44} alt="" draggable={false} className="kn-item" /><span>{T.fish}</span></button>}
              {nation.bar.map((k, i) => (
                <button key={i} type="button" role="option" aria-selected={slot === i && tool !== 'fish'} data-kuni={`slot-${i}`} className={`kn-slot ${slot === i && tool !== 'fish' ? 'is-on' : ''} ${k && !nation.free && !TOOL_KEYS.has(k) && !countOf(nation.items, k) ? 'is-out' : ''}`} onClick={() => (k ? choose(i) : (setSlot(i), setSheet('bag')))} title={k ? itemName(k) : undefined} aria-label={k ? itemName(k) : T.bag}>
                  {k && <ItemPic k={k} size={44} />}
                  {k && !TOOL_KEYS.has(k) && <b>{nation.free && BLOCK_BY_KEY.has(k) ? '∞' : bigNum(countOf(nation.items, k))}</b>}
                  {k && <span>{itemName(k)}</span>}
                </button>
              ))}
              {!pit && <button type="button" className="kn-slot is-bag" data-kuni="bag" onClick={() => setSheet('bag')}><Icon name="creel" size={26} /><span>{T.bag}</span></button>}
            </div>
            {pit ? food && <div className="kn-tools"><button type="button" className="kn-tool" onClick={eat}><ItemPic k={pick} size={26} />{T.eat}</button></div> : <div className="kn-tools">
              <div className="kn-seg">
                <button type="button" data-kuni="dig" aria-pressed={tool === 'dig'} onClick={() => setTool('dig')}><KuniGlyph name="pick" />{T.dig}</button>
                {food
                  ? <button type="button" data-kuni="place" onClick={eat}><ItemPic k={pick} size={26} />{T.eat}</button>
                  : <button type="button" data-kuni="place" aria-pressed={tool === 'place'} onClick={() => (def ? setTool('place') : setSheet('bag'))}>{def ? <ItemPic k={pick} size={26} /> : <Icon name="block" size={22} />}{T.place}</button>}
              </div>
              <button type="button" className="kn-tool" data-kuni="craft" onClick={() => setSheet('craft')}><KuniGlyph name="craft" />{T.craft}</button>
              <button type="button" className="kn-tool" data-kuni="plan" onClick={() => setSheet('plan')}><KuniGlyph name="plan" />{T.plan}</button>
              <button type="button" className="kn-tool" data-kuni="walk" onClick={toggleWalk}><KuniGlyph name={mode === 'walk' ? 'bird' : 'walk'} />{mode === 'walk' ? T.fly : T.walk}</button>
              <button type="button" className={`kn-tool mg-strong ${canStrong ? 'is-ready' : ''}`} data-kuni="mugen" onClick={() => openMugen(mugenTab)}><KuniGlyph name="strong" />{T.strong}</button>
            </div>}
          </div>
        )}
      </div>
      {locked && <i className="kn-cross" aria-hidden="true" />}
      {sleeping > 0 && <div key={`s${sleeping}`} className="kn-sleep font-brush" role="status"><span>{T.sleepy}</span></div>}
      {import.meta.env.DEV && <button type="button" className="kn-dev" onClick={e => { const s = useKuniStore.getState(); if (e.altKey) s.devKakera(); else if (e.shiftKey) s.devChapter(); else if (e.metaKey) s.devFish(); else { s.devGive(); say('DEV: +200', true); } }} onContextMenu={e => { e.preventDefault(); if (e.altKey) useKuniStore.getState().devSea(); else useKuniStore.getState().devTown(); }} title="押すと素材を200ずつ・Shift で つぎの章・Alt で かけら1000倍・Command で さかなの ずかん・右クリックで見本の町・Alt と右クリックで しまじま">DEV</button>}

      {sheet === 'craft' && <CraftSheet want={craftWant ?? (firstFish && !sao ? 'sao1' : asked?.at === 'craft' ? asked.pick : undefined)} onClose={() => { setSheet(null); setCraftWant(undefined); }} onMade={k => { if (k.startsWith('sao')) { setSheet(null); setCraftWant(undefined); setTool('fish'); return; } if (BLOCK_BY_KEY.has(k)) { const i = useKuniStore.getState().nation?.bar.indexOf(k) ?? -1; if (i >= 0) setSlot(i); else useKuniStore.getState().setBar(slot, k); } }} />}
      {sheet === 'plan' && <PlanSheet big={asked?.at === 'plan' && !asked.pick} onClose={() => setSheet(null)} onPick={startPlan} onBook={() => setSheet('fish')} />}
      {sheet === 'fish' && <FishSheet onClose={() => setSheet(null)} />}
      {sheet === 'nation' && <NationSheet onClose={() => setSheet(null)} />}
      {sheet === 'bag' && <BagSheet onClose={() => setSheet(null)} onPick={toBar} slot={slot} onSlot={setSlot} />}
      {sheet === 'mugen' && <MugenSheet tab={mugenTab} onTab={setMugenTab} inPit={!!pit} onClose={() => setSheet(null)} onSettle={() => startPlan(homeBlueprint(Math.max(1, homeLv), SEA), true)} onDive={dive} />}
      {sheet === 'sea' && <SeaSheet at={seaAt} onClose={() => { setSheet(null); setSeaAt(null); }} onPick={c => setSeaAt(c)} onFind={find} onGo={go} onGrow={grow} onTown={raise} onLink={connect} onFamily={family} onView={() => { setSheet(null); setMode('orbit'); engine.current?.overview(); }} />}
      {sheet === 'story' && <StorySheet tab={storyTab} onClose={() => setSheet(null)} />}

      {/* 知らせ: 別の端末の島・すごろくの素材・たからばこ・章が進んだ・段が上がった */}
      {notice ? (
        <Card onClose={() => useKuniStore.getState().clearNotice()}><p className="kn-card-p">{T[notice]}</p></Card>
      ) : intro ? (
        <ChapterCard to={0} gift={null} onClose={() => { setIntro(false); setMode('walk'); }} />
      ) : arrived ? (
        <Card onClose={() => useKuniStore.getState().clearArrived()}>
          {rested > 0 && <><p className="kn-card-p">{T.rested}</p><GiftList items={{ kakera: rested }} /></>}
          {greet && <><h3 className="font-brush">{T.greet}</h3><p className="kn-card-p">{T.greetHow}</p></>}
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
      ) : pitEnd ? (
        <PitEndCard end={pitEnd} onClose={() => setPitEnd(null)} onAgain={() => openMugen('ana')} onForge={() => openMugen('dougu')} />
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

const GOAL = { foes: T.pitFoes, stones: T.pitStones, boss: T.pitBoss } as const;
/** あなの中の上の札: もどる・なんかい・めあて・かけら */
function PitTop({ run, kakera, strong, onOut, onStrong }: { run: PitRun; kakera: number; strong: boolean; onOut: () => void; onStrong: () => void }) {
  const { pit, left, open } = run;
  const boss = isBossFloor(pit.floor) ? bossFace(pit.floor) : null;
  return (
    <div className="kn-top">
      <button type="button" className="kn-round" onClick={onOut} aria-label={T.pitOut}><KuniGlyph name="out" size={22} /><small>{T.pitOut}</small></button>
      <div className="mg-plate">
        <p className="mg-plate-floor"><b className="font-brush">{kuniText.floor(pit.floor)}</b><small>{pit.theme.name}</small></p>
        <p className={`mg-plate-goal ${open ? 'is-open' : ''}`} role="status">
          {open ? <KuniGlyph name="arrow" size={20} /> : boss ? <img src={boss} alt="" /> : pit.goal === 'stones' ? <ItemPic k="kakera" size={24} /> : <img src={tilePicture('face_oni')} alt="" />}
          <span>{open ? T.pitOpen : GOAL[pit.goal]}{!open && pit.goal === 'boss' && <small>{T.pitBossTip}</small>}</span>
          {!open && pit.goal !== 'boss' && <em key={left}>{kuniText.left(left)}</em>}
        </p>
      </div>
      <div className="kn-side">
        <Kakera n={kakera} />
        <button type="button" className={`kn-round mg-strong ${strong ? 'is-ready' : ''}`} onClick={onStrong} aria-label={T.strong}><KuniGlyph name="strong" /><small>{T.strong}</small></button>
      </div>
    </div>
  );
}
/** つぎの かいへ落ちる幕 */
function Curtain({ floor, gain }: { floor: number; gain: number }) {
  const boss = isBossFloor(floor) ? bossFace(floor) : null;
  return (
    <div className="mg-curtain" role="status">
      <i aria-hidden="true" />
      <p className="font-brush">{kuniText.floor(floor)}</p>
      <small>{themeOf(floor).name}</small>
      {boss && <img src={boss} alt="" />}
      {gain > 0 && <Kakera n={gain} plus />}
    </div>
  );
}
function PitEndCard({ end, onClose, onAgain, onForge }: { end: PitEnd; onClose: () => void; onAgain: () => void; onForge: () => void }) {
  return (
    <div className="kn-over" role="dialog" aria-modal="true">
      <div className="kn-card washi-card mg-end">
        {end.record && <Stamp tone="shu" size={84} delay={250} tilt={-10}>{T.pitRecord}</Stamp>}
        <h3 className="font-brush">{end.faint ? T.pitFaint : T.pitEnd}</h3>
        <p className="mg-end-floor font-brush">{kuniText.floor(end.floor)}</p>
        <p className="kn-card-p">{T.pitGot}</p>
        <Kakera n={end.gained} plus />
        <button type="button" className="kn-btn is-kin is-wide" onClick={onForge}>{T.pitForge}</button>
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
function Stick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const knob = useRef<HTMLElement>(null);
  const active = useRef(false);
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const R = b.width / 2;
    let x = (e.clientX - b.left - R) / (R * 0.7);
    let y = (e.clientY - b.top - R) / (R * 0.7);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (knob.current) knob.current.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
    onMove(l < 0.18 ? 0 : x, l < 0.18 ? 0 : -y);
  };
  const end = () => {
    active.current = false;
    if (knob.current) knob.current.style.transform = '';
    onMove(0, 0);
  };
  return (
    <div
      className="kn-stick"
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
