import { describe, it, expect } from 'vitest';
import { AIR, BLOCKS, BLOCK_BY_ID, FOODS, MATERIALS, RECIPES, TIERS, TOOL_KINDS, TOOL_NAMES, addItems, bestTier, bid, craft, digTime, isItemKey, itemName, maxCraft, planCraft, toolKey } from './blocks';
import { D, GEN, H, PLAZA, SEA, SIZE, W, ZONES, at, createWorld, decodeWorld, encodeWorld, idx, posOf, raycast, topOf } from './world';
import { computeLight, relight } from './light';
import { ISLE_KINDS, createIsle } from './isles';
import { createDive } from './umi';
import { treasure } from './adventure';
import { homeLand } from './sea';
import { BIG_SAVE, BLUEPRINTS, BP_BY_ID, WORK, blueprintCost, workOf, findSpot, placeCells, planBuild } from './blueprints';
import type { Change } from './blueprints';
import { RANKS, TOP_RANK, goalsMet, growWorld, nextRank, takeCensus } from './nation';
import { BAR, STARTER, createNation, packNation, pickSave, unpackNation } from './save';
import { gatherAt, gatherFish, REGION_GIFT } from './gather';
import { CHAPTERS } from './story';
import { ANIMALS, YOKAI } from './creatures';
import { BOARD_NODES } from '../../data/boardNodes';
import { mulberry32 } from '../../utils/random';

const apply = (w: Uint8Array, cs: Change[]) => { expect(cs.filter(c => w[c.i] !== c.from)).toEqual([]); for (const c of cs) w[c.i] = c.to; };
/** 島どうしの見くらべ。toEqual は 70万マスの表を1つずつ見て、ちがうと差を書き出すので遅い */
const same = (a: Uint8Array | null | undefined, b: Uint8Array) => !!a && a.length === b.length && Buffer.compare(a, b) === 0;
const LOTS = Object.fromEntries([...BLOCKS, ...MATERIALS].map(b => [b.key, 9999]));
/** もとの素材だけ（かわらや しっくいは、これから作る） */
const LOTS_RAW = { maruta: 99, suna: 99, nendo: 99, nuno: 99, take: 99, sekitan: 99, ishi: 99, happa: 99, daiku: 99 };
const KOYA = BLUEPRINTS.find(b => b.id === 'koya')!;
/** 1つの島を作るのは重いので、種ごとに1回だけ作って写して使う */
const made = new Map<number, Uint8Array>();
const island = (seed: number) => { if (!made.has(seed)) made.set(seed, createWorld(seed)); return made.get(seed)!.slice(); };
const plaza = (w: Uint8Array) => ({ x: PLAZA[0], z: PLAZA[1], y: topOf(w, PLAZA[0], PLAZA[1], SEA + 3) + 1 });
/** せっけいずを、すすめられた所に建てる */
function put(w: Uint8Array, id: string, near: readonly [number, number] = PLAZA): void {
  const bp = BP_BY_ID.get(id)!;
  const s = findSpot(w, bp, 0, near);
  if (!s) throw new Error(`${id} の置き場所が無い`);
  const r = planBuild(w, LOTS, bp, s.x, s.y, s.z, s.rot);
  if (!r.ok) throw new Error(`${id}: ${r.reason}`);
  apply(w, r.changes);
}

