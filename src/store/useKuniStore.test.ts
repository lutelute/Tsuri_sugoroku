import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 端末の保存（localStorage）・ログイン・クラウドの代わり
const env = vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v); },
    removeItem: (k: string) => { mem.delete(k); },
  };
  return { mem, uid: null as string | null, cloud: null as { rev: number; data: string } | null, down: false };
});
vi.mock('../utils/storage', () => ({ getUid: () => env.uid }));
vi.mock('../lib/firestore', () => ({
  loadUserKuni: async () => { if (env.down) throw new Error('offline'); return env.cloud; },
  saveUserKuni: async (_uid: string, data: string, baseRev: number) => {
    if (env.down) throw new Error('offline');
    if ((env.cloud?.rev ?? 0) !== baseRev) return null;
    env.cloud = { rev: baseRev + 1, data };
    return env.cloud.rev;
  },
}));

import { useKuniStore } from './useKuniStore';
import { useKuniPocket } from './useKuniPocket';
import { findSpot, BLUEPRINTS } from '../game/kuni/blueprints';
import { digSeconds, findTree } from './useKuniStore';
import { D, H, PLAZA, SEA, SIZE, at, idx, posOf, topOf } from '../game/kuni/world';
import { AIR, bid } from '../game/kuni/blocks';
import { CHAPTERS, INVENTIONS } from '../game/kuni/story';
import { computeLight } from '../game/kuni/light';
import { packNation, unpackNation } from '../game/kuni/save';
import { DEFAULT_FLAG } from '../game/kuni/basics';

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
  env.down = false;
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
    expect(st().craft('sagyoudai', 1)).toBe(true);
    expect(st().nation!.bar).toContain('sagyoudai');
    const [x, z] = [PLAZA[0] + 6, PLAZA[1] + 6];
    expect(st().place(x, topOf(st().nation!.world, x, z) + 1, z, 'sagyoudai')).toBe(true);
    expect(st().census!.dai).toBe(true);
    expect(st().craft('tsuru1', 1)).toBe(true);
    expect(st().chapterUp?.to).toBe(1);
    expect(st().nation!).toMatchObject({ chapter: 1, done: [], idea: 3 });
    for (const bp of BLUEPRINTS.slice(0, 2)) {
      const s = findSpot(st().nation!.world, bp, 0, PLAZA)!;
      expect(st().build(bp, s.x, s.y, s.z, s.rot)).toBe('ok');
    }
    expect(st().census!.people).toBe(2);
    expect(st().rankUp?.to).toBe(1);
    expect(st().nation!).toMatchObject({ rank: 1, chapter: 2 });
  });

  it('道具が足りない石はこわせない。掘った所へは、となりの水が流れこむ', async () => {
    await start();
    const w = () => st().nation!.world;
    const find = (key: string) => { const b = bid(key); for (let i = 0; i < SIZE; i++) if (w()[i] === b) return posOf(i); throw new Error(key); };
    const ore = find('ko_kongou');
    expect(digSeconds(st().nation!, ...ore)).toBeNull();
    expect(st().breakAt(...ore)).toBeNull();
    st().reward([], { tsuru3: 1 });
    expect(st().breakAt(...ore)).toEqual({ kongou: 1 });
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
    const s = findSpot(st().nation!.world, BLUEPRINTS[1], 0, PLAZA)!;
    st().build(BLUEPRINTS[1], s.x, s.y, s.z, s.rot);
    const kome = st().nation!.items.kome;
    expect(st().morning().kome).toBeGreaterThan(0);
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
    expect(st().arrived).toEqual({ tetsu: 2 });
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
    env.uid = null;
    await reopen();
    expect(st().nation!.name).toBe('ゲスト');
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
