import { beforeEach, describe, expect, it, vi } from 'vitest';

// 端末の保存と、ポイント帳の代わり（本物には つながない）
const env = vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { if (env.full) throw new Error('quota'); mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  const env = { mem, full: false, balance: 30, seen: new Map<string, number>(), mode: 'ok' as 'ok' | 'lost' | 'down', calls: [] as URL[] };
  return env;
});
vi.mock('../utils/storage', () => ({ getUid: () => null }));

import { kuniKey, writeJson } from '../store/useKuniPocket';
import { cleanUrl, clearPending, draw, hasLink, isInvited, listPeople, namesFor, namesInUse, readBalance, readLink, readPending, takeUrlFromHash, savedUrl, watchLink, writeLink } from './otetsudai';

const URL1 = 'https://script.google.com/macros/s/AKfy_test-1/exec';
const link = { url: URL1, user: 'てすと', label: 'てすとさん' };

beforeEach(() => {
  env.mem.clear();
  env.seen.clear();
  Object.assign(env, { full: false, balance: 30, mode: 'ok', calls: [] });
  vi.stubGlobal('fetch', async (u: URL) => {
    env.calls.push(u);
    if (env.mode === 'down') throw new TypeError('offline');
    const q = u.searchParams;
    let r: Record<string, unknown> = { ok: false, error: 'no user' };
    if (q.get('action') === 'users') r = { ok: true, users: [{ name: 'a', displayName: 'あ', tsuriUid: 'u1', balance: 3 }, { name: 'b', displayName: '', tsuriUid: 'u2', balance: 8.7 }, { bad: 1 }] };
    else if (!q.get('user')) r = { ok: false, error: 'no user' };
    else if (q.get('action') === 'bank') r = { ok: true, balance: env.balance };
    else if (q.get('action') === 'withdraw') {
      const [n, t] = [Number(q.get('amount')), q.get('token')!];
      if (env.seen.has(t)) r = { ok: true, balance: env.balance, withdrawn: env.seen.get(t), duplicate: true };
      else if (env.balance < n) r = { ok: false, error: 'insufficient', balance: env.balance };
      else { env.seen.set(t, n); env.balance -= n; r = { ok: true, balance: env.balance, withdrawn: n }; }
      if (env.mode === 'lost') throw new TypeError('lost');
    }
    return new Response(JSON.stringify(r));
  });
});

