import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 端末の保存（localStorage）・ログイン・クラウドの代わり
const env = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const env0 = { room: Infinity };
  const store = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { let n = v.length; for (const [q, t] of mem) if (q !== k) n += t.length; if (n > env0.room) throw new Error('QuotaExceededError'); mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  };
  // Object.keys(localStorage) で名前が並ぶように
  (globalThis as { localStorage?: unknown }).localStorage = new Proxy(store, { ownKeys: () => [...mem.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  return Object.assign(env0, { mem, uid: null as string | null, cloud: null as { rev: number; data: string } | null, isles: new Map<string, { id: string; tag: string; data: string }>(), sends: [] as string[][], down: false, other: null as { rev: number; data: string } | null, bag: new Map<string, { items: Record<string, number>; ticks: number }>(), out: new Set<string>(), book: {} as Record<string, boolean>, books: new Map<string, Record<string, boolean>>() });
});
vi.mock('../utils/storage', () => ({ getUid: () => env.uid, loadEncyclopedia: () => env.book }));
vi.mock('../lib/firestore', () => ({
  loadUserKuni: async (uid: string) => { if (env.out.has(uid)) throw new SeatSignedOutError(); if (env.down) throw new Error('offline'); return uid === 'k2' ? env.other : env.cloud; },
  loadKuniPocket: async (uid: string) => env.bag.get(uid) ?? null,
  loadUserEncyclopedia: async (uid: string) => env.books.get(uid) ?? {},
  addKuniPocket: async (uid: string, items: Record<string, number>, ticks: number) => {
    if (env.out.has(uid)) throw new SeatSignedOutError();
    const b = env.bag.get(uid) ?? { items: {}, ticks: 0 };
    for (const [k, n] of Object.entries(items)) b.items[k] = (b.items[k] ?? 0) + n;
    env.bag.set(uid, { items: b.items, ticks: b.ticks + ticks });
  },
  loadUserIsle: async (_uid: string, id: string) => { if (env.down) throw new Error('offline'); return env.isles.get(id) ?? null; },
  saveUserKuni: async (_uid: string, data: string, baseRev: number, isles: { id: string; tag: string; data: string }[] = []) => {
    if (env.down) throw new Error('offline');
    if ((env.cloud?.rev ?? 0) !== baseRev) return null;
    env.sends.push(isles.map(q => q.id));
    for (const q of isles) env.isles.set(q.id, q);
    env.cloud = { rev: baseRev + 1, data };
    return env.cloud.rev;
  },
}));

vi.mock('./useAuthStore', () => ({ useAuthStore: { getState: () => ({ user: env.uid ? { uid: env.uid, displayName: 'てすと' } : null }) } }));
vi.mock('../lib/seats', () => { class SeatSignedOutError extends Error {} return { SeatSignedOutError }; });

import { SeatSignedOutError } from '../lib/seats';
import { useKuniStore } from './useKuniStore';
import { useKuniPocket } from './useKuniPocket';
import { findSpot, BLUEPRINTS } from '../game/kuni/blueprints';
import { digSeconds, findTree, seaOpen, worldOf } from './useKuniStore';
import { D, H, PLAZA, SEA, SIZE, at, idx, posOf, topOf } from '../game/kuni/world';
import { AIR, addItems, bid } from '../game/kuni/blocks';
import { CHAPTERS, INVENTIONS, bpOpen, chapterOf, homeOpen } from '../game/kuni/story';
import { CREW } from '../game/kuni/crew';
import { computeLight } from '../game/kuni/light';
import { packNation, unpackNation } from '../game/kuni/save';
import { DEFAULT_FLAG } from '../game/kuni/basics';
import { boardKakera, clearKakera, forgeCost, foundKakera, homeCost, restRate } from '../game/kuni/mugen';
import { homeBed, homeNeeds } from '../game/kuni/home';
import { GLOWS } from '../game/kuni/fishArt';
import { baitOf, fishKey, hasGlow, newTsuri } from '../game/kuni/tsuri';
import { mixOf } from '../game/kuni/mix';
import { DECK, folkAsk, onLine } from '../game/kuni/sea';
import { fireflies, nextRune, relicCount, seals } from '../game/kuni/adventure';
import { RUIN_WORKS } from '../game/kuni/ruinWorks';

const st = () => useKuniStore.getState();
/** 島は 70万マスの表なので、toEqual を使わずに見くらべる */
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(a, b) === 0;
/** 保存のタイマーを進めて、クラウドへの書きこみまで終わらせる */
const settle = async () => { await vi.advanceTimersByTimeAsync(20_000); };
/** 別の端末・次に開いたとき、のつもりで読み直す */
const reopen = async () => { useKuniStore.setState({ status: 'closed', nation: null, census: null, light: null }); await st().load(); };

beforeEach(() => {
  vi.useFakeTimers();
  env.mem.clear();
  env.uid = null;
  env.cloud = null;
  env.isles.clear();
  env.sends.length = 0;
  env.down = false;
  env.room = Infinity;
  env.other = null;
  env.bag.clear();
  env.out.clear();
  env.book = {};
  env.books.clear();
  useKuniPocket.setState({ who: null, people: [] });
  useKuniStore.setState({ status: 'closed', nation: null, census: null, light: null, rankUp: null, questUp: null, chapterUp: null, arrived: null, notice: null, guestNation: null, hasBackup: false });
});
afterEach(async () => { await settle(); vi.useRealTimers(); });

async function start(name = 'てすと') {
  await st().load();
  expect(st().status).toBe('none');
  st().found(name, DEFAULT_FLAG, false);
}

describe('くにのストア', () => {
  it('はじめの章: 木を切り、さぎょうだいを置き、つるはしを作ると、つぎの章へ。家とたんぼで むらになる', async () => {
    await start();
    expect(st().craft('tsuru1', 1)).toBe(false); // さぎょうだいが まだ無い
    let trees = 0;
    while ((st().nation!.log['get:maruta'] ?? 0) < 10) {
      expect(st().breakAt(...findTree(st().nation!.world)!)).not.toBeNull();
      expect(++trees).toBeLessThanOrEqual(3);
    }
    expect(st().questUp?.quests.map(q => q.id)).toEqual(['logs']);
    expect(st().nation!.items.happa).toBeGreaterThanOrEqual(22); // 切った木の葉で、テントの屋根が ふける
    expect(st().craft('sagyoudai', 1)).toBe(true);
    expect(st().nation!.bar).toContain('sagyoudai');
    const [x, z] = [PLAZA[0] + 6, PLAZA[1] + 6];
    expect(st().place(x, topOf(st().nation!.world, x, z) + 1, z, 'sagyoudai')).toBe(true);
    expect(st().census!.dai).toBe(true);
    const raise = (id: string) => { const bp = BLUEPRINTS.find(b => b.id === id)!; const s = findSpot(st().nation!.world, bp, 0, PLAZA)!; return st().build(bp, s.x, s.y, s.z, s.rot); };
    expect(raise('tent')).toBe('ok');
    expect(st().census!).toMatchObject({ homes: 0, people: 0 }); // テントに ひとは すまない
    expect(st().chapterUp?.to).toBe(1);
    expect(st().nation!).toMatchObject({ chapter: 1, done: [], idea: 3 });
    // 2つめの章: つるはし・いし・かまど。いえは、まだ せっけいずが開かない
    expect(bpOpen(st().nation!, BLUEPRINTS.find(b => b.id === 'koya')!)).toBe(false);
    expect(homeOpen(st().nation!)).toBe(false);
    st().reward([], { maruta: 8 });
    expect(st().craft('tsuru1', 1)).toBe(true);
    const near = (key: string) => { const w = st().nation!.world; for (let i = SIZE - 1; i >= 0; i--) if (w[i] === bid(key)) return posOf(i); throw new Error(key); };
    while ((st().nation!.log['get:ishi'] ?? 0) < 20) st().breakAt(...near('ishi'));
    expect(st().craft('kawara', 1)).toBe(false); // かまどが まだ無い
    expect(st().craft('kamado', 1)).toBe(true);
    expect(st().place(x + 2, topOf(st().nation!.world, x + 2, z) + 1, z, 'kamado')).toBe(true);
    expect(st().nation!.chapter).toBe(2);
    // 3つめの章: かわらを やく。だいくさんが いないと建たない
    st().reward([], { maruta: 10, ishi: 4, suna: 2, tsuchi: 12, happa: 6 });
    expect(st().craft('kawara', 1)).toBe(true);
    expect(raise('koya')).toBe('missing');
    st().reward([], { daiku: 7 });
    expect([raise('koya'), raise('tanbo')]).toEqual(['ok', 'ok']);
    expect(st().nation!.items.daiku ?? 0).toBe(0);
    // いえと たべものが あっても、さかなの ずかんが 10しゅるいになるまで ひとは こない
    expect(st().census!).toMatchObject({ homes: 2, people: 0, wish: 0 });
    env.book = Object.fromEntries(Array.from({ length: 10 }, (_, k) => [`f${k}`, true]));
    await settle();
    await reopen();
    expect(st().moved).toBe(2);
    expect(st().census!.people).toBe(2);
    expect(st().rankUp?.to).toBe(1);
    expect(st().nation!).toMatchObject({ rank: 1, chapter: 3, fish: 10 });
    expect(homeOpen(st().nation!)).toBe(true);
  });

  it('v6.2 までの くには、いえも ひとも 章も へらない', async () => {
    await start();
    st().devGive();
    const put = (id: string) => { const bp = BLUEPRINTS.find(b => b.id === id)!; const s = findSpot(st().nation!.world, bp, 0, PLAZA)!; expect(st().build(bp, s.x, s.y, s.z, s.rot)).toBe('ok'); };
    put('koya'); put('tanbo');
    await settle();
    // 前の形の保存（v3）に書きかえる: 2つめの章（はじめの いえ）の途中
    const key = [...env.mem.keys()].find(k => k.startsWith('tsuri_kuni_save'))!;
    const save = JSON.parse(env.mem.get(key)!) as { data: string };
    const { fish, base, plans, old, ...rest } = JSON.parse(save.data) as Record<string, unknown>;
    expect([fish, base, plans, old]).toEqual([0, 0, [], false]);
    env.mem.set(key, JSON.stringify({ ...save, data: JSON.stringify({ ...rest, v: 3, chapter: 1, done: ['koya', 'tanbo'], items: { ita: 1 } }) }));
    await reopen();
    expect(st().census!.people).toBe(2);
    expect(st().nation!).toMatchObject({ base: 2, old: true, chapter: 2 }); // ふたり すんでいるので、つぎの章（いしの どうぐ）へ
    expect(st().nation!.items.daiku).toBe(CREW.veteran);
    expect(st().greet).toBe(true); // だいくさんの紹介は、このとき1回だけ
    expect(chapterOf(st().nation!)!.id).toBe('ishi');
    expect(homeOpen(st().nation!)).toBe(true);
    expect(seaOpen(st().nation!)).toBe(true);
    // もういちど開いても、だいくさんは ふえない
    await settle();
    await reopen();
    expect(st().nation!.items.daiku).toBe(CREW.veteran);
    expect(st().greet).toBe(false);
    expect(st().nation!.base).toBe(2);
  });

  it('まちづくりの工事と称号が、せっけいずと ひらめきになって とどく', async () => {
    await start();
    const idea = st().nation!.idea;
    useKuniPocket.getState().receive({ daiku: 2, plan_res: 2 }, '', 0, false);
    expect(useKuniPocket.getState().note).toMatchObject({ items: { daiku: 2 }, learnt: true });
    useKuniPocket.getState().receive({ idea: 4 }, '', 0, false);
    await settle();
    await reopen();
    expect(st().nation!).toMatchObject({ plans: ['res'], idea: idea + 4 });
    expect(st().nation!.items.daiku).toBe(2);
    expect(st().learnt).toEqual(['res']);
    const kaya = BLUEPRINTS.find(b => b.id === 'kaya')!;
    expect(bpOpen(st().nation!, kaya)).toBe(false); // はじめの いえが すむまでは まだ
    expect(bpOpen({ ...st().nation!, chapter: 3 }, kaya)).toBe(true);
    await settle();
    await reopen();
    expect([st().learnt, st().nation!.idea]).toEqual([[], idea + 4]);
  });

  it('道具が足りない石はこわせない。掘った所へは、となりの水が流れこむ', async () => {
    await start();
    const w = () => st().nation!.world;
    const find = (key: string) => { const b = bid(key); for (let i = 0; i < SIZE; i++) if (w()[i] === b) return posOf(i); throw new Error(key); };
    const ore = find('ko_kongou');
    expect(digSeconds(st().nation!, ...ore)).toBeNull();
    expect(st().breakAt(...ore)).toBeNull();
    st().reward([], { tsuru3: 1 });
    expect(st().breakAt(...ore)).toEqual({ kongou: 1, kakera: 1 }); // こうせきには かけらが少し付く
    expect(st().breakAt(...find('iwa'))).toBeNull();
    // 海の底の砂を1つ掘ると、水が入る。もどすと砂にもどる
    const MIZU = bid('mizu');
    let sea = -1;
    for (let i = 0; i < SIZE && sea < 0; i++) if (w()[i] === bid('suna') && w()[i + 1] === MIZU) sea = i;
    st().breakAt(...posOf(sea));
    expect(w()[sea]).toBe(MIZU);
    st().undo();
    expect(w()[sea]).toBe(bid('suna'));
    // 部分的に計算し直した光が、ぜんぶの計算と同じ
    const full = computeLight(w());
    expect(same(st().light!.sky, full.sky) && same(st().light!.lamp, full.lamp)).toBe(true);
  });

  it('壁のたいまつは、壁をこわすと一緒に取れる。空中には置けない。とびらは開け閉めできる', async () => {
    await start();
    st().devGive();
    const w = () => st().nation!.world;
    const [x, z] = [PLAZA[0], PLAZA[1]];
    const y = topOf(w(), x, z, SEA + 3) + 1;
    expect(st().place(x, y + 4, z, 'taimatsu')).toBe(false);
    for (const k of [0, 1, 2]) expect(st().place(x, y + k, z, 'ishigaki')).toBe(true);
    expect(st().place(x + 1, y + 2, z, 'taimatsu')).toBe(true);
    expect(st().breakAt(x, y + 2, z)).toEqual({ ishigaki: 1, taimatsu: 1 });
    expect(at(w(), x + 1, y + 2, z)).toBe(AIR);
    for (const k of [0, 1]) expect(st().place(x + 2, y + k, z, 'tobira')).toBe(true);
    st().toggleDoor(x + 2, y + 1, z);
    expect([at(w(), x + 2, y, z), at(w(), x + 2, y + 1, z)]).toEqual([bid('tobira_ake'), bid('tobira_ake')]);
    expect(st().breakAt(x + 2, y, z)).toEqual({ tobira: 1 });
  });

  it('たからばこは1回だけ。ひらめきで はつめいでき、足りなければできない', async () => {
    await start();
    const w = st().nation!.world;
    const i = w.indexOf(bid('takara'));
    const loot = st().openChest(...posOf(i))!;
    expect(loot.idea).toBeGreaterThan(0);
    expect(st().nation!.idea).toBe(loot.idea);
    expect(st().openChest(...posOf(i))).toBeNull();
    const v = INVENTIONS.find(q => q.ch === 1 && q.cost === 1)!;
    expect(st().invent(v.id)).toBe(false); // まだ その章でない
    st().devChapter();
    const idea = st().nation!.idea;
    expect(st().invent(v.id)).toBe(true);
    expect(st().nation!.idea).toBe(idea - v.cost);
    expect(st().invent(v.id)).toBe(false);
  });

  it('おてつだいポイントの同じ引きかえは、二度は足さない（開き直しても）', async () => {
    await start();
    const idea = st().nation!.idea;
    expect(st().credit('kuni_a', 5)).toBe(true);
    expect(st().credit('kuni_a', 5)).toBe(false);
    st().flush();
    await reopen();
    expect(st().credit('kuni_a', 5)).toBe(false);
    expect(st().nation!.idea).toBe(idea + 5);
  });

  it('朝になると、たんぼから おこめ がとれる。食べると げんきがもどり、数が減る', async () => {
    await start();
    st().devGive();
    const tanbo = BLUEPRINTS.find(b => b.id === 'tanbo')!;
    const s = findSpot(st().nation!.world, tanbo, 0, PLAZA)!;
    st().build(tanbo, s.x, s.y, s.z, s.rot);
    const kome = st().nation!.items.kome;
    const got = st().morning();
    expect(got.kome).toBeGreaterThan(0);
    expect(got.daiku).toBe(CREW.morning);
    expect(st().nation!.items.kome).toBeGreaterThan(kome);
    const n = st().nation!.items.onigiri;
    expect(st().eat('onigiri')).toBeGreaterThan(0);
    expect(st().nation!.items.onigiri).toBe(n - 1);
    expect(st().eat('ishi')).toBe(0);
  });

  it('見本の町を建てても、段と章のつじつまが合い、保存して読み戻せる', async () => {
    await start();
    st().devTown();
    expect(st().census!.people).toBeGreaterThan(9);
    for (let k = 0; k < 20; k++) st().devChapter();
    expect(st().nation!.chapter).toBe(CHAPTERS.length);
    const before = st().nation!;
    const back = unpackNation(packNation(before))!;
    expect(same(back.world, before.world)).toBe(true);
    // クラウドの1件の上限（1MB）に、じゅうぶん収まる
    expect(packNation(before).length).toBeLessThan(120_000);
    expect(idx(0, 0, 1)).toBe(H);
    expect(idx(1, 0, 0)).toBe(D * H);
  });

  it('葉を押しても幹を押しても、木は1本まるごと取れる。家の柱と、置いた葉は1つずつ', async () => {
    await start();
    const w = () => st().nation!.world;
    const [x, y, z] = findTree(w())!;
    const before = w().slice();
    const fromTrunk = st().breakAt(x, y, z)!;
    st().undo();
    expect(same(w(), before)).toBe(true);
    let top = y;
    while (at(w(), x, top + 1, z) === bid('maruta')) top++;
    const fromLeaf = st().breakAt(x + 1, top, z)!;
    expect(fromLeaf).toEqual(fromTrunk);
    expect(at(w(), x, y, z)).toBe(0);
    expect(fromTrunk.maruta).toBeGreaterThanOrEqual(4);
    // 葉が宙に残らない
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let k = y; k < y + 9; k++) expect([bid('happa'), bid('sakura')]).not.toContain(at(w(), x + dx, k, z + dz));
    // 丸太を立てて葉を1枚のせても、木とはみなさない
    st().place(x, y, z, 'maruta');
    st().place(x, y + 1, z, 'happa');
    expect(st().breakAt(x, y + 1, z)).toEqual({ happa: 1 });
    expect(st().breakAt(x, y, z)).toEqual({ maruta: 1 });
  });

  it('置く・こわす・もどすで、島と持ち物がぴったり元に戻る', async () => {
    await start();
    const world = st().nation!.world.slice();
    const items = { ...st().nation!.items };
    const s = findSpot(world, BLUEPRINTS[1], 0, PLAZA)!;
    expect(st().place(s.x, s.y, s.z, 'maruta')).toBe(true);
    expect(st().nation!.items.maruta).toBe(items.maruta - 1);
    expect(st().place(s.x, s.y, s.z, 'maruta')).toBe(false); // 同じ所には置けない
    expect(st().place(s.x, s.y + 1, s.z, 'kin_b')).toBe(false); // 持っていない
    st().breakAt(s.x, s.y - 1, s.z);
    expect(st().undoCount).toBe(2);
    st().undo();
    st().undo();
    expect(same(st().nation!.world, world)).toBe(true);
    expect(st().nation!.items).toEqual(items);
  });

  it('閉じて開き直しても残る。すごろくで拾った素材がとどく', async () => {
    await start('のこるくに');
    st().place(PLAZA[0], 60, PLAZA[1], 'suna');
    st().flush();
    useKuniPocket.getState().receive({ tetsu: 2 }, '', 0, true);
    await reopen();
    expect(st().status).toBe('ready');
    expect(st().nation!.name).toBe('のこるくに');
    expect(st().arrived).toEqual({ tetsu: 2, kakera: 3, daiku: CREW.stop }); // 止まった分の かけらと だいくさんも
    expect(st().nation!.items.tetsu).toBe(2);
    await reopen();
    expect(st().arrived).toBeNull(); // 二重に入らない
    expect(st().nation!.items.tetsu).toBe(2);
  });

  it('ログインしていれば、別の端末でも続きができる', async () => {
    env.uid = 'u1';
    await start('クラウド');
    await settle();
    expect(env.cloud?.rev).toBe(1);
    env.mem.clear(); // 別の端末
    await reopen();
    expect(st().status).toBe('ready');
    expect(st().nation!.name).toBe('クラウド');
  });

  it('2台で別々に進めたら、上書きせずに片方を取っておき、入れかえられる', async () => {
    env.uid = 'u1';
    await start('ひとつめ');
    await settle();
    // つながらない間にこの端末で進め、その間に別の端末が先に書いた
    env.down = true;
    st().rename('このきかい');
    await settle();
    env.down = false;
    env.cloud = { rev: 2, data: JSON.stringify({ ...JSON.parse(env.cloud!.data), name: 'べつのきかい' }) };
    await reopen();
    expect(st().notice).toBe('conflict');
    expect(st().nation!.name).toBe('べつのきかい');
    expect(st().hasBackup).toBe(true);
    st().swapBackup();
    expect(st().nation!.name).toBe('このきかい');
    await settle();
    expect(unpackNation(env.cloud!.data)!.name).toBe('このきかい');
    st().swapBackup();
    expect(st().nation!.name).toBe('べつのきかい');
  });

  it('はじめてログインしたとき、ゲストの島をもってこられる。ゲストの島は消えない', async () => {
    await start('ゲスト');
    st().flush();
    env.uid = 'u2';
    await reopen();
    expect(st().status).toBe('none');
    expect(st().guestNation?.name).toBe('ゲスト');
    st().found('', '', true);
    expect(st().nation!.name).toBe('ゲスト');
    await settle();
    expect(env.cloud?.rev).toBe(1);
    // ログインが切れたら、だまってゲストの島を出さずに、つなぎなおすかを聞く
    env.uid = null;
    await reopen();
    expect(st()).toMatchObject({ status: 'locked', lockedBy: { uid: 'u2', name: 'てすと' } });
    st().useGuest();
    await settle();
    expect(st().nation!.name).toBe('ゲスト');
    await reopen();
    expect(st().status).toBe('ready');
  });

  it('つながらないときは、この端末の島で遊べて、あとで送る', async () => {
    env.uid = 'u3';
    await start('まえ');
    await settle();
    env.down = true;
    await reopen();
    expect(st().notice).toBe('offline');
    st().rename('あと');
    await settle();
    expect(unpackNation(env.cloud!.data)!.name).toBe('まえ');
    env.down = false;
    await settle();
    expect(unpackNation(env.cloud!.data)!.name).toBe('あと');
  });
});

