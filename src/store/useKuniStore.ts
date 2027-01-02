// くにづくりの島のストア（くにを開いたときに読み込む）。
// - 島のブロック（nation.world）は大きいので、その場で書きかえて rev を進める。変わった所は onKuniChange で描画へ伝える。
// - 保存は kuniVault（この端末にはすぐ、クラウドには間をおいて）。ここでは「変わった」と伝えるだけ。
// - nation.world は「いまいる島」の中身。ほかの島は kuniVault の worldOf で取り出し、書きかえたら touchIsle を呼ぶ。
import { create } from 'zustand';
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY, FOOD_BY_KEY, TOOL_KEYS, addItems, bestTier, bid, countOf, craft as craftItems, digTime, isItemKey, mixKey, planCraft } from '../game/kuni/blocks';
import type { Items, Recipe, ToolKind } from '../game/kuni/blocks';
import { D, H, PLAZA, SEA, W, at, idx, inWorld, posOf, topOf } from '../game/kuni/world';
import type { ZoneId } from '../game/kuni/world';
import { LEAF_KEYS, computeLight, relight, touchChunks } from '../game/kuni/light';
import type { LightMap } from '../game/kuni/light';
import { BLUEPRINTS, findSpot, planBuild } from '../game/kuni/blueprints';
import type { Blueprint, Change } from '../game/kuni/blueprints';
import { RANKS, TOP_RANK, growWorld, nextRank, takeCensus } from '../game/kuni/nation';
import type { Census } from '../game/kuni/nation';
import { cleanFlag } from '../game/kuni/basics';
import { cleanName, createNation, freshIsle, unpackNation } from '../game/kuni/save';
import { putCheck } from '../game/kuni/put';
import type { Nation } from '../game/kuni/save';
import { FOLKS, HOME, LINK_NAMES, NO_TALLY, SEA_CHAPTER, SEA_RANK, SIDES, awayDays, back, bridgeCells, canBuild, clouds, exploreCost, folkAsk, growCost, isFriend, landAt, linkCost, linkKey, nextIsle, seaIncome, tallyOf, townCost, wholeCensus } from '../game/kuni/sea';
import type { Land, Side } from '../game/kuni/sea';
import { GROW_LEAST, ISLE_GEN, growLand, isleLoot, landArea, skinned, townPlan } from '../game/kuni/isles';
import { INVENTIONS, LAST_CHAPTER, advance, askOf, askReady, chapterOf, chaptersOf, chestLoot, gateOpen, homeOpen, skipCost } from '../game/kuni/story';
import type { Quest } from '../game/kuni/story';
import { KAKERA_MAX, boardBonus, boardKakera, clearKakera, digBoost, foeKakera, forgeRun, foundKakera, hasPerk, homeCost, isBossFloor, oreKakera, reachOf, restGain, stoneKakera, stoneTime, TWIN, yieldOf } from '../game/kuni/mugen';
import type { Home, Mugen } from '../game/kuni/mugen';
import { homeBed, homeChanges, homeFits, homeNeeds } from '../game/kuni/home';
import { CREW, IDEA_KEY, PLAN_KEY, isNews, morningCrew, wishOf } from '../game/kuni/crew';
import { mixItems, nameMixes, slotFor, usedSlots } from '../game/kuni/mix';
import { SHOW_MAX, baitOf, landFish, luckOf, rollFish, visitKakera, visitors } from '../game/kuni/tsuri';
import type { BaitId, Fish, Landed, Water } from '../game/kuni/tsuri';
import { FISH_KINDS, GLOWS } from '../game/kuni/fishArt';
import { createPit, pitLoot } from '../game/kuni/pit';
import type { Pit } from '../game/kuni/pit';
import { clears, fireflies, nextRune, ruinAction, seals, treasure } from '../game/kuni/adventure';
import { createRuin } from '../game/kuni/ruins';
import { awaken, carveCaverns, caveKey } from '../game/kuni/caverns';
import { TOUCHES, chestKakera, createDive, pearls, seaKakera, seaLoot, shellKakera } from '../game/kuni/umi';
import { YOKAI, isBoss } from '../game/kuni/creatures';
import type { YokaiKind } from '../game/kuni/creatures';
import { loadKuniPocket, loadUserEncyclopedia, loadUserKuni } from '../lib/firestore';
import { getUid, loadEncyclopedia } from '../utils/storage';
import { adoptGuest, checkCloud, connectVault, hasBackup, isDirty, isleState, keepWorld, lastOwner, loadVault, readGuest, saveNow, saveSoon, setLastOwner, takeBackup, touchIsle, worldOf } from './kuniVault';
import type { SaveInfo } from './kuniVault';
import { useAuthStore } from './useAuthStore';
import { kuniUid, useKuniPocket } from './useKuniPocket';
import type { KuniPerson } from './useKuniPocket';

