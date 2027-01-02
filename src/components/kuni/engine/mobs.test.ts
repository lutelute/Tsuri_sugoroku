import { describe, expect, it } from 'vitest';
import { createPit, pitField } from '../../../game/kuni/pit';
import { computeLight } from '../../../game/kuni/light';
import { D, H, W, idx } from '../../../game/kuni/world';
import { bumps, newBody } from './body';
import { Mobs } from './mobs';
import type { MobCtx } from './mobs';

const fx = { puff: () => {} } as unknown as MobCtx['fx'];

describe('あなの ようかい', () => {
  it('ちょうちんが狙いをつけてから放った火の玉は、壁に当たると消える', () => {
    const w = new Uint8Array(W * D * H);
    for (let x = 30; x <= 60; x++) for (let z = 30; z <= 60; z++) w[idx(x, 9, z)] = 4;
    const me = newBody(48.5, 10.02, 47.5, 0.3, 1.75);
    me.ground = true;
    const mobs = new Mobs();
    mobs.encounter('chochin', 48, 10, 40, w);
    const m = mobs.list[0];
    m.skill = 0;
    m.yaw = 0;
    let hits = 0;
    const ctx: MobCtx = { w, light: computeLight(w), night: false, pit: true, yokai: true, chapter: 9, boss: true, me, hit: () => { hits++; }, fx };
    mobs.update(0.05, ctx);
    expect(m.act).toBe('aim');
    expect(mobs.shots).toHaveLength(0);
    for (let k = 0; k < 16; k++) mobs.update(0.05, ctx);
    expect(mobs.shots).toHaveLength(1);
    for (let y = 10; y <= 13; y++) w[idx(48, y, 43)] = 4;
    for (let k = 0; k < 20; k++) mobs.update(0.05, ctx);
    expect(mobs.shots).toHaveLength(0);
    expect(hits).toBe(0);
  });

  // 天井をぬけて屋根に出ると、たおせず、その かいが終わらなくなる
  it('どの かいでも、体の入る所に出て、動き回っても 歩いて行ける所にいる', () => {
    let big = 0;
    for (let floor = 1; floor <= 60; floor++) {
      const p = createPit(floor, 1000 + floor * 13);
      if (!p.foes.length) continue;
      const mobs = new Mobs();
      mobs.enterPit(p.foes, floor, p.world);
      expect(mobs.list.length).toBe(p.foes.length);
      for (const m of mobs.list) { expect(bumps(p.world, m.b, m.b.x, m.b.y, m.b.z), `${floor}かい ${m.kind}`).toBe(false); if (m.size > 1) big++; }
      const field = pitField(p.world, p.start, 1);
      const light = computeLight(p.world);
      const me = newBody(p.start[0] + 0.5, p.start[1] + 0.02, p.start[2] + 0.5, 0.3, 1.75);
      const ctx: MobCtx = { w: p.world, light, night: false, pit: true, yokai: true, chapter: 9, boss: true, me, hit: () => {}, fx };
      // 人が つぎつぎに ようかいの そばへ行き、追いかけられ、はじきとばす
      for (let k = 0; k < 600; k++) {
        if (k % 100 === 0) {
          const m = mobs.list[(k / 100) % mobs.list.length];
          const near = p.foes[(k / 100 + 1) % p.foes.length];
          Object.assign(me, k % 200 ? { x: near.x + 0.5, y: near.y + 0.02, z: near.z + 0.5 } : { x: p.start[0] + 0.5, y: p.start[1] + 0.02, z: p.start[2] + 0.5 });
          m.kx = 9; m.kz = -7;
        }
        me.ground = true;
        mobs.update(1 / 20, ctx);
      }
      for (const m of mobs.list) {
        const [x, y, z] = [Math.floor(m.b.x), Math.floor(m.b.y), Math.floor(m.b.z)];
        let ok = false;
        for (let a = -2; a <= 2 && !ok; a++) for (let b = -2; b <= 2 && !ok; b++) for (let c = -4; c <= 2 && !ok; c++) {
          if (x + a < 0 || z + b < 0 || x + a >= W || z + b >= D || y + c < 0 || y + c >= H) continue;
          ok = field[idx(x + a, y + c, z + b)] > 0;
        }
        expect(ok, `${floor}かい ${m.kind} ${m.size} (${x},${y},${z})`).toBe(true);
      }
    }
    expect(big).toBeGreaterThan(10);
  });
});
