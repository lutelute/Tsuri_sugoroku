import { describe, expect, it } from 'vitest';
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY, bid, isItemKey } from './blocks';
import { BLUEPRINTS, findSpot, planBuild } from './blueprints';
import { DECK, FOLKS, HOME, ISLE_PER_TEN, NO_TALLY, SIDES, back, bridgeCells, canBuild, cleanLands, cleanLinks, clouds, exploreCost, folkAsk, growCost, homeLand, joined, landName, linkCost, linkKey, nextIsle, onLine, reach, seaIncome, seaTitle, tallyOf, townCost, wholeCensus } from './sea';
import type { Land, Side } from './sea';
import { GROW_LEAST, ISLES, ISLE_KINDS, createIsle, growLand, landArea, skinned, townPlan } from './isles';
import { moveBody, newBody } from '../../components/kuni/engine/body';
import { D, H, PLAZA, SEA, SIZE, W, createWorld, decodeDiff, encodeDiff, idx } from './world';
import { computeLight } from './light';
import { takeCensus } from './nation';
import { createNation, packNation, unpackNation } from './save';

const KOYA = BLUEPRINTS.find(b => b.id === 'koya')!;
const worlds = new Map(ISLE_KINDS.map(k => [k, createIsle(k, 4242)]));
const hash = (w: Uint8Array): number => { let h = 2166136261; for (let i = 0; i < w.length; i++) h = Math.imul(h ^ w[i], 16777619); return h >>> 0; };
const land = (p: Partial<Land>): Land => ({ ...homeLand(1), id: 'a', gx: 1, no: 1, kind: 'mori', ...p });
const dry = (w: Uint8Array, x: number, z: number) => !!BLOCK_BY_ID[w[idx(x, SEA - 1, z)]]?.opaque;