describe('ブロックと素材', () => {
  it('番号と名前が重ならず、番号は1バイトに収まる', () => {
    expect(new Set(BLOCKS.map(b => b.id)).size).toBe(BLOCKS.length);
    expect(new Set([...BLOCKS, ...MATERIALS].map(b => b.key)).size).toBe(BLOCKS.length + MATERIALS.length);
    for (const b of BLOCKS) { expect(b.id).toBeGreaterThan(0); expect(b.id).toBeLessThan(256); }
    expect(BLOCK_BY_ID[159]).toBeUndefined();
  });

  it('保存に入る番号は変えない（変えると前の島が化ける）', () => {
    // まぜブロックは、160 から番号の所の順に並ぶ
    expect(BLOCKS.filter(b => b.cat === 'maze').every(b => b.key === `mix${b.id - 160}`)).toBe(true);
    expect(BLOCKS.filter(b => b.cat !== 'maze').map(b => `${b.id}:${b.key}`).join(' ')).toMatchInlineSnapshot(`"1:kusa 2:tsuchi 3:suna 4:ishi 5:maruta 6:happa 23:yuki 24:hana 20:take 19:sakura 34:nae 35:sakura_nae 27:ko_sekitan 28:ko_tetsu 29:ko_kin 36:ko_nendo 44:iwa 47:mizu 48:yogan 49:kuroishi 50:ko_dou 51:ko_ruri 52:ko_hisui 53:ko_kongou 54:ko_hi 55:kokeishi 56:mikage 57:suishou 58:suishou_b 59:kinoko 60:hikari_kinoko 61:kinoko_kasa 62:kinoko_jiku 123:oni_ishi 63:momiji 71:momiji_nae 64:koori 65:himawari 66:ajisai 67:susuki 68:kusamura 69:kabocha 70:suika 7:ita 33:ita_han 8:ishigaki 30:ishidatami 9:kawara 10:kawara_han 11:shirakabe 12:shoji 13:glass 14:renga 21:shuiro 37:tetsu_b 22:kin_b 25:saku 46:saku_aka 74:takeita 75:ishi_renga 76:kuro_renga 77:namako 78:hinoki 79:kuroita 80:mikage_m 81:dou_b 82:dou_yane 83:akagawara 84:aogawara 72:akagawara_han 73:aogawara_han 86:dou_han 85:kayabuki 87:hashira 88:hashigo 89:tobira 90:tobira_ake 91:mado 92:glass_aka 93:glass_ao 94:glass_ki 95:glass_midori 17:futon 16:chochin 18:tanbo 26:ikesu 32:noren 31:hata 15:tatami 38:todai 96:sagyoudai 97:kamado 144:nebukuro 98:taimatsu 99:takara 101:andon 113:toro 102:hikari_b 107:furo 103:tana 100:hako 104:taru 105:tawara 106:taiko 108:byobu 109:koinobori 111:kadomatsu 112:mochi 115:hanabi 114:trophy 124:ruri_b 125:hisui_b 126:kongou_b 39:iro_aka 40:iro_ao 41:iro_ki 42:iro_midori 43:iro_momo 45:iro_kuro 117:iro_shiro 118:iro_mizu 119:iro_daidai 120:iro_murasaki 121:iro_cha 122:iro_hai 129:kumo 130:saboten 131:yashi 132:yashi_mi 133:sango 134:kurimu 135:choko 136:kukki 137:ame 138:konpeito 139:purin 140:senro 141:yuki_happa 142:sagan 143:magma 145:kaisou 146:sango_b 147:sango_ao 148:kurage 149:shinju_b 151:ryu_kawara 150:kai 127:hoshi_ishi 128:fuin 152:sun_stone 153:moon_stone 154:star_stone 155:cracked"`);
  });

  it('レシピの材料はすべて実在し、もとの素材までたどれる', () => {
    for (const r of RECIPES) {
      expect(isItemKey(r.out), r.out).toBe(true);
      for (const k of Object.keys(r.in)) expect(isItemKey(k), k).toBe(true);
      expect(planCraft({}, { [r.out]: 1 }).ok).toBe(false);
    }
    for (const f of FOODS) expect(isItemKey(f.key), f.key).toBe(true);
    for (const v of [...Object.values(ANIMALS).map(a => a.gift), ...Object.values(YOKAI).map(y => y.drop)]) for (const k of Object.keys(v)) expect(isItemKey(k), k).toBe(true);
  });

  it('途中のブロックも一緒に作る（まるた → いた → しょうじ）', () => {
    expect(craft({ maruta: 1, kami: 2 }, 'shoji', 2)).toEqual({ ita: 2, shoji: 4 });
    expect(craft({ maruta: 1 }, 'shoji', 1)).toBeNull();
    expect(planCraft({ maruta: 1 }, { shoji: 3 }).missing).toEqual({ take: 3 }); // かみは たけから作れる
    expect(maxCraft({ nendo: 7 }, 'kawara')).toBe(3);
    // さぎょうだいが無いと、台のいる物は作れない（途中の物も）
    expect(craft({ maruta: 9 }, 'tsuru1', 1, r => r.at === 'te')).toBeNull();
    expect(bestTier(craft({ maruta: 9 }, 'tsuru1', 1)!, 'tsuru')).toBe(1);
  });

  it('作っても、持っていない物は減らない（負の数にならない）', () => {
    for (const r of RECIPES) {
      const got = craft(addItems({}, r.in, 3), r.out, 3)!;
      expect(got[r.out]).toBeGreaterThanOrEqual(r.n * 3);
      expect(Object.values(got).every(n => n > 0)).toBe(true);
    }
  });

  it('良い道具ほど早くこわせて、かたい石は良い道具がないとこわせない', () => {
    const dia = BLOCKS.find(b => b.key === 'ko_kongou')!;
    expect(digTime(dia, {})).toBeNull();
    expect(digTime(dia, { tsuru2: 1 })).toBeNull();
    expect(digTime(dia, { tsuru3: 1 })).not.toBeNull();
    for (const kind of TOOL_KINDS) for (const def of BLOCKS.filter(b => b.by === kind)) {
      const t = [0, 1, 2, 3, 4].map(k => digTime(def, k ? { [toolKey(kind, k)]: 1 } : {})).filter(v => v !== null);
      expect(t.length, def.key).toBeGreaterThan(0);
      for (let k = 1; k < t.length; k++) expect(t[k]).toBeLessThanOrEqual(t[k - 1]);
    }
  });

  /** 島に生えている物から、道具を良くしながら、どこまで手に入るか */
  it('島にある物だけで、すべての道具・せっけいず・作り方にたどり着ける', () => {
    const inIsland = [...new Set(island(1))].map(b => BLOCK_BY_ID[b]).filter(d => d !== undefined);
    const sea = [...new Set([1, 4, 7, 10, 13].flatMap(d => [...new Set(createDive(d, 1).world)]))].map(b => BLOCK_BY_ID[b]).filter(d => d !== undefined);
    const got = new Set<string>(Object.values(ANIMALS).flatMap(a => Object.keys(a.gift)).concat(Object.values(YOKAI).flatMap(y => Object.keys(y.drop))));
    const items: Record<string, number> = {};
    // 遺跡の仕掛けは道具なしで解ける。宝箱から印の石を持ち帰れる
    for (const k of Object.keys(treasure(homeLand(1), false, false))) got.add(k);
    for (let more = true; more;) {
      more = false;
      const add = (k: string) => { if (!got.has(k)) { got.add(k); items[k] = 1; more = true; } };
      for (const d of inIsland) if (d.shape !== 'liquid' && digTime(d, items) !== null) add(d.drop?.key ?? d.key);
      if (got.has('tanbo')) add('kome');
      // 魚はすごろくで釣る
      add('sakana');
      // もぐりかぶとが あれば、うみの そこの物が とれる
      if (got.has('kabuto1')) { add('shinju'); for (const d of sea) if (digTime(d, items) !== null) add(d.drop?.key ?? d.key); }
      for (const r of RECIPES) if ((r.at === 'te' || got.has(r.at === 'dai' ? 'sagyoudai' : 'kamado')) && Object.keys(r.in).every(k => got.has(k))) add(r.out);
    }
    expect(RECIPES.filter(r => !got.has(r.out)).map(r => r.out)).toEqual([]);
    // おおものの いくつかは、海の むこうの島の物でつくる
    const isles = new Set(ISLE_KINDS.flatMap(k => [...new Set(createIsle(k, 1))]).map(b => BLOCK_BY_ID[b]?.key));
    for (const bp of BLUEPRINTS) expect(Object.keys(blueprintCost(bp)).filter(k => k !== 'daiku' && !got.has(k) && !(bp.big && isles.has(k))), bp.id).toEqual([]);
  });
});