export type ChangeStyle = 'load' | 'place' | 'break' | 'build' | 'undo' | 'grow' | 'rise' | 'move';
/** dirty は、明るさか形が変わって描き直す まとまりの番号（light.chunkOf） */
export interface KuniChange { style: ChangeStyle; changes: Change[]; light: LightMap; dirty: ReadonlySet<number>; /** むげんの あな の中のこと（島ではない） */ pit?: boolean; /** 'move' のとき: 前にいた島 */ from?: string }
const listeners = new Set<(e: KuniChange) => void>();
/** 島が変わったときに呼ばれる（描画側が使う）。戻り値で外す */
export function onKuniChange(fn: (e: KuniChange) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

interface Undo { changes: Change[]; delta: Items; placed: number }
const UNDO_MAX = 40;
/** まぜまぜ1回で できる数・ずかんに残す数の上限 */
const MIX_YIELD = 4;
const FOUND_MAX = 4000;
/** 開いていない間に育つ回数の上限 */
const GROW_MAX = 24;

/** locked は、その人のログインが切れているとき（「だれの くに？」で つなぎなおす）。newer は、もっと新しい版で保存されているとき */
export type KuniStatus = 'closed' | 'loading' | 'none' | 'ready' | 'locked' | 'newer';
export type KuniNotice = 'conflict' | 'offline' | null;

/** むげんの あな（か、うみの そこ。pit.sea がある）に入っている間のこと。閉じたら消える（かけらと物は、その場で島の持ち物に入る） */
export interface PitRun {
  pit: Pit;
  light: LightMap;
  /** めあての のこり（ようかい・ほしいし・しんじゅがい・ぬしに さわる 数） */
  left: number;
  /** ふういんが とけて、つぎの かいへ行ける */
  open: boolean;
  /** この回に かせいだ かけら・ぬけた かいの数・入ったときの いちばん深い かい */
  gained: number;
  cleared: number;
  best0: number;
}
export type Face = readonly [number, number, number];
/** つれた ときに見せること。n は つれた数（ときどき 2ひき） */
export type Catch = Omit<Landed, 't'> & { n: number };
/** あみで すくった 魚1ぴき */
export type Netted = Omit<Landed, 't'> & { fish: Fish };

interface KuniState {
  status: KuniStatus;
  nation: Nation | null;
  /** 国ぜんぶの調べと、いまいる島だけの調べ */
  census: Census | null;
  here: Census | null;
  light: LightMap | null;
  /** 保存のようす */
  save: SaveInfo;
  /** ログインが切れている人（status が locked のとき） */
  lockedBy: KuniPerson | null;
  /** 島の読み込みが進んだ回数（海図の表示を新しくする合図） */
  isleSeq: number;
  /** 島・持ち物が変わるたびに増える */
  rev: number;
  /** もどせる回数 */
  undoCount: number;
  /** 開いたときに わかった、まちづくりで おぼえた物の名前（crew.TOWN_PLANS）と、ふえた すみたい ひと */
  learnt: string[];
  moved: number;
  /** まえの版からの くにを はじめて開いたとき（だいくさんの紹介を1回だけ出す） */
  greet: boolean;
  /** 段が上がった合図 */
  rankUp: { seq: number; to: number } | null;
  /** かなった おねがい・章が進んだ合図 */
  questUp: { seq: number; quests: Quest[] } | null;
  chapterUp: { seq: number; to: number } | null;
  /** 開いたときに島へ入れた素材（すごろく・るすばん） */
  arrived: Items | null;
  /** その内、るすばんで たまっていた かけら */
  rested: number;
  pit: PitRun | null;
  /** 島じまから とどいた物（朝・るすばん） */
  ships: Items | null;
  /** ゲストの島をもってこられるか（はじめてのログイン） */
  guestNation: Nation | null;
  hasBackup: boolean;
  notice: KuniNotice;
  load: () => Promise<void>;
  /** くにをつくる。fromGuest なら、この端末のゲストの島を写す */
  found: (name: string, flag: string, fromGuest: boolean) => void;
  place: (x: number, y: number, z: number, key: string) => boolean;
  /** face は、押した面の向き（ひろく ほる ときに使う） */
  breakAt: (x: number, y: number, z: number, face?: Face) => Items | null;
  /** どうぐを きょうかする（times 回まで、かけらの足りるだけ）。ふえた数を返す */
  forge: (kind: ToolKind, times: number) => number;
  setWide: (on: boolean) => void;
  /** じぶんの いえを建てる・ひっこす */
  settle: (x: number, y: number, z: number, rot: number) => 'ok' | 'outside' | 'missing';
  /** いえを 1だん上げる */
  raiseHome: () => boolean;
  /** まぜまぜ: 2つの物から、新しいブロックを4つ作る */
  mixUp: (a: string, b: string) => { code: string; key: string; fresh: boolean; kakera: number } | 'full' | null;
  /** むげんの あな */
  enterPit: (floor: number) => void;
  enterRuin: (fight: boolean) => void;
  useRuin: (i: number) => { action: NonNullable<ReturnType<typeof ruinAction>>; got?: Items } | null;
  catchFirefly: (id: string) => Items | null;
  pitDigTime: (x: number, y: number, z: number) => number | null;
  pitBreak: (x: number, y: number, z: number, face?: Face) => { got: Items; star: boolean } | null;
  pitChest: (x: number, y: number, z: number) => Items | null;
  pitWin: (kind: YokaiKind, big: boolean) => Items;
  /** 穴に落ちた: つぎの かいへ。ごほうびの かけらを返す */
  pitNext: () => number;
  leavePit: () => void;
  /** うみの そこ: ふかさ depth へ もぐる（もぐりかぶとが 要る）。もぐれなければ false */
  enterSea: (depth: number) => boolean;
  openShell: (x: number, y: number, z: number) => Items | null;
  /** ぬしに さわった。3かい目で ずかんに のる（そのときだけ 返す） */
  touchNushi: () => Netted | null;
  /** あみで すくった 魚たち */
  netFish: (list: readonly Fish[]) => Netted[];
  build: (bp: Blueprint, x: number, y: number, z: number, rot: number) => 'ok' | 'outside' | 'missing';
  craft: (out: string, times: number) => boolean;
  undo: () => void;
  rename: (name: string) => void;
  setFlag: (flag: string) => void;
  setFree: (free: boolean) => void;
  /** とびらを開け閉めする */
  toggleDoor: (x: number, y: number, z: number) => void;
  /** たからばこを開ける。中身を返す */
  openChest: (x: number, y: number, z: number) => { items: Items; idea: number } | null;
  /** ふとんで ねる所を決める */
  setBed: (x: number, y: number, z: number) => void;
  /** 朝になった: たんぼと いけすから とれて、木が育つ */
  morning: () => Items;
  /** つりざおで なげた: つぎに かかる魚。えさは、つれたときに 1つ へる */
  fishFor: (w: Omit<Water, 'isle'>, bait: BaitId) => Fish | null;
  /** つれた: ずかんに入れて、もらえる物を持ち物へ */
  catchFish: (f: Fish, bait: BaitId) => Catch | null;
  /** すいそうに見せる魚を えらぶ・はずす（fishKey の形） */
  toggleShow: (key: string) => void;
  /** 食べる。もどる げんき の数（無ければ 0） */
  eat: (key: string) => number;
  /** 地下の場所に着いた（はじめてなら true） */
  visit: (zone: ZoneId) => boolean;
  /** ようかいを おいはらった・どうぶつを なでた: もらった物を足す */
  reward: (log: readonly string[], items: Items) => void;
  setYokai: (on: boolean) => void;
  setBar: (slot: number, key: string) => void;
  /** ひらめきで はつめいする */
  invent: (id: string) => boolean;
  /** ひらめきで おねがいを とばす */
  skipQuest: (id: string) => boolean;
  /** 村の おねがいの物を わたす */
  giveAsk: () => boolean;
  /** おてつだいポイントを ひらめきと だいくさんに かえた。同じ印（token）は二重に足さない */
  credit: (token: string, idea: number) => boolean;
  clearRankUp: () => void;
  clearQuestUp: () => void;
  clearChapterUp: () => void;
  clearArrived: () => void;
  clearNotice: () => void;
  /** 取っておいた「まえの しま」と入れかえる */
  swapBackup: () => void;
  /** 閉じる前に、残りをすべて保存する */
  flush: () => void;
  /** いますぐ保存して、終わるまで待つ */
  saveNow: () => Promise<void>;
  /** 表に出たとき: 別の端末で進んでいたら、続きを読み直す */
  wake: () => Promise<void>;
  /** ログインの切れた人をやめて、この端末の くにで遊ぶ */
  useGuest: () => void;
  // ----- しまじま -----
  /** 海図の雲を晴らして、島を見つける。見つけた島の id（かけらが足りなければ null） */
  explore: (gx: number, gz: number) => string | null;
  /** その島へ行く。まだ読めていなければ false */
  travel: (id: string) => boolean;
  /** いまいる島を ひとまわり大きくする */
  growIsle: () => 'ok' | 'missing' | 'full' | 'no';
  /** いまいる島の まちを 1だん そだてる。建てた物の場所を返す */
  raiseTown: () => { name: string; at: [number, number, number] } | 'missing' | 'full' | 'no';
  /** いまいる島と、side の となりを つなぐ（はし → しんかんせん） */
  link: (side: Side) => 'ok' | 'missing' | 'no';
  /** よその国の おねがいの物を わたす */
  giveFolk: () => 'ok' | 'friend' | 'missing' | 'no';
  /** 家族の くにを、海図のマスに置く */
  addFamily: (p: { uid: string; name: string; flag: string }, gx: number, gz: number) => string | null;
  /** 家族の くにの中身を読む（読むだけ。書きかえない） */
  fetchFamily: (id: string) => Promise<boolean>;
  clearShips: () => void;
  /** 開発用 */
  devGive: () => void;
  /** 開発用: 見本の町を建てる（ふだんと同じ建て方・段の上がり方で） */
  devTown: () => void;
  /** 開発用: つぎの章へ */
  devChapter: () => void;
  /** 開発用: かけらを ふやす（いまの 1000倍） */
  devKakera: () => void;
  /** 開発用: さかなの ずかんを うめる */
  devFish: (kinds?: number) => void;
  /** 開発用: 島をいくつか見つけて、つないだ くに */
  devSea: () => void;
}

// ===== 島の書きかえ =====

const undos: Undo[] = [];
let seq = 0;
/** 読み込んだばかりの、アカウントの袋（累計）。begin で島へ入れる */
let bag: { items: Record<string, number>; ticks: number } | null = null;
/** 読み込んだばかりの、その人の さかなの ずかんの しゅるい */
let fishBook = 0;
const countFish = (book: Record<string, unknown> | null): number => Object.values(book ?? {}).filter(Boolean).length;
const MIZU = bid('mizu');
const DOOR = [bid('tobira'), bid('tobira_ake')] as const;

function dropOf(id: number): Items {
  const def = BLOCK_BY_ID[id];
  if (!def || def.shape === 'liquid') return {};
  const d = def.drop ?? { key: def.key, n: 1 };
  return { [d.key]: d.n };
}

function diff(before: Items, after: Items): Items {
  const out: Items = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const v = countOf(after, k) - countOf(before, k);
    if (v !== 0) out[k] = v;
  }
  return out;
}

const LOG = bid('maruta');
const LEAVES = new Set([...LEAF_KEYS].map(bid));

const ORES: ReadonlySet<number> = new Set(['ko_sekitan', 'ko_tetsu', 'ko_dou', 'ko_ruri', 'ko_kin', 'ko_hisui', 'ko_kongou', 'ko_hi'].map(bid));
const HOSHI = bid('hoshi_ishi');
/** もとから島にある物（ひろく ほる・たくさん とれる のは、これだけ。建てた家は 1つずつ） */
const natural = (id: number): boolean => { const c = BLOCK_BY_ID[id]?.cat; return c === 'shizen' || c === 'chika'; };

/** 記録（したことの数）を増やす */
function tally(log: Record<string, number>, add: Items, prefix = ''): Record<string, number> {
  const out = { ...log };
  for (const [k, v] of Object.entries(add)) out[prefix + k] = (out[prefix + k] ?? 0) + v;
  return out;
}

/** 水のとなり（よこと上）を掘ったら、そこへ水が入る */
function flood(w: Uint8Array, changes: Change[]): Change[] {
  const now = new Map(changes.map(c => [c.i, c.to]));
  const wet = (x: number, y: number, z: number) => inWorld(x, y, z) && (now.get(idx(x, y, z)) ?? w[idx(x, y, z)]) === MIZU;
  for (let more = true; more;) {
    more = false;
    for (const i of now.keys()) {
      const [x, y, z] = posOf(i);
      if (now.get(i) !== AIR || y >= SEA) continue;
      if (wet(x + 1, y, z) || wet(x - 1, y, z) || wet(x, y, z + 1) || wet(x, y, z - 1) || wet(x, y + 1, z)) { now.set(i, MIZU); more = true; }
    }
  }
  return changes.map(c => ({ ...c, to: now.get(c.i)! }));
}

/** 新しく手に入れた 置ける物を、手もとの空いた所へ入れる */
function fillBar(bar: string[], got: Items): string[] {
  const out = [...bar];
  for (const k of Object.keys(got)) {
    if (out.includes(k) || !(BLOCK_BY_KEY.has(k) || FOOD_BY_KEY.has(k)) || TOOL_KEYS.has(k)) continue;
    const free = out.indexOf('');
    if (free >= 0) out[free] = k;
  }
  return out;
}

/** 幹のその高さより上の幹と、てっぺんのまわりの葉。葉が付いていない丸太の柱（家）は空 */
function treeAbove(w: Uint8Array, x: number, y: number, z: number): [number, number, number][] {
  let top = y;
  while (at(w, x, top + 1, z) === LOG) top++;
  const leaves: [number, number, number][] = [];
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
    if (LEAVES.has(at(w, x + dx, top + dy, z + dz))) leaves.push([x + dx, top + dy, z + dz]);
  }
  if (leaves.length < 20) return [];
  const out: [number, number, number][] = leaves;
  for (let k = y + 1; k <= top; k++) out.push([x, k, z]);
  return out;
}

/**
 * 押したブロックが生えている木なら、その木まるごと（幹の根もとから葉まで）。木でなければ空。
 * 上から見ると葉が幹をかくすので、葉を押しても同じように取れるようにしている。
 */