const BLOCK = (w: Uint8Array, p: readonly number[]) => at(w, p[0], p[1], p[2]);
const have = (k: string) => st().nation!.items[k] ?? 0;
/** はじめの いえの章がすんだ所から */
const afterHome = () => { const n = st().nation!; if (n.chapter < 3) useKuniStore.setState({ nation: { ...n, chapter: 3, done: [] } }); };
const give = (items: Record<string, number>) => useKuniStore.setState({ nation: { ...st().nation!, items: { ...st().nation!.items, ...items } } });

describe('つよく: きょうか・いえ・まぜまぜ', () => {
  it('かけらの分だけ きょうかでき、足りなければ止まる。道具が無ければ できない', async () => {
    await start();
    give({ kakera: 1000 });
    expect(st().forge('tsuru', 1)).toBe(0);
    give({ tsuru1: 1 });
    expect(st().forge('tsuru', 3)).toBe(3);
    expect(have('kakera')).toBe(1000 - forgeCost(0) - forgeCost(1) - forgeCost(2));
    const more = st().forge('tsuru', 1000);
    expect(st().nation!.mugen.plus.tsuru).toBe(3 + more);
    expect(have('kakera')).toBeGreaterThanOrEqual(0);
    expect(have('kakera')).toBeLessThan(forgeCost(3 + more));
    await settle();
    await reopen();
    expect(st().nation!.mugen.plus.tsuru).toBe(3 + more);
  });

  it('+5 の つるはしは 3かける3で ほれる。自分で置いた物は まとめて こわさない。切れば 1つずつ', async () => {
    await start();
    give({ tsuru3: 1, ishigaki: 9 });
    useKuniStore.setState({ nation: { ...st().nation!, mugen: { ...st().nation!.mugen, plus: { tsuru: 5, ono: 0, suki: 0, katana: 0 } } } });
    const w = st().nation!.world;
    const stone = bid('ishi');
    // まわりも 石の所をさがす
    let p: [number, number, number] | null = null;
    for (let y = 30; y > 8 && !p; y--) for (let x = 20; x < 76 && !p; x++) for (let z = 20; z < 76 && !p; z++) {
      let all = true;
      for (let a = -1; a <= 1 && all; a++) for (let b = -1; b <= 1 && all; b++) for (let c = -1; c <= 1 && all; c++) all = at(w, x + a, y + b, z + c) === stone;
      if (all) p = [x, y, z];
    }
    const [x, y, z] = p!;
    w[idx(x + 1, y, z)] = bid('ishigaki');
    expect(st().breakAt(x, y, z, [0, 1, 0])).toEqual({ ishi: 8 });
    expect(at(st().nation!.world, x + 1, y, z)).toBe(bid('ishigaki'));
    st().setWide(false);
    expect(st().breakAt(x, y - 1, z, [0, 1, 0])).toEqual({ ishi: 1 });
  });

  it('いえを建てると めをさます所になる。大きくしても 自分の物は残り、ひっこすと 前の所は空く', async () => {
    await start();
    const spot = { x: PLAZA[0] + 14, y: 0, z: PLAZA[1] + 6 };
    spot.y = topOf(st().nation!.world, spot.x, spot.z) + 1;
    give({ kakera: homeCost(0) + homeCost(1), ...addItems(homeNeeds(0), homeNeeds(1)) });
    expect(st().settle(spot.x, spot.y, spot.z, 0)).toBe('missing'); // はじめの いえの章が まだ
    afterHome();
    const daiku = have('daiku');
    give({ daiku: 0 });
    expect(st().settle(spot.x, spot.y, spot.z, 0)).toBe('missing'); // だいくさんが いない
    give({ daiku });
    expect(st().settle(spot.x, spot.y, spot.z, 0)).toBe('ok');
    const home = st().nation!.mugen.home!;
    expect(home.lv).toBe(1);
    expect(st().nation!.bed).toEqual(homeBed(home));
    expect(BLOCK(st().nation!.world, homeBed(home))).toBe(bid('futon'));
    expect(st().raiseHome()).toBe(true);
    expect(st().raiseHome()).toBe(false);
    expect([have('kakera'), have('daiku')]).toEqual([0, 0]);
    // ひっこしは かけらも そざいも いらない
    const to = { x: spot.x - 28, z: spot.z };
    expect(st().settle(to.x, topOf(st().nation!.world, to.x, to.z) + 1, to.z, 1)).toBe('ok');
    expect(st().nation!.mugen.home!.lv).toBe(2);
    expect(BLOCK(st().nation!.world, homeBed(home))).toBe(AIR);
    expect(BLOCK(st().nation!.world, homeBed(st().nation!.mugen.home!))).toBe(bid('futon'));
  });

  it('いえに いない間の かけらと、すごろくで止まった分の かけらが とどく', async () => {
    await start();
    afterHome();
    give({ kakera: homeCost(0), ...homeNeeds(0) });
    const x = PLAZA[0] + 14;
    const z = PLAZA[1] + 6;
    st().settle(x, topOf(st().nation!.world, x, z) + 1, z, 0);
    await settle();
    vi.setSystemTime(Date.now() + 60 * 60_000);
    useKuniPocket.getState().receive({ kome: 2 }, '', 0, true);
    await reopen();
    const rest = Math.floor(restRate(1) * 60);
    expect(st().rested).toBeGreaterThanOrEqual(rest);
    expect(st().rested).toBeLessThanOrEqual(rest + 1);
    expect(st().arrived).toEqual({ kome: 2, daiku: CREW.stop, kakera: st().rested + boardKakera(st().nation!.mugen) });
    // すぐ開き直しても、もう一度は もらえない
    const now = have('kakera');
    st().flush();
    await reopen();
    expect(have('kakera')).toBe(now);
  });

  it('まぜると新しいブロックが4つでき、はじめてなら かけらも。置いて、こわして、開き直しても同じ物', async () => {
    await start();
    give({ iro_aka: 2, suishou: 2 });
    const r = st().mixUp('iro_aka', 'suishou');
    if (!r || r === 'full') throw new Error('まざらない');
    expect(mixOf(r.code)).not.toBeNull();
    expect(r).toMatchObject({ fresh: true, kakera: foundKakera(st().nation!.mugen) });
    expect([have('iro_aka'), have('suishou'), have(r.key)]).toEqual([1, 1, 4]);
    const again = st().mixUp('iro_aka', 'suishou');
    expect(again).toMatchObject({ code: r.code, key: r.key, fresh: false, kakera: 0 });
    expect(have(r.key)).toBe(8);
    expect(st().mixUp('iro_aka', 'suishou')).toBeNull(); // 材料が無い
    const [x, z] = [PLAZA[0] + 6, PLAZA[1] + 6];
    const y = topOf(st().nation!.world, x, z) + 1;
    expect(st().place(x, y, z, r.key)).toBe(true);
    await settle();
    await reopen();
    expect(BLOCK(st().nation!.world, [x, y, z])).toBe(bid(r.key));
    expect(st().nation!.mugen.mix[Number(r.key.slice(3))]).toBe(r.code);
    expect(st().breakAt(x, y, z)).toEqual({ [r.key]: 1 });
  });
});