describe('おてつだいポイントの引きかえ', () => {
  it('Apps Script のウェブアプリの番地だけ受けつける', () => {
    expect(cleanUrl(` ${URL1} `)).toBe(URL1);
    expect(cleanUrl('https://script.google.com/a/macros/example.com/s/AK-1/exec')).not.toBeNull();
    for (const t of ['', 'http://script.google.com/macros/s/A/exec', 'https://example.com/macros/s/A/exec', `${URL1}?x=1`, 'https://script.google.com/macros/s/A/dev', 'javascript:alert(1)', 'https://script.google.com.example.com/macros/s/A/exec']) expect(cleanUrl(t), t).toBeNull();
  });

  it('人の一覧は、つながっている人が先頭。残高は切り捨て', async () => {
    expect((await listPeople(URL1, 'u2')).map(p => [p.name, p.label, p.balance])).toEqual([['b', 'b', 8], ['a', 'あ', 3]]);
    expect(await readBalance(link)).toBe(30);
  });

  it('引き出せたら、その数だけ返る。控えは、くにへ足してから消す', async () => {
    const r = await draw(link, 5);
    expect(r).toMatchObject({ ok: true, amount: 5, balance: 25 });
    expect(readPending()).toMatchObject({ amount: 5, user: 'てすと' });
    clearPending();
    expect(readPending()).toBeNull();
    // つぎは別の印になる
    const r2 = await draw(link, 1);
    expect(r.ok && r2.ok && r.token !== r2.token).toBe(true);
  });

  it('返事がとどかなかったら同じ印でたずね直し、二重には引かれない', async () => {
    env.mode = 'lost';
    expect(await draw(link, 7)).toEqual({ ok: false, reason: 'net' });
    const held = readPending()!;
    expect(env.balance).toBe(23);
    env.mode = 'down';
    expect(await draw(link, 99)).toEqual({ ok: false, reason: 'net' });
    env.mode = 'ok';
    // 別の数を選んでいても、まず前の分を片づける
    expect(await draw(link, 99)).toEqual({ ok: true, token: held.token, amount: 7, balance: 23 });
    expect(env.balance).toBe(23);
  });

  it('足りないときは引かれず、控えも残らない', async () => {
    expect(await draw(link, 31)).toEqual({ ok: false, reason: 'short', balance: 30 });
    expect(readPending()).toBeNull();
    expect(await draw({ ...link, user: '' }, 1)).toEqual({ ok: false, reason: 'net' });
    expect(readPending()).toBeNull();
  });

  it('控えを残せない端末では、引き出しを送らない', async () => {
    env.full = true;
    expect(await draw(link, 5)).toEqual({ ok: false, reason: 'net' });
    expect(env.calls).toHaveLength(0);
    expect(env.balance).toBe(30);
  });

  it('リンクで開くと番地を覚えて、画面の番地から消す。あやしい番地は覚えない', () => {
    const at = (hash: string) => { const history = { replaceState: vi.fn() }; vi.stubGlobal('window', { location: { hash, pathname: '/x/', search: '' }, history }); takeUrlFromHash(); return history.replaceState; };
    expect(at('')).not.toHaveBeenCalled();
    expect(at(`#otetsudai=${encodeURIComponent('https://example.com/exec')}`)).toHaveBeenCalledWith(null, '', '/x/');
    expect(savedUrl()).toBe('');
    expect(at(`#otetsudai=${encodeURIComponent(URL1)}`)).toHaveBeenCalledOnce();
    expect(savedUrl()).toBe(URL1);
    writeLink(link);
    expect(readLink()).toEqual(link);
    writeLink(null);
    expect(readLink()).toBeNull();
  });

  it('選べる名前に、ほかのアカウントの人と、ほかの くにで使っている名前は出ない', () => {
    const who = (name: string, uid = '') => ({ name, label: name, uid, balance: 1 });
    const list = [who('a', 'u1'), who('b', 'u2'), who('c'), who('d')];
    const names = (uid: string | null) => namesFor(list, uid, namesInUse()).map(p => p.name);
    expect(names('u2')).toEqual(['b', 'c', 'd']);
    expect(names(null)).toEqual(['c', 'd']);
    // 同じ iPad の ほかの くに（u9）が c を使っている。自分の くにの控えは数えない
    writeJson(kuniKey('point', 'u9'), { url: URL1, user: 'c', label: 'c' });
    writeLink({ url: URL1, user: 'd', label: 'd' });
    expect(names(null)).toEqual(['d']);
  });

  it('つないだか どうかが すぐ わかる。引きかえの途中も つながっている うちに入れる', async () => {
    const seen: boolean[] = [];
    const off = watchLink(() => seen.push(hasLink()));
    expect(hasLink()).toBe(false);
    writeLink(link);
    writeLink(null);
    off();
    writeLink(link);
    expect(seen).toEqual([true, false]);
    env.mode = 'lost';
    await draw(link, 1);
    writeLink(null);
    expect(hasLink()).toBe(true);
  });

  it('おうちの人のリンクで名前を選べるのは、1回つなぐまで', () => {
    vi.stubGlobal('window', { location: { hash: `#otetsudai=${encodeURIComponent(URL1)}`, pathname: '/x/', search: '' }, history: { replaceState: vi.fn() } });
    takeUrlFromHash();
    expect(isInvited()).toBe(true);
    writeLink(link);
    expect(isInvited()).toBe(false);
    expect(savedUrl()).toBe(URL1);
  });
});
