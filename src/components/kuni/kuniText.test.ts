import { describe, expect, it } from 'vitest';
import { CRAFT_TABS, KUNI_TEXT, MUGEN_TABS, kuniText } from './kuniText';
import { foundBetween } from './useKuniGather';
import { BLOCKS, FOODS, MATERIALS, RECIPES } from '../../game/kuni/blocks';
import { BLUEPRINTS } from '../../game/kuni/blueprints';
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
      ...Object.values(KUNI_TEXT).flat(), ...CRAFT_TABS.map(t => t.name), ...MUGEN_TABS.map(t => t.name), kuniText.floor(12), kuniText.homeLv(3), kuniText.untilPerk(4), kuniText.left(2), kuniText.rankUp('まち'), kuniText.noRoof(2), kuniText.dark(2), kuniText.chapter(3), kuniText.fromChapter(3), kuniText.steps(9),
      kuniText.isles(3), kuniText.seaNext(2, 'しまぐに'), kuniText.townLv(2), kuniText.built('おみせ'), kuniText.toward('ゆきの しま', 'ふね'), kuniText.folkSay('ようこそ', 'ニャ'), kuniText.ask('さかな', 3), kuniText.savedAt(0), kuniText.savedAt(600000), kuniText.savedAt(9e6),
      kuniText.works(1), kuniText.works(3), kuniText.needTool('tsuru', 1), kuniText.needTool('ono', 4),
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

describe('つくり方', () => {
  it('どの材料も、島かすごろくか、どうぶつか、つくって手に入る', () => {
    const drops = new Set(BLOCKS.flatMap(b => (b.fixed ? [] : [b.drop ? Object.keys(b.drop) : [b.key]].flat())));
    const made = new Set(RECIPES.map(r => r.out));
    const found = new Set([...MATERIALS.map(m => m.key as string), ...FOODS.map(f => f.key)]);
    for (const r of RECIPES) for (const k of Object.keys(r.in)) expect(drops.has(k) || made.has(k) || found.has(k), k).toBe(true);
  });
});