describe('つり', () => {
  const SEA_WATER = { lava: false, depth: 2, under: false, night: false };
  it('さおが無ければ つれない。つれた魚が ずかんと 持ち物に入り、開き直しても のこる。えさは 1ひきに1つ へる', async () => {
    await start();
    expect(st().fishFor(SEA_WATER, 'none')).toBeNull();
    give({ sao1: 1, esa_niji: 2 });
    const f = st().fishFor(SEA_WATER, 'niji')!;
    expect(GLOWS[f.g].level).toBeGreaterThanOrEqual(baitOf('niji').least);
    expect(have('esa_niji')).toBe(2); // なげただけでは へらない
    const kakera = have('kakera');
    const got = st().catchFish(f, 'niji')!;
    expect(got.n).toBe(1);
    expect(have('esa_niji')).toBe(1);
    expect(have('kakera')).toBeGreaterThan(kakera);
    expect(hasGlow(st().nation!.tsuri, f.k, f.g)).toBe(true);
    // えさを もっていなければ、えさなしで つる
    give({ esa_niji: 0 });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    expect(GLOWS[st().fishFor(SEA_WATER, 'niji')!.g].level).toBeLessThan(baitOf('niji').least);
    vi.restoreAllMocks();
    st().toggleShow(fishKey(f));
    await settle();
    const { tsuri } = st().nation!;
    await reopen();
    expect(st().nation!.tsuri).toEqual(tsuri);
    expect(tsuri.show).toEqual([fishKey(f)]);
  });

  it('しゅるいが ふえると すいぞくかんが ひらく。建てると 魚が入り、朝に おきゃくさんの かけらが とどく', async () => {
    await start();
    st().devGive();
    const bp = BLUEPRINTS.find(b => b.id === 'suisou')!;
    expect(bpOpen(st().nation!, bp)).toBe(false);
    st().devFish(3);
    expect(bpOpen(st().nation!, bp)).toBe(true);
    expect(st().census!.tank).toBe(0);
    const before = have('kakera');
    st().morning();
    const plain = have('kakera') - before;
    const s = findSpot(st().nation!.world, bp, 0, PLAZA)!;
    expect(st().build(bp, s.x, s.y, s.z, s.rot)).toBe('ok');
    expect(st().census!.tank).toBeGreaterThan(0);
    const after = have('kakera');
    st().morning();
    expect(have('kakera') - after).toBeGreaterThan(plain);
  });

  it('v6.3 までの くにには ずかんが無い。開くと からの ずかんから はじまる', async () => {
    await start();
    const old = JSON.parse(packNation(st().nation!)) as Record<string, unknown>;
    delete old.tsuri;
    const n = unpackNation(JSON.stringify({ ...old, v: 4 }));
    expect(n?.tsuri).toEqual(newTsuri());
    expect(n?.name).toBe('てすと');
  });
});

