// むげんの つよさ・むげんの あな・じぶんの いえ・まぜまぜ の決まりを確かめる
import { describe, it, expect } from 'vitest';
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY, MIX_FIRST, MIX_GLOW, MIX_SLOTS, TOOL_KINDS, bid, itemName, isItemKey } from './blocks';
import { D, H, PLAZA, SEA, W, at, createWorld, idx, posOf } from './world';
import { computeLight } from './light';
import { findSpot, placeCells } from './blueprints';
import { takeCensus } from './nation';
import { DAMAGE, YOKAI, isBoss, BOSS_GUARD } from './creatures';
import { createNation, packNation, unpackNation } from './save';
import { HEARTS, PERKS, PER_TEN, PLUS_PER_TEN, bandOf, bigNum, boardBonus, cleanMugen, clearKakera, digBoost, floorScale, foeHp, foeKakera, forgeCost, hasPerk, homeCost, hurtAt, isBossFloor, landFoeKakera, maxHp, newMugen, nextPerk, power, restGain, startFloors, starsOf, stoneKakera, stoneTime, titleOf, unitOf, yieldOf } from './mugen';
import { PIT_DROP, THEMES, bossOf, createPit, foesOf, goalOf, pitField, pitLoot, pitStep, themeOf } from './pit';
import { MAX_FLOORS, homeBed, homeBlueprint, homeCells, homeChanges, homeFits, homeFloors, homeName } from './home';
import { HUES, MIX_BASES, PATTERNS, POWERS, codeOf, ingredient, mix, mixItems, mixName, mixOf, slotFor, usedSlots } from './mix';

const kana = /^[ぁ-んァ-ヶー〜・、。！？「」（）0-9A-Za-z+.★ \u3000]*$/;

describe('大きな数', () => {
  it('まん・おく・ちょう…と読み、いくら大きくても短い', () => {
    expect(bigNum(0)).toBe('0');
    expect(bigNum(999)).toBe('999');
    expect(bigNum(9999)).toBe('9999');
    expect(bigNum(12345)).toBe('1.2まん');
    expect(bigNum(350000)).toBe('35まん');
    expect(bigNum(1.5e8)).toBe('1.5おく');
    expect(bigNum(1e68)).toBe('1むりょうたいすう');
    expect(bigNum(1e72)).toBe('むげん');
    expect(bigNum(3e72)).toBe('むげん 3');
    expect(bigNum(1e300)).toMatch(/^むげん4 /);
    let was = '';
    for (let e = 0; e < 305; e++) for (const k of [1, 2.7, 9.99]) { const t = bigNum(k * 10 ** e); expect(t.length, `${k}e${e}`).toBeLessThan(18); expect(t).toMatch(kana); expect(t).not.toBe(was); was = t; }
    expect(unitOf(9999)).toBe(0);
    expect(unitOf(1e4)).toBe(1);
  });
});

describe('どうぐの きょうか', () => {
  it('どこまでも強くでき、費用も力も増えつづける。計算がこわれない', () => {
    for (let p = 0; p < 3000; p++) {
      expect(forgeCost(p + 1), `+${p}`).toBeGreaterThanOrEqual(forgeCost(p));
      expect(Number.isFinite(forgeCost(p))).toBe(true);
      expect(power(p + 1)).toBeGreaterThanOrEqual(power(p));
      expect(digBoost(p + 1)).toBeGreaterThan(digBoost(p));
    }
    expect(forgeCost(0)).toBeLessThanOrEqual(3);
  });
  it('10ごとに なまえと見た目が変わり、力がふえる', () => {
    expect(titleOf(9)).toBe('');
    expect(titleOf(10)).toBe('ひかる');
    expect(titleOf(105)).toBe('ぎんがの');
    expect([bandOf(110), starsOf(110)]).toEqual([1, 1]);
    expect([starsOf(10), starsOf(109), starsOf(210)]).toEqual([0, 0, 2]);
    for (const k of TOOL_KINDS) {
      for (let p = 0; p < 400; p++) { const n = nextPerk(k, p); expect(n.at).toBeGreaterThan(p); expect(n.at - p).toBeLessThanOrEqual(10); expect(n.text).toMatch(kana); }
      for (const q of PERKS[k]) { expect(hasPerk(k, q.at, q.id)).toBe(true); expect(hasPerk(k, q.at - 1, q.id)).toBe(false); }
    }
    expect([yieldOf(0), yieldOf(10), yieldOf(100)]).toEqual([1, 2, 11]);
    expect(boardBonus(newMugen())).toBe(0);
  });
});

