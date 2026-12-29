// くにづくり: すいぞくかんの なかま。くにで つれた魚の しゅるいが ふえると ひらく（tsuri.BOOK_STEPS）。
// ガラスに ふれた、かこまれた水が すいそうになり（tanks.findTanks）、ずかんの魚が そこを泳ぐ。
import { ARTS } from './fishArt';
import { Plan } from './plan';
import type { Cell } from './plan';
import type { Blueprint } from './blueprints';
import { stepFor } from './tsuri';

/** すなの底と、下から照らす あかり（間をあけて） */
function floor(p: Plan, x0: number, x1: number, z0: number, z1: number, y = 0, every = 3): void {
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) p.set(x, y, z, (x - x0) % every === 1 && (z - z0) % every === (z1 > z0 ? 1 : 0) ? 'hikari_b' : 'suna');
}

function suisou(): Cell[] {
  const p = new Plan();
  p.fill(-3, 3, 0, 0, -2, 2, 'hinoki');
  floor(p, -2, 2, -1, 1);
  p.ring(-3, 3, 1, 3, -2, 2, 'glass');
  p.corners(-3, 3, 1, 3, -2, 2, 'shuiro');
  p.fill(-2, 2, 1, 3, -1, 1, 'mizu');
  p.set(-2, 1, -1, 'ishi');
  p.set(1, 1, -1, 'iro_momo');
  p.ring(-3, 3, 4, 4, -2, 2, 'ita_han');
  for (const x of [-3, 3]) p.set(x, 4, -2, 'andon');
  return p.done();
}

/** 屋根の上の 大きな魚の かんばん */
const SIGN = ['o...ooooo..', 'oo.oooowoo.', '.oooooooooo', 'oo.owwwwwo.', 'o...ooooo..'];

function suizokukan(): Cell[] {
  const p = new Plan();
  const [X, Z] = [9, 7];
  p.fill(-X, X, 1, 10, -Z, Z + 1, 'air');
  p.fill(-X, X, 0, 0, -Z, Z, 'mikage_m');
  p.fill(-1, 1, 0, 0, Z + 1, Z + 1, 'ishidatami');
  p.ring(-X, X, 1, 6, -Z, Z, 'iro_shiro');
  // 波の もよう
  for (let x = -X; x <= X; x++) for (const z of [-Z, Z]) { p.set(x, 1, z, 'iro_ao'); p.set(x, 6, z, 'iro_ao'); if ((x + 20) % 4 < 2) p.set(x, 5, z, 'iro_mizu'); }
  for (let z = -Z; z <= Z; z++) for (const x of [-X, X]) { p.set(x, 1, z, 'iro_ao'); p.set(x, 6, z, 'iro_ao'); if ((z + 20) % 4 < 2) p.set(x, 5, z, 'iro_mizu'); }
  // 正面の 左右の すいそう: 外からも中からも見える
  for (const s of [-1, 1]) {
    const [a, b] = [Math.min(s * 3, s * X), Math.max(s * 3, s * X)];
    p.fill(a, b, 1, 5, Z - 3, Z, 'glass');
    p.fill(a, b, 6, 6, Z - 3, Z, 'iro_ao');
    floor(p, a + 1, b - 1, Z - 2, Z - 1);
    p.fill(a + 1, b - 1, 1, 5, Z - 2, Z - 1, 'mizu');
    p.set(s * 7, 1, Z - 2, 'ishi'); p.set(s * 7, 2, Z - 2, 'iro_momo'); p.set(s * 4, 1, Z - 2, 'iro_daidai');
    for (const x of [a, b]) for (const z of [Z - 3, Z]) p.fill(x, x, 1, 5, z, z, 'iro_ao');
  }
  // おくの 大きな すいそう
  p.fill(-X + 1, X - 1, 1, 5, -Z + 3, -Z + 3, 'glass');
  for (const x of [-X, X]) p.fill(x, x, 2, 4, -Z + 1, -Z + 2, 'glass');
  floor(p, -X + 1, X - 1, -Z + 1, -Z + 2);
  p.fill(-X + 1, X - 1, 1, 5, -Z + 1, -Z + 2, 'mizu');
  for (const [x, h, k] of [[-7, 2, 'ishi'], [-6, 1, 'iro_momo'], [0, 3, 'ishi'], [1, 1, 'iro_daidai'], [6, 2, 'ishi'], [7, 1, 'iro_murasaki']] as const) p.fill(x, x, 1, h, -Z + 1, -Z + 1, k);
  // 入口
  p.fill(-1, 1, 1, 3, Z - 3, Z, 'air');
  for (const x of [-2, 2]) p.fill(x, x, 1, 5, Z - 3, Z, 'iro_ao');
  p.fill(-1, 1, 4, 5, Z, Z, 'iro_mizu');
  for (const x of [-1, 0, 1]) p.set(x, 3, Z, 'noren');
  // 中の あかりと いす
  for (const x of [-5, 0, 5]) p.set(x, 5, 0, 'chochin');
  p.fill(-X, X, 6, 6, -Z + 1, Z - 1, 'iro_ao');
  for (const x of [-4, -3, 3, 4]) p.set(x, 1, 0, 'ita_han');
  // 平らな屋根と、まんなかの 天まど
  p.ring(-X, X, 7, 7, -Z, Z, 'iro_shiro');
  p.fill(-3, 3, 6, 6, -2, 1, 'glass_ao');
  // かんばん
  p.fill(-1, 1, 7, 7, Z - 1, Z - 1, 'tetsu_b');
  SIGN.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '.') p.set(x - 5, 12 - y, Z - 1, c === 'w' ? 'iro_shiro' : 'iro_daidai'); }));
  p.set(3, 11, Z - 1, 'iro_kuro');
  return p.done();
}

