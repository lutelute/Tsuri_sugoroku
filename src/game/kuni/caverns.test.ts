import { describe, expect, it } from 'vitest';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import { awaken, carveCaverns, caverns, local, REGIONS } from './caverns';
import { ISLE_KINDS } from './isles';
import { createPit, pitField } from './pit';
import { homeLand, type Land } from './sea';
import { freshIsle, packIsle, unpackIsle } from './save';
import { idx, PLAZA, posOf, SEA, topOf } from './world';
import { fireflies } from './adventure';

const kinds: Land['kind'][] = ['home', ...ISLE_KINDS];

describe('島の洞窟の枝道', () => {
  it('全島で、掘れる岩を除くと広場から新しい部屋まで行き来できる', () => {
    for (const kind of kinds) for (const seed of [1, 29, 1407, 5388]) {
      const l = { ...homeLand(seed), kind };
      const base = freshIsle(l);
      const w = base.slice();
      carveCaverns(l, w, base);
      const [x,z] = PLAZA;
      let h = topOf(w,x,z,SEA+3);
      while (h > SEA - 1 && !BLOCK_BY_ID[w[idx(x,h,z)]]?.solid) h--;
      const field = pitField(w, [x,h+1,z], 1, true);
      const bugs = fireflies(l, w, true);
      expect(bugs.filter(b => b.cave)).toHaveLength(kind === 'home' ? 4 : 3);
      for (const b of bugs.filter(b => b.cave)) {
        const c = b.cave!;
        const note = [kind,seed,c.name,c.from,c.at].join(' ');
        expect.soft(field[idx(...b.at)], note).toBeGreaterThan(0);
        expect.soft(w[idx(...local(c,0,0,5))],note).toBe(bid('takara'));
        const changes = awaken(l,c,w);
        if (c.event !== 'guard') expect(changes.length, note).toBeGreaterThan(0);
        for (const change of changes) w[change.i] = change.to;
        expect(awaken(l,c,w)).toHaveLength(0);
      }
    }
  }, 30000);

  it('むげんの あなの宝物庫は通常階もボス階もひびを掘れば着く', () => {
    for (let f = 1; f <= 80; f++) {
      const p = createPit(f, f*71, f%2 === 0);
      expect(p.world[p.cache!]).toBe(bid('takara'));
      expect(p.world.includes(bid('cracked'))).toBe(true);
      const field = pitField(p.world, posOf(p.cache!), 1, true);
      expect(field[idx(...p.start)], String(f)).toBeGreaterThan(0);
    }
  }, 15000);

  it('地形はシードで変わり、同じ島では再現できる。前の建築・掘った穴を残す', () => {
    for (const kind of kinds) {
      const l = { ...homeLand(72), kind };
      expect(caverns(l)).toEqual(caverns(l));
      expect(caverns(l)).not.toEqual(caverns({ ...l, seed: 73 }));
      const base = freshIsle(l);
      const w = base.slice();
      const pos = caverns(l)[0].at;
      const block = idx(...pos);
      w[block] = bid('tetsu_b');
      w[block-1] = AIR;
      carveCaverns(l, w, base);
      expect(w[block]).toBe(bid('tetsu_b'));
      if (base[block-1] !== AIR) expect(w[block-1]).toBe(AIR);
      const back = unpackIsle(l,packIsle(l,w).data)!;
      expect(w.every((v,i) => v === back[i])).toBe(true);
      expect(new Set(REGIONS[kind].foes).size).toBe(3);
    }
  }, 15000);
});