describe('むげんの あな の進み方', () => {
  /** 上手すぎない人が、かせいだ かけら で どうぐと いえ を強くしながら進む */
  it('すこしずつ強くすれば、いつまでも先へ行ける。1つの かいで なんども足ぶみしない', () => {
    const m = newMugen();
    let home = 1;
    let kakera = 0;
    let runs = 0;
    const tier = (f: number) => Math.min(4, 1 + Math.floor(f / 4));
    const plays: number[] = [];
    for (let f = 1; f <= 120; f++) {
      let tries = 0;
      for (;;) {
        // ふつうの ようかいを何回たたけば勝てるか・たたかれて何回もつか・ほしいしを何秒でほれるか
        const hits = foeHp(f, 7) / (DAMAGE[tier(f)] * power(m.plus.katana));
        const life = maxHp(home) / hurtAt(f, home, 1.6);
        const stone = stoneTime(f, tier(f), m.plus.tsuru);
        if (hits <= 9 && life >= 3 && stone <= 6) break;
        // 足りなければ、1つ前の かいで かせいで、足りない物を強くする
        const g = Math.max(1, f - 1);
        kakera += foeKakera(g) * 4 + stoneKakera(g) * 2 + clearKakera(g);
        tries++;
        for (;;) {
          const want = hits > 9 ? forgeCost(m.plus.katana) : life < 3 ? homeCost(home) : forgeCost(m.plus.tsuru);
          if (kakera < want) break;
          kakera -= want;
          if (hits > 9) m.plus.katana++; else if (life < 3) home++; else m.plus.tsuru++;
          if (foeHp(f, 7) / (DAMAGE[tier(f)] * power(m.plus.katana)) <= 9 && maxHp(home) / hurtAt(f, home, 1.6) >= 3 && stoneTime(f, tier(f), m.plus.tsuru) <= 6) break;
        }
        expect(tries, `${f}かい`).toBeLessThan(12);
      }
      plays.push(tries);
      runs += tries + 1;
      kakera += foeKakera(f) * 4 + stoneKakera(f) * 2 + clearKakera(f);
      for (const k of ['katana', 'tsuru'] as const) while (m.plus[k] < 2 * f && kakera > forgeCost(m.plus[k]) * 2.2) { kakera -= forgeCost(m.plus[k]); m.plus[k]++; }
      while (kakera > homeCost(home) * 2 && home < f / 2 + 1) { kakera -= homeCost(home); home++; }
    }
    // 1かいあたりの、やり直しをふくめた回数
    expect(runs / 120).toBeLessThan(3.2);
    expect(plays.slice(0, 5).every(n => n <= 1)).toBe(true);
  });
  it('中盤（26かい）でもかけらが急激にインフレせず、島のようかいは あなより控えめ', () => {
    expect(floorScale(1 + PER_TEN)).toBeCloseTo(10, 6);
    expect(power(PLUS_PER_TEN)).toBeCloseTo(10, 6);
    expect(foeKakera(26)).toBeLessThan(100);
    expect(foeKakera(50)).toBeLessThan(1000);
    expect(landFoeKakera('kasa', { best: 26 })).toBeLessThan(foeKakera(26));
    expect(landFoeKakera('oni', { best: 26 })).toBeGreaterThan(landFoeKakera('kasa', { best: 26 }));
    expect(landFoeKakera('ooni', { best: 26 })).toBeLessThan(foeKakera(26) * 8);
  });
  it('げんきは いえで ふえる。るすばんの かけらは 8じかん分まで', () => {
    expect([maxHp(0), maxHp(2), maxHp(9), maxHp(99)]).toEqual([HEARTS.base, 12, 18, HEARTS.max]);
    const h = 3600e3;
    expect(restGain(0, 1, 9 * h)).toBe(0);
    expect(restGain(1, 1, 1 + h)).toBe(30);
    expect(restGain(1, 1, 1 + 8 * h)).toBe(restGain(1, 1, 1 + 80 * h));
    expect(restGain(3, 5 * h, h)).toBe(0);
    for (const b of [0, 4, 6, 27]) for (const f of startFloors(b)) expect(f === 1 || f <= b).toBe(true);
    expect(startFloors(11)).toEqual([1, 6, 11]);
  });
});