function wholeTree(w: Uint8Array, x: number, y: number, z: number): [number, number, number][] {
  const id = at(w, x, y, z);
  const from = (tx: number, ty: number, tz: number): [number, number, number][] => {
    const rest = treeAbove(w, tx, ty, tz);
    if (!rest.length) return [];
    let base = ty;
    while (at(w, tx, base - 1, tz) === LOG) base--;
    return [...rest, ...Array.from({ length: ty - base + 1 }, (_, k): [number, number, number] => [tx, base + k, tz])];
  };
  if (id === LOG) return from(x, y, z);
  if (!LEAVES.has(id)) return [];
  let best: [number, number, number][] = [];
  let near = Infinity;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -3; dy <= 2; dy++) {
    const d = Math.abs(dx) + Math.abs(dz);
    if (d >= near || at(w, x + dx, y + dy, z + dz) !== LOG) continue;
    const tree = from(x + dx, y + dy, z + dz);
    if (tree.some(c => c[0] === x && c[1] === y && c[2] === z)) { best = tree; near = d; }
  }
  return best;
}

/** こわすのにかかる秒数。道具が足りないか、こわせない物なら null */
export function digSeconds(n: Nation, x: number, y: number, z: number, w: Uint8Array = n.world): number | null {
  const def = BLOCK_BY_ID[at(w, x, y, z)];
  if (!def || def.fixed) return null;
  if (n.free) return 0.12;
  const boost = (k: ToolKind) => digBoost(n.mugen.plus[k]);
  // 木はまるごと切るので、葉を押しても幹と同じだけかかる
  if ((def.id === LOG || LEAVES.has(def.id)) && wholeTree(w, x, y, z).length) return digTime(BLOCK_BY_ID[LOG]!, n.items, boost);
  return digTime(def, n.items, boost);
}

type Pos = [number, number, number];
const VEIN_MAX = 40;
/** 1回でこわすマス: 木まるごと・（きょうかの力で）3かける3・こうせきの かたまり・となりの木 */
function digCells(n: Nation, w: Uint8Array, x: number, y: number, z: number, face?: Face): { cells: Pos[]; tree: boolean } {
  const { plus, wide } = n.mugen;
  const id = at(w, x, y, z);
  const def = BLOCK_BY_ID[id]!;
  const tree = wholeTree(w, x, y, z);
  if (tree.length) {
    if (!hasPerk('ono', plus.ono, 'grove') || !wide || bestTier(n.items, 'ono') < 1) return { cells: tree, tree: true };
    const seen = new Set(tree.map(c => idx(...c)));
    const out = [...tree];
    let more = 0;
    for (let dx = -6; dx <= 6 && more < 3; dx++) for (let dz = -6; dz <= 6 && more < 3; dz++) for (let dy = -4; dy <= 4 && more < 3; dy++) {
      const [a, b, c] = [x + dx, y + dy, z + dz];
      if (at(w, a, b, c) !== LOG || seen.has(idx(a, b, c)) || at(w, a, b - 1, c) === LOG) continue;
      const next = wholeTree(w, a, b, c).filter(q => !seen.has(idx(...q)));
      if (next.length) { more++; for (const q of next) { seen.add(idx(...q)); out.push(q); } }
    }
    return { cells: out, tree: true };
  }
  const kind = def.by;
  if (!kind || !natural(id) || def.shape !== 'cube' || bestTier(n.items, kind) < 1) return { cells: [[x, y, z]], tree: false };
  if (ORES.has(id) && hasPerk(kind, plus[kind], 'vein')) {
    const out: Pos[] = [[x, y, z]];
    const seen = new Set([idx(x, y, z)]);
    for (let k = 0; k < out.length && out.length < VEIN_MAX; k++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const q: Pos = [out[k][0] + a, out[k][1] + b, out[k][2] + c];
      if (at(w, ...q) !== id || seen.has(idx(...q))) continue;
      seen.add(idx(...q));
      out.push(q);
    }
    return { cells: out, tree: false };
  }
  if (!face || !wide || !hasPerk(kind, plus[kind], 'wide')) return { cells: [[x, y, z]], tree: false };
  const cells: Pos[] = [[x, y, z]];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (!a && !b) continue;
    const q: Pos = face[1] ? [x + a, y, z + b] : face[0] ? [x, y + a, z + b] : [x + a, y + b, z];
    const d = BLOCK_BY_ID[at(w, ...q)];
    if (d && inWorld(...q) && q[1] > 0 && natural(d.id) && d.shape === 'cube' && (d.by === 'tsuru' || d.by === 'suki') && digTime(d, n.items) !== null) cells.push(q);
  }
  return { cells, tree: false };
}

/** こわしたときの書きかえと、手に入る物。支えのいる物（花・なえ・たけ・はた・たいまつ）は、支えと一緒に取れる */
function digUp(n: Nation, w: Uint8Array, x: number, y: number, z: number, face?: Face): { changes: Change[]; got: Items; ores: number; stars: number } {
  const { cells, tree } = digCells(n, w, x, y, z, face);
  const main = cells.length;
  const seen = new Set(cells.map(([a, b, c]) => idx(a, b, c)));
  const lose = (a: number, b: number, c: number) => { if (!seen.has(idx(a, b, c))) { cells.push([a, b, c]); seen.add(idx(a, b, c)); } };
  for (let k = 0; k < cells.length; k++) {
    const [a, b, c] = cells[k];
    if (BLOCK_BY_ID[at(w, a, b + 1, c)]?.needsGround) lose(a, b + 1, c);
    if (!BLOCK_BY_ID[at(w, a, b, c)]?.opaque) continue;
    for (const [dx, dy, dz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
      const [p, q, r] = [a + dx, b + dy, c + dz];
      const d = BLOCK_BY_ID[at(w, p, q, r)];
      if (!d?.wall || (d.climb && BLOCK_BY_ID[at(w, p, q - 1, r)]?.climb)) continue;
      const held = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].some(([ex, ey, ez]) => {
        const s = BLOCK_BY_ID[at(w, p + ex, q + ey, r + ez)];
        return inWorld(p + ex, q + ey, r + ez) && !seen.has(idx(p + ex, q + ey, r + ez)) && !!s && (ey ? s.solid >= 0.5 : s.opaque);
      });
      if (!held) lose(p, q, r);
    }
  }
  let got: Items = {};
  let ores = 0;
  let stars = 0;
  const { plus } = n.mugen;
  const changes = cells.map(([a, b, c], k) => {
    const i = idx(a, b, c);
    const d = BLOCK_BY_ID[w[i]];
    if (w[i] === HOSHI) stars++;
    else {
      if (ORES.has(w[i])) ores++;
      const times = k >= main ? 1 : tree ? (bestTier(n.items, 'ono') ? yieldOf(plus.ono) : 1) : d?.by && natural(w[i]) && bestTier(n.items, d.by) ? yieldOf(plus[d.by]) : 1;
      got = addItems(got, dropOf(w[i]), times);
    }
    return { i, from: w[i], to: AIR };
  });
  return { changes, got, ores, stars };
}

/** その作り方の 場所（さぎょうだい・かまど）が、島にあるか */
export const hasPlace = (n: Pick<Nation, 'free'>, c: Census, r: Recipe): boolean => n.free || r.at === 'te' || (r.at === 'dai' ? c.dai : c.kama);
/** その作り方が、いま使えるか（ひらめき・さぎょうだい・かまど） */
export const canMake = (n: Nation, c: Census, r: Recipe): boolean => gateOpen(n, r) && hasPlace(n, c, r);
/** すみたい ひとの数 */
export const wishers = (n: Pick<Nation, 'fish' | 'base'>): number => Math.max(0, n.base) + wishOf(n.fish);
/** いえを lv から上げるときに要る物の のこりと、足りない物。むげんの くらなら かけらだけ */
export function homeBill(n: Nation, c: Census, lv: number): ReturnType<typeof planCraft> {
  return planCraft(n.items, { ...(n.free ? {} : homeNeeds(lv)), kakera: homeCost(lv) }, r => hasPlace(n, c, r));
}

