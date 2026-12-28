import { describe, expect, it } from 'vitest';
import { BLOCK_BY_ID, RECIPES, bid, isItemKey } from './blocks';
import { PLAZA, SEA, ZONES, ZONE_NAMES, createWorld, posOf, topOf, wayTo, zoneAt, CAVE_MOUTH, W, D, H, idx, at } from './world';
import type { ZoneId } from './world';
import { BLUEPRINTS } from './blueprints';
import { takeCensus } from './nation';
import type { Census } from './nation';
import { createNation } from './save';
import type { Nation } from './save';
import { CHAPTERS, INVENTIONS, LAST_CHAPTER, RECIPE_GROUPS, advance, askOf, askReady, bpOpen, chapterOf, chestLoot, gateOpen, newIn, skipCost } from './story';
import { ANIMALS, YOKAI } from './creatures';
import { moveBody, newBody } from '../../components/kuni/engine/body';

const KANJI = /[㐀-䶿一-鿿々]/;
const EMPTY = takeCensus(new Uint8Array(W * D * H));
const RICH: Census = { ...EMPTY, people: 30, homes: 30, tanbo: 40, ikesu: 9, lamps: 40, noren: 9, ishigaki: 99, kinB: 9, dai: true, kama: true };
const FIRST = createNation(1, 'てすと', '');
const fresh = (): Nation => ({ ...FIRST });

