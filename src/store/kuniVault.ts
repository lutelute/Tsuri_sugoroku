// くにづくりの保存の番人: この端末（localStorage）と クラウド（Firestore）への読み書きを、ここだけで行う。
// - 保存は「本体」と「島の中身」（家の島のほか、島1つずつ）。島の中身には印（tag）が付いていて、変わった島だけを書く・送る。
// - クラウドへは、本体と変わった島を ひとまとめに送る。クラウドの番号（rev）が進んでいたら、どれも書かない（別の端末の続きを消さない）。
// - 読めなかった島は「いまは行けない」にして、上書きしない。食い違ったら クラウドを使い、この端末の分は「まえの しま」に取っておく。
import { HOME } from '../game/kuni/sea';
import type { Land, Links } from '../game/kuni/sea';
import type { World } from '../game/kuni/world';
import { asIsleText, freshIsle, isNewer, newTag, packIsle, packNation, pickSave, unpackIsle, unpackNation } from '../game/kuni/save';
import type { IsleText, LocalSave, Nation } from '../game/kuni/save';
import { loadUserIsle, loadUserKuni, saveUserKuni } from '../lib/firestore';
import type { KuniIsleDoc } from '../lib/firestore';
import { SeatSignedOutError } from '../lib/seats';
import { kuniKey, kuniUid, readJson, writeJson } from './useKuniPocket';

/** 画面に出す、保存のようす */
export type SaveState = 'saved' | 'waiting' | 'sending' | 'offline' | 'blocked' | 'signedout' | 'full';
export interface SaveInfo {
  /** クラウドへも残すか（ログインしていなければ、この端末だけ） */
  cloud: boolean;
  state: SaveState;
  /** さいごに ぜんぶ残せた時刻（まだなら 0） */
  at: number;
}

const LOCAL_MS = 700;
const CLOUD_MS = 8000;
/** 送れなかったときに、つぎに ためすまで */
const RETRY_MS = 15000;
/** クラウドの返事を待つ長さ。来なければ、この端末の島で始める */
const CLOUD_WAIT_MS = 5000;
/** 開いた島を いくつまで、そのまま持っておくか（家の島は べつ） */
const WORLDS = 6;
/** 島の一覧だけの控え。前の版の画面で保存されると一覧が落ちるので、もどせるように別に置く */
const LIST = 'list';

/** ストア側の、いまのくに */
interface Host {
  nation: () => Nation | null;
  rev: () => number;
  /** 印だけを書きかえる（変わったことにはしない） */
  setLands: (lands: Land[]) => void;
  show: (info: SaveInfo) => void;
  /** 島が読めた・読めなかった */
  isles: () => void;
}
let host: Host | null = null;
export const connectVault = (h: Host): void => { host = h; };

/** いま開いている くにの持ち主（ログインが変わったら書かない） */
let owner: string | null = null;
/** もとにしているクラウドの番号と、まだ送っていない変更があるか */
let cloudRev = 0;
let dirty = false;
/** 別の端末と食い違った。次に読み直すまで、クラウドへは書かない */
let blocked = false;
let pushing = false;
let savedAt = 0;
let localTimer: ReturnType<typeof setTimeout> | null = null;
let cloudTimer: ReturnType<typeof setTimeout> | null = null;
/** クラウドにある島の中身の印と、一覧の控え */
let sent: Record<string, string> = {};
let sentList = '';
/** 島の中身の文字。この端末に まだ書いていない物は unsaved */
let texts = new Map<string, IsleText>();
let unsaved = new Set<string>();
/** 開いた島（いまいる島のほか）。書きかえて、まだ文字にしていない物は touched */
let worlds = new Map<string, World>();
let touched = new Set<string>();
/** 読み込んでいる途中の島・読めなかった島 */
let coming = new Set<string>();
let away = new Set<string>();

function show(state: SaveState): void {
  if (state === 'saved') savedAt = Date.now();
  host?.show({ cloud: owner !== null, state, at: savedAt });
}

// ===== 島の中身 =====

export type IsleState = 'here' | 'coming' | 'away';
export const isleState = (id: string): IsleState => (coming.has(id) ? 'coming' : away.has(id) ? 'away' : 'here');