/** 海の中を歩く トンネル。まわりも上も水 */
function tonneru(): Cell[] {
  const p = new Plan();
  const [X, Z] = [6, 8];
  floor(p, -X, X, -Z, Z, 0, 4);
  p.ring(-X, X, 0, 0, -Z, Z, 'iro_ao');
  p.ring(-X, X, 1, 7, -Z, Z, 'glass');
  p.corners(-X, X, 1, 7, -Z, Z, 'iro_ao');
  p.fill(-X + 1, X - 1, 1, 7, -Z + 1, Z - 1, 'mizu');
  // 岩と さんご
  for (const [x, z, h, k] of [[-5, -5, 3, 'ishi'], [-5, -4, 2, 'iro_momo'], [5, 3, 3, 'ishi'], [4, 3, 1, 'iro_daidai'], [-4, 5, 2, 'iro_murasaki'], [5, -3, 1, 'iro_ki'], [-5, 1, 1, 'iro_daidai']] as const) p.fill(x, x, 1, h, z, z, k);
  // トンネル: ガラスの かべと まるい てんじょう
  p.fill(-2, 2, 1, 3, -Z, Z, 'glass');
  p.fill(-1, 1, 4, 4, -Z, Z, 'glass');
  p.fill(-1, 1, 0, 0, -Z, Z, 'ishidatami');
  p.fill(-1, 1, 1, 3, -Z, Z, 'air');
  for (let z = -Z + 2; z < Z; z += 4) for (const x of [-1, 1]) p.set(x, 0, z, 'hikari_b');
  // 入口の あかい わく
  for (const z of [-Z, Z]) { for (const x of [-2, 2]) p.fill(x, x, 1, 4, z, z, 'shuiro'); p.fill(-1, 1, 4, 4, z, z, 'shuiro'); }
  p.ring(-X, X, 8, 8, -Z, Z, 'iro_shiro');
  return p.done();
}

/** ジャンプを見る プール。上が あいているので、大きな魚が はねる */
function pool(): Cell[] {
  const p = new Plan();
  const inside = (x: number, z: number) => (x / 8.4) ** 2 + (z / 5.6) ** 2 <= 1;
  for (let x = -10; x <= 10; x++) for (let z = -7; z <= 7; z++) {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a, z + b));
    if (inside(x, z)) { p.set(x, 0, z, (x + 20) % 4 === 0 && (z + 20) % 3 === 0 ? 'hikari_b' : 'iro_mizu'); p.fill(x, x, 1, 4, z, z, 'mizu'); } else if (near) { p.set(x, 0, z, 'iro_ao'); p.fill(x, x, 1, 4, z, z, 'glass'); p.set(x, 5, z, 'iro_shiro'); }
  }
  // かんらんせき（うしろの だんだん）
  for (let k = 0; k < 4; k++) for (let x = -8; x <= 8; x++) { p.fill(x, x, 0, 3 + k, -9 - k, -9 - k, x % 8 === 0 ? 'ishidatami' : 'iro_shiro'); p.set(x, 3 + k, -9 - k, x % 8 === 0 ? 'ishidatami' : ['iro_ao', 'iro_mizu', 'iro_ki', 'iro_momo'][k]); }
  for (const x of [-8, 8]) { p.fill(x, x, 7, 9, -12, -12, 'shuiro'); p.set(x, 10, -12, 'andon'); }
  // くぐる わ
  for (const [cx, k] of [[-4, 'iro_aka'], [4, 'iro_ki']] as const) {
    for (const [x, y] of [[-1, 0], [0, 0], [1, 0], [-2, 1], [2, 1], [-2, 2], [2, 2], [-2, 3], [2, 3], [-1, 4], [0, 4], [1, 4]]) p.set(cx + x, 7 + y, 0, k);
    p.fill(cx, cx, 12, 12, -6, 0, 'tetsu_b');
    p.fill(cx, cx, 6, 12, -7, -7, 'tetsu_b');
  }
  return p.done();
}