describe('おはなし', () => {
  it('文はひらがな・カタカナだけ。おねがいの印は重ならない', () => {
    const texts = [
      ...CHAPTERS.flatMap(c => [c.name, c.tale, ...c.quests.flatMap(q => [q.text, q.how])]), ...INVENTIONS.flatMap(v => [v.name, v.desc]), ...Object.values(ZONE_NAMES),
      ...Object.values(ANIMALS).flatMap(a => [a.name, a.say]), ...Object.values(YOKAI).map(y => y.name),
    ];
    expect(texts.filter(t => KANJI.test(t))).toEqual([]);
    const ids = CHAPTERS.flatMap(c => c.quests.map(q => q.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('おくりもの・たからばこ・村のおねがいの物は、すべて実在する', () => {
    for (const c of CHAPTERS) for (const k of Object.keys(c.gift)) expect(isItemKey(k), k).toBe(true);
    for (let k = 0; k < 40; k++) for (const key of Object.keys(chestLoot(k, k % 2 ? 5 : 25, 3).items)) expect(isItemKey(key), key).toBe(true);
    for (let ask = 0; ask < 40; ask++) for (let chapter = 0; chapter <= LAST_CHAPTER; chapter += 3) {
      const a = askOf({ ...fresh(), chapter, log: { ask } }, 3)!;
      expect(isItemKey(a.key), a.key).toBe(true);
      expect(askReady({ ...fresh(), items: { [a.key]: a.n } }, a)).toBe(true);
    }
    expect(askOf(fresh(), 0)).toBeNull();
  });

  it('指さす物は、その章で使える（作り方はひらめき無し、せっけいずは章までに開く）', () => {
    CHAPTERS.forEach((c, ch) => {
      for (const q of c.quests) {
        if (q.at === 'plan' && q.pick) expect(bpOpen({ chapter: ch, known: [], plans: [], old: false }, BLUEPRINTS.find(b => b.id === q.pick)!), q.id).toBe(true);
        if (q.at === 'craft' && q.pick) expect(gateOpen({ known: [] }, RECIPES.find(r => r.out === q.pick)!), q.id).toBe(true);
      }
    });
    // 大物を建てるおねがいまでに、はつめいできる大物がある
    expect(INVENTIONS.some(v => v.bp?.big && v.ch <= CHAPTERS.findIndex(c => c.id === 'mizuumi'))).toBe(true);
  });

  it('おねがいを1つずつかなえると、最後の章まで進む。同じおねがいで二度はもらえない', () => {
    let n = fresh();
    expect(advance(n, EMPTY).quests).toEqual([]);
    for (let k = 0; k < LAST_CHAPTER; k++) {
      expect(n.chapter).toBe(k);
      const log: Record<string, number> = { ...n.log, 'get:maruta': 99, 'get:ishi': 99, 'get:hikari_kinoko': 9, 'get:kongou': 9, 'make:kawara': 4, 'put:taimatsu': 9, chest: 9, win: 9, 'win:oni': 9, 'win:ooni': 1, ask: 20 };
      for (const z of ZONES) log[`zone:${z.id}`] = 1;
      log['zone:doukutsu'] = 1;
      for (const b of BLUEPRINTS) log[`bp:${b.id}`] = 1;
      Object.assign(log, { isle: 5, link: 3, friend: 1 });
      const before = n.idea;
      // 1章ずつ見るため、章の中のおねがいだけを かなった事にする
      const ch = chapterOf(n)!;
      const p = advance({ ...n, log, items: { ...n.items, tsuru4: 1 }, done: ch.quests.slice(1).map(q => q.id) }, RICH);
      expect(p.quests[0].id).toBe(ch.quests[0].id);
      expect(p.nation.idea - before).toBeGreaterThanOrEqual(ch.quests[0].idea);
      expect(p.nation.chapter).toBeGreaterThan(k);
      n = { ...n, chapter: k + 1, done: [], idea: p.nation.idea };
    }
    expect(chapterOf(n)).toBeUndefined();
    expect(advance(n, RICH)).toMatchObject({ quests: [], from: LAST_CHAPTER, to: LAST_CHAPTER });
  });

  it('おねがいだけの ひらめきでも半分以上はつめいでき、ぜんぶには おてつだいか村のおねがいが要る', () => {
    const earned = CHAPTERS.flatMap(c => c.quests).reduce((a, q) => a + q.idea, 0);
    const all = INVENTIONS.reduce((a, v) => a + v.cost, 0);
    expect(earned).toBeGreaterThan(all * 0.5);
    expect(earned).toBeLessThan(all);
    for (const q of CHAPTERS.flatMap(c => c.quests)) expect(skipCost(q)).toBeGreaterThan(q.idea);
  });

  it('作り方の組は、すべて はつめい から開ける。章が進むと新しい物がふえる', () => {
    const gates = new Set(RECIPES.flatMap(r => (r.gate ? [r.gate] : [])));
    expect(new Set(RECIPE_GROUPS.map(g => g.id))).toEqual(gates);
    for (const g of RECIPE_GROUPS) expect(isItemKey(g.pic)).toBe(true);
    for (let ch = 1; ch < LAST_CHAPTER; ch++) { const v = newIn(ch); expect(v.ready.length + v.ideas.length, `${ch}`).toBeGreaterThan(0); }
  });
});

// ===== 地下への道が、歩いて通れるか =====

const LAVA = bid('yogan');
const MIZU = bid('mizu');
const solid = (w: Uint8Array, x: number, y: number, z: number) => (BLOCK_BY_ID[at(w, x, y, z)]?.solid ?? 0) > 0;
const stand = (w: Uint8Array, x: number, y: number, z: number) =>
  !solid(w, x, y, z) && !solid(w, x, y + 1, z) && at(w, x, y, z) !== LAVA && at(w, x, y - 1, z) !== LAVA && (solid(w, x, y - 1, z) || at(w, x, y, z) === MIZU || at(w, x, y - 1, z) === MIZU);

/** 立てる所を、1段のぼる・3段までおりる で たどる。戻り値は、着いた所から前へたどる表 */
function walk(w: Uint8Array, from: readonly [number, number, number]): Map<number, number> {
  const start = idx(...from);
  const back = new Map([[start, -1]]);
  const queue = [start];
  for (let k = 0; k < queue.length; k++) {
    const [x, y, z] = posOf(queue[k]);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 1, -1, -2, -3]) {
      const [a, b, c] = [x + dx, y + dy, z + dz];
      if (a < 1 || c < 1 || a >= W - 1 || c >= D - 1 || b < 1 || b >= H - 2 || back.has(idx(a, b, c)) || !stand(w, a, b, c)) continue;
      if (dy === 1 && solid(w, x, y + 2, z)) continue;
      if (dy < 0) { let clear = true; for (let q = b + 2; q <= y + 1; q++) clear &&= !solid(w, a, q, c); if (!clear) continue; }
      back.set(idx(a, b, c), queue[k]);
      queue.push(idx(a, b, c));
    }
  }
  return back;
}

describe('地下への道', () => {
  const start = (w: Uint8Array): [number, number, number] => {
    let y = topOf(w, PLAZA[0], PLAZA[1], SEA + 3) + 1;
    while (!solid(w, PLAZA[0], y - 1, PLAZA[1])) y--; // 草花の上には立てない
    return [PLAZA[0], y, PLAZA[1]];
  };
  for (const seed of [1, 2, 73, 77, 89, 108, 900001]) it(`掘らずに歩いて、すべての場所へ行けて、帰ってこられる（島 ${seed}）`, () => {
    const w = createWorld(seed);
    const seen = walk(w, start(w));
    const zones = new Map<ZoneId, number>();
    let chests = 0;
    for (const i of seen.keys()) {
      const [x, y, z] = posOf(i);
      const id = zoneAt(w, x + 0.5, y, z + 0.5);
      if (id && !zones.has(id)) zones.set(id, i);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (BLOCK_BY_ID[at(w, x + dx, y, z + dz)]?.use === 'chest') chests++;
    }
    expect([...zones.keys()].sort()).toEqual(['doukutsu', 'kinoko', 'mizuumi', 'oni', 'suishou']);
    expect(chests).toBeGreaterThan(2);
    const castle = ZONES.find(q => q.id === 'oni')!;
    const door = [...seen.keys()].find(i => { const [x, y, z] = posOf(i); return y === castle.floor && Math.abs(x - castle.x) <= 3 && Math.abs(z - castle.z) <= 3; })!;
    const home = walk(w, posOf(door));
    expect(home.has(idx(...start(w)))).toBe(true);
    // 道しるべの折れ目は、どれも道の近く（しるべが壁の中を指さない）
    const cells = [...seen.keys()].map(posOf);
    let p: [number, number, number] = start(w);
    for (let k = 0; k < 14; k++) {
      const q = wayTo(p, 'oni');
      const near = cells.some(([x, y, z]) => Math.abs(x - q[0]) <= 2 && Math.abs(z - q[2]) <= 2 && Math.abs(y - q[1]) <= 3);
      expect(near, `${q}`).toBe(true);
      p = [q[0], q[1], q[2]];
    }
    expect(zoneAt(w, p[0], p[1], p[2])).toBe('oni');
  });

  it('遊ぶときと同じ体の動きで、広場から おにの しろまで たどり着く', () => {
    const w = createWorld(1);
    const from = start(w);
    const back = walk(w, from);
    const goal = [...back.keys()].find(i => { const [x, y, z] = posOf(i); return zoneAt(w, x + 0.5, y, z + 0.5) === 'oni'; })!;
    const path: number[] = [];
    for (let i = goal; i >= 0; i = back.get(i)!) path.unshift(i);
    const b = newBody(from[0] + 0.5, from[1], from[2] + 0.5, 0.3, 1.7);
    let t = 0;
    let worst = 0;
    for (const i of path) {
      const [x, , z] = posOf(i);
      let wait = 0;
      while (Math.hypot(x + 0.5 - b.x, z + 0.5 - b.z) > 0.25 && wait < 4) {
        const l = Math.hypot(x + 0.5 - b.x, z + 0.5 - b.z);
        const s = Math.min(l, 4.3 / 60);
        worst = Math.max(worst, moveBody(w, b, ((x + 0.5 - b.x) / l) * s, ((z + 0.5 - b.z) / l) * s, 1 / 60).fell);
        wait += 1 / 60;
        t += 1 / 60;
      }
      expect(wait, `${posOf(i)} で止まった`).toBeLessThan(4);
    }
    expect(zoneAt(w, b.x, b.y, b.z)).toBe('oni');
    // 近道で飛びおりる所も、大けがをしない高さ（5 までは けがをしない）
    expect(worst).toBeLessThan(6);
    expect(t).toBeLessThan(180);
    expect(Math.hypot(CAVE_MOUTH[0] - PLAZA[0], CAVE_MOUTH[1] - PLAZA[1])).toBeLessThan(25);
  });
});