describe('島', () => {
  it('同じ種なら同じ島。海に囲まれ、家を建てる広場がある', () => {
    expect(same(createWorld(7), island(7))).toBe(true);
    for (const seed of [1, 7, 987654]) {
      const w = island(seed);
      for (let x = 0; x < W; x++) for (const z of [0, D - 1]) expect(topOf(w, x, z)).toBeLessThan(SEA - 1);
      let bed = 0;
      for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (w[idx(x, 0, z)] === bid('iwa')) bed++;
      expect(bed).toBe(W * D);
      let flat = 0;
      for (let x = PLAZA[0] - 10; x <= PLAZA[0] + 10; x++) for (let z = PLAZA[1] - 10; z <= PLAZA[1] + 10; z++) if (Math.abs(topOf(w, x, z, SEA + 3) + 1 - plaza(w).y) <= 1) flat++;
      expect(flat, `${seed}`).toBeGreaterThan(250);
      const n = (key: string) => { const b = bid(key); let c = 0; for (const v of w) if (v === b) c++; return c; };
      expect(n('maruta')).toBeGreaterThan(200);
      for (const [key, least] of [['ko_sekitan', 60], ['ko_tetsu', 40], ['ko_dou', 30], ['ko_kin', 20], ['ko_ruri', 12], ['ko_kongou', 8], ['hikari_kinoko', 20], ['suishou', 20], ['take', 10], ['kabocha', 3], ['takara', 10]] as const) expect(n(key), `${seed} ${key}`).toBeGreaterThanOrEqual(least);
      // たからばこの となりに 草や きのこが 立っていると、箱を押せない
      const hide = ['kinoko', 'hikari_kinoko', 'suishou'].map(bid);
      for (let i = 0; i < w.length; i++) {
        if (w[i] !== bid('takara')) continue;
        const [x, y, z] = [Math.floor(Math.floor(i / H) / D), i % H, Math.floor(i / H) % D];
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(hide, `${seed} ${x},${y},${z}`).not.toContain(w[idx(x + dx, y, z + dz)]);
      }
    }
  });

  it('地下の場所は、どれも海の下で、空の光がとどかない', () => {
    const w = island(1);
    const l = computeLight(w);
    for (const q of ZONES) {
      expect(q.floor + q.tall).toBeLessThan(SEA);
      let open = 0;
      for (let x = q.x - 5; x <= q.x + 5; x++) for (let z = q.z - 5; z <= q.z + 5; z++) { const i = idx(x, q.floor + 3, z); if (w[i] === AIR) { open++; expect(l.sky[i]).toBeLessThan(9); } }
      expect(open, q.id).toBeGreaterThan(40);
    }
  });

  it('保存して読み戻すと同じ島で、大きさも小さい。壊れた文字は null', () => {
    const w = island(42);
    expect(encodeWorld(w, 42)).toBe('');
    for (const id of ['koya', 'tanbo', 'goju', 'daruma', 'nagaya']) put(w, id);
    for (let x = 30; x < 60; x++) for (let z = 30; z < 60; z++) for (let y = 15; y < 18; y++) w[idx(x, y, z)] = AIR;
    const text = encodeWorld(w, 42);
    expect(text.length).toBeLessThan(40_000);
    expect(same(decodeWorld(text, 42), w)).toBe(true);
    expect(decodeWorld(text.slice(0, text.length - 41), 42)).toBeNull();
    expect(decodeWorld('こわれた', 42)).toBeNull();
  });

  it('座標と番号が行き来できる', () => {
    for (const p of [[0, 0, 0], [W - 1, H - 1, D - 1], [3, 20, 11]] as const) expect(posOf(idx(...p))).toEqual([...p]);
  });

  it('上から見下ろすと、いちばん上のブロックの上の面に当たる', () => {
    const w = island(3);
    const p = plaza(w);
    const hit = raycast(w, p.x + 0.5, H - 0.01, p.z + 0.5, 0, -1, 0, 100)!;
    expect([hit.x, hit.y, hit.z, hit.ny]).toEqual([p.x, topOf(w, p.x, p.z), p.z, 1]);
    expect(raycast(w, 5, H - 1, 5, 0, 1, 0, 100)).toBeNull();
  });
});

