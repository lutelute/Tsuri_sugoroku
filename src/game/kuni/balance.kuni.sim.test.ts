// くにづくりの進み具合を、遊び方ごとに計算で確かめる（何回止まれば いえ・むら・まち・みやこ に届くか）。
// もの（木・石・かわら）は島で掘れば いくらでも手に入るので数えず、すごろくの側で決まる2つだけを見る:
//   だいくさん（crew.CREW。建物ごとに workOf にん要る） と すみたい ひと（さかなの ずかんから wishOf）。
//
// ■ 仮定
//  - 止まったマスで1回釣る（成功率 0.85）。イベントや祭りの魚は、1回につき 0.36 匹。どちらも balance.fishing.sim.test.ts の計測（1人・寄り道型、
//    80巡で 試行 75回・成功率 85%・イベント魚 29匹）から。魚は本物の抽選（fishing.selectFish）で選ぶが、道具は はじめのまま。
//    道具が育つ分を入れていないので、図鑑の数は計測（図鑑ボーナス 1591点 ÷ 15点 = 約106しゅるい）より少なめに出る。
//  - まちづくりは 1局 36回。工事は 1回に 1つ、寄り道の釣りは 3回に 1回とする（人によってちがうので、幅を広めに見る）。
//  - おてつだいは「3回止まる間に 1ポイント」とする。1日に もらえるポイントは家ごとにちがう。
//  - 朝は、5回止まる間に 1回（島で遊ぶ時間）。
//  - 建てる順は、はじめの いえ → たんぼ → ひとが住める建物（かやぶきの いえ・ちいさな いえ・ながや）と おみせ。
import { afterAll, describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { BLUEPRINTS, workOf } from './blueprints';
import { CREW, morningCrew, speciesFor, wishOf } from './crew';
import { homeCost, newMugen, boardKakera } from './mugen';
import { homeNeeds } from './home';
import { BOARD_NODES } from '../../data/boardNodes';
import { createInitialEquipment } from '../equipment';
import { selectFish } from '../fishing';
import { mulberry32, resetRandomSource, setRandomSource } from '../../utils/random';

interface Style { name: string; fish: number; build: number; point: number; morning: number }
const STYLES = {
  tsuri: { name: '釣り旅だけ', fish: 1, build: 0, point: 0, morning: 0.2 },
  machi: { name: 'まちづくりだけ', fish: 1 / 3, build: 1, point: 0, morning: 0.2 },
  tetsudai: { name: '釣り旅とおてつだい', fish: 1, build: 0, point: 1 / 3, morning: 0.2 },
  shima: { name: '島だけ（1回＝島の1日）', fish: 0, build: 0, point: 0, morning: 1 },
} as const satisfies Record<string, Style>;

const work = (id: string) => workOf(BLUEPRINTS.find(b => b.id === id)!);
/** 建てる順と、そこに すめる ひとの数 */
const ORDER: readonly (readonly [string, number])[] = [['koya', 2], ['tanbo', 0], ['kaya', 3], ['mise', 1], ['nagaya', 4], ['koya', 2], ['koya', 2], ['koya', 2], ['shiro', 4], ['nagaya', 4], ['nagaya', 4]];
const MARKS = { いえ: 0, ふたり: 2, まち5にん: 5, みやこ9にん: 9, くに14にん: 14, '24にん': 24 } as const;
type Mark = keyof typeof MARKS;

/** 目印ごとの、届いた回数（届かなければ Infinity） */
function play(s: Style, seed: number, stops = 400): { at: Record<Mark, number>; home: number; species: number[] } {
  const rnd = mulberry32(seed);
  setRandomSource(rnd);
  const spots = BOARD_NODES.filter(n => n.type === 'fishing' || n.type === 'fishing_special' || n.type === 'capital');
  const gear = createInitialEquipment();
  const book = new Set<string>();
  const at = Object.fromEntries(Object.keys(MARKS).map(k => [k, Infinity])) as Record<Mark, number>;
  const species: number[] = [];
  let [crew, homes, next, people, home, kakera] = [0, 0, 0, 0, Infinity, 0];
  let [builds, points, mornings] = [0, 0, 0];
  for (let t = 1; t <= stops; t++) {
    const board = s !== STYLES.shima;
    if (board) { crew += CREW.stop; kakera += boardKakera(newMugen()); }
    if ((builds += s.build) >= 1) { builds--; crew += CREW.build; }
    if ((points += s.point) >= 1) { points--; crew += CREW.point; }
    if ((mornings += s.morning) >= 1) { mornings--; crew += morningCrew(people); }
    for (const p of [0.85, 0.36]) if (rnd() < s.fish * p) { const n = spots[Math.floor(rnd() * spots.length)]; book.add(selectFish(n.id, n.region, gear, n.type === 'fishing_special').id); }
    species.push(book.size);
    // じぶんの いえは、はじめの いえと たんぼの つぎに建てる
    if (next === 2 && home === Infinity && kakera >= homeCost(0) && crew >= homeNeeds(0).daiku) { crew -= homeNeeds(0).daiku; home = t; }
    while (next < ORDER.length && crew >= work(ORDER[next][0]) && (next !== 2 || home < Infinity || !board)) {
      crew -= work(ORDER[next][0]);
      homes += ORDER[next][1];
      if (next === 0) at.いえ = t;
      next++;
    }
    people = next < 2 ? 0 : Math.min(homes, wishOf(book.size));
    for (const k of Object.keys(MARKS) as Mark[]) if (k !== 'いえ' && at[k] === Infinity && people >= MARKS[k]) at[k] = t;
  }
  resetRandomSource();
  return { at, home, species };
}
const middle = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const runs = Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, Array.from({ length: 41 }, (_, i) => play(s, 100 + i))])) as Record<keyof typeof STYLES, ReturnType<typeof play>[]>;
const mid = (k: keyof typeof STYLES, m: Mark) => middle(runs[k].map(r => r.at[m]));

