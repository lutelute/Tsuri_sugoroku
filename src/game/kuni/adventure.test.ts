import { describe, expect, it } from 'vitest';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import { type Land, homeLand } from './sea';
import { ISLE_KINDS } from './isles';
import { freshIsle } from './save';
import { PLAZA, SEA, at, idx, posOf, topOf } from './world';
import { pitField, pitStep } from './pit';
import { createRuin } from './ruins';
import { RUNES, RUINS, fireflies, nextRune, relicCount, ruinAction, runePosition, treasure } from './adventure';
import { planBuild } from './blueprints';
import { RUIN_WORKS } from './ruinWorks';
import { bpOpen } from './story';
import { bumps, newBody } from '../../components/kuni/engine/body';

const kinds: Land['kind'][] = ['home', ...ISLE_KINDS];

describe('島の遺跡とホタル', () => {
  it('同じ島の印は復元でき、同じ種類の島でもシードで位置が変わる', () => {
    const layout = (seed: number) => createRuin(homeLand(seed), {}, true).ruin!.keys.slice().sort().join(',');
    expect(layout(52)).toBe(layout(52));
    expect(new Set(Array.from({ length: 12 }, (_, seed) => layout(seed))).size).toBeGreaterThan(9);
  });

  it('どの島も門の手前で3つの印にたどり着け、開いた先に番人・宝・隠し部屋がある', () => {
    for (const kind of kinds) for (const seed of [2, 197, 325]) {
      const land = { ...homeLand(seed), kind, no: kinds.indexOf(kind) };
      const p = createRuin(land, {}, true);
      const r = p.ruin!;
      const w = p.world;
      expect(new Set(r.mural)).toEqual(new Set(RUNES));
      expect(r.gate.every(i => w[i] === bid('fuin'))).toBe(true);
      const reach = pitField(w, p.start, 1, true);
      const chest = idx(...p.exit);
      expect(reach[chest], kind).toBe(0);
      expect(reach[r.secret], kind).toBe(0);
      expect(ruinAction(p, r.keys[1], false)).toBe('wrong');
      // 掘れるのはひびのある岩だけ。取り除いたら1段ずつの道で歩ける
      for (let i = w.indexOf(bid('cracked')); i >= 0; i = w.indexOf(bid('cracked'), i + 1)) w[i] = AIR;
      const before = pitField(w, p.start, 1);
      for (const [k, i] of r.keys.entries()) {
        expect(i).toBe(nextRune(p));
        expect(w[i]).toBe(bid(r.mural[r.reading.order[k]]));
        expect(ruinAction(p, i, false)).toBe('light');
        const [x, y, z] = runePosition(i);
        expect(before[idx(x, y, z - 1)], kind).toBeGreaterThan(0);
        // ヒントは壁の向こうを指さず、迷路の曲がり角をたどって印まで届く
        const field = pitField(w, [x, y, z]);
        let step = p.start;
        for (let n = 0; n < 80 && field[idx(...step)] > 1; n++) {
          const at = [step[0] + 0.5, step[1], step[2] + 0.5] as const;
          const to = pitStep(field, at, 7, w)!;
          expect(field[idx(...to)], kind).toBeLessThan(field[idx(...step)]);
          step = to;
        }
        expect(step, kind).toEqual([x, y, z]);
        w[i] = bid('hikari_b');
        expect(ruinAction(p, i, false)).toBeNull();
      }
      expect(nextRune(p)).toBeUndefined();
      for (const i of r.gate) w[i] = AIR;
      const after = pitField(w, p.start, 1);
      const f = p.foes[0];
      expect(after[idx(f.x, f.y, f.z)], kind).toBeGreaterThan(0);
      expect(after[idx(p.exit[0], p.exit[1], p.exit[2] + 1)], kind).toBeGreaterThan(0);
      const [x, y, z] = posOf(r.secret);
      expect(after[idx(x, y, z - 1)], kind).toBeGreaterThan(0);
      expect(ruinAction(p, chest, false)).toBe('locked');
      expect(ruinAction(p, chest, true)).toBe('relic');
      expect(ruinAction(p, r.secret, true)).toBe('secret');
    }
  });

  it('すべての島のホタルの場所に体が入る。家の島では4つの洞窟、ほかの島では地上と地下', () => {
    for (const kind of kinds) for (const seed of [2, 213, 325]) {
      const l = { ...homeLand(seed), kind };
      const w = freshIsle(l);
      const bugs = fireflies(l, w);
      expect(bugs.length).toBe(kind === 'home' ? 4 : 2);
      for (const { at: [x, y, z], name } of bugs) {
        const b = newBody(x + 0.5, y, z + 0.5, 0.3, 1.7);
        expect(bumps(w, b, b.x, y, b.z), kind).toBe(false);
        expect(BLOCK_BY_ID[at(w, x, y - 1, z)]?.solid, kind).toBe(1);
        const field = pitField(w, [x, y, z]);
        const [a, c] = PLAZA;
        let h = topOf(w, a, c, SEA + 3);
        while (h > SEA - 1 && !BLOCK_BY_ID[at(w, a, h, c)]?.solid) h--;
        expect(field[idx(a, h + 1, c)], kind + name).toBeGreaterThan(0);
      }
    }
  });

  it('最初の島で手に入れた宝だけで光る門を建てられる', () => {
    const home = homeLand(42);
    const w = freshIsle(home);
    const plan = planBuild(w, treasure(home, false, false), RUIN_WORKS[0], PLAZA[0], SEA + 1, PLAZA[1], 0);
    expect(plan.ok).toBe(true);
    if (plan.ok) for (const stone of RUNES) expect(plan.changes.some(c => c.to === bid(stone))).toBe(true);
  });

  it('宝の種類でせっけいずが開く。周回と同じ種類の島は重ねて数えない', () => {
    const log: Record<string, number> = {};
    const n = { chapter: 13, known: [], plans: [], old: true, log };
    expect(new Set(kinds.map(k => RUINS[k].relic)).size).toBe(kinds.length);
    for (const [i, kind] of kinds.entries()) {
      for (const b of RUIN_WORKS) expect(bpOpen(n, b)).toBe(i >= b.relics);
      log[`treasure:${kind}`] = 8;
      expect(relicCount(log)).toBe(i + 1);
      expect([RUINS[kind].name, RUINS[kind].tale, RUINS[kind].relic].join('')).not.toMatch(/\p{Script=Han}/u);
    }
    expect(RUIN_WORKS.every(b => bpOpen(n, b))).toBe(true);
  });
});