describe('しまの ぼうけん', () => {
  it('途中の印を保存。番人を倒して宝を持ち帰っても島の地形とむげんの記録はそのまま', async () => {
    await start();
    const before = st().nation!.world.slice();
    st().enterRuin(true);
    const first = st().pit!.pit;
    const { keys, gate, secret } = first.ruin!;
    const chest = idx(...first.exit);
    expect(st().pitChest(...first.exit)).toBeNull();
    expect(st().pitNext()).toBe(0);
    expect(st().pitBreak(...posOf(keys[0]))).toBeNull();
    expect(st().pitBreak(...first.exit)).toBeNull();
    expect(st().useRuin(chest)?.action).toBe('locked');
    expect(st().useRuin(keys[1])?.action).toBe('wrong');
    expect(st().useRuin(keys[0])?.action).toBe('light');
    expect(st().useRuin(keys[0])).toBeNull();
    st().leavePit();
    await settle();
    await reopen();
    st().enterRuin(true);
    const p = st().pit!.pit;
    expect(nextRune(p)).toBe(keys[1]);
    expect(st().pit!.left).toBe(3);
    st().pitWin(p.foes[0].kind, true);
    expect(st().pit!.left).toBe(3);
    st().useRuin(keys[1]);
    expect(gate.every(i => p.world[i] === bid('fuin'))).toBe(true);
    st().useRuin(keys[2]);
    expect(gate.every(i => p.world[i] === AIR)).toBe(true);
    expect(st().useRuin(chest)?.action).toBe('locked');
    st().pitWin(p.foes[0].kind, true);
    expect(st().pit!.open).toBe(true);
    const prize = st().useRuin(chest);
    expect(prize?.action).toBe('relic');
    expect(st().useRuin(chest)).toBeNull();
    expect(st().pitBreak(...posOf(p.world.indexOf(bid('cracked'))))?.got.ishi).toBe(1);
    expect(st().useRuin(secret)?.action).toBe('secret');
    expect(st().useRuin(secret)).toBeNull();
    st().leavePit();
    await settle();
    await reopen();
    const n = st().nation!;
    expect(same(n.world, before)).toBe(true);
    expect(n.mugen).toMatchObject({ best: 0, deep: 0 });
    expect(have('sun_stone')).toBe(1);
    expect(bpOpen(n, RUIN_WORKS[0])).toBe(true);
    expect(relicCount(n.log)).toBe(1);
    expect(seals(n.log, n.lands[0])).toBe(0);
    st().setYokai(false);
    st().enterRuin(true);
    const again = st().pit!.pit;
    expect(again.foes).toHaveLength(0);
    expect(again.world[again.ruin!.secret]).toBe(AIR);
    for (const i of again.ruin!.keys) st().useRuin(i);
    expect(st().useRuin(chest)?.got?.kakera).toBeLessThan(prize!.got!.kakera);
    expect(relicCount(st().nation!.log)).toBe(1);
    st().leavePit();
  });

  it('洞窟の橋はその場で架かり、再開しても建て直されない', async () => {
    await start();
    const n = st().nation!;
    const b = fireflies(n.lands[0], n.world, true).find(b => b.cave?.event === 'bridge')!;
    const [x,y,z] = b.at;
    const i = idx(x-2,y-1,z);
    expect(n.world[i]).toBe(bid('mizu'));
    expect(st().catchFirefly(b.id)?.maruta).toBe(2);
    expect(n.world[i]).toBe(bid('hikari_b'));
    expect(st().breakAt(x-2,y-1,z)).not.toBeNull();
    const after = n.world.slice();
    await settle();
    await reopen();
    expect(same(st().nation!.world, after)).toBe(true);
    expect(st().catchFirefly(b.id)).toBeNull();
  });

  it('別の島の入口・印・ホタルは独立。なかよしになる前の国では冒険できない', async () => {
    await start();
    const home = st().nation!;
    const fly = fireflies(home.lands[0], home.world)[0];
    expect(st().catchFirefly(fly.id)?.hikari).toBe(1);
    expect(st().catchFirefly(fly.id)).toBeNull();
    for (let i = 0; i < 3; i++) st().devChapter();
    st().devKakera();
    const id = st().explore(1, 0)!;
    const folk = st().explore(0, 1)!;
    expect(st().travel(id)).toBe(true);
    expect(st().catchFirefly(fly.id)).toBeNull();
    st().enterRuin(false);
    const p = st().pit!.pit;
    expect(p.foes).toHaveLength(0);
    expect(st().travel('home')).toBe(false);
    st().useRuin(p.ruin!.keys[0]);
    st().leavePit();
    expect(st().travel(folk)).toBe(true);
    st().enterRuin(true);
    expect(st().pit).toBeNull();
    expect(st().travel('home')).toBe(true);
    st().enterRuin(false);
    expect(st().pit!.left).toBe(3);
    st().leavePit();
    await settle();
    await reopen();
    expect(st().catchFirefly(fly.id)).toBeNull();
    expect(st().travel(id)).toBe(true);
    st().enterRuin(false);
    expect(st().pit!.left).toBe(2);
    st().leavePit();
  });
});