describe('くにづくりの進み具合', () => {
  it('図鑑の数の仮定が、釣り旅の計測（1局80回で約106しゅるい）より多すぎない', () => {
    const n = middle(runs.tsuri.map(r => r.species[79]));
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThanOrEqual(106);
  });

  it('はじめの いえは 5回より後に建ち、ひとが すむのは 8回より後。おそくても 1局の前半（20回）まで', () => {
    for (const k of ['tsuri', 'machi', 'tetsudai'] as const) {
      expect(mid(k, 'いえ'), k).toBeGreaterThanOrEqual(3);
      expect(mid(k, 'いえ'), k).toBeLessThanOrEqual(8);
    }
    expect(mid('tsuri', 'いえ')).toBeGreaterThanOrEqual(5);
    expect(mid('tsuri', 'ふたり')).toBeGreaterThanOrEqual(8);
    expect(mid('tsuri', 'ふたり')).toBeLessThanOrEqual(20);
  });

  it('まち・みやこ・くに は、釣り旅の 1局・2局・3局ごろ。24にんは そのずっと先', () => {
    expect(mid('tsuri', 'まち5にん')).toBeGreaterThan(20);
    expect(mid('tsuri', 'まち5にん')).toBeLessThanOrEqual(80);
    expect(mid('tsuri', 'みやこ9にん')).toBeLessThanOrEqual(160);
    expect(mid('tsuri', 'くに14にん')).toBeLessThanOrEqual(240);
  });

  it('おてつだいをすると早いが、ひとの数は さかなで決まるので、飛びぬけない', () => {
    for (const m of ['いえ', 'まち5にん', 'みやこ9にん'] as const) expect(mid('tetsudai', m), m).toBeLessThanOrEqual(mid('tsuri', m));
    expect(mid('tetsudai', 'くに14にん')).toBeGreaterThan(mid('tsuri', 'くに14にん') / 3);
  });

  it('まちづくりだけでも、1局（36回）で いえに ひとが すむ。さかなを釣らなければ ひとは来ない', () => {
    expect(mid('machi', 'ふたり')).toBeLessThanOrEqual(45);
    expect(mid('shima', 'いえ')).toBeLessThanOrEqual(8);
    expect(mid('shima', 'ふたり')).toBe(Infinity);
  });

  it('じぶんの いえは、はじめの いえの後。1局のうちに建つ', () => {
    for (const k of ['tsuri', 'machi', 'tetsudai'] as const) {
      const h = middle(runs[k].map(r => r.home));
      expect(h, k).toBeGreaterThan(mid(k, 'いえ'));
      expect(h, k).toBeLessThanOrEqual(36);
    }
  });

  afterAll(() => {
    const dir = process.env.BALANCE_REPORT_DIR;
    if (!dir) return;
    const rows = Object.entries(STYLES).map(([k, s]) => `| ${s.name} | ${(Object.keys(MARKS) as Mark[]).map(m => mid(k as keyof typeof STYLES, m)).join(' | ')} | ${middle(runs[k as keyof typeof STYLES].map(r => r.home))} | ${middle(runs[k as keyof typeof STYLES].map(r => r.species[79]))} |`);
    writeFileSync(`${dir}/kuni-balance.md`, [`| 遊び方 | ${Object.keys(MARKS).join(' | ')} | じぶんの いえ | 80回の図鑑 |`, `|${'---|'.repeat(Object.keys(MARKS).length + 3)}`, ...rows, '', `図鑑: ${[1, 2, 5, 9, 14, 24].map(p => `${p}にん=${speciesFor(p)}`).join(' / ')}`].join('\n'));
  });
});
