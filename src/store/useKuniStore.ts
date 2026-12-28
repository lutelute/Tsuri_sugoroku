// くにづくりの島のストア（くにを開いたときに読み込む）。
// - 島のブロック（nation.world）は大きいので、その場で書きかえて rev を進める。変わった所は onKuniChange で描画へ伝える。
// - 保存: この端末にはすぐ、クラウドには間をおいて。クラウドの番号が進んでいたら上書きしない（lib/firestore の saveUserKuni）。
import { create } from 'zustand';
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY, FOOD_BY_KEY, TOOL_KEYS, addItems, bid, countOf, craft as craftItems, digTime } from '../game/kuni/blocks';
import type { Items, Recipe } from '../game/kuni/blocks';
import { D, H, PLAZA, SEA, W, at, idx, inWorld, posOf } from '../game/kuni/world';
import type { ZoneId } from '../game/kuni/world';
import { computeLight, relight, touchChunks } from '../game/kuni/light';
import type { LightMap } from '../game/kuni/light';
import { BLUEPRINTS, findSpot, planBuild } from '../game/kuni/blueprints';
import type { Blueprint, Change } from '../game/kuni/blueprints';
import { RANKS, TOP_RANK, growWorld, nextRank, takeCensus } from '../game/kuni/nation';
import type { Census } from '../game/kuni/nation';
import { cleanFlag } from '../game/kuni/basics';
import { cleanName, createNation, packNation, pickSave, unpackNation } from '../game/kuni/save';
import type { LocalSave, Nation } from '../game/kuni/save';
import { CHAPTERS, INVENTIONS, LAST_CHAPTER, advance, askOf, askReady, chapterOf, chestLoot, gateOpen, skipCost } from '../game/kuni/story';
import type { Quest } from '../game/kuni/story';
import { getUid } from '../utils/storage';
import { loadUserKuni, saveUserKuni } from '../lib/firestore';
import { kuniKey, readJson, useKuniPocket, writeJson } from './useKuniPocket';

export type ChangeStyle = 'load' | 'place' | 'break' | 'build' | 'undo' | 'grow';
/** dirty は、明るさか形が変わって描き直す まとまりの番号（light.chunkOf） */
export interface KuniChange { style: ChangeStyle; changes: Change[]; light: LightMap; dirty: ReadonlySet<number> }
const listeners = new Set<(e: KuniChange) => void>();
/** 島が変わったときに呼ばれる（描画側が使う）。戻り値で外す */
export function onKuniChange(fn: (e: KuniChange) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

interface Undo { changes: Change[]; delta: Items; placed: number }
const UNDO_MAX = 40;
const LOCAL_MS = 700;
const CLOUD_MS = 8000;
/** クラウドの返事を待つ長さ。来なければ、この端末の島で始める */
const CLOUD_WAIT_MS = 5000;
/** 開いていない間に育つ回数の上限 */
const GROW_MAX = 24;

export type KuniStatus = 'closed' | 'loading' | 'none' | 'ready';
export type KuniNotice = 'conflict' | 'offline' | null;

interface KuniState {
  status: KuniStatus;
  nation: Nation | null;
  census: Census | null;
  light: LightMap | null;
  /** 島・持ち物が変わるたびに増える */
  rev: number;
  /** もどせる回数 */
  undoCount: number;
  /** 段が上がった合図 */
  rankUp: { seq: number; to: number } | null;
  /** かなった おねがい・章が進んだ合図 */
  questUp: { seq: number; quests: Quest[] } | null;
  chapterUp: { seq: number; to: number } | null;
  /** 開いたときに島へ入れた素材 */
  arrived: Items | null;
  /** ゲストの島をもってこられるか（はじめてのログイン） */
  guestNation: Nation | null;
  hasBackup: boolean;
  notice: KuniNotice;
  load: () => Promise<void>;
  /** くにをつくる。fromGuest なら、この端末のゲストの島を写す */
  found: (name: string, flag: string, fromGuest: boolean) => void;
  place: (x: number, y: number, z: number, key: string) => boolean;
  breakAt: (x: number, y: number, z: number) => Items | null;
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
  /** おてつだいポイントを ひらめきに かえた。同じ印（token）は二重に足さない */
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
  /** 開発用 */
  devGive: () => void;
  /** 開発用: 見本の町を建てる（ふだんと同じ建て方・段の上がり方で） */
  devTown: () => void;
  /** 開発用: つぎの章へ */
  devChapter: () => void;
}

// ===== 保存 =====

/** もとにしているクラウドの番号と、まだ送っていない変更があるか */
let cloudRev = 0;
let dirty = false;
/** 別の端末と食い違った。次に開くまでクラウドへは書かない */
let blocked = false;
let pushing = false;
let localTimer: ReturnType<typeof setTimeout> | null = null;
let cloudTimer: ReturnType<typeof setTimeout> | null = null;
/** いま開いている島の持ち主（ログインが変わったら書かない） */
let owner: string | null = null;

function writeLocal(): void {
  if (localTimer) { clearTimeout(localTimer); localTimer = null; }
  const n = useKuniStore.getState().nation;
  if (!n || getUid() !== owner) return;
  writeJson(kuniKey('save'), { rev: cloudRev, dirty, data: packNation(n) } satisfies LocalSave);
}

async function pushCloud(): Promise<void> {
  if (cloudTimer) { clearTimeout(cloudTimer); cloudTimer = null; }
  const st = useKuniStore.getState();
  const uid = owner;
  if (!uid || !st.nation || !dirty || blocked || pushing || getUid() !== uid) return;
  pushing = true;
  const sent = st.rev;
  try {
    const next = await saveUserKuni(uid, packNation(st.nation), cloudRev);
    if (owner !== uid) return;
    if (next === null) blocked = true;
    else {
      cloudRev = next;
      dirty = useKuniStore.getState().rev !== sent;
      writeLocal();
    }
  } catch {
    // 通信がないとき: dirty のまま残り、次の変更か次に開いたときに送る
  } finally {
    pushing = false;
    if (dirty && !blocked && !cloudTimer) cloudTimer = setTimeout(() => void pushCloud(), CLOUD_MS);
  }
}

function saveSoon(): void {
  dirty = owner !== null;
  if (!localTimer) localTimer = setTimeout(writeLocal, LOCAL_MS);
  if (owner && !blocked && !cloudTimer) cloudTimer = setTimeout(() => void pushCloud(), CLOUD_MS);
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e instanceof Error ? e : new Error(String(e))); });
  });
}

