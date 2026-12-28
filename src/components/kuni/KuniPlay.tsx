// くにづくりの遊ぶ画面: 島（canvas）と、まわりの操作。島の中の見た目と動きは engine、島の中身は useKuniStore。
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BLOCK_BY_ID, BLOCK_BY_KEY, FOOD_BY_KEY, TOOL_KEYS, addItems, bestTier, countOf, itemName, toolKey } from '../../game/kuni/blocks';
import type { Items, ToolKind } from '../../game/kuni/blocks';
import { findSpot, fitsHeight, placeCells, planBuild, spotY } from '../../game/kuni/blueprints';
import type { Blueprint } from '../../game/kuni/blueprints';
import { SEA, ZONES, ZONE_NAMES, topOf } from '../../game/kuni/world';
import type { ZoneId } from '../../game/kuni/world';
import { RANKS, TOP_RANK, personLine, personName } from '../../game/kuni/nation';
import { CHAPTERS, chapterOf } from '../../game/kuni/story';
import { ANIMALS, HP_MAX, YOKAI } from '../../game/kuni/creatures';
import { digSeconds, findTree, onKuniChange, useKuniStore } from '../../store/useKuniStore';
import { useKuniPocket } from '../../store/useKuniPocket';
import { useReducedMotion } from '../fx/useReducedMotion';
import { playBad, playBlockBreak, playBlockPlace, playBuild, playCardFlip, playChime, playDigTick, playFanfare, playGood, playHanabi, playOuch, playPoof, playTaiko, playWhack } from '../../utils/sound';
import Confetti from '../fx/Confetti';
import Stamp from '../fx/Stamp';
import Icon from '../shared/Icon';
import FlagPic from './FlagPic';
import { KuniEngine } from './engine/engine';
import type { EngineEvents, Tool, ViewMode } from './engine/engine';
import { BagSheet, CraftSheet, ItemPic, LackList, NationSheet, PlanSheet } from './KuniSheets';
import { ChapterCard, QuestList, StorySheet } from './KuniStory';
import type { StoryTab } from './KuniStory';
import KuniGlyph from './KuniGlyph';
import { itemIcon, tilePicture } from './engine/icons';
import { KUNI_TEXT as T, kuniText } from './kuniText';

type SheetId = 'craft' | 'plan' | 'nation' | 'bag' | 'story' | null;
interface GhostState { bp: Blueprint; x: number; y: number; z: number; rot: number }
interface Gain { id: number; key: string; n: number }
interface Talk { k: number; kind: 'person' | 'cat'; text: string }
/** 画面の中央に少しだけ出す大きな文 */
interface Banner { id: number; text: string; sub?: string }

