import { describe, expect, it } from 'vitest';
import { CRAFT_TABS, KEY_ROWS, KUNI_TEXT, MUGEN_TABS, kuniText } from './kuniText';
import { DOUSA } from './dousa';
import { foundBetween } from './useKuniGather';
import { shallows, shoalOf } from './engine/actors';
import { AWARD_IDEA, TOWN_NAMES, TOWN_PLANS } from '../../game/kuni/crew';
import { AFTER_HOME } from '../../game/kuni/story';
import type { BuildingKind, CityState, TownState } from '../../game/city';
import { BLOCKS, FOODS, MATERIALS, RECIPES } from '../../game/kuni/blocks';
import { BLUEPRINTS } from '../../game/kuni/blueprints';
import { FISH_KINDS, GLOWS, PLACES } from '../../game/kuni/fishArt';
import { BAITS } from '../../game/kuni/tsuri';
import { RANKS, personLine, personName, takeCensus } from '../../game/kuni/nation';
import { REGION_GIFT } from '../../game/kuni/gather';
import { createWorld } from '../../game/kuni/world';
import { allTiles, PAL, TILES, drawFlag } from './engine/textures';
import { Mesh, FLOATS, meshChunk, meshGhost } from './engine/mesher';
import { CX, CY, CZ, computeLight } from '../../game/kuni/light';
import { placeCells } from '../../game/kuni/blueprints';
import { DEFAULT_FLAG } from '../../game/kuni/basics';
import { NODE_MAP } from '../../data/boardNodes';
import type { CaughtFish, Player } from '../../game/types';

const KANJI = /[㐀-䶿一-鿿々]/;

describe('くにづくりの文', () => {
  it('漢字を使わない（ふりがなの設定によらず、子どもが読める）', () => {
    const c = takeCensus(createWorld(1));
    const texts = [
      ...Object.values(KUNI_TEXT).flat(), kuniText.holding('きの かたな'), kuniText.how('きを ゆびで ながおし', true), kuniText.putIt('さぎょうだい', true), kuniText.putIt('さぎょうだい', false), ...DOUSA.flatMap(d => [d.name, d.pc, d.touch]), ...KEY_ROWS.flatMap(g => [g.name, ...g.rows.flatMap(r => [r.text, ...(r.keys ?? [])])]), ...CRAFT_TABS.map(t => t.name), ...MUGEN_TABS.map(t => t.name), kuniText.floor(12), kuniText.homeLv(3), kuniText.untilPerk(4), kuniText.left(2), kuniText.rankUp('まち'), kuniText.noRoof(2), kuniText.dark(2), kuniText.chapter(3), kuniText.fromChapter(3), kuniText.steps(9),
      kuniText.isles(3), kuniText.seaNext(2, 'しまぐに'), kuniText.townLv(2), kuniText.built('おみせ'), kuniText.toward('ゆきの しま', 'ふね'), kuniText.folkSay('ようこそ', 'ニャ'), kuniText.ask('さかな', 3), kuniText.savedAt(0), kuniText.savedAt(600000), kuniText.savedAt(9e6),
      kuniText.crewOf(6), kuniText.moved(2), kuniText.nextWish(12, 16), ...Object.keys(TOWN_PLANS).map(k => kuniText.orTown(k)),
      kuniText.works(1), kuniText.works(3), kuniText.needTool('tsuru', 1), kuniText.needTool('ono', 4),
      kuniText.fishKinds(3), kuniText.fishPairs(12), kuniText.fishNext(4, 'すいぞくかん'), kuniText.fishNeed(2), kuniText.livesIn('あさい うみ'), kuniText.tankRoom(9), kuniText.guests(6),
      ...FISH_KINDS.map(f => f.name), ...GLOWS.flatMap(g => [g.name, g.title]), ...Object.values(PLACES).flatMap(q => Object.values(q).filter(v => typeof v === 'string')), ...BAITS.flatMap(b => [b.name, b.desc]),
      ...BLOCKS.map(b => b.name), ...MATERIALS.map(m => m.name), ...BLUEPRINTS.flatMap(b => [b.name, b.desc]),
      ...RANKS.flatMap(r => [r.name, ...r.goals.map(g => g.text)]), ...Object.values(REGION_GIFT).map(g => g.label),
      ...Array.from({ length: 24 }, (_, k) => personName(k)),
      ...Array.from({ length: 60 }, (_, k) => personLine(k, k % RANKS.length, c, k % 2 === 0)),
    ];
    expect(texts.filter(t => KANJI.test(t))).toEqual([]);
  });
});

