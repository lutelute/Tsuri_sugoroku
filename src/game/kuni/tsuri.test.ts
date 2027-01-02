import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../utils/random';
import { ARTS, FISH_COLORS, FISH_KINDS, GLOWS, PLACES, pixelColor } from './fishArt';
import { BAITS, BOOK_STEPS, cleanTsuri, display, fightStep, fishKakera, fishName, kindsOf, landFish, luckOf, newFight, newTsuri, placesOf, rollFish, toughness, visitors } from './tsuri';
import type { Fish, Tsuri, Water } from './tsuri';
import { findTanks } from './tanks';
import { ISLE_KINDS } from './isles';
import { SEA, SIZE, idx } from './world';
import { bid } from './blocks';

const HOME: Water = { lava: false, depth: 2, under: false, night: false, isle: 'home' };
const KANA = /^[ぁ-んァ-ヶー ]+$/;

describe('さかなの しゅるいと 絵', () => {
  it('id が重ならず、名前は かなだけ', () => {
    expect(new Set(FISH_KINDS.map(f => f.id)).size).toBe(FISH_KINDS.length);
    expect(new Set(FISH_KINDS.map(f => f.name)).size).toBe(FISH_KINDS.length);
    for (const f of FISH_KINDS) expect(f.name, f.id).toMatch(KANA);
    for (const g of GLOWS) expect(g.name).toMatch(KANA);
  });
  it('絵は決まった文字だけで、どれも目がある', () => {
    for (const [id, a] of Object.entries(ARTS)) {
      expect(a.rows.join(''), id).toMatch(/^[.dblfsmewh]+$/);
      expect(a.rows.join(''), id).toContain('e');
      expect(a.rows.every(r => r.length === a.w), id).toBe(true);
    }
  });
  it('どの かがやきでも、色の番号が 色の数の中', () => {
    for (const f of FISH_KINDS) for (const g of GLOWS) ARTS[f.art].rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      const c = pixelColor(f, g.id, ch, x, y, 3.3);
      expect(c >= 0 && c < FISH_COLORS.length && Number.isInteger(c)).toBe(true);
    }));
  });
  it('どの場所にも魚がいて、島の しゅるい ぜんぶに 島だけの魚がいる', () => {
    for (const p of Object.keys(PLACES)) expect(FISH_KINDS.some(f => f.at === p), p).toBe(true);
    for (const k of ISLE_KINDS) expect(FISH_KINDS.filter(f => f.at === k).length, k).toBeGreaterThanOrEqual(2);
  });
});

/** 釣りつづける */
function play(n: number, tier: number, plus: number, seed: number, w: Water = HOME): { t: Tsuri; levels: number[] } {
  const rnd = mulberry32(seed);
  let t = newTsuri();
  const levels: number[] = [];
  for (let k = 0; k < n; k++) {
    const f = rollFish(w, tier, plus, 'none', t, rnd);
    levels.push(GLOWS[f.g].level);
    t = landFish(t, f, { best: 0 }).t;
  }
  return { t, levels };
}