/** その島の中身。書きかえてよい（書きかえたら touchIsle を呼ぶ）。読めていない島は null */
export function worldOf(id: string): World | null {
  const n = host?.nation();
  if (!n) return null;
  if (id === n.at) return n.world;
  const have = worlds.get(id);
  if (have) { if (id !== HOME) { worlds.delete(id); worlds.set(id, have); } return have; }
  const l = n.lands.find(q => q.id === id);
  if (!l || l.uid || isleState(id) !== 'here') return null;
  const text = texts.get(id);
  const w = text ? unpackIsle(l, text.data) : l.tag ? null : freshIsle(l);
  if (w) keepWorld(id, w);
  return w;
}
/** 開いた島を持っておく。多くなったら、書き終わっている古い物から手ばなす */
export function keepWorld(id: string, w: World): void {
  worlds.set(id, w);
  const n = host?.nation();
  for (const k of [...worlds.keys()]) {
    if (worlds.size <= WORLDS) break;
    if (k !== HOME && k !== id && k !== n?.at && !touched.has(k)) worlds.delete(k);
  }
}
export function touchIsle(id: string): void { touched.add(id); }

/** 書きかえた島を文字にして、新しい印を付ける */
function stamp(n: Nation): Nation {
  if (!touched.size) return n;
  const lands = n.lands.map(l => {
    if (!touched.has(l.id) || l.id === HOME || l.uid) return l;
    const w = l.id === n.at ? n.world : worlds.get(l.id);
    if (!w) return l;
    const next = { ...l, tag: newTag() };
    texts.set(l.id, packIsle(next, w));
    unsaved.add(l.id);
    return next;
  });
  touched.clear();
  host?.setLands(lands);
  return { ...n, lands };
}

/** 本体の文字。るすばんの時間を数えられるように、いまの時刻を入れる */
function pack(n: Nation): string {
  return packNation({ ...n, mugen: { ...n.mugen, seen: Date.now() } }, n.at === HOME ? n.world : worlds.get(HOME) ?? n.world);
}
const listOf = (n: Nation): string => (n.lands.length > 1 ? JSON.stringify({ lands: n.lands, links: n.links }) : '');

// ===== この端末 =====

const isleKey = (id: string, uid: string | null = owner) => kuniKey(`isle-${id}`, uid);

/** いっぱいのとき: クラウドに同じ物がある島の控えを消して、すきまを作る。1つでも消せたら true */
function evict(): boolean {
  let any = false;
  try {
    for (const key of Object.keys(localStorage)) {
      const m = /^tsuri_kuni_isle-([a-z0-9]+)_(.+)$/i.exec(key);
      if (!m) continue;
      const inCloud = m[2] === owner ? sent[m[1]] : readJson<LocalSave>(kuniKey('save', m[2]))?.sent?.[m[1]];
      if (inCloud && asIsleText(readJson(key))?.tag === inCloud) { localStorage.removeItem(key); any = true; }
    }
  } catch { /* 使えない環境では、なにもできない */ }
  return any;
}
const put = (key: string, value: unknown): boolean => writeJson(key, value) || (evict() && writeJson(key, value));

/** この端末に書く。書けなければ false */
function writeLocal(): boolean {
  if (localTimer) { clearTimeout(localTimer); localTimer = null; }
  const cur = host?.nation();
  if (!cur || kuniUid() !== owner) return true;
  const n = stamp(cur);
  let ok = true;
  for (const id of [...unsaved]) {
    const text = texts.get(id);
    if (!text || put(isleKey(id), text)) unsaved.delete(id);
    // クラウドにある島は、ここに控えが無くても なくならない
    else if (!owner || sent[id] !== text.tag) ok = false;
  }
  const list = listOf(n);
  if (list && !owner) put(isleKey(LIST), { tag: 'list', data: list } satisfies IsleText);
  if (!put(kuniKey('save', owner), { rev: cloudRev, dirty, data: pack(n), sent } satisfies LocalSave)) ok = false;
  if (!ok) show('full');
  else if (!owner) show('saved');
  return ok;
}

// ===== クラウド =====