describe('むげんの あな の部屋', () => {
  it('ほとんどの かいは、1回か2回で形が決まる（作り直しで待たせない）', () => {
    const t = performance.now();
    for (let f = 1; f <= 60; f++) createPit(f, 1234);
    expect((performance.now() - t) / 60).toBeLessThan(60);
  });
  const FLOORS = [1, 2, 3, 4, 5, 6, 9, 10, 14, 15, 23, 30, 38, 41, 55, 77, 100, 183, 1000];
  it('どの かいも、はじめの所から、出口・ようかい・ほしいし へ歩いて行けて、外へは もれない', () => {
    for (const f of FLOORS) for (const seed of [1, 42, 987654]) {
      const p = createPit(f, seed);
      const tag = `${f}かい ${seed}`;
      expect(p.goal).toBe(goalOf(f, true));
      expect(p.seal, tag).toHaveLength(9);
      const far = pitField(p.world, p.start);
      const near = (x: number, y: number, z: number) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => far[idx(x + a, y, z + b)] > 0);
      expect(near(...p.exit), `${tag} 出口`).toBe(true);
      for (const q of p.foes) expect(near(q.x, q.y, q.z), `${tag} ${q.kind}`).toBe(true);
      for (const i of p.stones) { expect(p.world[i]).toBe(bid('hoshi_ishi')); expect(near(...posOf(i)), `${tag} ほしいし`).toBe(true); }
      if (p.goal === 'foes') expect(p.foes.length, tag).toBeGreaterThanOrEqual(3);
      if (p.goal === 'stones') expect(p.stones.length, tag).toBeGreaterThanOrEqual(3);
      if (p.goal === 'boss') { expect(p.foes.filter(q => isBoss(q.kind))).toHaveLength(1); expect(isBossFloor(f)).toBe(true); }
      // ふういんが とけたら、穴の底まで まっすぐ落ちる
      for (const i of p.seal) p.world[i] = AIR;
      for (let y = p.exit[1] - 1; y > PIT_DROP - 2; y--) expect(at(p.world, p.exit[0], y, p.exit[2]), tag).toBe(AIR);
      // 箱のふちは岩のまま
      for (let k = 24; k <= 71; k++) for (let y = 8; y < 28; y++) for (const [x, z] of [[24, k], [71, k], [k, 24], [k, 71]]) expect(at(p.world, x, y, z), tag).not.toBe(AIR);
    }
  });
  it('まっくらな所で始まらない。めあてへの道しるべが、歩いて着くまで続く', () => {
    for (const f of [1, 7, 20, 33]) {
      const p = createPit(f, 5);
      const l = computeLight(p.world);
      let lit = 0;
      for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) lit = Math.max(lit, l.lamp[idx(p.start[0] + dx, p.start[1] + 1, p.start[2] + dz)]);
      expect(lit, `${f}`).toBeGreaterThan(5);
      expect(l.sky[idx(p.start[0], p.start[1] + 1, p.start[2])]).toBe(0);
      const field = pitField(p.world, p.exit);
      let at3: [number, number, number] = [p.start[0] + 0.5, p.start[1], p.start[2] + 0.5];
      for (let k = 0; k < 60; k++) { const q = pitStep(field, at3, 4); expect(q, `${f}`).not.toBeNull(); at3 = [q![0] + 0.5, q![1], q![2] + 0.5]; }
      expect(Math.hypot(at3[0] - 0.5 - p.exit[0], at3[2] - 0.5 - p.exit[2]), `${f}`).toBeLessThan(2);
    }
  });
  it('5かいごとに景色が変わり、ようかいを出さない設定なら ほしいし さがしになる', () => {
    expect(new Set([1, 6, 11, 16, 21, 26, 31, 36].map(f => themeOf(f).id)).size).toBe(THEMES.length);
    for (const t of THEMES) { expect(t.name).toMatch(kana); for (const k of [t.wall, t.vein, t.floor, t.patch, ...t.lamps, ...t.deco]) expect(BLOCK_BY_KEY.has(k), k).toBe(true); expect(t.lamps.every(k => BLOCK_BY_KEY.get(k)!.light > 4)).toBe(true); }
    for (let f = 1; f < 60; f++) { for (const k of foesOf(f)) expect(isBoss(k)).toBe(false); expect(isBoss(bossOf(f))).toBe(true); for (let n = 0; n < 3; n++) for (const k of Object.keys(pitLoot(f, () => n / 3))) expect(isItemKey(k), k).toBe(true); }
    const calm = createPit(5, 3, false);
    expect(calm.foes).toEqual([]);
    expect(calm.goal).toBe('stones');
  });
  it('ぬし も、強くすれば ふらふらの間に しっかり きく', () => {
    const dmg = DAMAGE[2] * power(10);
    expect(foeHp(5, YOKAI.ooni.hp * 0.5) / dmg).toBeLessThanOrEqual(12);
    expect(BOSS_GUARD).toBeLessThan(0.5);
  });
});