describe('なにが つれるか', () => {
  it('はじめの うちに、ひかる・オーラ・にじ を かならず見られる', () => {
    for (let s = 1; s <= 30; s++) {
      const { levels } = play(12, 1, 0, s);
      expect(levels[2]).toBeGreaterThanOrEqual(2);
      expect(levels[5]).toBeGreaterThanOrEqual(3);
      expect(levels[11]).toBeGreaterThanOrEqual(5);
    }
  });
  it('オーラより上は14ひき、にじより上は45ひきより長く とぎれない', () => {
    const { levels } = play(3000, 1, 0, 7);
    let [a, b] = [0, 0];
    for (const lv of levels) {
      a = lv >= 3 ? 0 : a + 1;
      b = lv >= 5 ? 0 : b + 1;
      expect(a).toBeLessThanOrEqual(14);
      expect(b).toBeLessThanOrEqual(45);
    }
  });
  it('つりざおが強いほど めずらしい魚がふえるが、ふつうの魚も のこる', () => {
    const rare = (tier: number, plus: number) => play(4000, tier, plus, 3).levels.filter(v => v >= 4).length / 4000;
    const [weak, mid, strong] = [rare(1, 0), rare(4, 0), rare(4, 50)];
    expect(mid).toBeGreaterThan(weak);
    expect(strong).toBeGreaterThan(mid);
    expect(weak).toBeLessThan(0.1);
    expect(strong).toBeLessThan(0.6);
    expect(luckOf(4, 1000)).toBeLessThan(2.5);
  });
  it('えさは いちばん下の かがやきを きめる', () => {
    const rnd = mulberry32(5);
    for (const b of BAITS) for (let k = 0; k < 200; k++) expect(GLOWS[rollFish(HOME, 1, 0, b.id, { ...newTsuri(), n: 100 }, rnd).g].level).toBeGreaterThanOrEqual(b.least);
  });
  it('場所の魚だけが つれる', () => {
    const rnd = mulberry32(9);
    for (const w of [HOME, { ...HOME, lava: true }, { ...HOME, under: true }, { ...HOME, night: true, depth: 9 }, { ...HOME, isle: 'okashi' as const }]) {
      const at = placesOf(w);
      for (let k = 0; k < 200; k++) { const f = rollFish(w, 1, 0, 'none', newTsuri(), rnd); expect(at).toContain(FISH_KINDS.find(q => q.id === f.k)!.at); }
    }
  });
});

describe('ひきあい', () => {
  /** react 秒おくれて手をはなす・まく人 */
  const fight = (f: Fish, tier: number, plus: number, react: number, seed: number): { out: string; t: number } => {
    const rnd = mulberry32(seed);
    let s = newFight(f, tier, plus);
    const seen: boolean[] = [];
    for (let k = 0; k < 60 * 90; k++) {
      seen.push(s.wild);
      const wild = seen[Math.max(0, k - Math.round(react * 60))];
      const r = fightStep(s, !wild && s.tense < 0.85, 1 / 60, rnd);
      s = r.s;
      if (r.out) return { out: r.out, t: s.t };
    }
    return { out: 'long', t: 90 };
  };
  it('あばれたら はなす、を おそめの手でしても、どの魚も つれる', () => {
    for (const f of [{ k: 'iwashi', g: 0, cm: 18 }, { k: 'kujira', g: GLOWS.length - 1, cm: 1200 }]) for (let s = 1; s <= 40; s++) {
      const r = fight(f, 1, 0, 0.45, s);
      expect(r.out, `${f.k} ${s}`).toBe('got');
      expect(r.t).toBeLessThan(45);
    }
  });
  it('強い さおなら はやく つれる。弱い魚は おしっぱなしでも つれる', () => {
    const f = { k: 'maguro', g: 5, cm: 200 };
    const mean = (tier: number, plus: number) => Array.from({ length: 30 }, (_, s) => fight(f, tier, plus, 0.3, s + 1).t).reduce((a, b) => a + b, 0) / 30;
    expect(mean(4, 20)).toBeLessThan(mean(1, 0));
    expect(toughness(f, 4, 999)).toBeGreaterThan(0);
    let s = newFight({ k: 'iwashi', g: 0, cm: 18 }, 1, 0);
    let out: string | null = null;
    const rnd = mulberry32(1);
    while (!out) { const r = fightStep(s, true, 1 / 60, rnd); s = r.s; out = r.out; }
    expect(out).toBe('got');
  });
});