describe('ブロックの絵と面', () => {
  it('使う絵はすべて描いてあり、立方体の絵に穴があかない', () => {
    const tiles = allTiles();
    const names = new Set(BLOCKS.flatMap(b => [b.top, b.side, b.bottom, ...(b.parts ?? []).flatMap(p => [p.top, p.side]), ...(b.plant ? [b.plant.tile] : [])]));
    for (const n of names) expect(TILES, n).toContain(n);
    for (const b of BLOCKS.filter(d => d.shape === 'cube' && d.opaque)) for (const n of [b.top, b.side, b.bottom]) {
      const d = tiles.get(n)!;
      for (let i = 3; i < d.length; i += 4) expect(d[i], n).toBe(255);
    }
    expect(PAL.length).toBeLessThanOrEqual(256);
    expect([...drawFlag(DEFAULT_FLAG).slice(0, 4)]).toEqual([244, 236, 216, 255]);
  });

  it('島の面は、見える所だけ・明るさは 0〜1 の中', () => {
    const w = createWorld(3);
    const light = computeLight(w);
    const m = new Mesh();
    const water = new Mesh();
    let all = 0;
    let wet = 0;
    let most = 0;
    let bad = 0;
    for (let cx = 0; cx < CX; cx++) for (let cy = 0; cy < CY; cy++) for (let cz = 0; cz < CZ; cz++) {
      meshChunk(m, water, w, light, cx, cy, cz);
      all += m.quads;
      wet += water.quads;
      most = Math.max(most, m.quads);
      for (let i = 0; i < m.n; i += FLOATS) {
        const [shade, sky, lamp] = [m.data[i + 6], m.data[i + 7], m.data[i + 8]];
        // あかりの光は 0〜1 か、光る面の印の 2
        if (!(shade >= 0 && shade <= 1.001 && sky >= 0 && sky <= 1.001 && (lamp <= 1.001 || lamp === 2) && m.data[i + 5] < TILES.length)) bad++;
      }
    }
    expect(bad).toBe(0);
    expect(wet).toBeGreaterThan(100); // ちていの みずうみ（海の面は1枚の板で描く）
    // 島ぜんぶ（地下も）で、かくれた面を作っていない
    expect(all).toBeGreaterThan(40_000);
    expect(all).toBeLessThan(160_000);
    expect(most).toBeLessThan(5000);
  });

  it('ならんだ ガラスは、つなぎ目の わくを描かない', () => {
    const m = new Mesh();
    const g = BLOCKS.find(b => b.key === 'glass')!.id;
    const wall = (w: number, h: number) => { meshGhost(m, Array.from({ length: w * h }, (_, k) => ({ x: 40 + (k % w), y: 50 + Math.floor(k / w), z: 40, b: g }))); return m; };
    // 1枚だけなら 6面 × 4本の わく。ひかりの すじは ところどころ
    const one = wall(1, 1).quads;
    expect(one).toBeGreaterThanOrEqual(24);
    expect(one).toBeLessThanOrEqual(30);
    // 6 × 5 の まど: 表と うらの まわりの わく（22本ずつ）と、ふちの 22面 × 2本。すじは 82面に 1本まで
    const frame = 22 * 2 + 22 * 2 + 4 * 2;
    expect(wall(6, 5).quads).toBeGreaterThanOrEqual(frame - 8);
    expect(m.quads).toBeLessThanOrEqual(frame + 82);
  });

  it('せっけいずの見本は、島のはしでもこわれない', () => {
    const m = new Mesh();
    for (const bp of BLUEPRINTS) for (const [x, z] of [[48, 48], [0, 0], [95, 95]]) {
      meshGhost(m, placeCells(bp, x, 41, z, 1));
      expect(m.n % (FLOATS * 4)).toBe(0);
    }
  });
});

describe('すごろくで拾う', () => {
  const player = (over: Partial<Player>): Player => ({ id: 'a', isCpu: false, currentNode: 'tokyo', caughtFish: [], ...over }) as Player;
  const at = (turnPhase: string, players: Player[]) => ({ screen: 'game', turnPhase, players, currentPlayerIndex: 0, turn: 2 }) as Parameters<typeof foundBetween>[0];
  const fish = (fishId: string): CaughtFish => ({ fishId, caughtAt: 'x', turn: 1, size: 1 });

  it('人が止まったら拾う。CPU の分と、番が変わっただけのときは拾わない', () => {
    expect(NODE_MAP.has('tokyo')).toBe(true);
    const got = foundBetween(at('node_action', [player({})]), at('event', [player({})]), () => 0);
    expect(got).toHaveLength(1);
    expect(got[0].tick).toBe(true);
    expect(foundBetween(at('node_action', [player({ isCpu: true })]), at('event', [player({ isCpu: true })]), () => 0)).toEqual([]);
    expect(foundBetween(at('idle', [player({})]), at('roulette', [player({})]), () => 0)).toEqual([]);
  });

  it('アカウントにつないだ席の人の分は、その人の くにへ とどく', () => {
    const p = player({ uid: 'u2', name: 'あお' });
    const asked: unknown[] = [];
    const got = foundBetween(at('node_action', [p]), at('event', [{ ...p, caughtFish: [fish('nazo')] }]), to => { asked.push(to?.uid); return 0; });
    expect(got.map(g => g.to)).toEqual([{ uid: 'u2', name: 'あお' }, { uid: 'u2', name: 'あお' }]);
    expect(asked).toEqual(['u2']);
  });

  it('釣れた数だけ魚がとどく', () => {
    const a = player({});
    const got = foundBetween(at('fishing', [a]), at('fishing', [{ ...a, caughtFish: [fish('nazo'), fish('nazo')] }]), () => 0);
    expect(got).toEqual([{ items: { sakana: 2 }, label: '', helped: 0, tick: false }]);
  });
});