/** 置く・こわす音の高さ（かたい物ほど高い） */
const HARD: Record<string, number> = { ishigaki: 0.9, tetsu_b: 1, kin_b: 1, kawara: 0.8, glass: 1, tsuchi: 0.1, kusa: 0.1, suna: 0.15, happa: 0.3, sakura: 0.3, yuki: 0.2, ita: 0.5, maruta: 0.45, mizu: 0.05 };
const hardness = (id: number) => { const d = BLOCK_BY_ID[id]; return HARD[d?.key ?? ''] ?? (d?.by === 'tsuru' ? 0.9 : d?.by === 'suki' ? 0.15 : 0.5); };
/** 手引きの指を、いつも出しておく章（その後は、おねがいを押したときだけ） */
const GUIDED = 2;
const TORCHES = new Set(['taimatsu', 'chochin', 'andon', 'toro', 'hikari_b', 'hikari_kinoko']);
let gainId = 0;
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
  const notice = useKuniStore(s => s.notice);
  const reduced = useReducedMotion();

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
  const [intro, setIntro] = useState(() => nation.chapter === 0 && Object.keys(nation.log).length === 0);

  const holder = useRef<HTMLDivElement>(null);
  const engine = useRef<KuniEngine | null>(null);
  const talkRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);
  const heldRef = useRef<HTMLImageElement>(null);
  /** engine からの知らせの受け手。毎回いちばん新しい中身を呼ぶ */
  const ev = useRef<EngineEvents | null>(null);

  const pick = nation.bar[slot] ?? '';
  const def = BLOCK_BY_KEY.get(pick);
  const food = FOOD_BY_KEY.has(pick);
  const card = !!notice || !!arrived || !!loot || intro || (works === 0 && (!!chapterUp || !!rankUp));
  const busy = card || !!sheet;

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
      onStrike: (kind, won) => ev.current?.onStrike(kind, won),
      onHp: (v, bad) => ev.current?.onHp(v, bad),
      onFaint: () => ev.current?.onFaint(),
      onZone: z => ev.current?.onZone(z),
      onMorning: () => ev.current?.onMorning(),
      onNight: v => ev.current?.onNight(v),
      onWorks: v => ev.current?.onWorks(v),
      onFrame: () => ev.current?.onFrame(),
    }, reduced);
    engine.current = e;
    const start = () => {
      const s = useKuniStore.getState();
      if (!s.nation || !s.light || !s.census) return;
      e.load(s.nation.world, s.light, s.nation.flag, s.nation.bed);
      e.syncPeople(s.census, s.nation.rank);
    };
    start();
    const off = onKuniChange(c => {
      if (c.style === 'load') { start(); return; }
      e.apply(c.style, c.changes, c.light, c.dirty);
      const s = useKuniStore.getState();
      if (s.census && s.nation) e.syncPeople(s.census, s.nation.rank);
    });
    const onLock = () => setLocked(document.pointerLockElement === canvas);
    document.addEventListener('pointerlockchange', onLock);
    if (import.meta.env.DEV) (window as unknown as { __kuni?: unknown }).__kuni = { engine: e, store: useKuniStore, zones: ZONES };
    return () => {
      off();
      document.removeEventListener('pointerlockchange', onLock);
      // タイトルの札に使う写真を撮ってから閉じる
      const s = useKuniStore.getState();
      const photo = e.photo(560, 300);
      if (s.nation) useKuniPocket.getState().saveCard({ name: s.nation.name, flag: s.nation.flag, rank: s.nation.rank, people: s.census?.people ?? 0, photo });
      e.dispose();
      canvas.remove();
      engine.current = null;
    };
  }, [reduced]);

  useEffect(() => { engine.current?.setFlag(nation.flag); }, [nation.flag]);
  useEffect(() => { engine.current?.setMode(mode); }, [mode]);
  useEffect(() => { engine.current?.setPaused(busy); }, [busy]);
  useEffect(() => { engine.current?.setTool(tool); }, [tool]);
  useEffect(() => { engine.current?.setBed(nation.bed); }, [nation.bed]);
  const bossGone = (nation.log['win:ooni'] ?? 0) > 0;
  useEffect(() => { engine.current?.setRule(nation.yokai, nation.chapter, !bossGone); }, [nation.yokai, nation.chapter, bossGone]);
  const katana = bestTier(nation.items, 'katana');
  useEffect(() => { engine.current?.setHands(katana, TORCHES.has(pick) && (nation.free || countOf(nation.items, pick) > 0)); }, [katana, pick, nation.items, nation.free]);

  // 見本（せっけいず）と、いま建てられるか
  const ghostPlan = ghost ? planBuild(nation.world, nation.items, ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot, nation.free) : null;
  const ghostOk = !!ghostPlan?.ok;
  useEffect(() => {
    engine.current?.setGhost(ghost ? placeCells(ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot) : null, ghostOk);
  }, [ghost, ghostOk]);

  const choose = (i: number) => {
    setSlot(i);
    const k = nation.bar[i] ?? '';
    if (BLOCK_BY_KEY.has(k)) setTool('place');
    playCardFlip();
  };
  const eat = () => {
    if (hp >= HP_MAX) { say(T.full, true); return; }
    const heal = useKuniStore.getState().eat(pick);
    if (heal) { engine.current?.cure(heal); playGood(); } else say(T.empty);
  };

  // ===== 手引き（おねがいの やり方を、指と矢印で） =====
  const chapter = chapterOf(nation);
  const open = chapter?.quests.filter(q => !nation.done.includes(q.id)) ?? [];
  const asked = open.find(q => q.id === hintId) ?? (nation.chapter < GUIDED ? open[0] : undefined);
  // 地下へ行く おねがいの道しるべは、押さなくても出しておく
  const quest = asked ?? open.find(q => q.at && q.at in ZONE_NAMES);
  const quiet = card || sleeping > 0;
  const want: string | null = !quest || quiet ? null
    : ghost ? 'build'
    : quest.at === 'craft' ? (quest.pick && BLOCK_BY_KEY.has(quest.pick) && countOf(nation.items, quest.pick) > 0 ? (sheet ? null : 'place!') : sheet === 'craft' ? `craft-${quest.pick}` : sheet ? null : 'craft')
    : quest.at === 'plan' ? (sheet === 'plan' ? (quest.pick ? `bp-${quest.pick}` : null) : sheet ? null : 'plan')
    : sheet ? null
    : quest.at === 'tree' || !quest.at ? quest.at ?? null
    : quest.at === 'place' ? 'place!' : `zone:${quest.at}`;

  /** 毎コマ: ふきだし・指・道しるべの矢印を、島の中の物に合わせて動かす */
  const onFrame = () => {
    const e = engine.current;
    if (!e) return;
    if (talkRef.current && talk) {
      const p = e.walkerHead(talk.k, talk.kind);
      talkRef.current.style.visibility = p ? 'visible' : 'hidden';
      if (p) talkRef.current.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    }
    const hand = handRef.current;
    const arrow = arrowRef.current;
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

  // ===== 島で起きたこと =====
  const st = useKuniStore.getState;
  const handlers: EngineEvents = {
    dig: h => { const n = st().nation; return n ? digSeconds(n, h.x, h.y, h.z) : null; },
    onDigTick: h => { playDigTick(hardness(h.b)); swing(); },
    onBreak: h => {
      setTalk(null);
      const got = st().breakAt(h.x, h.y, h.z);
      if (!got) return;
      playBlockBreak(hardness(h.b));
      showGain(got);
    },
    onHard: h => {
      const d = BLOCK_BY_ID[h.b];
      playBad();
      swing();
      say(d?.by && !d.fixed ? kuniText.needTool(d.by, d.tier) : T.hard);
    },
    onPlace: h => {
      const n = st().nation;
      const e = engine.current;
      if (!n || !e) return;
      setTalk(null);
      if (ghost) {
        const x = h.x + h.nx;
        const z = h.z + h.nz;
        setGhost({ ...ghost, x, y: spotY(ghost.bp, Math.max(SEA, h.ny === 1 ? h.y + 1 : h.y)), z });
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
      setTalk({ k, kind, text: kind === 'cat' ? T.cat : `${personName(k)}「${personLine(k, n.rank, c, night)}」` });
    },
    onPet: (kind, gives) => {
      playCardFlip();
      say(`${ANIMALS[kind].name}「${ANIMALS[kind].say}」`, true);
      if (gives) { st().reward(['pet'], ANIMALS[kind].gift); showGain(ANIMALS[kind].gift); }
    },
    onStrike: (kind, won) => {
      playWhack();
      if (!won) return;
      playPoof();
      const y = YOKAI[kind];
      st().reward(['win', y.log], y.drop);
      if (kind === 'ooni') { playFanfare(); setLoot({ items: y.drop, idea: 0, boss: true }); } else showGain(y.drop);
    },
    onHp: (v, bad) => { setHp(v); if (bad) { setHurt(++gainId); playOuch(); navigator.vibrate?.(40); } },
    onFaint: () => say(T.faint),
    onZone: z => {
      if (!z) return;
      const first = st().visit(z);
      setBanner({ id: ++gainId, text: ZONE_NAMES[z], sub: first ? T.found : undefined });
      if (first) playGood();
    },
    onMorning: () => {
      const got = st().morning();
      if (Object.keys(got).length) showGain(got);
      say(T.morning, true);
    },
    onNight: v => { setNight(v); if (v) say(T.nightCome, true); },
    onWorks: setWorks,
    onFrame,
  };
  useEffect(() => { ev.current = handlers; });

  // ===== 時間で消える物 =====
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 2600); return () => clearTimeout(t); }, [tip]);
  useEffect(() => { if (!talk) return; const t = window.setTimeout(() => setTalk(null), 3800); return () => clearTimeout(t); }, [talk]);
  useEffect(() => { if (!banner) return; const t = window.setTimeout(() => setBanner(null), 2600); return () => clearTimeout(t); }, [banner]);
  useEffect(() => { if (!sleeping) return; const t = window.setTimeout(() => setSleeping(0), 2600); return () => clearTimeout(t); }, [sleeping]);
  useEffect(() => {
    if (!questUp) return;
    playGood();
    const t = window.setTimeout(() => useKuniStore.getState().clearQuestUp(), 3400);
    return () => clearTimeout(t);
  }, [questUp]);
  const cheer = works === 0 && (!!rankUp || !!chapterUp);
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
  const startPlan = (bp: Blueprint) => {
    setSheet(null);
    const e = engine.current;
    // はじめの置き場所: いま見ている所に近い、空いた平らな所
    const rot = e?.facing() ?? 0;
    const near = e?.center() ?? [48, 53];
    const spot = findSpot(nation.world, bp, rot, near) ?? { x: near[0], y: spotY(bp, Math.max(SEA, topOf(nation.world, near[0], near[1]) + 1)), z: near[1], rot };
    setGhost({ bp, ...spot });
    // 建てる所は、空から見て決める
    if (mode === 'walk') setMode('orbit');
    window.setTimeout(() => engine.current?.focus(spot.x, spot.y + 1, spot.z, bp.big || bp.id === 'shiro' ? 44 : 28), mode === 'walk' ? 60 : 0);
  };
  const buildNow = () => {
    if (!ghost) return;
    const r = useKuniStore.getState().build(ghost.bp, ghost.x, ghost.y, ghost.z, ghost.rot);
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
  const handTool = (['tsuru', 'ono', 'suki', 'katana'] as ToolKind[]).map(k => ({ k, t: bestTier(nation.items, k) })).find(v => v.t > 0);
  const heldKey = tool === 'dig' || !pick || TOOL_KEYS.has(pick) ? (handTool ? toolKey(handTool.k, handTool.t) : '') : nation.free || countOf(nation.items, pick) > 0 ? pick : '';

  return (
    <div className={`kn-play ${mode === 'walk' ? 'is-walk' : ''} ${night ? 'is-night' : ''}`}>
      <div ref={holder} className="kn-stage" />
      {hurt > 0 && <i key={`h${hurt}`} className="kn-hurt" aria-hidden="true" />}
      {mode === 'walk' && heldKey && !ghost && <img ref={heldRef} src={itemIcon(heldKey)} alt="" className={`kn-held ${TOOL_KEYS.has(heldKey) ? 'is-tool' : ''}`} draggable={false} />}

      {/* 上: もどる・くにの札・おはなし */}
      <div className="kn-top">
        <button type="button" className="kn-round" onClick={onClose} aria-label={T.back}><Icon name="home" size={22} /><small>{T.back}</small></button>
        <div className="kn-plate-wrap">
          <button type="button" className="kn-plate" onClick={() => setSheet('nation')}>
            <FlagPic flag={nation.flag} />
            <span className="kn-plate-body"><b>{nation.name}</b><small><em>{RANKS[nation.rank].name}</em><Icon name="users" size={13} />{census?.people ?? 0}</small></span>
          </button>
          {!ghost && (
            <div className="kn-next">
              <div className="kn-next-head">
                <button type="button" onClick={() => setGoalsOpen(v => !v)} aria-expanded={goalsOpen}><b>{chapter ? chapter.name : T.story}</b><Icon name="chevron" size={14} className={goalsOpen ? 'rotate-180' : ''} /></button>
                <button type="button" className="kn-ideas" onClick={() => openStory('invent')} aria-label={`${T.ideas} ${nation.idea}`}><KuniGlyph name="idea" size={20} /><b>{nation.idea}</b></button>
              </div>
              {goalsOpen && <QuestList small hint={asked?.id} onHint={id => { setHintId(v => (v === id ? null : id)); playCardFlip(); }} />}
            </div>
          )}
        </div>
        <div className="kn-side">
          <button type="button" className="kn-round" onClick={() => { useKuniStore.getState().undo(); playCardFlip(); }} disabled={!undoCount} aria-label={T.undo}><KuniGlyph name="undo" /><small>{T.undo}</small></button>
          <button type="button" className="kn-round" onClick={() => openStory('story')} aria-label={T.story}><KuniGlyph name="story" /><small>{T.story}</small></button>
          {mode === 'orbit' && <button type="button" className="kn-round" onClick={() => engine.current?.setNight(!night)} aria-pressed={night} aria-label={night ? T.day : T.night}><KuniGlyph name={night ? 'sun' : 'moon'} /><small>{night ? T.day : T.night}</small></button>}
          {mode === 'orbit' && <button type="button" className="kn-round" onClick={() => engine.current?.resetView()} aria-label={T.view}><KuniGlyph name="view" /><small>{T.view}</small></button>}
        </div>
      </div>

      <div ref={arrowRef} className="kn-arrow" aria-hidden="true" style={{ visibility: 'hidden' }}><span><KuniGlyph name="arrow" size={40} /></span><small /></div>
      <div ref={handRef} className="kn-hand" aria-hidden="true" style={{ visibility: 'hidden' }}><i /><KuniGlyph name="hand" size={44} /></div>

      {talk && <div ref={talkRef} className="kn-talk" style={{ visibility: 'hidden' }} role="status"><span>{talk.text}</span></div>}
      <ul className="kn-gains" aria-live="polite">{gains.map(g => <li key={g.id}><ItemPic k={g.key} size={30} />+{g.n}</li>)}</ul>
      {banner && <div key={banner.id} className="kn-banner font-brush" role="status">{banner.sub && <small>{banner.sub}</small>}{banner.text}</div>}
      {questUp && !card && (
        <div key={`q${questUp.seq}`} className="kn-quest" role="status">
          <img src={tilePicture('face_kame')} width={44} height={44} alt="" />
          <p><b>{T.questDone}</b>{questUp.quests[0].text}</p>
          <em><KuniGlyph name="idea" size={24} />+{questUp.quests.reduce((s, q) => s + q.idea, 0)}</em>
        </div>
      )}
      {works > 0 && <p className="kn-works"><KuniGlyph name="craft" size={18} />{kuniText.works(works)}</p>}

      {/* 下: 歩く輪・知らせ・手引き・手もとの枠と道具（見本を出している間は「たてる」） */}
      <div className="kn-dock">
        {mode === 'walk' && (
          <div className="kn-pad">
            <Stick onMove={(x, y) => engine.current?.setStick(x, y)} />
            <button type="button" className="kn-jump" onPointerDown={() => engine.current?.hop(true)} onPointerUp={() => engine.current?.hop(false)} onPointerCancel={() => engine.current?.hop(false)} onPointerLeave={() => engine.current?.hop(false)}>{T.jump}</button>
          </div>
        )}
        {tip && <p key={tip.id} className={`kn-tip ${tip.good ? 'is-good' : ''}`} role="status">{tip.text}</p>}
        {asked && !quiet && !ghost && !tip && (
          <div className="kn-lesson" role="status">
            <span className="kn-lesson-t">{asked.text}<small>{asked.how}</small></span>
          </div>
        )}
        {ghost ? (
          <div className="kn-ghostbar">
            <p>{ghost.bp.name}<small>{ghostPlan && !ghostPlan.ok ? (ghostPlan.reason === 'outside' || !fitsHeight(ghost.bp, ghost.y) ? T.outside : T.lack) : T.planMove}</small></p>
            {ghostPlan && !ghostPlan.ok && ghostPlan.missing && <LackList items={ghostPlan.missing} />}
            <div className="kn-ghostbar-act">
              <button type="button" className="kn-btn" onClick={() => setGhost(null)}>{T.quit}</button>
              <button type="button" className="kn-btn" onClick={() => { setGhost({ ...ghost, rot: (ghost.rot + 1) % 4 }); playCardFlip(); }}><KuniGlyph name="turn" size={18} />{T.turn}</button>
              <button type="button" className="kn-btn is-kin" data-kuni="build" disabled={!ghostOk} onClick={buildNow}>{T.build}</button>
            </div>
          </div>
        ) : (
          <div className="kn-bottom">
            {mode === 'walk' && <Hearts hp={hp} />}
            <div className="kn-strip" role="listbox" aria-label={T.bag}>
              {nation.bar.map((k, i) => (
                <button key={i} type="button" role="option" aria-selected={slot === i} data-kuni={`slot-${i}`} className={`kn-slot ${slot === i ? 'is-on' : ''} ${k && !nation.free && !TOOL_KEYS.has(k) && !countOf(nation.items, k) ? 'is-out' : ''}`} onClick={() => (k ? choose(i) : (setSlot(i), setSheet('bag')))} title={k ? itemName(k) : undefined} aria-label={k ? itemName(k) : T.bag}>
                  {k && <ItemPic k={k} size={44} />}
                  {k && !TOOL_KEYS.has(k) && <b>{nation.free && BLOCK_BY_KEY.has(k) ? '∞' : countOf(nation.items, k)}</b>}
                  {k && <span>{itemName(k)}</span>}
                </button>
              ))}
              <button type="button" className="kn-slot is-bag" data-kuni="bag" onClick={() => setSheet('bag')}><Icon name="creel" size={26} /><span>{T.bag}</span></button>
            </div>
            <div className="kn-tools">
              <div className="kn-seg">
                <button type="button" data-kuni="dig" aria-pressed={tool === 'dig'} onClick={() => setTool('dig')}><KuniGlyph name="pick" />{T.dig}</button>
                {food
                  ? <button type="button" data-kuni="place" onClick={eat}><ItemPic k={pick} size={26} />{T.eat}</button>
                  : <button type="button" data-kuni="place" aria-pressed={tool === 'place'} onClick={() => (def ? setTool('place') : setSheet('bag'))}>{def ? <ItemPic k={pick} size={26} /> : <Icon name="block" size={22} />}{T.place}</button>}
              </div>
              <button type="button" className="kn-tool" data-kuni="craft" onClick={() => setSheet('craft')}><KuniGlyph name="craft" />{T.craft}</button>
              <button type="button" className="kn-tool" data-kuni="plan" onClick={() => setSheet('plan')}><KuniGlyph name="plan" />{T.plan}</button>
              <button type="button" className="kn-tool" data-kuni="walk" onClick={toggleWalk}><KuniGlyph name={mode === 'walk' ? 'bird' : 'walk'} />{mode === 'walk' ? T.fly : T.walk}</button>
            </div>
          </div>
        )}
      </div>
      {locked && <i className="kn-cross" aria-hidden="true" />}
      {sleeping > 0 && <div key={`s${sleeping}`} className="kn-sleep font-brush" role="status"><span>{T.sleepy}</span></div>}
      {import.meta.env.DEV && <button type="button" className="kn-dev" onClick={e => { const s = useKuniStore.getState(); if (e.shiftKey) s.devChapter(); else { s.devGive(); say('DEV: +200', true); } }} onContextMenu={e => { e.preventDefault(); useKuniStore.getState().devTown(); }} title="押すと素材を200ずつ・Shift で つぎの章・右クリックで見本の町">DEV</button>}

      {sheet === 'craft' && <CraftSheet want={asked?.at === 'craft' ? asked.pick : undefined} onClose={() => setSheet(null)} onMade={k => { if (BLOCK_BY_KEY.has(k)) { const i = useKuniStore.getState().nation?.bar.indexOf(k) ?? -1; if (i >= 0) setSlot(i); else useKuniStore.getState().setBar(slot, k); } }} />}
      {sheet === 'plan' && <PlanSheet big={asked?.at === 'plan' && !asked.pick} onClose={() => setSheet(null)} onPick={startPlan} />}
      {sheet === 'nation' && <NationSheet onClose={() => setSheet(null)} />}
      {sheet === 'bag' && <BagSheet onClose={() => setSheet(null)} onPick={toBar} slot={slot} onSlot={setSlot} />}
      {sheet === 'story' && <StorySheet tab={storyTab} onClose={() => setSheet(null)} />}

      {/* 知らせ: 別の端末の島・すごろくの素材・たからばこ・章が進んだ・段が上がった */}
      {notice ? (
        <Card onClose={() => useKuniStore.getState().clearNotice()}><p className="kn-card-p">{T[notice]}</p></Card>
      ) : intro ? (
        <ChapterCard to={0} gift={null} onClose={() => { setIntro(false); setMode('walk'); }} />
      ) : arrived ? (
        <Card onClose={() => useKuniStore.getState().clearArrived()}>
          <p className="kn-card-p">{T.arrived}</p>
          <GiftList items={arrived} />
        </Card>
      ) : loot ? (
        <Card onClose={() => setLoot(null)}>
          {loot.boss ? <><img src={tilePicture('face_ooni')} width={96} height={96} alt="" className="kn-kame" /><h3 className="font-brush">{T.bossWin}</h3><p className="kn-card-p">{T.bossWinSub}</p></> : <h3 className="font-brush">{T.chest}</h3>}
          <GiftList items={loot.items} idea={loot.idea} />
        </Card>
      ) : works === 0 && chapterUp ? (
        <ChapterCard to={chapterUp.to} gift={CHAPTERS[chapterUp.to - 1]?.gift ?? null} onClose={() => { setHintId(null); useKuniStore.getState().clearChapterUp(); }} />
      ) : works === 0 && rankUp ? (
        <RankUp to={rankUp.to} onClose={() => useKuniStore.getState().clearRankUp()} />
      ) : null}
    </div>
  );
}

/** 手引きが指す木。島が変わったときだけ探し直す */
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
function Hearts({ hp }: { hp: number }) {
  return (
    <div className="kn-hearts" role="img" aria-label={`${hp}/${HP_MAX}`}>
      {Array.from({ length: HP_MAX / 2 }, (_, k) => {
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

function GiftList({ items, idea = 0 }: { items: Items; idea?: number }) {
  return <ul className="kn-gift">{Object.entries(items).map(([k, n]) => <li key={k}><ItemPic k={k} size={38} /><b>+{n}</b></li>)}{idea > 0 && <li><KuniGlyph name="idea" size={38} /><b>+{idea}</b></li>}</ul>;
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