/** 見上げるほど大きな まるい すいそう */
function oosuisou(): Cell[] {
  const p = new Plan();
  const [R, top] = [6.2, 14];
  const inside = (x: number, z: number) => Math.hypot(x, z) <= R;
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a, z + b));
    const far = Math.hypot(x, z);
    if (far <= 8.6) p.set(x, 0, z, far > 7.7 ? 'iro_shiro' : 'mikage_m');
    if (inside(x, z)) { p.set(x, 1, z, (x + 30) % 3 === 0 && (z + 30) % 3 === 0 ? 'hikari_b' : 'suna'); p.fill(x, x, 2, top, z, z, 'mizu'); } else if (near) { p.set(x, 1, z, 'iro_ao'); p.fill(x, x, 2, top, z, z, 'glass'); p.set(x, 8, z, 'glass_ao'); p.set(x, top + 1, z, 'iro_ao'); }
  }
  // まんなかの 岩山と さんご
  const rock = [[0, 0, 9], [1, 0, 7], [-1, 0, 6], [0, 1, 7], [0, -1, 5], [1, 1, 5], [-1, -1, 4], [2, 0, 4], [-2, 1, 3], [1, -2, 3], [-1, 2, 4]] as const;
  for (const [x, z, h] of rock) p.fill(x, x, 2, h, z, z, 'ishi');
  for (const [x, y, z, k] of [[0, 10, 0, 'iro_momo'], [1, 8, 0, 'iro_daidai'], [-1, 7, 0, 'iro_murasaki'], [0, 8, 1, 'iro_ki'], [2, 5, 0, 'iro_momo'], [-2, 4, 1, 'iro_daidai'], [1, 4, -2, 'iro_murasaki'], [-1, 5, 2, 'iro_momo'], [4, 2, 2, 'iro_daidai'], [-4, 2, -2, 'iro_ki'], [-3, 2, 3, 'iro_momo'], [3, 2, -3, 'iro_murasaki']] as const) p.set(x, y, z, k);
  // 上の かざり
  for (const [x, z] of [[-7, 0], [7, 0], [0, -7], [0, 7]]) p.set(x, top + 2, z, 'hikari_b');
  for (const x of [-7, 7]) for (const z of [-4, 4]) p.set(x, 1, z, 'toro');
  return p.done();
}

/** ふんすいの上で はねる、きんの さかな */
function kinfun(): Cell[] {
  const p = new Plan();
  const inside = (x: number, z: number) => Math.hypot(x, z) <= 5.6;
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    if (inside(x, z)) { p.set(x, 0, z, (x + 20) % 4 === 0 && (z + 20) % 4 === 0 ? 'hikari_b' : 'iro_mizu'); p.set(x, 1, z, 'mizu'); } else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a, z + b))) p.fill(x, x, 0, 1, z, z, (x + z) % 2 ? 'ishi_renga' : 'mikage_m');
  }
  p.fill(-1, 1, 1, 3, -1, 1, 'mikage_m');
  p.fill(-1, 1, 4, 4, -1, 1, 'iro_mizu');
  // 魚の絵を そのまま立体に（頭を上に はねる）
  const a = ARTS.koi;
  const KEY: Record<string, string> = { d: 'kin_b', b: 'iro_ki', l: 'iro_shiro', f: 'iro_daidai', s: 'kin_b', m: 'iro_aka', w: 'iro_shiro', e: 'iro_kuro' };
  a.rows.forEach((r, y) => [...r].forEach((c, x) => {
    if (c === '.') return;
    // よこ向きの絵を 立てる: 頭（右）が上
    const [px, py] = [y - 4, 5 + x];
    const t = 'fme'.includes(c) && c !== 'e' ? 0 : y > 2 && y < 8 && x > 5 && x < 17 ? 2 : 1;
    for (let z = -t; z <= t; z++) p.set(px, py, z, (c === 'e' || c === 'w') && Math.abs(z) < t ? 'kin_b' : KEY[c]);
  }));
  return p.done();
}

const works = (id: string, name: string, desc: string, cells: Cell[]): Blueprint => ({ id, name, desc, ch: 0, cost: 0, cells, book: stepFor(id) });
export const AQUA_WORKS: readonly Blueprint[] = [
  works('suisou', 'ちいさな すいそう', 'つれた さかなが およぐ', suisou()),
  works('suizokukan', 'すいぞくかん', 'なかに はいって みられる', suizokukan()),
  works('tonneru', 'かいちゅう トンネル', 'みずの なかを あるける', tonneru()),
  works('pool', 'ジャンプの プール', 'おおきな さかなが はねる', pool()),
  works('oosuisou', 'おおすいそう', 'みあげるほど おおきい', oosuisou()),
  works('kinfun', 'きんの さかなの ぞう', 'さかなはかせの しるし', kinfun()),
];