describe('明るさ', () => {
  it('空の下は15。屋根の下は暗くなり、ちょうちんで明るくなる', () => {
    const w = new Uint8Array(SIZE);
    for (let x = 10; x <= 20; x++) for (let z = 10; z <= 20; z++) {
      w[idx(x, 0, z)] = bid('ishi');
      w[idx(x, 5, z)] = bid('ishi');
      if (x === 10 || x === 20 || z === 10 || z === 20) for (let y = 1; y < 5; y++) w[idx(x, y, z)] = bid('ishi');
    }
    let l = computeLight(w);
    expect(l.sky[idx(5, 3, 5)]).toBe(15);
    expect(l.sky[idx(15, 2, 15)]).toBe(0);
    expect(l.lamp[idx(15, 2, 15)]).toBe(0);
    w[idx(15, 4, 15)] = bid('chochin');
    l = computeLight(w);
    expect(l.lamp[idx(15, 4, 15)]).toBe(14);
    expect(l.lamp[idx(15, 2, 15)]).toBe(12);
    expect(l.lamp[idx(5, 3, 5)]).toBe(0);
    // 出入口をあけると、空の光が1マスずつ弱くなって入る
    w[idx(10, 1, 15)] = AIR;
    l = computeLight(w);
    expect(l.sky[idx(10, 1, 15)]).toBe(14);
    expect(l.sky[idx(12, 1, 15)]).toBe(12);
  });

  it('まわりだけの計算し直しが、ぜんぶの計算と同じになる', () => {
    const w = island(5);
    const light = computeLight(w);
    const rnd = mulberry32(9);
    const kinds = [AIR, AIR, bid('ishi'), bid('chochin'), bid('taimatsu'), bid('glass'), bid('mizu')];
    for (let k = 0; k < 60; k++) {
      const n = 1 + Math.floor(rnd() * 6);
      const [x, y, z] = [Math.floor(rnd() * (W - 8)), 1 + Math.floor(rnd() * (H - 10)), Math.floor(rnd() * (D - 8))];
      const cells = Array.from({ length: n }, () => idx(x + Math.floor(rnd() * 8), y + Math.floor(rnd() * 8), z + Math.floor(rnd() * 8)));
      for (const i of cells) w[i] = kinds[Math.floor(rnd() * kinds.length)];
      relight(w, light, cells);
    }
    const full = computeLight(w);
    expect(Buffer.compare(light.sky, full.sky)).toBe(0);
    expect(Buffer.compare(light.lamp, full.lamp)).toBe(0);
  });
});