describe('ずかんと すいそう', () => {
  it('つれた魚が ずかんに のこり、ごほうびは1回ずつ', () => {
    let t = newTsuri();
    const got: string[] = [];
    for (const f of FISH_KINDS) { const r = landFish(t, { k: f.id, g: 0, cm: f.cm }, { best: 0 }); expect(r.fresh).toBe(true); t = r.t; for (const s of r.steps) got.push(`${s.at}`); }
    expect(got).toEqual(BOOK_STEPS.map(s => `${s.at}`));
    expect(kindsOf(t)).toBe(FISH_KINDS.length);
    const again = landFish(t, { k: 'aji', g: 10, cm: 99 }, { best: 0 });
    expect([again.fresh, again.shine, again.record]).toEqual([false, true, true]);
    expect(again.steps).toEqual([]);
    expect(fishName({ k: 'aji', g: 10 })).toBe('にじいろの アジ');
  });
  it('こわれた保存を読んでも、つかえる形になる', () => {
    expect(cleanTsuri(null)).toEqual(newTsuri());
    const t = cleanTsuri({ book: { aji: [2, 30, 1025], nazo: [1, 1, 1], saba: 'x', iwashi: [0, 5, 0] }, n: 5.7, show: ['aji.10', 'aji.3', 'x', 4], got: -3 });
    expect(t.book).toEqual({ aji: [2, 30, 1025] });
    expect(t.show).toEqual(['aji.10']);
    expect([t.n, t.got]).toEqual([5, 0]);
  });
  it('えらんだ魚が先、のこりは めずらしい順で しゅるいを まぜる', () => {
    const t = cleanTsuri({ book: { aji: [3, 30, 0b10000000001], saba: [1, 30, 1], kujira: [1, 900, 1] }, show: ['saba.0'] });
    expect(display(t, 9).map(f => `${f.k}.${f.g}`)).toEqual(['saba.0', 'aji.10', 'kujira.0', 'aji.0']);
    expect(visitors(t, 0)).toBe(0);
    expect(visitors(t, 9)).toBeGreaterThan(visitors(t, 1));
  });
  it('めずらしい魚ほど かけらが多く、あなの深さに合わせて ゆるやかに ふえる', () => {
    expect(fishKakera({ k: 'aji', g: 10 }, { best: 0 })).toBeGreaterThan(fishKakera({ k: 'aji', g: 0 }, { best: 0 }));
    expect(fishKakera({ k: 'aji', g: 0 }, { best: 50 })).toBeGreaterThan(fishKakera({ k: 'aji', g: 0 }, { best: 0 }) * 50);
    expect(fishKakera({ k: 'aji', g: 0 }, { best: 50 })).toBeLessThan(fishKakera({ k: 'aji', g: 0 }, { best: 0 }) * 1000);
    expect(fishKakera({ k: 'aji', g: 0 }, { best: 100 })).toBeGreaterThan(fishKakera({ k: 'aji', g: 0 }, { best: 50 }) * 100);
  });
  it('かけらは、あなより ゆっくり たまる（木の さおで 1ぴき 平均 3こまで、ダイヤでも 5こまで）', () => {
    let seed = 11;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    for (const [tier, most] of [[1, 3], [4, 5]] as const) {
      let t = newTsuri();
      let sum = 0;
      for (let i = 0; i < 2000; i++) { const l = landFish(t, rollFish({ lava: false, under: false, depth: i % 2 ? 2 : 7, night: i % 3 === 0, isle: 'home' }, tier, 0, 'none', t, rnd), { best: 0 }); t = l.t; sum += l.items.kakera; }
      expect(sum / 2000).toBeGreaterThan(1);
      expect(sum / 2000).toBeLessThan(most);
    }
  });
  it('ガラスに ふれた水だけを すいそうと みなす。海は はいらない', () => {
    const w = new Uint8Array(SIZE);
    const [glass, mizu] = [bid('glass'), bid('mizu')];
    for (let x = 0; x < 96; x++) for (let z = 0; z < 96; z++) for (let y = SEA - 3; y < SEA; y++) w[idx(x, y, z)] = mizu;
    w[idx(20, SEA - 1, 20)] = glass;
    expect(findTanks(w)).toEqual([]);
    for (let x = 40; x <= 45; x++) for (let z = 40; z <= 43; z++) for (let y = SEA; y <= SEA + 3; y++) w[idx(x, y, z)] = y === SEA || x === 40 || x === 45 || z === 40 || z === 43 ? glass : mizu;
    const [t, ...rest] = findTanks(w);
    expect(rest).toEqual([]);
    expect([t.x0, t.x1, t.z0, t.z1, t.cells.length]).toEqual([41, 44, 41, 42, 8 * 3]);
    expect([t.y0, t.open, t.room]).toEqual([SEA + 1, true, 5]);
  });
});