describe('じぶんの いえ', () => {
  const w = createWorld(3);
  const spot = findSpot(w, homeBlueprint(1, SEA + 1), 0, PLAZA)!;
  it('だんが上がるたびに形が変わる。高くなっても島の上の限りをこえない', () => {
    const pic = (lv: number) => JSON.stringify(homeCells(lv, SEA + 2));
    for (let lv = 1; lv < 60; lv++) expect(pic(lv + 1), `${lv}`).not.toBe(pic(lv));
    for (const ay of [SEA, SEA + 4, SEA + 9]) for (const lv of [1, 2, 9, 14, 41, 500, 100000]) {
      expect(homeCells(lv, ay).every(c => ay + c.y < H && Math.abs(c.x) <= 4 && Math.abs(c.z) <= 4), `${lv} ${ay}`).toBe(true);
      expect(homeName(lv)).toMatch(kana);
    }
    expect(homeFloors(1, SEA + 1)).toBe(1);
    expect(homeFloors(99, SEA)).toBe(MAX_FLOORS);
  });
  it('建てて、上げて、上げても、中で ふたり ねられる。自分で置いた物は残る', () => {
    const now = w.slice();
    let home = { lv: 1, ...spot };
    expect(homeFits(now, home)).toBe(true);
    const go = (from: typeof home | null, to: typeof home | null) => { const r = homeChanges(now, from, to); for (const c of r.changes) { expect(now[c.i]).toBe(c.from); now[c.i] = c.to; } return r; };
    go(null, home);
    const bed = homeBed(home);
    expect(at(now, ...bed)).toBe(bid('futon'));
    expect(takeCensus(now).homes).toBeGreaterThanOrEqual(2);
    // 自分で置いた物（1かいの部屋の中）
    const mine = placeCells({ ...homeBlueprint(1, home.y), cells: [{ x: -1, y: 1, z: 1, b: 0 }] }, home.x, home.y, home.z, home.rot)[0];
    now[idx(mine.x, mine.y, mine.z)] = bid('kabocha');
    for (let lv = 2; lv <= 45; lv++) {
      const next = { ...home, lv };
      go(home, next);
      home = next;
      expect(at(now, mine.x, mine.y, mine.z), `lv ${lv}`).toBe(bid('kabocha'));
      if (lv % 9 === 0) expect(takeCensus(now).homes, `lv ${lv}`).toBeGreaterThanOrEqual(2);
      // 自分で変えた所のほかは、せっけいずのとおり
      const wrong = placeCells(homeBlueprint(lv, home.y), home.x, home.y, home.z, home.rot).filter(c => at(now, c.x, c.y, c.z) !== c.b);
      expect(wrong.length, `lv ${lv}`).toBeLessThanOrEqual(1);
    }
    // ひっこし: 前の所は きれいに かたづく
    go(home, null);
    const left = placeCells(homeBlueprint(45, home.y), home.x, home.y, home.z, home.rot).filter(c => at(now, c.x, c.y, c.z) !== AIR);
    expect(left.map(c => BLOCK_BY_ID[at(now, c.x, c.y, c.z)]!.key)).toEqual(['kabocha']);
  });
  it('はしごで いちばん上まで上がれる', () => {
    const cells = new Map(homeCells(12, SEA + 1).map(c => [`${c.x},${c.y},${c.z}`, BLOCK_BY_ID[c.b]?.key]));
    const floors = homeFloors(12, SEA + 1);
    for (let y = 1; y <= (floors - 1) * 4; y++) expect(cells.get(`-2,${y},-2`), `${y}`).toBe('hashigo');
    for (let y = 1; y <= (floors - 1) * 4; y++) if (y % 4) expect(cells.get(`-3,${y},-2`) ?? 'air', `${y}`).not.toBe('air');
  });
});