describe('せっけいず', () => {
  it('はじめの島に、どれも置き場所がある。大物の素材は、見えるブロックより少ない', () => {
    const w = island(5);
    for (const bp of BLUEPRINTS) {
      const s = findSpot(w, bp, 0, PLAZA);
      expect(s, bp.id).not.toBeNull();
      expect(planBuild(w, LOTS, bp, s!.x, s!.y, s!.z, s!.rot).ok, bp.id).toBe(true);
      if (bp.big) {
        const all = placeCells(bp, 0, 0, 0, 0).filter(c => c.b !== AIR).length;
        expect(Object.values(blueprintCost(bp)).reduce((a, b) => a + b, 0), bp.id).toBeLessThan(all / BIG_SAVE + 14 + WORK.max);
      }
    }
  });

  it('材料が足りなければ、いちばん元の素材で足りない数を言う', () => {
    const w = island(5);
    const p = plaza(w);
    const r = planBuild(w, {}, KOYA, p.x, p.y, p.z, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.missing!).toMatchObject({ maruta: 16, nendo: 25, daiku: workOf(KOYA) });
    // かまどが無ければ、かわらを「作れない物」として言う
    const cold = planBuild(w, LOTS_RAW, KOYA, p.x, p.y, p.z, 0, false, q => q.at !== 'kama');
    if (cold.ok) throw new Error();
    expect(Object.keys(cold.missing!)).toEqual(['kawara']);
    expect(planBuild(w, LOTS_RAW, KOYA, p.x, p.y, p.z, 0).ok).toBe(true);
  });

  it('使った分だけ減り、置いたとおりに建つ', () => {
    const w = island(5);
    const bp = KOYA;
    const s = findSpot(w, bp, 0, PLAZA)!;
    const r = planBuild(w, LOTS, bp, s.x, s.y, s.z, 0);
    if (!r.ok) throw new Error();
    expect(r.items.futon).toBe(LOTS.futon - blueprintCost(bp).futon);
    apply(w, r.changes);
    expect(w[idx(s.x - 1, s.y + 1, s.z - 1)]).toBe(bid('futon'));
  });

  it('住める人数が、説明どおり（屋根とあかりのあるふとん）', () => {
    const homes: Record<string, number> = { koya: 2, kaya: 3, mise: 1, nagaya: 4, dangoya: 1, shiro: 4 };
    for (const bp of BLUEPRINTS.filter(b => !b.sea && !b.float)) {
      const w = island(5);
      const s = findSpot(w, bp, 1, PLAZA)!;
      const r = planBuild(w, LOTS, bp, s.x, s.y, s.z, 1);
      if (!r.ok) throw new Error(bp.id);
      apply(w, r.changes);
      const c = takeCensus(w);
      expect([bp.id, c.homes, c.noRoof, c.dark]).toEqual([bp.id, homes[bp.id] ?? 0, 0, 0]);
    }
  });

  it('次に建てる物は、前に建てた物に重ならない。家の中の物もこわれない', () => {
    const w = island(5);
    let homes = 0;
    for (const id of ['koya', 'tanbo', 'koya', 'mise', 'nagaya', 'todai', 'shiro']) {
      put(w, id);
      const c = takeCensus(w);
      expect(c.homes, id).toBeGreaterThanOrEqual(homes);
      homes = c.homes;
    }
    expect(homes).toBe(2 + 2 + 1 + 4 + 4);
  });

  it('屋根の上に建てても、下の家はそのまま', () => {
    const w = island(5);
    const [koya, tanbo] = BLUEPRINTS;
    const s = findSpot(w, koya, 0, PLAZA)!;
    for (const [bp, y] of [[koya, s.y], [tanbo, 0]] as const) {
      const r = planBuild(w, LOTS, bp, s.x, y || topOf(w, s.x, s.z) + 1, s.z, 0);
      if (!r.ok) throw new Error(r.reason);
      apply(w, r.changes);
    }
    expect(takeCensus(w).homes).toBe(2);
  });
});