describe('海の むこうの島', () => {
  it('地形は、公開した形のまま変わらない（保存は もとの地形との差なので、変えるときは ISLE_GEN を増やす）', () => {
    expect(Object.fromEntries([...worlds].map(([k, w]) => [k, hash(w)]))).toMatchInlineSnapshot(`
      {
        "iseki": 1201507243,
        "kazan": 3249928678,
        "kinoko": 1277260971,
        "minami": 2326279981,
        "momiji": 4076933632,
        "mori": 784997677,
        "okashi": 308488629,
        "sabaku": 308583833,
        "sakura": 1229813748,
        "sora": 1731614993,
        "suishou": 3446077865,
        "yuki": 589491570,
      }
    `);
  });
  it('名前も物もそろっていて、まわりは海・広場は平ら・たからばこがある', () => {
    for (const [k, w] of worlds) {
      const def = ISLES[k];
      const keys = [def.ground, def.under, def.beach, def.rock, ...def.plants.map(p => p[0]), ...def.ores.map(o => o[0]), ...Object.keys(def.skin), ...Object.values(def.skin)];
      for (const b of keys) expect(BLOCK_BY_KEY.has(b), `${k} ${b}`).toBe(true);
      for (const b of [...Object.keys(def.gift), ...Object.keys(def.loot)]) expect(isItemKey(b), `${k} ${b}`).toBe(true);
      for (let q = 0; q < W; q++) for (const [x, z] of [[0, q], [W - 1, q], [q, 0], [q, D - 1]]) expect(w[idx(x, SEA - 1, z)], `${k} ${x},${z}`).toBe(bid('mizu'));
      expect(w.includes(bid('takara')), k).toBe(true);
      expect(landArea(w), k).toBeGreaterThan(900);
      expect(landArea(w), k).toBeLessThan(2100);
      let flat = 0;
      for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (dry(w, PLAZA[0] + x, PLAZA[1] + z)) flat++;
      expect(flat, k).toBeGreaterThan(70);
    }
  });
  it('はじめから、家も たんぼも置ける。まちを そだてつづけても、島をひろげながら 25だん 進める', () => {
    for (const [k, base] of worlds) {
      const w = base.slice();
      let town = 0;
      let size = 0;
      for (let k2 = 0; k2 < 60 && town < 25; k2++) {
        const bp = BLUEPRINTS.find(b => b.id === townPlan(town))!;
        const s = findSpot(w, bp, 0, PLAZA);
        const r = s && planBuild(w, {}, skinned(bp, k), s.x, s.y, s.z, s.rot, true);
        if (r && r.ok) { for (const c of r.changes) w[c.i] = c.to; town++; continue; }
        const more = growLand(w, k, 4242, size++);
        for (const c of more) w[c.i] = c.to;
        if (more.length < GROW_LEAST) break;
      }
      expect(town, k).toBeGreaterThanOrEqual(k === 'sora' ? 20 : 25);
      const c = takeCensus(w, computeLight(w));
      expect(c.homes, k).toBeGreaterThan(4);
    }
  }, 60_000);
  it('ひろげると陸がふえ、建てた物は そのまま。箱の端は海のまま。家の島も ひろげられる', () => {
    for (const kind of ['home', 'minami', 'okashi'] as const) {
      const w = kind === 'home' ? createWorld(77) : createIsle(kind, 77);
      const s = findSpot(w, KOYA, 0, PLAZA)!;
      const r = planBuild(w, {}, KOYA, s.x, s.y, s.z, 0, true);
      if (!r.ok) throw new Error('家が置けない');
      for (const c of r.changes) w[c.i] = c.to;
      // 海の上に、自分で橋を置いておく
      const deck = [idx(6, SEA, 30), idx(6, SEA, 31)];
      for (const i of deck) w[i] = bid('ita');
      let before = landArea(w);
      let times = 0;
      for (let k = 0; k < 12; k++) {
        const c = growLand(w, kind, 77, k);
        if (c.length < GROW_LEAST) break;
        times++;
        for (const q of c) { expect(w[q.i]).toBe(q.from); w[q.i] = q.to; }
        const now = landArea(w);
        expect(now, `${kind} ${k}`).toBeGreaterThan(before);
        before = now;
      }
      expect(times, kind).toBeGreaterThanOrEqual(kind === 'home' ? 2 : 4);
      for (const c of r.changes) expect(w[c.i]).toBe(c.to);
      for (const i of deck) expect(w[i]).toBe(bid('ita'));
      for (let q = 0; q < W; q++) for (const [x, z] of [[1, q], [W - 2, q], [q, 1], [q, D - 2]]) expect(dry(w, x, z), `${kind} ${x},${z}`).toBe(false);
      expect(decodeDiff(encodeDiff(w, kind === 'home' ? createWorld(77) : createIsle(kind, 77)), kind === 'home' ? createWorld(77) : createIsle(kind, 77))).not.toBeNull();
    }
  });
  it('地下の へやまで、歩いて下りて、もどって来られる', () => {
    const path: [number, number][] = [[62, 54], [58, 64], [42, 66], [38, 55]];
    for (const [k, w] of worlds) {
      const walk = (p: [number, number][], start: [number, number, number]) => {
        const b = newBody(...start, 0.3, 1.7);
        let y = 0;
        for (const [tx, tz] of p) for (let n = 0; n < 900; n++) {
          const [dx, dz] = [tx + 0.5 - b.x, tz + 0.5 - b.z];
          const d = Math.hypot(dx, dz);
          if (d < 0.6) break;
          moveBody(w, b, (dx / d) * 4 / 30, (dz / d) * 4 / 30, 1 / 30);
          y = b.y;
          if (n === 899) return { ok: false, y, at: [b.x, b.y, b.z] };
        }
        return { ok: true, y, at: [b.x, b.y, b.z] };
      };
      const down = walk(path, [62.5, SEA + 4, 54.5]);
      expect(down, `${k} くだり`).toMatchObject({ ok: true });
      expect(down.y).toBeLessThan(26);
      const up = walk([...path].reverse(), [38.5, 22, 55.5]);
      expect(up, `${k} のぼり`).toMatchObject({ ok: true });
      expect(up.y).toBeGreaterThan(SEA);
    }
  });
});