describe('まぜまぜ', () => {
  it('もとの物は、ぜんぶ実在して、いろと もようを持つ。ことばは ひらがな・カタカナ', () => {
    for (const k of MIX_BASES) { expect(isItemKey(k), k).toBe(true); const m = ingredient(k, [])!; expect(m.c, k).toBeGreaterThanOrEqual(0); expect(m.p, k).toBeGreaterThanOrEqual(0); }
    for (const [h] of HUES) expect(h).toMatch(kana);
    for (const [p] of PATTERNS) expect(p).toMatch(kana);
    for (const p of POWERS) expect(p.name).toMatch(kana);
    for (const [, f] of PATTERNS) for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) expect([0, 1, 2, 3]).toContain(f(x, y));
    // もようは、ひと色にならない
    for (const [n, f] of PATTERNS) { const seen = new Set(Array.from({ length: 256 }, (_, i) => f(i % 16, i >> 4))); expect(seen.size, n).toBeGreaterThan(1); }
  });
  it('いろは ひだり、もようは みぎ。いつも同じ物が生まれ、印から元に戻る', () => {
    const code = mixItems('sakura', 'kawara', [])!;
    expect(mixItems('sakura', 'kawara', [])).toBe(code);
    expect(HUES[mixOf(code)!.c][0]).toBe('さくら');
    expect(codeOf(mixOf(code)!)).toBe(code);
    expect(mixName(code)).toMatch(/^.*さくらと かわらの .+$/);
    expect(mixItems('sakura', 'mizu', [])).toBeNull();
    expect(mixOf('zz')).toBeNull();
    let same = 0;
    for (const a of MIX_BASES) for (const b of MIX_BASES) if (PATTERNS[mixOf(mixItems(a, b, [])!)!.p] === PATTERNS[ingredient(b, [])!.p]) same++;
    expect(same / MIX_BASES.length ** 2).toBeGreaterThan(0.75);
  });
  it('まぜつづけると、新しい物が出つづけ、★5 まで とどく', () => {
    const found = new Set<string>();
    const all = MIX_BASES.map(k => ingredient(k, [])!);
    let s = 7;
    const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
    let top = 0;
    let fresh = 0;
    for (let k = 0; k < 4000; k++) {
      const m = mix(all[Math.floor(rnd() * all.length)], all[Math.floor(rnd() * all.length)]);
      const c = codeOf(m);
      if (!found.has(c)) { found.add(c); all.push(m); if (k >= 3000) fresh++; }
      top = Math.max(top, POWERS[m.e].stars);
    }
    expect(fresh).toBeGreaterThan(700);
    expect(top).toBe(5);
    // はじめの まぜまぜ だけでは、★3 より上は出ない
    for (const a of MIX_BASES) for (const b of MIX_BASES) expect(POWERS[mixOf(mixItems(a, b, [])!)!.e].stars).toBeLessThanOrEqual(1);
  });
  it('番号の所は、使っていない所から使い回す。光る物は光る所へ', () => {
    const slots: string[] = [];
    const plain = codeOf({ c: 1, d: 2, p: 3, e: 0 });
    const shine = codeOf({ c: 1, d: 2, p: 3, e: 5 });
    expect(slotFor(plain, slots, () => false)).toBe(MIX_GLOW);
    expect(slotFor(shine, slots, () => false)).toBe(0);
    expect(BLOCK_BY_ID[MIX_FIRST]!.light).toBeGreaterThan(0);
    expect(BLOCK_BY_ID[MIX_FIRST + MIX_GLOW]!.light).toBe(0);
    for (let k = MIX_GLOW; k < MIX_SLOTS; k++) slots[k] = codeOf({ c: k % 40, d: 5, p: 1, e: 0 });
    expect(slotFor(plain, slots, () => true)).toBeNull();
    expect(slotFor(plain, slots, k => k !== 50)).toBe(50);
    slots[50] = plain;
    expect(slotFor(plain, slots, () => true)).toBe(50);
    const w = new Uint8Array(4);
    w[1] = MIX_FIRST + 9;
    expect([...usedSlots(w, { mix30: 2, ishi: 1 })].sort((a, b) => a - b)).toEqual([9, 30]);
  });
});