describe('くにの段', () => {
  it('せっけいずと持ち物だけで、むじんとうから くに まで上がれる', () => {
    const w = island(11);
    let rank = 0;
    const step = (want: number) => { rank = nextRank(rank, takeCensus(w)); expect(rank).toBe(want); };
    const row = (key: string, n: number, z: number) => { for (let k = 0; k < n; k++) { const x = PLAZA[0] - 12 + (k % 24); w[idx(x, topOf(w, x, z) + 1, z + 0)] = bid(key); } };
    step(0);
    put(w, 'koya');
    step(0); // 食べ物がまだない
    put(w, 'tanbo');
    step(1);
    put(w, 'koya');
    put(w, 'mise');
    step(1); // あかりが足りない
    row('chochin', 6, 70);
    step(2);
    put(w, 'nagaya');
    row('ikesu', 2, 72);
    row('ishigaki', 24, 74);
    step(3);
    put(w, 'nagaya');
    put(w, 'tanbo');
    put(w, 'shiro');
    const c = takeCensus(w);
    expect(c.flag).toBeGreaterThanOrEqual(16);
    expect(c.kinB).toBeGreaterThanOrEqual(2);
    expect(goalsMet(TOP_RANK, { ...c, people: 14 })).toBe(true);
  });

  it('おにの しろの あかりと金は、自分の町には数えない', () => {
    const c = takeCensus(island(1));
    expect(c).toMatchObject({ people: 0, homes: 0, lamps: 0, kinB: 0, dai: false, kama: false });
  });

  it('暗い家・屋根のないふとんには住めない。食べ物の数より多くは住めない', () => {
    const w = island(5);
    const p = plaza(w);
    put(w, 'koya');
    expect(takeCensus(w)).toMatchObject({ homes: 2, people: 0 });
    w[idx(p.x + 9, topOf(w, p.x + 9, p.z) + 1, p.z)] = bid('tanbo');
    expect(takeCensus(w).people).toBe(1);
    for (let i = 0; i < SIZE; i++) if (w[i] === bid('chochin')) w[i] = AIR;
    expect(takeCensus(w)).toMatchObject({ homes: 0, dark: 2, people: 0 });
  });

  it('なえは木に育ち、土は草に変わる。家はこわれない', () => {
    const w = island(5);
    const p = plaza(w);
    w[idx(p.x, p.y, p.z)] = bid('momiji_nae');
    w[idx(p.x + 4, p.y - 1, p.z)] = bid('tsuchi');
    w[idx(p.x + 4, p.y, p.z)] = AIR;
    const rnd = mulberry32(1);
    for (let k = 0; k < 40; k++) apply(w, growWorld(w, rnd));
    expect(w[idx(p.x, p.y + 1, p.z)]).toBe(bid('maruta'));
    expect(at(w, p.x + 1, p.y + 3, p.z)).toBe(bid('momiji'));
    expect(at(w, p.x + 4, p.y - 1, p.z)).toBe(bid('kusa'));
  });
});