describe('まちづくりとの つながり', () => {
  const town = (kinds: (string | null)[], owner = 0) => ({ plots: kinds.map(k => (k ? { kind: k, level: 1, owner, builtTurn: 1 } : null)) }) as unknown as TownState;
  const city = (towns: Record<string, TownState>, rails?: Record<string, number>) => ({ towns, rails }) as unknown as CityState;
  const people = [{ id: 0, name: 'あお', uid: 'u1', isCpu: false, caughtFish: [] }, { id: 1, name: 'CPU', isCpu: true, caughtFish: [] }] as unknown as Player[];
  const at = (c: CityState, cityYearEnd: unknown = null) => ({ screen: 'game', turnPhase: 'city', players: people, currentPlayerIndex: 0, turn: 3, city: c, cityYearEnd }) as Parameters<typeof foundBetween>[0];

  it('建てた物と しいた線路が、だいくさんと せっけいずの たねになる。CPU の分・買い取り・育っただけの物は数えない', () => {
    const before = city({ tokyo: town(['com', null, null]), osaka: town(['res'], 1) }, { r1: 1 });
    const after = city({ tokyo: town(['com', 'res', 'port']), osaka: town(['res', 'ind'], 1) }, { r1: 1, r2: 0 });
    expect(foundBetween(at(before), at(after), () => 0)).toEqual([{ items: { daiku: 3, plan_res: 1, plan_port: 1, plan_rail: 1 }, label: '', helped: 0, tick: false, to: { uid: 'u1', name: 'あお' } }]);
    // 持ち主だけが かわった（買い取り）・等級だけが上がった
    expect(foundBetween(at(before), at(city({ tokyo: town(['com', null, null]), osaka: town(['res'], 0) }, { r1: 1 })), () => 0)).toEqual([]);
    expect(foundBetween(at(before), at(before), () => 0)).toEqual([]);
  });

  it('年度末の称号ひとつにつき ひらめき。罰金の称号は数えない', () => {
    const c = city({});
    const end = { year: 1, ranking: [], titles: [{ id: 'jinko', playerIndex: 0, prize: 2500 }, { id: 'choja', playerIndex: 0, prize: 0 }, { id: 'kogai', playerIndex: 0, prize: -1500 }, { id: 'kanko', playerIndex: 1, prize: 2000 }] };
    expect(foundBetween(at(c), at(c, end), () => 0).map(f => f.items)).toEqual([{ idea: 2 * AWARD_IDEA }]);
  });

  it('まちづくりの どの建物にも せっけいずがあり、どれも実在する', () => {
    const kinds: BuildingKind[] = ['res', 'com', 'ind', 'park', 'power', 'port', 'tourism'];
    expect(Object.keys(TOWN_PLANS).sort()).toEqual([...kinds, 'rail'].sort());
    for (const [k, ids] of Object.entries(TOWN_PLANS)) { expect(TOWN_NAMES[k], k).toBeTruthy(); for (const id of ids) expect(BLUEPRINTS.some(b => b.id === id && b.ch >= AFTER_HOME), id).toBe(true); }
  });
});

describe('海を泳ぐ、ずかんの魚', () => {
  it('どの島でも、魚の泳ぐ所が まわりに ちらばる。数は ずかんで ふえて 16ぴきまで', () => {
    for (const seed of [1, 9, 123]) {
      const p = shallows(createWorld(seed));
      expect(p.length, `${seed}`).toBeGreaterThan(9);
      expect(new Set(p.map(q => `${q.x > 48}${q.z > 48}`)).size, `${seed}`).toBe(4);
    }
    expect([0, 1, 8, 9, 1000].map(shoalOf)).toEqual([0, 1, 1, 2, 16]);
  });
});

describe('つくり方', () => {
  it('どの材料も、島かすごろくか、どうぶつか、つくって手に入る', () => {
    const drops = new Set(BLOCKS.flatMap(b => (b.fixed ? [] : [b.drop ? Object.keys(b.drop) : [b.key]].flat())));
    const made = new Set(RECIPES.map(r => r.out));
    const found = new Set([...MATERIALS.map(m => m.key as string), ...FOODS.map(f => f.key)]);
    for (const r of RECIPES) for (const k of Object.keys(r.in)) expect(drops.has(k) || made.has(k) || found.has(k), k).toBe(true);
  });
});