describe('むげんの分の保存', () => {
  it('入れて出すと同じ。v6.0.0 の保存（むげんの分が無い）も開ける。おかしな値は捨てる', () => {
    const n = createNation(11, 'てすと', '');
    n.mugen = { plus: { tsuru: 12, ono: 3, suki: 0, katana: 140, sao: 4, kabuto: 6 }, home: { lv: 7, x: 40, y: 42, z: 50, rot: 2 }, best: 33, deep: 9, seen: 1766900000000, wide: false, mix: ['1230'], found: ['1230', '4560'] };
    n.items.kakera = 3.5e250;
    n.got = { maruta: 12, tick: 4 };
    const back = unpackNation(packNation(n))!;
    expect(back.mugen).toEqual(n.mugen);
    expect(back.items.kakera).toBe(3.5e250);
    expect(back.got).toEqual(n.got);
    const old = JSON.parse(packNation(n)) as Record<string, unknown>;
    delete old.mugen;
    delete old.got;
    const o = unpackNation(JSON.stringify(old))!;
    expect(o.mugen).toEqual(newMugen());
    expect(o.got).toEqual({});
    expect(cleanMugen({ plus: { tsuru: -4, ono: 'x', katana: Infinity }, home: { lv: 0 }, best: NaN, mix: [1, 'ab'] })).toEqual({ ...newMugen(), mix: ['', 'ab'] });
    expect(itemName('kakera')).toBe('ほしの かけら');
    expect(W * D).toBeGreaterThan(0);
  });
});