describe('はじまりと保存', () => {
  it('はじめの持ち物だけでは、いえは建たない。おくりものと 島の物と だいくさんが そろうと、いえ と たんぼ が建って むら になれる', () => {
    const w = island(9);
    const [tent, koya, tanbo] = ['tent', 'koya', 'tanbo'].map(id => BLUEPRINTS.find(b => b.id === id)!);
    // テントに足りないのは、木を切れば手に入る物だけ
    expect(Object.keys(planCraft(STARTER, blueprintCost(tent)).missing).sort()).toEqual(['happa', 'maruta']);
    expect(planCraft(addItems(STARTER, { maruta: 99, happa: 99 }), blueprintCost(koya)).missing).toMatchObject({ nendo: 25, daiku: 6 });
    // 2章までの おくりものと、木4本・つち・石を足した物
    let items = addItems(addItems(addItems(STARTER, CHAPTERS[0].gift), CHAPTERS[1].gift), { maruta: 16, happa: 24, tsuchi: 12, ishi: 2, suna: 2, daiku: 7 });
    for (const bp of [koya, tanbo]) {
      const s = findSpot(w, bp, 0, PLAZA)!;
      const r = planBuild(w, items, bp, s.x, s.y, s.z, 0);
      if (!r.ok) throw new Error(`${bp.id} ${JSON.stringify(r)}`);
      apply(w, r.changes);
      items = r.items;
    }
    expect(nextRank(0, takeCensus(w))).toBe(1);
    expect(items.daiku ?? 0).toBe(0);
  });

  it('保存して読み戻せる。知らない物・おかしな値は捨てる', () => {
    const n = createNation(4, '  ながいながいながいなまえのくに ', 'x');
    expect(n.name).toBe('ながいながいながいな');
    n.world[idx(40, 60, 40)] = bid('kin_b');
    const full = { ...n, rank: 2, items: { ita: 5 }, chapter: 3, done: ['torch'], idea: 7, known: ['ido'], log: { 'get:maruta': 4 }, bed: [1, 2, 3] as [number, number, number], yokai: false, tokens: ['a'] };
    const back = unpackNation(packNation(full))!;
    expect(same(back.world, n.world)).toBe(true);
    expect({ ...back, world: 0 }).toEqual({ ...full, world: 0 });
    const odd = JSON.parse(packNation(n)) as Record<string, unknown>;
    const fixed = unpackNation(JSON.stringify({ ...odd, rank: 99, items: { ita: 3, nazo: 9, ishi: -2 }, flag: 7, name: 3, bar: ['nazo', 'ita'], idea: -4, bed: [1], log: { a: 'b' }, known: 5 }))!;
    expect([fixed.rank, fixed.items, fixed.idea, fixed.bed, fixed.log, fixed.known]).toEqual([TOP_RANK, { ita: 3 }, 0, null, {}, []]);
    expect(fixed.bar).toEqual(['', 'ita', ...Array(BAR - 2).fill('')]);
    expect(unpackNation('{}')).toBeNull();
    expect(unpackNation(null)).toBeNull();
    // 作り方のちがう島は、こわさずに読まない
    expect(unpackNation(JSON.stringify({ ...odd, gen: GEN + 1 }))).toBeNull();
  });

  it('別の端末と食い違ったら、だまって上書きしない', () => {
    const local = (rev: number, dirty: boolean) => ({ rev, dirty, data: '' });
    expect(pickSave(local(3, true), 3)).toBe('local');
    expect(pickSave(local(3, false), 5)).toBe('cloud');
    expect(pickSave(local(3, true), 5)).toBe('conflict');
    expect(pickSave(null, 5)).toBe('cloud');
    expect(pickSave(null, null)).toBe('local');
  });
});