export const useKuniStore = create<KuniState>((set, get) => {
  /** 変わった所を島に書き、調べ直して、描画と保存へ伝える */
  function commit(changes: Change[], patch: Partial<Nation>, style: ChangeStyle, opts: { undoable?: boolean } = {}): void {
    const n = get().nation;
    if (!n) return;
    for (const c of changes) n.world[c.i] = c.to;
    if (changes.length && style !== 'load') touchIsle(n.at);
    let next: Nation = { ...n, ...patch };
    if (countOf(next.items, 'kakera') > KAKERA_MAX) next.items = { ...next.items, kakera: KAKERA_MAX };
    if (opts.undoable) {
      undos.push({ changes, delta: diff(n.items, next.items), placed: next.placed - n.placed });
      if (undos.length > UNDO_MAX) undos.shift();
    }
    let light = get().light;
    let dirty: Set<number> = new Set();
    if (!light) light = computeLight(n.world);
    else if (changes.length) {
      dirty = relight(n.world, light, changes.map(c => c.i));
      for (const c of changes) touchChunks(dirty, ...posOf(c.i));
    }
    const here = changes.length || !get().here ? takeCensus(n.world, light) : get().here!;
    const census = wholeCensus(here, next.lands, next.at, wishers(next));
    const rank = nextRank(n.rank, census);
    let rankUp = get().rankUp;
    if (rank > n.rank) {
      let gift: Items = {};
      for (let r = n.rank + 1; r <= rank; r++) gift = addItems(gift, RANKS[r].gift);
      next = { ...next, rank, items: addItems(next.items, gift) };
      rankUp = { seq: ++seq, to: rank };
    }
    const p = advance(next, census);
    const questUp = p.quests.length ? { seq: ++seq, quests: p.quests } : get().questUp;
    const chapterUp = p.to > p.from ? { seq: ++seq, to: p.to } : get().chapterUp;
    set({ nation: p.nation, light, here, census, rankUp, questUp, chapterUp, rev: get().rev + 1, undoCount: undos.length });
    if (changes.length || style === 'load') listeners.forEach(fn => fn({ style, changes, light, dirty }));
    if (style !== 'load') saveSoon();
  }
  /** ブロックは変わらない書きかえ */
  const patch = (p: Partial<Nation>) => commit([], p, 'place');
  /** むげんの分だけの書きかえ */
  const mugen = (m: Partial<Mugen>, p: Partial<Nation> = {}) => { const n = get().nation; if (n) patch({ ...p, mugen: { ...n.mugen, ...m } }); };

  /** いえを建てる・建てかえる。中の ふとんが、めをさます所になる */
  function setHome(n: Nation, from: Home | null, to: Home, items: Items): void {
    const { changes, back } = homeChanges(n.world, from, to);
    // 前に置いた物の「もどす」と、いえの建てかえが まざらないように
    undos.length = 0;
    const moved = !from || from.x !== to.x || from.y !== to.y || from.z !== to.z || from.rot !== to.rot;
    commit(changes, { items: addItems(items, back), bed: moved ? homeBed(to) : n.bed, ...(moved ? { bedAt: n.at, homeOn: n.at } : {}), mugen: { ...n.mugen, home: to }, log: tally(n.log, { home: 1 }) }, 'build');
  }

  // ----- むげんの あな -----
  function dive(pit: Pit, keep: Pick<PitRun, 'gained' | 'cleared' | 'best0'>): void {
    const left = pit.ruin ? pit.ruin.keys.filter(i => pit.world[i] !== bid('hikari_b')).length + pit.foes.length
      : pit.goal === 'boss' ? 1 : pit.goal === 'nushi' ? TOUCHES : pit.goal === 'foes' ? pit.foes.length : pit.stones.length;
    set({ pit: { pit, light: computeLight(pit.world), left, open: false, ...keep } });
    if (left <= 0) oneLess(0);
  }
  /** あなの中のブロックを書きかえて、描画へ伝える */
  function stir(changes: Change[], style: ChangeStyle): void {
    const r = get().pit;
    if (!r || !changes.length) return;
    for (const c of changes) r.pit.world[c.i] = c.to;
    const touched = relight(r.pit.world, r.light, changes.map(c => c.i));
    for (const c of changes) touchChunks(touched, ...posOf(c.i));
    listeners.forEach(fn => fn({ style, changes, light: r.light, dirty: touched, pit: true }));
  }
  /** その ふかさの海。めずらしい魚の出やすさは もぐりかぶとで決まる */
  const seaAt = (n: Nation, depth: number): Pit => createDive(depth, 1 + Math.floor(Math.random() * 1e9), { yokai: n.yokai, luck: luckOf(Math.max(1, bestTier(n.items, 'kabuto')), n.mugen.plus.kabuto) });
  /** すくった魚を ずかんに入れて、もらえる物を1度に足す */
  function scoop(n: Nation, list: readonly Fish[], more: Items, log: Record<string, number>): Netted[] {
    let t = n.tsuri;
    let items: Items = { ...more };
    let idea = 0;
    const out = list.map(fish => {
      const { t: next, ...r } = landFish(t, fish, { best: get().pit?.pit.floor ?? 1 }, 1, true);
      t = next;
      items = addItems(items, r.items);
      idea += r.idea;
      return { ...r, fish };
    });
    patch({ tsuri: t, idea: n.idea + idea, items: addItems(n.items, items), bar: fillBar(n.bar, items), log: tally(n.log, log) });
    earn(countOf(items, 'kakera'));
    return out;
  }
  function earn(kakera: number): void {
    const r = get().pit;
    if (r && kakera) set({ pit: { ...r, gained: r.gained + kakera } });
  }
  /** めあてが 1つ へった。0 になったら、ふういんが とける */
  function oneLess(k: number): void {
    const r = get().pit;
    if (!r || r.open) return;
    const left = Math.max(0, r.left - k);
    set({ pit: { ...r, left, open: left === 0 } });
    if (left === 0) stir(r.pit.seal.map(i => ({ i, from: r.pit.world[i], to: AIR })), 'break');
  }
  // ----- しまじま -----
  const landOf = (n: Nation, id = n.at): Land => n.lands.find(l => l.id === id) ?? n.lands[0];
  const withLand = (n: Nation, id: string, p: Partial<Land>): Land[] => n.lands.map(l => (l.id === id ? { ...l, ...p } : l));
  /** 自由に ほったり建てたりできる島にいるか（なかよしになる前の国と、家族の くには見るだけ） */
  const mayBuild = (n: Nation): boolean => canBuild(landOf(n));
  /** いまいる島の調べを、一覧に書いておく（ほかの島へ行くと、ここから足す） */
  function settled(n: Nation): Land[] {
    const c = get().here;
    if (!c || landOf(n).uid) return n.lands;
    return withLand(n, n.at, { sum: tallyOf(c, landArea(n.world), [...usedSlots(n.world, {})]) });
  }
  /** いない島を書きかえる（橋の むこう側・ひっこし） */
  function edit(id: string, changes: Change[]): void {
    const w = worldOf(id);
    if (!w || !changes.length) return;
    for (const c of changes) w[c.i] = c.to;
    touchIsle(id);
  }
  /** 建てる・ひろげる で変わった島を、下からせり上げて見せる */
  const rise = (changes: Change[], p: Partial<Nation>) => { undos.length = 0; commit(changes, p, 'rise'); };

  const prefixed = (got: Items): Items => Object.fromEntries(Object.entries(got).map(([k, v]) => [`get:${k}`, v]));

  // 地形の生成番号を変えず、初めて訪れたときに枝道を一度だけ島の変更として保存する
  function extend(n: Nation): Nation {
    const l = landOf(n);
    const key = caveKey(l);
    if (l.uid || n.log[key]) return n;
    carveCaverns(l, n.world, freshIsle(l));
    touchIsle(l.id);
    return { ...n, log: { ...n.log, [key]: 1 } };
  }

  /** 読み込んだ島を始める。すごろくで拾った素材と、その間にたった時間もここで入れる */
  function begin(n: Nation): void {
    undos.length = 0;
    const original = n;
    n = extend(n);
    set({ status: 'ready', nation: n, light: null, census: null, here: null, rankUp: null, questUp: null, chapterUp: null, pit: null, ships: null });
    nameMixes(n.mugen.mix);
    const uid = kuniUid();
    // v6.2 までの くに: いま すんでいる人は、さかなの数に かかわらず そのまま。だいくさんも来てもらう
    let welcome: Items = {};
    if (n.base < 0) {
      const now = wholeCensus(takeCensus(n.world), n.lands, n.at);
      n = { ...n, base: now.people };
      welcome = { daiku: CREW.veteran };
    }
    const wished = wishers(n);
    n = { ...n, fish: Math.max(n.fish, fishBook) };
    const moved = wishers(n) - wished;
    if (uid) setLastOwner({ uid, name: useKuniPocket.getState().people.find(q => q.uid === uid)?.name ?? useAuthStore.getState().user?.displayName ?? '' });
    const p = useKuniPocket.getState().takePocket();
    p.items = addItems(p.items, welcome);
    // ほかの端末のすごろくで拾った分: 袋の累計と、受け取り済みの数との差
    const cloud = bag;
    bag = null;
    let taken = n.got;
    if (cloud) {
      const fresh: Items = {};
      for (const [k, v] of Object.entries(cloud.items)) if ((isItemKey(k) || isNews(k)) && v > countOf(n.got, k)) fresh[k] = v - countOf(n.got, k);
      p.items = addItems(p.items, fresh);
      p.ticks += Math.max(0, cloud.ticks - countOf(n.got, 'tick'));
      taken = { ...n.got, ...Object.fromEntries(Object.entries(cloud.items).map(([k, v]) => [k, Math.max(v, countOf(n.got, k))])), tick: Math.max(cloud.ticks, countOf(n.got, 'tick')) };
    }
    // まちづくりから届いた、せっけいずの たねと ひらめき
    const learnt = Object.keys(p.items).filter(k => k.startsWith(PLAN_KEY)).map(k => k.slice(PLAN_KEY.length)).filter(k => !n.plans.includes(k));
    const idea = n.idea + countOf(p.items, IDEA_KEY);
    p.items = Object.fromEntries(Object.entries(p.items).filter(([k]) => !isNews(k)));
    if (p.ticks) p.items = addItems(p.items, { daiku: p.ticks * CREW.stop });
    const got = Object.values(p.items).reduce((a, b) => a + b, 0);
    // すごろくで止まった分と、るすばんの間の かけら。どうぐが強いほど、拾う素材も ふえる
    const rested = restGain(n.mugen.home?.lv ?? 0, n.mugen.seen, Date.now());
    const kakera = rested + p.ticks * boardKakera(n.mugen);
    const bonus = boardBonus(n.mugen) * p.ticks;
    if (bonus) p.items = addItems(p.items, { ishi: bonus, maruta: bonus });
    if (kakera) p.items = addItems(p.items, { kakera });
    for (let k = 0; k < Math.min(GROW_MAX, p.ticks); k++) for (const c of growWorld(n.world, Math.random)) n.world[c.i] = c.to;
    if (p.ticks) touchIsle(n.at);
    // るすばんの間に、島じまから とどいた船
    const days = n.mugen.home || n.lands.length > 1 ? awayDays(n.mugen.seen, Date.now()) : 0;
    const sea = seaIncome(n.lands, n.links, reachOf(n.mugen));
    const ships: Items = days ? addItems({}, { ...sea.items, ...(sea.kakera ? { kakera: sea.kakera } : {}) }, days) : {};
    const shipped = Object.keys(ships).length > 0;
    commit([], { gathered: n.gathered + got, items: addItems(addItems(n.items, p.items), ships), got: taken, plans: [...n.plans, ...learnt], idea, fish: n.fish, base: n.base }, 'load');
    set({ learnt, moved, greet: Object.keys(welcome).length > 0, arrived: got > 0 || kakera > 0 || learnt.length > 0 || moved > 0 ? p.items : null, rested, ships: shipped ? ships : null });
    if (original.log !== n.log || got > 0 || p.ticks > 0 || kakera > 0 || shipped || learnt.length || moved || n.idea !== idea) { saveSoon(); void saveNow(); }
  }

  connectVault({
    nation: () => (get().status === 'ready' ? get().nation : null),
    rev: () => get().rev,
    setLands: lands => { const n = get().nation; if (n) set({ nation: { ...n, lands } }); },
    show: save => set({ save }),
    isles: () => set({ isleSeq: get().isleSeq + 1 }),
  });

  return {
    status: 'closed',
    nation: null,
    census: null,
    here: null,
    light: null,
    save: { cloud: false, state: 'saved', at: 0 },
    lockedBy: null,
    isleSeq: 0,
    ships: null,
    rev: 0,
    undoCount: 0,
    learnt: [],
    moved: 0,
    greet: false,
    rankUp: null,
    questUp: null,
    chapterUp: null,
    arrived: null,
    rested: 0,
    pit: null,
    guestNation: null,
    hasBackup: false,
    notice: null,

    load: async () => {
      if (get().status === 'loading') return;
      const uid = kuniUid();
      const { who, people } = useKuniPocket.getState();
      set({ status: 'loading', notice: null, arrived: null, ships: null, guestNation: null, pit: null, lockedBy: null, save: { cloud: uid !== null, state: 'saved', at: 0 } });
      // ログインの期限が切れたときに、だまって この端末の別の くにを出すと、消えたように見える
      const last = lastOwner();
      if (!uid && last) { set({ status: 'locked', lockedBy: last }); return; }
      bag = null;
      fishBook = !uid || uid === getUid() ? countFish(loadEncyclopedia()) : 0;
      const { got, extra } = await loadVault(uid, async u => {
        const [pocket, book] = await Promise.all([loadKuniPocket(u).catch(() => null), loadUserEncyclopedia(u).catch(() => null)]);
        return { pocket, fish: countFish(book) };
      });
      if (got.is === 'changed') { set({ status: 'closed' }); return get().load(); }
      if (got.is === 'locked') { set({ status: 'locked', lockedBy: { uid: uid!, name: people.find(p => p.uid === uid)?.name ?? (who ? '' : useAuthStore.getState().user?.displayName ?? '') } }); return; }
      if (got.is !== 'ok') { set({ status: 'newer' }); return; }
      bag = extra?.pocket ?? null;
      fishBook = Math.max(fishBook, extra?.fish ?? 0);
      set({ hasBackup: hasBackup(), notice: got.notice });
      if (!got.nation) {
        // まだ くにが無いアカウントなら、この端末の（ログインしていないときの）くにを写せる
        set({ status: 'none', nation: null, census: null, here: null, light: null, guestNation: uid ? readGuest() : null });
        return;
      }
      begin(got.nation);
      if (got.push) saveSoon(); else void saveNow();
    },

    found: (name, flag, fromGuest) => {
      const guest = get().guestNation;
      begin(fromGuest && guest ? adoptGuest(guest) : createNation(1 + Math.floor(Math.random() * 1e9), name, flag));
      set({ guestNation: null });
      saveSoon();
      void saveNow();
    },

    place: (x, y, z, key) => {
      const n = get().nation;
      const def = BLOCK_BY_KEY.get(key);
      if (!n || !def || !mayBuild(n) || putCheck(n.world, x, y, z, key) !== 'ok') return false;
      if (!n.free && countOf(n.items, key) <= 0) return false;
      const i = idx(x, y, z);
      const old = BLOCK_BY_ID[n.world[i]];
      let items = n.free ? n.items : addItems(n.items, { [key]: -1 });
      if (old) items = addItems(items, dropOf(old.id));
      commit([{ i, from: n.world[i], to: def.id }], { items, placed: n.placed + 1, log: tally(n.log, { [`put:${key}`]: 1 }) }, 'place', { undoable: true });
      return true;
    },

    breakAt: (x, y, z, face) => {
      const n = get().nation;
      if (!n || !inWorld(x, y, z) || !mayBuild(n)) return null;
      const w = n.world;
      const def = BLOCK_BY_ID[at(w, x, y, z)];
      if (!def || digSeconds(n, x, y, z) === null) return null;
      const { changes, got, ores } = digUp(n, w, x, y, z, face);
      if (ores) got.kakera = ores * oreKakera(n.mugen);
      commit(flood(w, changes), { items: addItems(n.items, got), log: tally(n.log, got, 'get:'), bar: fillBar(n.bar, got) }, 'break', { undoable: true });
      return got;
    },

    build: (bp, x, y, z, rot) => {
      const n = get().nation;
      if (!n || !mayBuild(n)) return 'outside';
      const c = get().census;
      const r = planBuild(n.world, n.items, bp, x, y, z, rot, n.free, q => !c || hasPlace(n, c, q));
      if (!r.ok) return r.reason;
      commit(r.changes, { items: r.items, log: tally(n.log, { [`bp:${bp.id}`]: 1 }) }, 'build', { undoable: true });
      return 'ok';
    },

    craft: (out, times) => {
      const n = get().nation;
      const c = get().census;
      const items = n && c ? craftItems(n.items, out, times, r => canMake(n, c, r)) : null;
      if (!n || !items) return false;
      patch({ items, log: tally(n.log, { [`make:${out}`]: times }), bar: fillBar(n.bar, { [out]: 1 }) });
      return true;
    },

    forge: (kind, times) => {
      const n = get().nation;
      if (!n || bestTier(n.items, kind) < 1) return 0;
      const plus = n.mugen.plus[kind];
      const run = forgeRun(countOf(n.items, 'kakera'), plus, times);
      if (!run.n) return 0;
      mugen({ plus: { ...n.mugen.plus, [kind]: plus + run.n } }, { items: addItems(n.items, { kakera: -run.cost }), log: tally(n.log, { forge: run.n }) });
      return run.n;
    },
    setWide: on => mugen({ wide: on }),
    settle: (x, y, z, rot) => {
      const n = get().nation;
      if (!n || !mayBuild(n)) return 'outside';
      const was = n.mugen.home;
      const home: Home = { lv: was?.lv ?? 1, x, y, z, rot };
      if (!homeFits(n.world, home)) return 'outside';
      if (!was && !homeOpen(n)) return 'missing';
      const bill = was ? { ok: true, items: n.items } : homeBill(n, get().census!, 0);
      if (!bill.ok) return 'missing';
      if (was && n.homeOn !== n.at) {
        // ほかの島からの ひっこし: 前の所を かたづけてから、ここに建てる
        const old = worldOf(n.homeOn);
        if (!old) return 'outside';
        edit(n.homeOn, homeChanges(old, was, null).changes);
        setHome(n, null, home, bill.items);
      } else setHome(n, was, home, bill.items);
      return 'ok';
    },
    raiseHome: () => {
      const n = get().nation;
      const was = n?.mugen.home;
      const bill = n && was ? homeBill(n, get().census!, was.lv) : null;
      if (!n || !was || !bill?.ok || (n.homeOn !== n.at && !get().travel(n.homeOn))) return false;
      setHome(get().nation!, was, { ...was, lv: was.lv + 1 }, bill.items);
      return true;
    },
    mixUp: (a, b) => {
      const n = get().nation;
      if (!n) return null;
      const need: Items = addItems({ [a]: 1 }, { [b]: 1 });
      if (!n.free && Object.entries(need).some(([k, v]) => countOf(n.items, k) < v)) return null;
      const slots = n.mugen.mix;
      const code = mixItems(a, b, slots);
      if (!code) return null;
      const used = new Set([...usedSlots(n.world, n.items), ...n.lands.flatMap(l => (l.id === n.at ? [] : l.sum.mix))]);
      const slot = slotFor(code, slots, k => used.has(k));
      if (slot === null) return 'full';
      const next = [...slots];
      while (next.length <= slot) next.push('');
      // 前の物の番号を使い回すときは、「もどす」で化けないように、もどす分を捨てる
      if (next[slot] && next[slot] !== code) undos.length = 0;
      next[slot] = code;
      nameMixes(next);
      const fresh = !n.mugen.found.includes(code);
      const kakera = fresh ? foundKakera(n.mugen) : 0;
      const items = addItems(n.free ? n.items : addItems(n.items, need, -1), { [mixKey(slot)]: MIX_YIELD, ...(kakera ? { kakera } : {}) });
      mugen({ mix: next, found: fresh ? [...n.mugen.found, code].slice(-FOUND_MAX) : n.mugen.found }, { items, log: tally(n.log, fresh ? { mix: 1, 'mix:new': 1 } : { mix: 1 }), bar: fillBar(n.bar, { [mixKey(slot)]: 1 }) });
      return { code, key: mixKey(slot), fresh, kakera };
    },

    catchFirefly: id => {
      const n = get().nation;
      if (!n || !mayBuild(n) || get().pit || n.log[id]) return null;
      const l = landOf(n);
      const bug = fireflies(l, n.world, !!n.log[caveKey(l)]).find(b => b.id === id);
      if (!bug) return null;
      const changes = bug.cave ? awaken(l, bug.cave, n.world) : [];
      const got: Items = { kakera: Math.ceil(exploreCost(Math.max(1, l.no)) / 5), hikari: 1 };
      if (bug.cave) {
        const bonus = { mine: 'kin', bridge: 'maruta', rescue: 'onigiri', guard: 'tetsu', bloom: 'hisui' };
        got[bonus[bug.cave.event]] = 2;
      }
      commit(changes, { log: tally(n.log, { [id]: 1 }), items: addItems(n.items, got), bar: fillBar(n.bar, got) }, 'grow');
      return got;
    },
    enterRuin: fight => {
      const n = get().nation;
      if (!n || get().pit || !mayBuild(n)) return;
      dive(createRuin(landOf(n), n.log, fight && n.yokai), { gained: 0, cleared: 0, best0: 0 });
    },
    useRuin: i => {
      const { nation: n, pit: r } = get();
      if (!n || !r?.pit.ruin) return null;
      const { ruin, world } = r.pit;
      const action = ruinAction(r.pit, i, r.open);
      if (!action) return null;
      if (action === 'wrong' || action === 'locked') return { action };
      const l = landOf(n);
      const progress = `seal:${l.id}`;
      if (action === 'light') {
        const count = seals(n.log, l) + 1;
        const changes = [{ i, from: world[i], to: bid('hikari_b') }];
        if (count === 3) for (const j of ruin.gate) changes.push({ i: j, from: world[j], to: AIR });
        stir(changes, 'break');
        patch({ log: { ...n.log, [progress]: count } });
        oneLess(1);
        return { action };
      }
      const got = treasure(l, !!clears(n.log, l), action === 'secret');
      const log = action === 'secret' ? tally(n.log, { [`cache:${l.id}`]: 1 })
        : tally({ ...n.log, [progress]: 0 }, { [`relic:${l.id}`]: 1, [`treasure:${l.kind}`]: 1 });
      stir([{ i, from: world[i], to: AIR }], 'break');
      patch({ log, items: addItems(n.items, got), bar: fillBar(n.bar, got) });
      earn(got.kakera);
      return { action, got };
    },
    enterPit: floor => {
      const n = get().nation;
      if (!n) return;
      dive(createPit(floor, 1 + Math.floor(Math.random() * 1e9), n.yokai), { gained: 0, cleared: 0, best0: n.mugen.best });
      if (n.mugen.best < floor) mugen({ best: floor });
    },
    pitDigTime: (x, y, z) => {
      const n = get().nation;
      const r = get().pit;
      if (!n || !r) return null;
      if (r.pit.ruin && at(r.pit.world, x, y, z) !== bid('cracked')) return null;
      if (at(r.pit.world, x, y, z) === HOSHI) return stoneTime(r.pit.floor, bestTier(n.items, 'tsuru'), n.mugen.plus.tsuru);
      return digSeconds(n, x, y, z, r.pit.world);
    },
    pitBreak: (x, y, z, face) => {
      const n = get().nation;
      const r = get().pit;
      if (!n || !r || get().pitDigTime(x, y, z) === null) return null;
      const { changes, got, ores, stars } = digUp(n, r.pit.world, x, y, z, face);
      const kakera = stars * stoneKakera(r.pit.floor) + ores * oreKakera({ best: r.pit.floor });
      if (kakera) got.kakera = kakera;
      stir(changes, 'break');
      patch({ items: addItems(n.items, got), bar: fillBar(n.bar, got), log: tally(n.log, stars ? { ...prefixed(got), star: stars } : prefixed(got)) });
      earn(kakera);
      if (stars && r.pit.goal === 'stones') oneLess(stars);
      return { got, star: stars > 0 };
    },
    pitChest: (x, y, z) => {
      const n = get().nation;
      const r = get().pit;
      if (!n || !r || r.pit.ruin || BLOCK_BY_ID[at(r.pit.world, x, y, z)]?.use !== 'chest') return null;
      const got = r.pit.sea ? addItems(seaLoot(r.pit.floor, Math.random), { kakera: chestKakera(r.pit.floor) }) : addItems(pitLoot(r.pit.floor, Math.random), { kakera: Math.ceil(clearKakera(r.pit.floor) * 0.8) });
      stir([{ i: idx(x, y, z), from: at(r.pit.world, x, y, z), to: AIR }], 'break');
      patch({ items: addItems(n.items, got), bar: fillBar(n.bar, got) });
      earn(got.kakera);
      return got;
    },
    pitWin: (kind, big) => {
      const n = get().nation;
      const r = get().pit;
      if (!n || !r) return {};
      if (r.pit.ruin) {
        if (r.open || nextRune(r.pit) !== undefined || r.pit.foes[0]?.kind !== kind) return {};
        oneLess(1);
        return {};
      }
      const got: Items = { ...(isBoss(kind) ? {} : YOKAI[kind].drop), kakera: Math.ceil(foeKakera(r.pit.floor) * (isBoss(kind) ? 8 : big ? 3 : 1)) };
      patch({ items: addItems(n.items, got), bar: fillBar(n.bar, got), log: tally(n.log, { win: 1, 'pit:win': 1 }) });
      earn(got.kakera);
      if (r.pit.goal === 'foes' || (r.pit.goal === 'boss' && isBoss(kind))) oneLess(1);
      return got;
    },
    pitNext: () => {
      const n = get().nation;
      const r = get().pit;
      if (!n || !r || r.pit.ruin) return 0;
      const floor = r.pit.floor + 1;
      if (r.pit.sea) {
        const kakera = seaKakera(r.pit.floor);
        mugen({ deep: Math.max(n.mugen.deep, floor) }, { items: addItems(n.items, { kakera }), log: tally(n.log, { dive: 1 }) });
        dive(seaAt(n, floor), { gained: r.gained + kakera, cleared: r.cleared + 1, best0: r.best0 });
        return kakera;
      }
      const kakera = clearKakera(r.pit.floor);
      mugen({ best: Math.max(n.mugen.best, floor) }, { items: addItems(n.items, { kakera }), log: tally(n.log, isBossFloor(r.pit.floor) ? { floor: 1, nushi: 1 } : { floor: 1 }) });
      dive(createPit(floor, 1 + Math.floor(Math.random() * 1e9), n.yokai), { gained: r.gained + kakera, cleared: r.cleared + 1, best0: r.best0 });
      return kakera;
    },
    leavePit: () => { if (get().pit) { set({ pit: null }); saveSoon(); } },
    enterSea: depth => {
      const n = get().nation;
      if (!n || (bestTier(n.items, 'kabuto') < 1 && !n.free)) return false;
      dive(seaAt(n, depth), { gained: 0, cleared: 0, best0: n.mugen.deep });
      if (n.mugen.deep < depth) mugen({ deep: depth });
      return true;
    },
    openShell: (x, y, z) => {
      const n = get().nation;
      const r = get().pit;
      if (!n || !r || BLOCK_BY_ID[at(r.pit.world, x, y, z)]?.use !== 'shell') return null;
      const got: Items = { shinju: pearls(r.pit.floor), kakera: shellKakera(r.pit.floor) };
      stir([{ i: idx(x, y, z), from: at(r.pit.world, x, y, z), to: AIR }], 'break');
      patch({ items: addItems(n.items, got), bar: fillBar(n.bar, got), log: tally(n.log, { shell: 1 }) });
      earn(got.kakera);
      oneLess(1);
      return got;
    },
    touchNushi: () => {
      const n = get().nation;
      const r = get().pit;
      const boss = r?.pit.sea?.nushi;
      if (!n || !r || !boss || r.open) return null;
      const last = r.left <= 1;
      const got = last ? scoop(n, [{ k: boss.k, g: 0, cm: boss.cm }], { shinju: 2 + pearls(r.pit.floor) }, { umi_nushi: 1 })[0] : null;
      oneLess(1);
      return got;
    },
    netFish: list => {
      const n = get().nation;
      return n && get().pit?.pit.sea && list.length ? scoop(n, list, {}, { ami: list.length }) : [];
    },

    undo: () => {
      const n = get().nation;
      const u = undos.pop();
      if (!n || !u) return;
      const back = u.changes.map(c => ({ i: c.i, from: c.to, to: c.from })).filter(c => n.world[c.i] === c.from);
      commit(back, { items: addItems(n.items, u.delta, -1), placed: Math.max(0, n.placed - u.placed) }, 'undo');
    },

    toggleDoor: (x, y, z) => {
      const n = get().nation;
      const id = n ? at(n.world, x, y, z) : AIR;
      const to = id === DOOR[0] ? DOOR[1] : id === DOOR[1] ? DOOR[0] : AIR;
      if (!n || to === AIR) return;
      // 上下に重ねた とびらは、いっしょに動く
      const changes = [y - 1, y, y + 1].filter(k => at(n.world, x, k, z) === id).map(k => ({ i: idx(x, k, z), from: id, to }));
      commit(changes, {}, 'undo');
    },
    openChest: (x, y, z) => {
      const n = get().nation;
      if (!n || BLOCK_BY_ID[at(n.world, x, y, z)]?.use !== 'chest' || !mayBuild(n)) return null;
      const land = landOf(n);
      const loot = land.kind === 'home' ? chestLoot(x, y, z) : isleLoot(land.kind);
      if (land.kind !== 'home') loot.items = { ...loot.items, kakera: Math.ceil(exploreCost(land.no) * 0.5) };
      const i = idx(x, y, z);
      commit([{ i, from: n.world[i], to: bid('hako') }], { items: addItems(n.items, loot.items), idea: n.idea + loot.idea, log: tally(n.log, { chest: 1 }), bar: fillBar(n.bar, loot.items) }, 'place');
      return loot;
    },
    setBed: (x, y, z) => { const n = get().nation; if (n) patch({ bed: [x, y, z], bedAt: n.at, log: tally(n.log, { sleep: 1 }) }); },
    morning: () => {
      const n = get().nation;
      const c = get().census;
      if (!n || !c) return {};
      const got: Items = {};
      if (c.tanbo) got.kome = Math.min(12 + (n.lands.length - 1) * 6, c.tanbo);
      if (c.ikesu) got.sakana = Math.min(6, c.ikesu * 2);
      got.daiku = morningCrew(c.people);
      // すいぞくかんの おきゃくさん
      const paid = visitKakera(visitors(n.tsuri, c.tank), n.mugen);
      if (paid) got.kakera = paid;
      const sea = seaIncome(n.lands, n.links, reachOf(n.mugen));
      const ships = sea.kakera ? { ...sea.items, kakera: sea.kakera } : sea.items;
      commit(landOf(n).uid ? [] : growWorld(n.world, Math.random), { items: addItems(addItems(n.items, got), ships) }, 'grow');
      return addItems(got, ships);
    },
    fishFor: (w, bait) => {
      const n = get().nation;
      const tier = n ? bestTier(n.items, 'sao') : 0;
      if (!n || tier < 1) return null;
      const b = baitOf(bait);
      return rollFish({ ...w, isle: landOf(n).kind }, tier, n.mugen.plus.sao, !b.item || n.free || countOf(n.items, b.item) > 0 ? bait : 'none', n.tsuri);
    },
    catchFish: (f, bait) => {
      const n = get().nation;
      if (!n) return null;
      const { plus } = n.mugen;
      const count = hasPerk('sao', plus.sao, 'twin') && Math.random() < TWIN ? 2 : 1;
      const { t, ...r } = landFish(n.tsuri, f, n.mugen, count);
      const { item } = baitOf(bait);
      const items = addItems(n.items, r.items);
      patch({ tsuri: t, idea: n.idea + r.idea, gathered: n.gathered + count, log: tally(n.log, { tsuri: count }), items: item && !n.free && countOf(items, item) > 0 ? addItems(items, { [item]: -1 }) : items });
      return { ...r, n: count };
    },
    toggleShow: key => {
      const n = get().nation;
      if (!n) return;
      const { show } = n.tsuri;
      patch({ tsuri: { ...n.tsuri, show: show.includes(key) ? show.filter(k => k !== key) : [key, ...show].slice(0, SHOW_MAX) } });
    },
    eat: key => {
      const n = get().nation;
      const f = FOOD_BY_KEY.get(key);
      if (!n || !f || countOf(n.items, key) <= 0) return 0;
      patch({ items: addItems(n.items, { [key]: -1 }), log: tally(n.log, { eat: 1 }) });
      return f.heal;
    },
    visit: zone => {
      const n = get().nation;
      if (!n || n.log[`zone:${zone}`]) return false;
      patch({ log: tally(n.log, { [`zone:${zone}`]: 1 }) });
      return true;
    },
    reward: (log, items) => {
      const n = get().nation;
      if (n) patch({ items: addItems(n.items, items), log: tally(n.log, Object.fromEntries(log.map(k => [k, 1]))), bar: fillBar(n.bar, items) });
    },
    setYokai: on => patch({ yokai: on }),
    setBar: (slot, key) => {
      const n = get().nation;
      if (!n || slot < 0 || slot >= n.bar.length) return;
      const bar = [...n.bar];
      const was = bar.indexOf(key);
      if (key && was >= 0) bar[was] = bar[slot]; // もう並んでいれば入れかえる
      bar[slot] = key;
      patch({ bar });
    },
    invent: id => {
      const n = get().nation;
      const v = INVENTIONS.find(q => q.id === id);
      if (!n || !v || n.known.includes(id) || n.chapter < v.ch || n.idea < v.cost) return false;
      patch({ idea: n.idea - v.cost, known: [...n.known, id] });
      return true;
    },
    skipQuest: id => {
      const n = get().nation;
      const q = n ? chapterOf(n)?.quests.find(v => v.id === id) : undefined;
      if (!n || !q || n.done.includes(id) || n.idea < skipCost(q)) return false;
      patch({ idea: n.idea - skipCost(q), done: [...n.done, id] });
      return true;
    },
    giveAsk: () => {
      const n = get().nation;
      const a = n ? askOf(n, get().census?.people ?? 0) : null;
      if (!n || !a || !askReady(n, a)) return false;
      patch({ items: addItems(n.items, { [a.key]: -a.n }), idea: n.idea + 1, log: tally(n.log, { ask: 1 }) });
      return true;
    },
    credit: (token, idea) => {
      const n = get().nation;
      if (!n || n.tokens.includes(token) || idea <= 0) return false;
      patch({ idea: n.idea + idea, items: addItems(n.items, { daiku: idea * CREW.point }), tokens: [...n.tokens, token], log: tally(n.log, { point: idea }) });
      void saveNow();
      return true;
    },

    rename: name => {
      const n = get().nation;
      if (!n) return;
      set({ nation: { ...n, name: cleanName(name) }, rev: get().rev + 1 });
      saveSoon();
    },
    setFlag: flag => {
      const n = get().nation;
      if (!n) return;
      set({ nation: { ...n, flag: cleanFlag(flag) }, rev: get().rev + 1 });
      saveSoon();
    },
    setFree: free => {
      const n = get().nation;
      if (!n || n.rank < TOP_RANK) return;
      set({ nation: { ...n, free }, rev: get().rev + 1 });
      saveSoon();
    },
    clearRankUp: () => set({ rankUp: null }),
    clearQuestUp: () => set({ questUp: null }),
    clearChapterUp: () => set({ chapterUp: null }),
    clearArrived: () => set({ arrived: null, greet: false }),
    clearNotice: () => set({ notice: null }),

    swapBackup: () => {
      const prev = takeBackup();
      if (!prev) return;
      begin(prev);
      saveSoon();
    },

    flush: () => { if (get().status === 'ready') void saveNow(); },
    saveNow: async () => { if (get().status === 'ready') { if (!isDirty()) saveSoon(); await saveNow(); } },
    wake: async () => {
      if (get().status !== 'ready' || get().pit) return;
      const r = await checkCloud();
      if (r === 'behind' && get().status === 'ready' && !get().pit) await get().load();
    },
    useGuest: () => {
      setLastOwner(null);
      useKuniPocket.getState().setWho(null);
      set({ status: 'closed' });
      void get().load();
    },

    explore: (gx, gz) => {
      const n = get().nation;
      if (!n || !seaOpen(n) || !clouds(n.lands).some(([x, z]) => x === gx && z === gz)) return null;
      const no = Math.max(0, ...n.lands.map(l => l.no)) + 1;
      const cost = exploreCost(no);
      if (countOf(n.items, 'kakera') < cost) return null;
      const id = `i${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
      const land: Land = { id, gx, gz, no, ...nextIsle(no, n.seed, gx, gz), size: 0, town: 0, asks: 0, tag: '', sum: NO_TALLY };
      const w = freshIsle(land);
      if (land.folk) {
        // だれかが すんでいる国: 見つけたときに、もう まちがある
        for (const bp of ['koya', 'tanbo', 'tanbo', 'kaya', 'tanbo', 'tanbo', 'koya', 'mise', 'torii', 'ido'].map(k => BLUEPRINTS.find(b => b.id === k)!)) {
          const s = findSpot(w, bp, 0, PLAZA);
          const r = s && planBuild(w, {}, skinned(bp, land.kind), s.x, s.y, s.z, s.rot, true);
          if (r && r.ok) for (const c of r.changes) w[c.i] = c.to;
        }
      }
      land.sum = tallyOf(takeCensus(w, computeLight(w)), landArea(w), []);
      keepWorld(id, w);
      if (land.folk) touchIsle(id);
      patch({ lands: [...n.lands, land], items: addItems(n.items, { kakera: -cost }), idea: n.idea + 1, log: tally(n.log, land.folk ? { isle: 1, folk: 1 } : { isle: 1, [`isle:${land.kind}`]: 1 }) });
      return id;
    },
    travel: id => {
      const n = get().nation;
      if (!n || get().pit) return false;
      if (id === n.at) return true;
      const w = worldOf(id);
      if (!w) return false;
      const from = n.at;
      const lands = settled(n);
      if (!landOf(n).uid || from === HOME) keepWorld(from, n.world);
      undos.length = 0;
      const next = extend({ ...n, lands, at: id, world: w });
      const light = computeLight(w);
      set({ nation: next, light, here: null });
      patch({ log: tally(next.log, { travel: 1 }) });
      listeners.forEach(fn => fn({ style: 'move', changes: [], light, dirty: new Set(), from }));
      return true;
    },
    growIsle: () => {
      const n = get().nation;
      if (!n || !mayBuild(n)) return 'no';
      const l = landOf(n);
      const cost = growCost(l);
      if (countOf(n.items, 'kakera') < cost) return 'missing';
      const changes = growLand(n.world, l.kind, l.seed, l.size);
      if (changes.length < GROW_LEAST) return 'full';
      rise(changes, { items: addItems(n.items, { kakera: -cost }), lands: withLand(n, l.id, { size: l.size + 1 }), log: tally(n.log, { grow: 1 }) });
      patch({ lands: settled(get().nation!) });
      return 'ok';
    },
    raiseTown: () => {
      const n = get().nation;
      if (!n || !mayBuild(n)) return 'no';
      const l = landOf(n);
      const cost = townCost(l);
      if (countOf(n.items, 'kakera') < cost) return 'missing';
      // 大きい物が入らなければ、入る物を建てる
      for (const id of [townPlan(l.town), 'kaya', 'koya', 'tanbo', 'ido']) {
        const bp = BLUEPRINTS.find(b => b.id === id)!;
        const s = findSpot(n.world, bp, 0, PLAZA);
        const r = s && planBuild(n.world, {}, skinned(bp, l.kind), s.x, s.y, s.z, s.rot, true);
        if (!s || !r || !r.ok) continue;
        undos.length = 0;
        commit(r.changes, { items: addItems(n.items, { kakera: -cost }), lands: withLand(n, l.id, { town: l.town + 1 }), log: tally(n.log, { town: 1 }) }, 'build');
        return { name: bp.name, at: [s.x, s.y, s.z] };
      }
      return 'full';
    },
    link: side => {
      const n = get().nation;
      if (!n) return 'no';
      const l = landOf(n);
      const [dx, dz] = SIDES[side];
      const to = landAt(n.lands, l.gx + dx, l.gz + dz);
      const key = linkKey(l.gx, l.gz, side);
      const now = n.links[key] ?? 0;
      if (!to || !isFriend(l) || !isFriend(to) || l.uid || now >= LINK_NAMES.length - 1) return 'no';
      const far = worldOf(to.id);
      if (!far && !to.uid) return 'no';
      const cost = linkCost(l, to, now + 1);
      if (countOf(n.items, 'kakera') < cost) return 'missing';
      if (far) { const c = bridgeCells(far, back(side), now + 1); if (to.uid) for (const q of c) far[q.i] = q.to; else edit(to.id, c); }
      undos.length = 0;
      commit(bridgeCells(n.world, side, now + 1), { items: addItems(n.items, { kakera: -cost }), links: { ...n.links, [key]: now + 1 }, log: tally(n.log, now ? { link: 1, train: 1 } : { link: 1 }) }, 'rise');
      return 'ok';
    },
    giveFolk: () => {
      const n = get().nation;
      const l = n ? landOf(n) : null;
      const a = l ? folkAsk(l) : null;
      if (!n || !l || !l.folk || !a) return 'no';
      if (countOf(n.items, a.key) < a.n) return 'missing';
      const asks = l.asks + 1;
      const friend = isFriend({ ...l, asks });
      const gift: Items = friend ? { ...FOLKS[l.folk].gift, kakera: exploreCost(l.no) } : { kakera: Math.ceil(exploreCost(l.no) * 0.2) };
      const items = addItems(addItems(n.items, { [a.key]: -a.n }), gift);
      patch({ items, idea: n.idea + (friend ? 3 : 1), lands: withLand(n, l.id, { asks }), log: tally(n.log, friend ? { gave: 1, friend: 1 } : { gave: 1 }), bar: fillBar(n.bar, gift) });
      return friend ? 'friend' : 'ok';
    },
    addFamily: (p, gx, gz) => {
      const n = get().nation;
      if (!n || p.uid === kuniUid() || n.lands.some(l => l.uid === p.uid) || !clouds(n.lands).some(([x, z]) => x === gx && z === gz)) return null;
      const id = `f${Date.now().toString(36)}`;
      const land: Land = { id, gx, gz, no: 1, kind: 'home', folk: '', seed: 0, gen: ISLE_GEN, size: 0, town: 0, asks: 0, tag: '', sum: NO_TALLY, uid: p.uid, name: p.name, flag: p.flag };
      patch({ lands: [...n.lands, land], log: tally(n.log, { family: 1 }) });
      void get().fetchFamily(id);
      return id;
    },
    fetchFamily: async id => {
      const l = get().nation?.lands.find(q => q.id === id);
      if (!l?.uid) return false;
      try {
        const theirs = unpackNation((await loadUserKuni(l.uid))?.data ?? null);
        const n = get().nation;
        const land = n?.lands.find(q => q.id === id);
        if (!n || !theirs || !land || id === n.at) return false;
        // つないだ橋は、こちらの画面の中だけに かける（相手の保存は書きかえない）
        ([0, 1, 2, 3] as const).forEach(side => { for (let k = 1; k <= (n.links[linkKey(land.gx, land.gz, side)] ?? 0); k++) for (const c of bridgeCells(theirs.world, side, k)) theirs.world[c.i] = c.to; });
        keepWorld(id, theirs.world);
        const sum = { ...NO_TALLY, area: landArea(theirs.world), homes: theirs.rank };
        set({ nation: { ...n, lands: withLand(n, id, { name: theirs.name, flag: theirs.flag, sum }) }, isleSeq: get().isleSeq + 1 });
        return true;
      } catch {
        return false;
      }
    },
    clearShips: () => set({ ships: null }),

    devGive: () => {
      const n = get().nation;
      if (!n) return;
      const lots: Items = {};
      for (const b of BLOCK_BY_KEY.values()) if (!b.fixed && !b.drop && !b.hidden && b.cat !== 'maze') lots[b.key] = 200;
      for (const k of ['nendo', 'sekitan', 'dou', 'tetsu', 'nuno', 'kami', 'kin', 'sakana', 'kome', 'ruri', 'kongou', 'hikari', 'hisui', 'daiku', 'esa_hikari', 'esa_niji']) lots[k] = 200;
      patch({ items: addItems(n.items, lots), idea: n.idea + 50 });
    },
    devTown: () => {
      const s0 = get();
      if (!s0.nation) return;
      // ひとが くるように、さかなの ずかんも そろえる。かわらを やく かまども おく
      patch({ fish: Math.max(s0.nation.fish, 260) });
      s0.devGive();
      for (const [k, key] of ['sagyoudai', 'kamado'].entries()) { const [x, z] = [PLAZA[0] + 6 + k * 2, PLAZA[1] + 6]; s0.place(x, topOf(get().nation!.world, x, z) + 1, z, key); }
      for (const id of ['koya', 'tanbo', 'kaya', 'mise', 'tanbo', 'torii', 'hashi', 'nagaya', 'tanbo', 'todai', 'shiro', 'koya', 'onsen', 'daruma', 'goju', 'suisha', 'jinja', 'kanransha', 'kujira', 'tanbo', 'tanbo']) {
        const n = get().nation;
        const bp = BLUEPRINTS.find(b => b.id === id);
        const s = n && bp ? findSpot(n.world, bp, 0, PLAZA) : null;
        if (!bp || !s) continue;
        get().devGive();
        get().build(bp, s.x, s.y, s.z, s.rot);
      }
    },
    devKakera: () => {
      const n = get().nation;
      if (n) patch({ items: addItems(n.items, { kakera: Math.max(100, countOf(n.items, 'kakera') * 999) }) });
    },
    devFish: kinds => {
      const n = get().nation;
      if (!n) return;
      let t = n.tsuri;
      FISH_KINDS.slice(0, kinds).forEach((k, i) => { for (const g of [0, 1 + (i % (GLOWS.length - 1)), 1 + ((i * 5 + 3) % (GLOWS.length - 1))]) t = landFish(t, { k: k.id, g, cm: Math.round(k.cm * 1.2) }, n.mugen).t; });
      patch({ tsuri: t, items: addItems(n.items, { sao4: 1 }) });
    },
    devSea: () => {
      const s = get();
      s.devGive();
      patch({ items: addItems(get().nation!.items, { kakera: 1e12 }), chapter: Math.max(SEA_CHAPTER, get().nation!.chapter) });
      for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1]] as const) s.explore(x, z);
      for (const l of get().nation!.lands) if (l.folk) { get().travel(l.id); for (let k = 0; k < 3; k++) { const a = folkAsk(landOf(get().nation!)); if (a) patch({ items: addItems(get().nation!.items, { [a.key]: a.n }) }); s.giveFolk(); } }
      get().travel(HOME);
      for (const side of [0, 1, 2, 3] as const) { s.link(side); if (side % 2 === 0) s.link(side); }
      s.growIsle();
      for (const l of get().nation!.lands) if (l.id !== HOME && get().travel(l.id)) for (let k = 0; k < 4; k++) s.raiseTown();
      get().travel(HOME);
    },
    devChapter: () => {
      const n = get().nation;
      if (!n || n.chapter >= LAST_CHAPTER) return;
      patch({ done: chaptersOf(n)[n.chapter].quests.map(q => q.id) });
    },
  };
});

/** 海へ出られるか（むらになるか、3つめの章がすんだら） */
export const seaOpen = (n: Nation): boolean => n.rank >= SEA_RANK || n.chapter >= SEA_CHAPTER || !!(n.old && n.chapter >= 2) || n.lands.length > 1;
export { isleState, worldOf };

/** near（ふつうは広場）から いちばん近い、つりのできる水（手引きの指差し・さおを持ったときに見せる所） */
export function findWater(world: Uint8Array, near: readonly [number, number] = PLAZA): [number, number, number] | null {
  let best: [number, number, number] | null = null;
  let score = Infinity;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    const s = Math.hypot(x - near[0], z - near[1]);
    if (s >= score || at(world, x, SEA - 1, z) !== MIZU || at(world, x, SEA - 2, z) !== MIZU || at(world, x, SEA, z) !== AIR) continue;
    score = s;
    best = [x, SEA - 1, z];
  }
  return best;
}
/** 島の中の目印（手引きの指差し・はじめの視点に使う） */
export function findTree(world: Uint8Array): [number, number, number] | null {
  let best: [number, number, number] | null = null;
  let score = Infinity;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) for (let y = SEA; y < H; y++) {
    if (world[idx(x, y, z)] !== LOG || world[idx(x, y - 1, z)] === LOG) continue;
    const s = Math.hypot(x - PLAZA[0], z - PLAZA[1]);
    if (s >= score || treeAbove(world, x, y, z).length === 0) continue;
    if (s < score) { score = s; best = [x, y, z]; }
  }
  return best;
}