describe('はし', () => {
  it('どの島どうしでも、橋の上を 端から陸まで歩ける。せんろも のる', () => {
    for (const [k, base] of [...worlds, ['home', createWorld(5)] as const]) for (const side of [0, 1, 2, 3] as Side[]) {
      const w = base.slice();
      for (const step of [1, 2]) for (const c of bridgeCells(w, side, step)) w[c.i] = c.to;
      const n = reach(base, side);
      expect(n, `${k} ${side}`).toBeLessThan(44);
      for (let u = 0; u < n; u++) for (const v of [-1, 0, 1]) {
        const [x, z] = onLine(side, u, v);
        // 足もとがあり、頭の所が空いている（せんろは踏んで歩ける）
        const under = BLOCK_BY_ID[w[idx(x, DECK, z)]];
        const low = BLOCK_BY_ID[w[idx(x, DECK + 1, z)]];
        const high = BLOCK_BY_ID[w[idx(x, DECK + 2, z)]];
        expect(under?.solid ?? 0, `${k} ${side} ${u}`).toBeGreaterThan(0);
        if (u < n - 2) expect((low?.solid ?? 0) + (high?.solid ?? 0), `${k} ${side} ${u} ${low?.key}`).toBe(0);
      }
      const [x, z] = onLine(side, 0, 0);
      expect(w[idx(x, DECK + 1, z)]).toBe(bid('senro'));
    }
  });
  it('つながりの名前は、どちらの島から見ても同じ', () => {
    for (const side of [0, 1, 2, 3] as Side[]) { const [dx, dz] = SIDES[side]; expect(linkKey(3, -2, side)).toBe(linkKey(3 + dx, -2 + dz, back(side))); }
  });
});