describe('むげんの あな', () => {
  it('めあてを果たすと ふういんが とけ、つぎの かいへ。島は変わらず、かけらは その場で入る', async () => {
    await start();
    const before = st().nation!.world.slice();
    st().enterPit(1);
    const run = st().pit!;
    expect(run.pit.goal).toBe('foes');
    expect(run.open).toBe(false);
    for (const f of run.pit.foes) st().pitWin(f.kind, f.big);
    expect(st().pit!.open).toBe(true);
    expect(run.pit.seal.every(i => st().pit!.pit.world[i] === AIR)).toBe(true);
    const mid = have('kakera');
    expect(mid).toBeGreaterThan(0);
    expect(st().pitNext()).toBe(clearKakera(1));
    expect(have('kakera')).toBe(mid + clearKakera(1));
    expect(st().pit!.pit.floor).toBe(2);
    expect(st().nation!.mugen.best).toBe(2);
    expect(st().pit!.gained).toBe(have('kakera'));
    st().leavePit();
    expect(st().pit).toBeNull();
    expect(same(before, st().nation!.world)).toBe(true);
    await settle();
    await reopen();
    expect(have('kakera')).toBe(mid + clearKakera(1));
  });

  it('ほしいしの かいは、ぜんぶ ほると とける。ほしいしは 物としては残らない', async () => {
    await start();
    give({ tsuru1: 1 });
    st().enterPit(3);
    expect(st().pit!.pit.goal).toBe('stones');
    const { stones } = st().pit!.pit;
    stones.forEach((i, k) => {
      expect(st().pit!.left).toBe(stones.length - k);
      const r = st().pitBreak(...(posOf(i) as [number, number, number]));
      expect(r?.star).toBe(true);
      expect(Object.keys(r!.got)).toEqual(['kakera']);
    });
    expect(st().pit!.open).toBe(true);
  });
});