async function pushCloud(): Promise<void> {
  if (cloudTimer) { clearTimeout(cloudTimer); cloudTimer = null; }
  const uid = owner;
  const cur = host?.nation();
  if (!uid || !cur || !host || !dirty || blocked || pushing || kuniUid() !== uid) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    // 通信がない: 送らずに待つ（つながったら KuniApp がよぶ）
    show('offline');
    cloudTimer ??= setTimeout(() => void pushCloud(), RETRY_MS);
    return;
  }
  pushing = true;
  show('sending');
  const n = stamp(cur);
  const rev = host.rev();
  const base = cloudRev;
  const [mySent, myTexts] = [sent, texts];
  const list = listOf(n);
  const isles: KuniIsleDoc[] = n.lands.flatMap(l => { const t = texts.get(l.id); return t && !l.uid && t.tag === l.tag && sent[l.id] !== l.tag ? [{ id: l.id, ...t }] : []; });
  if (list && list !== sentList) isles.push({ id: LIST, tag: 'list', data: list });
  let wait = CLOUD_MS;
  try {
    const next = await saveUserKuni(uid, pack(n), base, isles);
    if (next !== null) for (const q of isles) if (q.id !== LIST) mySent[q.id] = q.tag;
    if (owner !== uid || myTexts !== texts) {
      // 送っている間に、ほかの人の くにへ切りかわった。その人の控えに、送れた番号を書いておく
      const was = readJson<LocalSave>(kuniKey('save', uid));
      if (next !== null && was?.rev === base) writeJson(kuniKey('save', uid), { ...was, rev: next, dirty: false, sent: mySent } satisfies LocalSave);
      return;
    }
    if (next === null) { blocked = true; show('blocked'); return; }
    cloudRev = next;
    sentList = list;
    dirty = host.rev() !== rev;
    if (writeLocal() || !dirty) show(dirty ? 'waiting' : 'saved');
  } catch (e) {
    // 通信がないとき: dirty のまま残り、しばらくしてから・つながったとき・次に開いたときに送る
    if (owner !== uid) return;
    wait = RETRY_MS;
    show(e instanceof SeatSignedOutError ? 'signedout' : 'offline');
  } finally {
    pushing = false;
    if (dirty && !blocked && !cloudTimer && owner === uid) cloudTimer = setTimeout(() => void pushCloud(), wait);
  }
}

/** 変わったので、まもなく保存する */
export function saveSoon(): void {
  dirty = owner !== null;
  if (!localTimer) localTimer = setTimeout(writeLocal, LOCAL_MS);
  if (owner && !blocked) {
    if (!cloudTimer) cloudTimer = setTimeout(() => void pushCloud(), CLOUD_MS);
    if (!pushing) show('waiting');
  }
}
/** いますぐ、できる所まで保存する。終わったら（失敗でも）もどる */
export async function saveNow(): Promise<void> {
  writeLocal();
  await pushCloud();
}
export const isDirty = (): boolean => dirty;

// ===== 読み込み =====

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e instanceof Error ? e : new Error(String(e))); });
  });
}
/** 前の版の画面で保存されて、島の一覧が落ちていたら、控えからもどす */
function withList(n: Nation, list: string | undefined): Nation {
  if (n.lands.length > 1 || !list) return n;
  try {
    const back = JSON.parse(list) as { lands?: Land[]; links?: Links };
    const body = JSON.parse(packNation(n)) as Record<string, unknown>;
    return unpackNation(JSON.stringify({ ...body, lands: back.lands, links: back.links })) ?? n;
  } catch {
    return n;
  }
}
const isOld = (data: string | undefined): boolean => { try { return ((JSON.parse(data ?? '{}') as { v?: number }).v ?? 0) < 3; } catch { return false; } };

export type Loaded = { is: 'locked' | 'newer' | 'changed' } | { is: 'ok'; nation: Nation | null; notice: 'conflict' | 'offline' | null; push: boolean };