describe('海図', () => {
  it('見つけた島のとなりだけが雲になる。3つに1つは だれかの国で、12しゅるいが ひととおり出る', () => {
    const lands = [homeLand(1)];
    expect(clouds(lands)).toHaveLength(4);
    const kinds = new Set<string>();
    let folk = 0;
    for (let no = 1; no <= 18; no++) {
      const [gx, gz] = clouds(lands)[no % clouds(lands).length];
      const q = nextIsle(no, 99, gx, gz);
      if (q.folk) { folk++; expect(q.kind).toBe(FOLKS[q.folk].kind); } else kinds.add(q.kind);
      lands.push(land({ ...q, id: `i${no}`, gx, gz, no }));
    }
    expect(folk).toBe(6);
    expect(kinds.size).toBe(12);
    expect(new Set(lands.map(l => landName(l, lands, 'いえ'))).size).toBe(lands.length);
  });
  it('かかる かけらは、16つごとに10倍。いくつ先でも数で、とまらない', () => {
    expect(exploreCost(1)).toBe(8);
    for (const no of [1, 7, 40, 400]) {
      expect(exploreCost(no + ISLE_PER_TEN) / exploreCost(no)).toBeCloseTo(10, 0);
      for (const c of [growCost(land({ no })), townCost(land({ no })), linkCost(land({ no }), homeLand(1), 2)]) expect(Number.isFinite(c) && c > 0).toBe(true);
    }
    expect(exploreCost(18)).toBeLessThan(200);
    expect([seaTitle(1), seaTitle(4), seaTitle(500)]).toEqual(['ひとつの しま', 'しまぐに', 'むげんの くに']);
  });
  it('よその国は、おねがいを3つ かなえると なかまになる。それまでは 建てられず、国の数にも入らない', () => {
    const l = land({ folk: 'neko', kind: 'sakura' });
    expect([canBuild(l), joined([l]).length, folkAsk(l)?.key]).toEqual([false, 0, 'sakana']);
    const f = { ...l, asks: 3 };
    expect([canBuild(f), joined([f]).length, folkAsk(f)]).toEqual([true, 1, null]);
    expect(canBuild(land({ uid: 'u' }))).toBe(false);
    for (const q of Object.values(FOLKS)) { for (const a of q.asks) expect(isItemKey(a.key), a.key).toBe(true); for (const g of Object.keys(q.gift)) expect(isItemKey(g), g).toBe(true); }
  });
  it('とくさんひんは、まちが そだつほど・つながりが良いほど多い', () => {
    const l = land({ kind: 'okashi', town: 1 });
    const poor = seaIncome([homeLand(1), l], {}, 1);
    const rich = seaIncome([homeLand(1), { ...l, town: 9 }], { [linkKey(0, 0, 0)]: 2 }, 1);
    expect(poor.items.konpeito).toBe(2);
    expect(rich.items.konpeito).toBe(2 * 3 * 4);
    expect(rich.kakera).toBeGreaterThan(poor.kakera);
    expect(seaIncome([homeLand(1), l], {}, 21).kakera / seaIncome([homeLand(1), l], {}, 1).kakera).toBeCloseTo(10, 0);
    expect(seaIncome([homeLand(1), land({ town: 0 })], {}, 1).items).toEqual({});
  });
  it('国ぜんぶの調べは、ほかの島の分を足した数', () => {
    const w = createWorld(9);
    for (const id of ['koya', 'tanbo']) { const bp = BLUEPRINTS.find(b => b.id === id)!; const s = findSpot(w, bp, 0, PLAZA)!; const r = planBuild(w, {}, bp, s.x, s.y, s.z, 0, true); if (r.ok) for (const c of r.changes) w[c.i] = c.to; }
    const here = takeCensus(w, computeLight(w));
    const sum = tallyOf(here, landArea(w), []);
    const all = wholeCensus(here, [{ ...homeLand(9), sum }, land({ sum: { ...sum, dai: true } }), land({ id: 'b', gx: 2, folk: 'neko', sum })], HOME);
    expect([all.homes, all.people, all.dai]).toEqual([here.homes * 2, here.people * 2, true]);
    expect(wholeCensus(here, [homeLand(9)], HOME)).toEqual(here);
  });
});

describe('島の一覧の保存', () => {
  it('前の版の保存は、家の島だけの くにとして そのまま開ける', () => {
    const n = createNation(31, 'まえの くに', '');
    n.world[idx(48, 60, 48)] = bid('kin_b');
    const old = JSON.parse(packNation(n)) as Record<string, unknown>;
    for (const k of ['lands', 'links', 'at', 'bedAt', 'homeOn']) delete old[k];
    const back2 = unpackNation(JSON.stringify({ ...old, v: 2 }))!;
    expect(back2.lands).toEqual([homeLand(31)]);
    expect([back2.at, back2.bedAt, back2.homeOn]).toEqual([HOME, HOME, HOME]);
    expect(Buffer.compare(back2.world, n.world)).toBe(0);
  });
  it('こわれた一覧・重なった島は捨て、知らない番号の島は残す', () => {
    const ok = land({ id: 'abc', gen: 99, tag: 't', sum: { ...NO_TALLY, homes: 3, mix: [2] } });
    const got = cleanLands([null, 5, { id: '../x', gx: 3 }, ok, { ...ok, id: 'dup' }, { ...ok, id: 'q', gx: 0, gz: 0 }], 7);
    expect(got.map(l => l.id)).toEqual([HOME, 'abc']);
    expect(got[1]).toEqual(ok);
    expect(cleanLinks({ '0,0,x': 1, '-1,2,z': 2, 'a': 1, '0,0,z': 7 })).toEqual({ '0,0,x': 1, '-1,2,z': 2 });
    expect(SIZE).toBe(W * D * H);
    expect(AIR).toBe(0);
  });
});