describe('すごろくで拾う素材', () => {
  it('どのマスでも、実在の素材が2つ以上もらえる', () => {
    for (const n of BOARD_NODES) {
      const g = gatherAt(n, 0, 1);
      expect(Object.keys(g.items).every(isItemKey), n.id).toBe(true);
      expect(Object.values(g.items).reduce((a, b) => a + b, 0), n.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('住人が多いほど、手伝いで増える', () => {
    const n = BOARD_NODES[4];
    const sum = (h: number) => Object.values(gatherAt(n, h, 3).items).reduce((a, b) => a + b, 0);
    expect(sum(4)).toBe(sum(0) + 4);
  });
  it('釣った魚は食べ物に。伝説の魚は金も出る', () => {
    expect(gatherFish(['common', 'rare'])).toEqual({ sakana: 2 });
    expect(gatherFish(['mythical'])).toEqual({ sakana: 1, kin: 1 });
  });
  it('名前はひらがな・カタカナだけ（子どもがそのまま読める）', () => {
    const texts = [
      ...BLOCKS.map(b => b.name), ...MATERIALS.map(m => m.name), ...FOODS.map(f => f.name), ...TIERS, ...Object.values(TOOL_NAMES), ...RECIPES.map(r => itemName(r.out)),
      ...BLUEPRINTS.flatMap(b => [b.name, b.desc]), ...RANKS.flatMap(r => [r.name, ...r.goals.map(g => g.text)]), ...Object.values(REGION_GIFT).map(g => g.label),
    ];
    expect(texts.filter(t => /[㐀-䶿一-鿿々]/.test(t))).toEqual([]);
  });
});