describe('アカウントごとの くに', () => {
  it('ひとりずつ べつの くに。席の人が拾った物は その人の くにへ、一度だけ とどく', async () => {
    env.uid = 'me';
    await start('わたしの');
    await settle();
    // すごろくで、席の人が拾う
    useKuniPocket.getState().receive({ kome: 3 }, '', 0, true, { uid: 'ao', name: 'あお' });
    await vi.advanceTimersByTimeAsync(0);
    expect(env.bag.get('ao')).toEqual({ items: { kome: 3 }, ticks: 1 });
    st().flush();
    const mine = env.cloud;
    env.cloud = null;
    useKuniPocket.getState().setWho('ao');
    await reopen();
    expect(st().status).toBe('none');
    st().found('あおの', DEFAULT_FLAG, false);
    expect(have('kome')).toBe(3);
    await settle();
    await reopen();
    expect(st().nation!.name).toBe('あおの');
    expect(have('kome')).toBe(3);
    // もう一度拾うと、ふえた分だけ
    useKuniPocket.getState().receive({ kome: 2 }, '', 0, false, { uid: 'ao', name: 'あお' });
    await reopen();
    expect(have('kome')).toBe(5);
    // 自分の くにへ もどる
    await settle();
    env.cloud = mine;
    useKuniPocket.getState().setWho('me');
    expect(useKuniPocket.getState().who).toBeNull();
    await reopen();
    expect(st().nation!.name).toBe('わたしの');
    expect(have('kome')).toBe(0);
  });

  it('ログインが切れている人は、開かずに つなぎなおしてもらう。拾った物は この端末に残る', async () => {
    env.uid = 'me';
    env.out.add('ao');
    useKuniPocket.getState().receive({ kome: 1 }, '', 0, false, { uid: 'ao', name: 'あお' });
    await vi.advanceTimersByTimeAsync(0);
    useKuniPocket.getState().setWho('ao');
    await st().load();
    expect(st().status).toBe('locked');
    env.out.clear();
    await st().load();
    st().found('あおの', DEFAULT_FLAG, false);
    expect(have('kome')).toBe(1);
  });
});

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
/** かけらを たっぷり持って、海へ出られる くに */
async function sailor(name = 'うみのくに') {
  await start(name);
  st().devTown();
  afterHome();
  give({ kakera: 1e9 });
}
const landOfAt = () => st().nation!.lands.find(l => l.id === st().nation!.at)!;
/** その島に、目印のブロックを1つ置く */
function mark(key: string) { st().reward([], { [key]: 1 }); expect(st().place(PLAZA[0], 60, PLAZA[1], key)).toBe(true); }
const marked = () => at(st().nation!.world, PLAZA[0], 60, PLAZA[1]);