/** uid の人の くにを読む。extra は、いっしょに読む物（すごろくの袋） */
export async function loadVault<T>(uid: string | null, extra: (uid: string) => Promise<T>): Promise<{ got: Loaded; extra: T | null }> {
  if (localTimer) { clearTimeout(localTimer); localTimer = null; }
  if (cloudTimer) { clearTimeout(cloudTimer); cloudTimer = null; }
  owner = uid;
  blocked = false;
  dirty = false;
  savedAt = 0;
  [sent, sentList, texts, unsaved, worlds, touched, coming, away] = [{}, '', new Map(), new Set(), new Map(), new Set(), new Set(), new Set()];
  const local = readJson<LocalSave>(kuniKey('save', uid));
  let cloud: { rev: number; data: string } | null = null;
  let more: T | null = null;
  let offline = false;
  if (uid) {
    try {
      [cloud, more] = await withTimeout(Promise.all([loadUserKuni(uid), extra(uid).catch(() => null)]), CLOUD_WAIT_MS);
    } catch (e) {
      if (e instanceof SeatSignedOutError) return { got: { is: 'locked' }, extra: null };
      offline = true;
    }
    if (kuniUid() !== uid) return { got: { is: 'changed' }, extra: null };
  }
  if (isNewer(local?.data) || isNewer(cloud?.data)) return { got: { is: 'newer' }, extra: null };
  const mine = unpackNation(local?.data ?? null);
  const theirs = unpackNation(cloud?.data ?? null);
  // 読めない保存がクラウドにあったら、新しい くにで上書きする前に、写しを取っておく
  if (cloud && !theirs) put(kuniKey('broken', uid), cloud.data);
  const pick = pickSave(mine ? local : null, theirs ? cloud!.rev : null);
  let n = pick === 'local' ? mine : theirs;
  // クラウドを読めないまま新しい島を作ると、あとで前の島とぶつかる。番号は 0 のままなので、上書きはされない
  cloudRev = pick === 'local' ? cloud?.rev ?? local?.rev ?? 0 : cloud!.rev;
  dirty = pick === 'local' && uid !== null && (local?.dirty ?? false);
  sent = theirs ? Object.fromEntries(theirs.lands.filter(l => l.tag && !l.uid).map(l => [l.id, l.tag])) : { ...(local?.sent ?? {}) };
  if (pick === 'conflict' && mine && local) keepBackup(local.data, mine, theirs, id => asIsleText(readJson(isleKey(id))));
  if (n && isOld(pick === 'local' ? local?.data : cloud?.data)) {
    const list = uid && !offline ? await withTimeout(loadUserIsle(uid, LIST), CLOUD_WAIT_MS).catch(() => null) : asIsleText(readJson(isleKey(LIST)));
    n = withList(n, list?.data);
  }
  if (n) n = await loadIsles(n, offline);
  if (kuniUid() !== uid) return { got: { is: 'changed' }, extra: null };
  return { got: { is: 'ok', nation: n, notice: pick === 'conflict' ? 'conflict' : offline ? 'offline' : null, push: dirty }, extra: more };
}

/** 島の中身を そろえる: この端末の控えの印が合えばそれを、なければクラウドから。いまいる島だけ待って、残りは うしろで読む */
async function loadIsles(n: Nation, offline: boolean): Promise<Nation> {
  const uid = owner;
  const mine = texts;
  const lost: Land[] = [];
  for (const l of n.lands) {
    if (l.id === HOME || l.uid || !l.tag) continue;
    const t = asIsleText(readJson(isleKey(l.id)));
    if (t?.tag === l.tag) texts.set(l.id, t);
    else lost.push(l);
  }
  const fix = new Map<string, string>();
  const fetchOne = async (l: Land): Promise<void> => {
    let doc: IsleText | null = null;
    let failed = offline || !uid;
    if (uid && !offline) try { doc = await withTimeout(loadUserIsle(uid, l.id), CLOUD_WAIT_MS); } catch { failed = true; }
    if (texts !== mine) return;
    coming.delete(l.id);
    // 印が合わないときも、ある物を使う（この端末に書けなかった・クラウドに無かった島を、空にしない）
    const t = doc ?? asIsleText(readJson(isleKey(l.id)));
    if (t && (doc?.tag === l.tag || !failed)) {
      texts.set(l.id, { tag: t.tag, data: t.data });
      if (t.tag !== l.tag) fix.set(l.id, t.tag);
      if (doc) unsaved.add(l.id);
    } else away.add(l.id);
  };
  const first = lost.find(l => l.id === n.at);
  if (first) await fetchOne(first);
  const rest = lost.filter(l => l !== first);
  for (const l of rest) coming.add(l.id);
  if (rest.length) void Promise.all(rest.map(fetchOne)).then(() => {
    if (texts !== mine) return;
    const cur = host?.nation();
    if (cur && fix.size) host?.setLands(cur.lands.map(l => (fix.has(l.id) ? { ...l, tag: fix.get(l.id)! } : l)));
    host?.isles();
    if (unsaved.size && !localTimer) localTimer = setTimeout(writeLocal, LOCAL_MS);
  });
  let next: Nation = fix.size ? { ...n, lands: n.lands.map(l => (fix.has(l.id) ? { ...l, tag: fix.get(l.id)! } : l)) } : n;
  if (next.at !== HOME) {
    const l = next.lands.find(q => q.id === next.at);
    const t = l && texts.get(l.id);
    const w = l && !l.uid ? (t ? unpackIsle(l, t.data) : l.tag ? null : freshIsle(l)) : null;
    if (w) { worlds.set(HOME, next.world); next = { ...next, world: w }; } else next = { ...next, at: HOME };
  }
  return next;
}