// ===== 島の書きかえ =====

const undos: Undo[] = [];
let seq = 0;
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
const LEAVES = new Set([bid('happa'), bid('sakura'), bid('momiji')]);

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
export function digSeconds(n: Nation, x: number, y: number, z: number): number | null {
  const def = BLOCK_BY_ID[at(n.world, x, y, z)];
  if (!def || def.fixed) return null;
  if (n.free) return 0.12;
  // 木はまるごと切るので、葉を押しても幹と同じだけかかる
  if ((def.id === LOG || LEAVES.has(def.id)) && wholeTree(n.world, x, y, z).length) return digTime(BLOCK_BY_ID[LOG]!, n.items);
  return digTime(def, n.items);
}

/** その作り方が、いま使えるか（ひらめき・さぎょうだい・かまど） */
export function canMake(n: Nation, c: Census, r: Recipe): boolean {
  return gateOpen(n, r) && (n.free || r.at === 'te' || (r.at === 'dai' ? c.dai : c.kama));
}

export const useKuniStore = create<KuniState>((set, get) => {
  /** 変わった所を島に書き、調べ直して、描画と保存へ伝える */
  function commit(changes: Change[], patch: Partial<Nation>, style: ChangeStyle, opts: { undoable?: boolean } = {}): void {
    const n = get().nation;
    if (!n) return;
    for (const c of changes) n.world[c.i] = c.to;
    let next: Nation = { ...n, ...patch };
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
    const census = changes.length || !get().census ? takeCensus(n.world, light) : get().census!;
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
    set({ nation: p.nation, light, census, rankUp, questUp, chapterUp, rev: get().rev + 1, undoCount: undos.length });
    if (changes.length || style === 'load') listeners.forEach(fn => fn({ style, changes, light, dirty }));
    if (style !== 'load') saveSoon();
  }
  /** ブロックは変わらない書きかえ */
  const patch = (p: Partial<Nation>) => commit([], p, 'place');

  /** 読み込んだ島を始める。すごろくで拾った素材と、その間にたった時間もここで入れる */
  function begin(n: Nation): void {
    undos.length = 0;
    set({ status: 'ready', nation: n, light: null, census: null, rankUp: null, questUp: null, chapterUp: null });
    const p = useKuniPocket.getState().takePocket();
    const got = Object.values(p.items).reduce((a, b) => a + b, 0);
    for (let k = 0; k < Math.min(GROW_MAX, p.ticks); k++) for (const c of growWorld(n.world, Math.random)) n.world[c.i] = c.to;
    commit([], { gathered: n.gathered + got, items: addItems(n.items, p.items) }, 'load');
    set({ arrived: got > 0 ? p.items : null });
    if (got > 0 || p.ticks > 0) { saveSoon(); writeLocal(); }
  }

  return {
    status: 'closed',
    nation: null,
    census: null,
    light: null,
    rev: 0,
    undoCount: 0,
    rankUp: null,
    questUp: null,
    chapterUp: null,
    arrived: null,
    guestNation: null,
    hasBackup: false,
    notice: null,

    load: async () => {
      if (get().status === 'loading') return;
      const uid = getUid();
      set({ status: 'loading', notice: null, arrived: null, guestNation: null });
      owner = uid;
      blocked = false;
      const local = readJson<LocalSave>(kuniKey('save'));
      const mine = unpackNation(local?.data ?? null);
      let cloud: { rev: number; data: string } | null = null;
      let offline = false;
      if (uid) {
        try {
          cloud = await withTimeout(loadUserKuni(uid), CLOUD_WAIT_MS);
        } catch {
          offline = true;
        }
        if (getUid() !== uid) { set({ status: 'closed' }); return; }
      }
      const theirs = unpackNation(cloud?.data ?? null);
      const pick = pickSave(mine ? local : null, theirs ? cloud!.rev : null);
      // クラウドを読めないまま新しい島を作ると、あとで前の島とぶつかる。番号は 0 のままなので上書きはされない
      if (pick === 'local') {
        cloudRev = cloud?.rev ?? (local?.rev ?? 0);
        dirty = uid !== null && (local?.dirty ?? false);
      } else {
        cloudRev = cloud!.rev;
        dirty = false;
        if (pick === 'conflict' && local) writeJson(kuniKey('backup'), local.data);
      }
      const n = pick === 'local' ? mine : theirs;
      set({
        hasBackup: unpackNation(readJson<string>(kuniKey('backup'))) !== null,
        notice: pick === 'conflict' ? 'conflict' : offline ? 'offline' : null,
      });
      if (!n) {
        // ログインしたばかりで島がなければ、この端末のゲストの島を写せる
        const guest = uid ? readJson<LocalSave>('tsuri_kuni_save') : null;
        set({ status: 'none', nation: null, census: null, light: null, guestNation: unpackNation(guest?.data ?? null) });
        return;
      }
      begin(n);
      if (pick !== 'local') writeLocal();
      if (dirty) saveSoon();
    },

    found: (name, flag, fromGuest) => {
      const guest = get().guestNation;
      begin(fromGuest && guest ? { ...guest, world: guest.world.slice() } : createNation(1 + Math.floor(Math.random() * 1e9), name, flag));
      set({ guestNation: null });
      saveSoon();
      writeLocal();
    },

    place: (x, y, z, key) => {
      const n = get().nation;
      const def = BLOCK_BY_KEY.get(key);
      if (!n || !def || def.hidden || !inWorld(x, y, z) || y >= H - 1) return false;
      if (!n.free && countOf(n.items, key) <= 0) return false;
      const i = idx(x, y, z);
      const old = BLOCK_BY_ID[n.world[i]];
      if (old && old.shape !== 'cross' && old.shape !== 'liquid') return false;
      const under = BLOCK_BY_ID[at(n.world, x, y - 1, z)];
      if (def.needsGround && (!under || (under.solid < 0.5 && under.key !== key))) return false;
      if (def.wall) {
        // たいまつ・はしご: 床か、よこの壁に付ける（はしごは、はしごの続きにも）
        const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => BLOCK_BY_ID[at(n.world, x + dx, y, z + dz)]?.opaque);
        const chain = def.climb && [y - 1, y + 1].some(k => BLOCK_BY_ID[at(n.world, x, k, z)]?.climb);
        if (!side && !chain && !(under && under.solid >= 0.5)) return false;
      }
      let items = n.free ? n.items : addItems(n.items, { [key]: -1 });
      if (old) items = addItems(items, dropOf(old.id));
      commit([{ i, from: n.world[i], to: def.id }], { items, placed: n.placed + 1, log: tally(n.log, { [`put:${key}`]: 1 }) }, 'place', { undoable: true });
      return true;
    },

    breakAt: (x, y, z) => {
      const n = get().nation;
      if (!n || !inWorld(x, y, z)) return null;
      const w = n.world;
      const def = BLOCK_BY_ID[at(w, x, y, z)];
      if (!def || digSeconds(n, x, y, z) === null) return null;
      const tree = wholeTree(w, x, y, z);
      const cells: [number, number, number][] = tree.length ? tree : [[x, y, z]];
      // 支えのいる物（花・なえ・たけ・はた・たいまつ）は、支えをこわすと一緒に取れる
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
      const changes = cells.map(([a, b, c]) => {
        const i = idx(a, b, c);
        got = addItems(got, dropOf(w[i]));
        return { i, from: w[i], to: AIR };
      });
      commit(flood(w, changes), { items: addItems(n.items, got), log: tally(n.log, got, 'get:'), bar: fillBar(n.bar, got) }, 'break', { undoable: true });
      return got;
    },

    build: (bp, x, y, z, rot) => {
      const n = get().nation;
      if (!n) return 'outside';
      const r = planBuild(n.world, n.items, bp, x, y, z, rot, n.free);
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
      if (!n || BLOCK_BY_ID[at(n.world, x, y, z)]?.use !== 'chest') return null;
      const loot = chestLoot(x, y, z);
      const i = idx(x, y, z);
      commit([{ i, from: n.world[i], to: bid('hako') }], { items: addItems(n.items, loot.items), idea: n.idea + loot.idea, log: tally(n.log, { chest: 1 }), bar: fillBar(n.bar, loot.items) }, 'place');
      return loot;
    },
    setBed: (x, y, z) => { const n = get().nation; if (n) patch({ bed: [x, y, z], log: tally(n.log, { sleep: 1 }) }); },
    morning: () => {
      const n = get().nation;
      const c = get().census;
      if (!n || !c) return {};
      const got: Items = {};
      if (c.tanbo) got.kome = Math.min(12, c.tanbo);
      if (c.ikesu) got.sakana = Math.min(6, c.ikesu * 2);
      commit(growWorld(n.world, Math.random), { items: addItems(n.items, got) }, 'grow');
      return got;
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
      patch({ idea: n.idea + idea, tokens: [...n.tokens, token], log: tally(n.log, { point: idea }) });
      writeLocal();
      void pushCloud();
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
    clearArrived: () => set({ arrived: null }),
    clearNotice: () => set({ notice: null }),

    swapBackup: () => {
      const cur = get().nation;
      const prev = unpackNation(readJson<string>(kuniKey('backup')));
      if (!cur || !prev) return;
      writeJson(kuniKey('backup'), packNation(cur));
      begin(prev);
      saveSoon();
    },

    flush: () => {
      if (get().status !== 'ready') return;
      writeLocal();
      void pushCloud();
    },

    devGive: () => {
      const n = get().nation;
      if (!n) return;
      const lots: Items = {};
      for (const b of BLOCK_BY_KEY.values()) if (!b.fixed && !b.drop && !b.hidden) lots[b.key] = 200;
      for (const k of ['nendo', 'sekitan', 'dou', 'tetsu', 'nuno', 'kami', 'kin', 'sakana', 'kome', 'ruri', 'kongou', 'hikari', 'hisui']) lots[k] = 200;
      patch({ items: addItems(n.items, lots), idea: n.idea + 50 });
    },
    devTown: () => {
      for (const id of ['koya', 'tanbo', 'kaya', 'mise', 'tanbo', 'torii', 'hashi', 'nagaya', 'tanbo', 'todai', 'shiro', 'koya', 'onsen', 'daruma', 'goju', 'suisha', 'jinja', 'kanransha', 'kujira', 'tanbo', 'tanbo']) {
        const n = get().nation;
        const bp = BLUEPRINTS.find(b => b.id === id);
        const s = n && bp ? findSpot(n.world, bp, 0, PLAZA) : null;
        if (!bp || !s) continue;
        get().devGive();
        get().build(bp, s.x, s.y, s.z, s.rot);
      }
    },
    devChapter: () => {
      const n = get().nation;
      if (!n || n.chapter >= LAST_CHAPTER) return;
      patch({ done: CHAPTERS[n.chapter].quests.map(q => q.id) });
    },
  };
});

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