describe('しまじま', () => {
  it('むらになると海へ出られる。島を見つけて行き、ほって建てて、もどって来ても そのまま', async () => {
    await start();
    give({ kakera: 1e9 });
    expect(st().explore(1, 0)).toBeNull(); // まだ むじんとう
    st().devTown();
    expect(st().explore(3, 3)).toBeNull(); // となりでない
    const id = st().explore(1, 0)!;
    expect(st().nation!.lands.map(l => l.id)).toEqual(['home', id]);
    const homes = st().census!.homes;
    expect(st().travel(id)).toBe(true);
    expect(st().census!.homes).toBe(homes); // 家の島の人も、国の人のまま
    expect(st().here!.homes).toBe(0);
    mark('kin_b');
    st().travel('home');
    expect(marked()).toBe(AIR);
    mark('suna');
    st().travel(id);
    expect(marked()).toBe(bid('kin_b'));
    const full = computeLight(st().nation!.world);
    expect(same(st().light!.sky, full.sky)).toBe(true);
  });

  it('よその国は、おねがいを3つ かなえるまで ほれない。なかまになると 国の人もふえる', async () => {
    await sailor();
    const a = st().explore(1, 0)!;
    st().travel(a);
    const id = st().explore(1, 1)!;
    const people = st().census!.homes;
    expect(st().nation!.lands[2].folk).not.toBe('');
    st().travel(id);
    expect(st().here!.homes).toBeGreaterThan(0);
    expect(st().breakAt(PLAZA[0], topOf(st().nation!.world, ...PLAZA), PLAZA[1])).toBeNull();
    expect([st().growIsle(), st().raiseTown() as string, st().link(3)]).toEqual(['no', 'no', 'no']);
    for (let k = 0; k < 3; k++) {
      const ask = folkAsk(landOfAt())!;
      give({ [ask.key]: ask.n - 1 });
      expect(st().giveFolk()).toBe('missing');
      give({ [ask.key]: ask.n });
      expect(st().giveFolk()).toBe(k === 2 ? 'friend' : 'ok');
    }
    expect(st().giveFolk()).toBe('no');
    expect(st().census!.homes).toBeGreaterThan(people);
    expect(st().link(3)).toBe('ok');
  });

  it('ひろげる・まちを そだてる・つなぐ。橋は むこうの島にも かかり、2かいめで しんかんせんになる', async () => {
    await sailor();
    const id = st().explore(1, 0)!;
    st().travel(id);
    const area = landOfAt().sum.area;
    expect(st().growIsle()).toBe('ok');
    expect(landOfAt()).toMatchObject({ size: 1 });
    expect(landOfAt().sum.area).toBeGreaterThan(area);
    for (let k = 0; k < 3; k++) expect(st().raiseTown()).toHaveProperty('at');
    expect(landOfAt().town).toBe(3);
    expect(st().here!.homes).toBeGreaterThan(0);
    expect([st().link(0), st().link(2), st().link(2), st().link(2)]).toEqual(['no', 'ok', 'ok', 'no']);
    // むこうの島でも、箱の端から陸まで 床板と せんろが つづいている
    const over = worldOf('home')!;
    for (let u = 0; u < 5; u++) { const [x, z] = onLine(0, u, 0); expect([at(over, x, DECK, z + 1), at(over, x, DECK + 1, z)], `u${u}`).toEqual([bid('hinoki'), bid('senro')]); }
    const senro = bid('senro');
    expect(st().nation!.world.includes(senro)).toBe(true);
    st().travel('home');
    expect(st().nation!.world.includes(senro)).toBe(true);
    // 朝になると、とくさんひんが船でとどく
    const got = st().morning();
    expect(got.kakera).toBeGreaterThan(0);
    give({ kakera: 0 });
    expect([st().growIsle(), st().raiseTown() as string, st().explore(0, 1)]).toEqual(['missing', 'missing', null]);
  });

  it('いえは ほかの島へも ひっこせる。どの島にいても 1だん上げられ、めをさます島も おぼえている', async () => {
    await sailor();
    const spot = (): [number, number, number] => { for (let r = 9; r < 20; r++) for (const [dx, dz] of DIRS) { const [x, z] = [PLAZA[0] + dx * r, PLAZA[1] + dz * r]; const y = topOf(st().nation!.world, x, z) + 1; if (st().settle(x, y, z, 0) === 'ok') return [x, y, z]; } throw new Error('いえが置けない'); };
    spot();
    const old = st().nation!.mugen.home!;
    const id = st().explore(1, 0)!;
    st().travel(id);
    spot();
    expect(st().nation!).toMatchObject({ homeOn: id, bedAt: id });
    st().travel('home');
    expect(BLOCK(st().nation!.world, homeBed(old))).not.toBe(bid('futon'));
    expect(st().raiseHome()).toBe(true);
    expect(st().nation!).toMatchObject({ at: id, mugen: { home: { lv: 2 } } });
  });
});

