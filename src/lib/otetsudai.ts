// おてつだいアプリのポイント帳（Google Apps Script のウェブアプリ）から引き出して、くにづくりの ひらめきに かえる。
// - つなぐ先の URL は、おうちの人が画面で入れる。リポジトリには書かない。
// - 引き出しには1回ごとの印（token）を付け、送る前に控えを残す。返事が来なければ、同じ印でもう一度たずねる
//   （ポイント帳は同じ印を二度引かない。くにの側も同じ印を二度足さない）。
// - ポイントが無い人も遊ぶ。つないでいない くにでは「おてつだい」を画面に出さない（hasLink・hooks/usePointLink）。
// - 1台の iPad を みんなで使う。端末が覚えたアドレスで つなげるのは、ポイント帳で その くにの持ち主に つながっている名前だけ。
//   名前を選べるのは、アドレスを入れた（リンクで開いた）ときだけで、ほかの人の名前は出さない（namesFor）。
import { kuniKey, readJson, writeJson } from '../store/useKuniPocket';

/** つながる相手: ポイント帳の URL と、その中の名前 */
export interface PointLink { url: string; user: string; label: string }
export interface PointPerson { name: string; label: string; uid: string; balance: number }
/** 送ったかもしれない引き出しの控え */
export interface PendingDraw extends PointLink { token: string; amount: number }

const URL_KEY = 'tsuri_otetsudai_url';
const TIMEOUT = 20000;

/** ポイント帳の URL として使えるか（Apps Script のウェブアプリだけ。開発中は手元の偽物も） */
export function cleanUrl(text: string): string | null {
  const t = text.trim();
  if (/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(t)) return t;
  if (import.meta.env.DEV && /^http:\/\/(localhost|127\.0\.0\.1):\d+\/[\w/-]*$/.test(t)) return t;
  return null;
}

/** おうちの人のリンクで開いた。つなぐまで、名前を選んでよい */
let invited = false;
export const isInvited = (): boolean => invited;

/** おうちの人が送ったリンク（…#otetsudai=URL）で開いたら、URL を覚えて、番地から消す */
export function takeUrlFromHash(): void {
  const m = /^#otetsudai=(.+)$/.exec(window.location.hash);
  if (!m) return;
  let url: string | null = null;
  try { url = cleanUrl(decodeURIComponent(m[1])); } catch { /* こわれたリンク */ }
  if (url) { writeJson(URL_KEY, url); invited = true; }
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}
export const savedUrl = (): string => cleanUrl(readJson<string>(URL_KEY) ?? '') ?? '';

export function readLink(): PointLink | null {
  const l = readJson<Partial<PointLink>>(kuniKey('point'));
  const url = cleanUrl(typeof l?.url === 'string' ? l.url : '');
  return url && l && typeof l.user === 'string' && l.user ? { url, user: l.user, label: typeof l.label === 'string' ? l.label : l.user } : null;
}
export function writeLink(l: PointLink | null): void {
  writeJson(kuniKey('point'), l);
  if (l) { writeJson(URL_KEY, l.url); invited = false; }
  watchers.forEach(f => f());
}
const watchers = new Set<() => void>();
/** つないだ・やめたときに知らせる */
export function watchLink(f: () => void): () => void {
  watchers.add(f);
  return () => { watchers.delete(f); };
}
/** いまの くにが ポイント帳に つながっているか（引きかえの途中も） */
export const hasLink = (): boolean => readLink() !== null || readPending() !== null;
export function readPending(): PendingDraw | null {
  const p = readJson<PendingDraw>(kuniKey('draw'));
  return p && typeof p.token === 'string' && typeof p.amount === 'number' && cleanUrl(p.url ?? '') ? p : null;
}
export function clearPending(key = kuniKey('draw')): void {
  writeJson(key, null);
}

async function ask(url: string, q: Record<string, string>): Promise<Record<string, unknown>> {
  const u = new URL(url);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), TIMEOUT);
  try {
    const r = await fetch(u, { credentials: 'omit', signal: stop.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(t);
  }
}
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** ポイント帳にいる人（自分の番号とつながっている人が先頭） */
export async function listPeople(url: string, uid: string | null): Promise<PointPerson[]> {
  const r = await ask(url, { action: 'users' });
  if (r.ok !== true || !Array.isArray(r.users)) throw new Error('users');
  const list = (r.users as Record<string, unknown>[])
    .filter(v => typeof v?.name === 'string' && v.name !== '')
    .map(v => ({ name: v.name as string, label: typeof v.displayName === 'string' && v.displayName ? v.displayName : (v.name as string), uid: typeof v.tsuriUid === 'string' ? v.tsuriUid : '', balance: Math.floor(num(v.balance)) }));
  return list.sort((a, b) => Number(uid !== null && b.uid === uid) - Number(uid !== null && a.uid === uid));
}

/** この端末の、ほかの くにで使っている名前 */
export function namesInUse(): Set<string> {
  const mine = kuniKey('point');
  const names = new Set<string>();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || k === mine || !/^tsuri_kuni_point(_|$)/.test(k)) continue;
    const user = readJson<Partial<PointLink>>(k)?.user;
    if (typeof user === 'string') names.add(user);
  }
  return names;
}
/** その くに（uid）で選べる名前。ほかのアカウントの人と、ほかの くにで使っている名前は出さない */
export const namesFor = (list: readonly PointPerson[], uid: string | null, used: ReadonlySet<string>): PointPerson[] =>
  list.filter(p => (p.uid === '' || p.uid === uid) && !used.has(p.name));

export async function readBalance(l: PointLink): Promise<number> {
  const r = await ask(l.url, { action: 'bank', user: l.user });
  if (r.ok !== true) throw new Error('bank');
  return Math.floor(num(r.balance));
}

export type DrawResult = { ok: true; token: string; amount: number; balance: number } | { ok: false; reason: 'short'; balance: number } | { ok: false; reason: 'net' };

/**
 * 引き出す。前の控えが残っていれば、まずそれを片づける（amount は使わない）。
 * ok が返ったら、くにへ足してから clearPending を呼ぶ。
 */
export async function draw(l: PointLink, amount: number): Promise<DrawResult> {
  const key = kuniKey('draw');
  const p: PendingDraw = readPending() ?? { ...l, token: `kuni_${crypto.randomUUID()}`, amount };
  // 控えを残せない環境で送ると、ポイントだけ減ることがあるので送らない
  if (!writeJson(key, p)) return { ok: false, reason: 'net' };
  try {
    const r = await ask(p.url, { action: 'withdraw', user: p.user, amount: String(p.amount), token: p.token });
    if (r.ok === true) return { ok: true, token: p.token, amount: p.amount, balance: Math.floor(num(r.balance)) };
    // 名前や数がおかしいときは引かれていないので、控えを残さない
    if (r.error === 'no user' || r.error === 'bad amount') clearPending(key);
    if (r.error === 'insufficient') { clearPending(key); return { ok: false, reason: 'short', balance: Math.floor(num(r.balance)) }; }
  } catch { /* 届いたかわからない。控えは残す */ }
  return { ok: false, reason: 'net' };
}