/** 表に出たとき: 別の端末が進めていたら 'behind'（こちらに書きかけが無ければ、読み直せば続きになる） */
export async function checkCloud(): Promise<'same' | 'behind' | 'clash'> {
  const uid = owner;
  if (!uid || pushing || !host?.nation()) return 'same';
  try {
    const doc = await withTimeout(loadUserKuni(uid), CLOUD_WAIT_MS);
    if (owner !== uid || pushing || !doc || doc.rev <= cloudRev) return 'same';
    if (!dirty) return 'behind';
    blocked = true;
    show('blocked');
    return 'clash';
  } catch {
    return 'same';
  }
}

// ===== まえの しま（食い違ったときの控え） =====

interface Backup { data: string; isles: Record<string, IsleText> }
function readBackup(): Backup | null {
  const b = readJson<string | Backup>(kuniKey('backup', owner));
  if (typeof b === 'string') return { data: b, isles: {} };
  return b && typeof b.data === 'string' ? { data: b.data, isles: b.isles ?? {} } : null;
}
/** mine の本体と、other と中身のちがう島を取っておく */
function keepBackup(data: string, mine: Nation, other: Nation | null, textOf: (id: string) => IsleText | null | undefined): void {
  const isles: Backup['isles'] = {};
  for (const l of mine.lands) {
    if (l.id === HOME || l.uid || !l.tag || other?.lands.find(q => q.id === l.id)?.tag === l.tag) continue;
    const t = textOf(l.id);
    if (t) isles[l.id] = t;
  }
  put(kuniKey('backup', owner), { data, isles } satisfies Backup);
}
export const hasBackup = (): boolean => { const b = readBackup(); return !!b && unpackNation(b.data) !== null; };
/** いまのくにを控えに回し、控えのくにを返す */
export function takeBackup(): Nation | null {
  const cur = host?.nation();
  const b = readBackup();
  const prev = unpackNation(b?.data ?? null);
  if (!cur || !b || !prev) return null;
  const now = stamp(cur);
  const data = pack(now);
  keepBackup(data, now, prev, id => texts.get(id));
  const was = texts;
  [texts, unsaved, worlds, touched, coming, away] = [new Map(), new Set(), new Map(), new Set(), new Set(), new Set()];
  for (const l of prev.lands) {
    if (l.id === HOME || l.uid || !l.tag) continue;
    const t = b.isles[l.id] ?? was.get(l.id);
    if (t && t.tag === l.tag) { texts.set(l.id, t); unsaved.add(l.id); } else away.add(l.id);
  }
  return openAt(prev);
}
function openAt(n: Nation): Nation {
  if (n.at === HOME) return n;
  const l = n.lands.find(q => q.id === n.at);
  const t = l && texts.get(l.id);
  const w = l && !l.uid ? (t ? unpackIsle(l, t.data) : l.tag ? null : freshIsle(l)) : null;
  if (!w) return { ...n, at: HOME };
  worlds.set(HOME, n.world);
  return { ...n, world: w };
}

// ===== ゲストの くにを、アカウントへ うつす =====

/** この端末の、ログインしていないときの くに */
export function readGuest(): Nation | null {
  const n = unpackNation(readJson<LocalSave>(kuniKey('save', null))?.data ?? null);
  return n && isOld(readJson<LocalSave>(kuniKey('save', null))?.data) ? withList(n, asIsleText(readJson(isleKey(LIST, null)))?.data) : n;
}
/** ゲストの くにの写しを、いまの持ち主の くにとして始める（ゲストの くには、そのまま残る） */
export function adoptGuest(n: Nation): Nation {
  for (const l of n.lands) {
    if (l.id === HOME || l.uid || !l.tag) continue;
    const t = asIsleText(readJson(isleKey(l.id, null)));
    if (t) { texts.set(l.id, t); unsaved.add(l.id); } else away.add(l.id);
  }
  return openAt({ ...n, world: n.world.slice(), lands: n.lands.map(l => { const t = texts.get(l.id); return t ? { ...l, tag: t.tag } : l; }) });
}

// ===== ひとつ前に開いていた人 =====

const LAST = 'tsuri_kuni_last';
/** さいごに くにを開いたアカウント。ログインが切れたときに、だまってゲストの島を出さないため */
export function lastOwner(): { uid: string; name: string } | null {
  const p = readJson<{ uid?: unknown; name?: unknown }>(LAST);
  return p && typeof p.uid === 'string' ? { uid: p.uid, name: typeof p.name === 'string' ? p.name : '' } : null;
}
export function setLastOwner(p: { uid: string; name: string } | null): void { writeJson(LAST, p); }