describe('しまじまの保存とアカウント', () => {
  it('変わった島だけをクラウドへ送り、別の端末で ぜんぶの島の続きができる', async () => {
    env.uid = 'u1';
    await sailor();
    await settle();
    const [a, folk, b] = [st().explore(1, 0)!, st().explore(0, 1)!, st().explore(-1, 0)!];
    st().travel(a);
    mark('kin_b');
    st().travel(b);
    mark('suna');
    await settle();
    expect(new Set(env.sends.at(-1))).toEqual(new Set([a, folk, b, 'list']));
    st().breakAt(PLAZA[0], 60, PLAZA[1]);
    await settle();
    expect(env.sends.at(-1)!.filter(k => k !== 'list')).toEqual([b]);
    mark('suna');
    await settle();
    expect(st().save).toMatchObject({ cloud: true, state: 'saved' });
    env.mem.clear(); // 別の端末
    useKuniPocket.setState({ people: [] });
    await reopen();
    await settle();
    expect(st().nation!.at).toBe(b);
    expect(marked()).toBe(bid('suna'));
    expect(st().travel(a)).toBe(true);
    expect(marked()).toBe(bid('kin_b'));
    st().travel('home');
    expect(st().census!.people).toBeGreaterThan(5);
  });

  it('よその端末で前の版に保存されて 島の一覧が落ちても、控えから もどる', async () => {
    env.uid = 'u1';
    await sailor();
    const id = st().explore(1, 0)!;
    st().travel(id);
    mark('kin_b');
    await settle();
    const old = JSON.parse(env.cloud!.data) as Record<string, unknown>;
    for (const k of ['lands', 'links', 'at', 'bedAt', 'homeOn']) delete old[k];
    env.cloud = { rev: env.cloud!.rev + 1, data: JSON.stringify({ ...old, v: 2 }) };
    env.mem.clear();
    await reopen();
    expect(st().nation!.lands.map(l => l.id)).toEqual(['home', id]);
    await settle();
    st().travel(id);
    expect(marked()).toBe(bid('kin_b'));
  });

  it('通信がなくて読めない島は「行けない」にして、空の島で上書きしない', async () => {
    env.uid = 'u1';
    await sailor();
    const id = st().explore(1, 0)!;
    st().travel(id);
    mark('kin_b');
    st().travel('home');
    await settle();
    for (const k of [...env.mem.keys()]) if (k.startsWith('tsuri_kuni_isle-')) env.mem.delete(k);
    env.down = true;
    await reopen();
    await settle();
    expect(st().travel(id)).toBe(false);
    st().rename('あとで');
    env.down = false;
    await settle();
    expect(env.sends.at(-1)!.filter(k => k !== 'list')).toEqual([]);
    await reopen();
    await settle();
    st().travel(id);
    expect(marked()).toBe(bid('kin_b'));
  });

  it('2台で食い違ったら、島の中身ごと「まえの しま」に取っておける', async () => {
    env.uid = 'u1';
    await sailor('ひとつめ');
    const id = st().explore(1, 0)!;
    st().travel(id);
    mark('kin_b');
    await settle();
    const cloud = { ...env.cloud! };
    env.down = true;
    st().breakAt(PLAZA[0], 60, PLAZA[1]);
    mark('suna');
    await settle();
    env.down = false;
    env.cloud = { rev: cloud.rev + 1, data: cloud.data };
    // 表に出たときに気づく
    await st().wake();
    expect(st().save.state).toBe('blocked');
    await reopen();
    expect(st().notice).toBe('conflict');
    expect(marked()).toBe(bid('kin_b'));
    st().swapBackup();
    expect(marked()).toBe(bid('suna'));
    await settle();
    env.mem.clear();
    await reopen();
    expect(marked()).toBe(bid('suna'));
  });

  it('別の端末で進めてから もどって来ると、読み直して続きになる', async () => {
    env.uid = 'u1';
    await start('まえ');
    await settle();
    env.cloud = { rev: env.cloud!.rev + 1, data: JSON.stringify({ ...JSON.parse(env.cloud!.data), name: 'さき' }) };
    await st().wake();
    expect(st().nation!.name).toBe('さき');
    expect(st().notice).toBeNull();
  });

  it('ゲストの くにを、島ごと アカウントへ うつせる（「だれの くに」で選んだ人にも）', async () => {
    await sailor('ゲスト');
    const id = st().explore(1, 0)!;
    st().travel(id);
    mark('kin_b');
    st().flush();
    useKuniPocket.setState({ people: [{ uid: 'k1', name: 'こども' }], who: 'k1' });
    await reopen();
    expect(st().guestNation?.name).toBe('ゲスト');
    st().found('', '', true);
    expect(marked()).toBe(bid('kin_b'));
    await settle();
    expect(env.isles.get(id)?.data.length).toBeGreaterThan(0);
    env.mem.clear();
    await reopen();
    expect(marked()).toBe(bid('kin_b'));
  });

  it('もっと新しい版の保存は 開かず、書きかえない', async () => {
    env.uid = 'u1';
    env.cloud = { rev: 4, data: JSON.stringify({ v: 99, gen: 1 }) };
    await reopen();
    await settle();
    expect(st().status).toBe('newer');
    expect(env.cloud.rev).toBe(4);
  });

  it('この端末がいっぱいのときは、クラウドにある控えから消す。ゲストには いっぱいと知らせる', async () => {
    env.uid = 'u1';
    await sailor();
    const id = st().explore(1, 0)!;
    st().travel(id);
    mark('kin_b');
    await settle();
    const size = [...env.mem.values()].reduce((a, v) => a + v.length, 0);
    env.room = size + 300;
    st().travel('home');
    for (let k = 0; k < 40; k++) { st().reward([], { suna: 1 }); st().place(PLAZA[0] + (k % 8), 62 + (k >> 3), PLAZA[1], 'suna'); }
    env.room = [...env.mem.values()].reduce((a, v) => a + v.length, 0) - 200;
    st().rename('いっぱいの くに');
    await settle();
    expect(env.mem.has(`tsuri_kuni_isle-${id}_u1`)).toBe(false);
    expect(st().save.state).toBe('saved');
    st().travel(id);
    expect(marked()).toBe(bid('kin_b'));
    env.room = Infinity;
    env.uid = null;
    env.mem.clear();
    await start('ゲスト');
    env.room = 10;
    st().rename('かけない');
    await settle();
    expect(st().save).toMatchObject({ cloud: false, state: 'full' });
  });

  it('家族の くにを となりに置ける。見るだけで、相手の保存は変わらない', async () => {
    await start('かぞく');
    st().devTown();
    st().flush();
    const theirs = env.mem.get('tsuri_kuni_save')!;
    env.mem.clear();
    env.uid = 'u1';
    env.cloud = null;
    await sailor('わたし');
    await settle();
    const mine = env.cloud!;
    env.other = { rev: 9, data: (JSON.parse(theirs) as { data: string }).data };
    const id = st().addFamily({ uid: 'k2', name: 'かぞく', flag: DEFAULT_FLAG }, 0, 1)!;
    await vi.advanceTimersByTimeAsync(10);
    expect(st().travel(id)).toBe(true);
    expect(st().breakAt(PLAZA[0], topOf(st().nation!.world, ...PLAZA), PLAZA[1])).toBeNull();
    st().enterRuin(true);
    expect(st().pit).toBeNull();
    expect(st().catchFirefly(`firefly:${id}:0`)).toBeNull();
    st().travel('home');
    expect(st().link(1)).toBe('ok');
    st().travel(id);
    expect(at(st().nation!.world, 48, SEA, 2)).toBe(bid('hinoki'));
    await settle();
    expect(env.cloud!.rev).toBeGreaterThan(mine.rev);
    expect(env.other!.rev).toBe(9);
    await reopen();
    expect(st().nation!.at).toBe('home');
  });
});
