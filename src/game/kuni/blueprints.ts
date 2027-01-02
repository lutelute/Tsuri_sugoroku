// くにづくり: せっけいず（まとめて建てる）。置くときに向きを4つから選べる。
// 足りない途中のブロックは、持っている素材から一緒に作る（blocks.planCraft）。大物の形は bigWorks.ts。
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY, addItems, bid, planCraft } from './blocks';
import type { Items, Recipe } from './blocks';
import { D, H, SEA, W, at, idx, inWorld } from './world';
import type { World } from './world';
import { Plan } from './plan';
import type { Cell } from './plan';
import { BIG_WORKS } from './bigWorks';
import { AQUA_WORKS } from './aquaWorks';
import { UMI_WORKS } from './umiWorks';
import { RUIN_WORKS } from './ruinWorks';

export type { Cell } from './plan';

export interface Blueprint {
  id: string;
  name: string;
  /** 何ができるか（短く） */
  desc: string;
  /** 使えるようになる章（story.CHAPTERS の番号） */
  ch: number;
  /** 開くのに要る ひらめき（0 なら章が来れば使える） */
  cost: number;
  cells: Cell[];
  /** 下を石で支えない（橋） */
  float?: boolean;
  /** 島の名物になる大物 */
  big?: boolean;
  /** 海に置く（高さは海面にそろえる） */
  sea?: boolean;
  /** くにで つれた魚の しゅるいが この数になると ひらく（すいぞくかんの なかま。章では ひらかない） */
  book?: number;
  /** うみの そこで この ふかさまで行くと ひらく（うみの なかま） */
  deep?: number;
  /** 遺跡の宝を集めた種類 */
  relics?: number;
}

/** はっぱの テント。自分が ねる所で、ひとは すまない（ふとんではなく ねぶくろ） */
function tent(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 1, 3, -2, 1, 'air');
  for (let z = -2; z <= 1; z++) {
    for (const s of [-1, 1]) { p.set(2 * s, 1, z, 'kayabuki'); p.set(s, 2, z, 'kayabuki'); }
    p.set(0, 3, z, 'maruta');
  }
  p.fill(-1, 1, 1, 1, -2, -2, 'kayabuki');
  p.set(0, 2, -2, 'kayabuki');
  p.set(0, 1, -1, 'nebukuro');
  p.set(2, 1, 2, 'taimatsu');
  return p.done();
}

function koya(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 1, 3, -2, 2, 'air');
  p.fill(-2, 2, 0, 0, -2, 2, 'ita');
  p.ring(-2, 2, 1, 2, -2, 2, 'shirakabe');
  p.corners(-2, 2, 1, 2, -2, 2, 'maruta');
  p.set(0, 1, 2, 'air');
  p.set(0, 2, 2, 'air');
  p.set(-2, 2, 0, 'shoji');
  p.set(2, 2, 0, 'shoji');
  p.set(0, 2, -2, 'shoji');
  p.set(-1, 1, -1, 'futon');
  p.set(1, 1, -1, 'futon');
  p.gable(-3, 3, -3, 3, 3);
  p.set(1, 2, 1, 'chochin');
  return p.done();
}

function tanbo(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 1, 2, -1, 1, 'air');
  p.fill(-2, 2, 0, 0, -1, 1, 'tanbo');
  for (let z = -1; z <= 1; z++) p.set(0, 0, z, 'ishidatami');
  return p.done();
}

function hashi(): Cell[] {
  const p = new Plan();
  const deck = [0, 0, 1, 1, 1, 1, 1, 0, 0];
  deck.forEach((up, i) => {
    const x = i - 4;
    p.fill(x, x, 0, 3, -1, 1, 'air');
    for (let z = -1; z <= 1; z++) p.set(x, up, z, up ? 'ita_han' : 'ita');
    for (const z of [-1, 1]) p.set(x, up + 1, z, 'saku_aka');
  });
  return p.done();
}

function mise(): Cell[] {
  const p = new Plan();
  p.fill(-3, 3, 1, 3, -2, 2, 'air');
  p.fill(-3, 3, 0, 0, -2, 2, 'ita');
  p.ring(-3, 3, 1, 3, -2, 2, 'shirakabe');
  p.corners(-3, 3, 1, 3, -2, 2, 'maruta');
  // 正面は開けて、のれんと台
  for (let x = -2; x <= 2; x++) {
    p.set(x, 3, 2, 'noren');
    p.set(x, 2, 2, 'air');
    p.set(x, 1, 2, x === 0 ? 'air' : 'ita_han');
  }
  p.set(-3, 2, 0, 'shoji');
  p.set(3, 2, 0, 'shoji');
  p.set(-2, 1, -1, 'futon');
  p.set(1, 1, -1, 'iro_aka');
  p.set(2, 1, -1, 'iro_ki');
  p.set(2, 2, -1, 'iro_ao');
  p.set(-1, 3, 0, 'chochin');
  p.set(1, 3, 0, 'chochin');
  p.gable(-4, 4, -3, 3, 4);
  return p.done();
}

function torii(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 0, 5, 0, 0, 'air');
  for (const x of [-2, 2]) p.fill(x, x, 0, 4, 0, 0, 'shuiro');
  p.fill(-2, 2, 3, 3, 0, 0, 'shuiro');
  p.fill(-3, 3, 5, 5, 0, 0, 'shuiro');
  p.fill(-3, 3, 6, 6, 0, 0, 'kawara_han');
  p.set(0, 4, 0, 'kin_b');
  for (const x of [-3, 3]) p.set(x, 0, 0, 'ishidatami');
  return p.done();
}

function nagaya(): Cell[] {
  const p = new Plan();
  p.fill(-5, 5, 1, 3, -2, 2, 'air');
  p.fill(-5, 5, 0, 0, -2, 2, 'ita');
  p.fill(-4, 4, 0, 0, -1, 1, 'tatami');
  p.ring(-5, 5, 1, 2, -2, 2, 'shirakabe');
  for (const x of [-5, -1, 1, 5]) for (const z of [-2, 2]) p.fill(x, x, 1, 2, z, z, 'maruta');
  for (const x of [-3, 3]) {
    p.fill(x, x, 1, 2, 2, 2, 'air');
    p.set(x - 1, 2, 2, 'shoji');
    p.set(x + 1, 2, 2, 'shoji');
    p.set(x, 2, -2, 'shoji');
    p.set(x - 1, 1, -1, 'futon');
    p.set(x + 1, 1, -1, 'futon');
    p.set(x, 3, 0, 'chochin');
  }
  p.fill(0, 0, 1, 2, -1, 1, 'shirakabe');
  p.gable(-6, 6, -3, 3, 3);
  p.set(-3, 3, 0, 'chochin');
  p.set(3, 3, 0, 'chochin');
  return p.done();
}

function todai(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 0, 0, -2, 2, 'ishigaki');
  p.ring(-1, 1, 1, 8, -1, 1, 'shirakabe');
  p.ring(-1, 1, 3, 3, -1, 1, 'iro_aka');
  p.ring(-1, 1, 6, 6, -1, 1, 'iro_aka');
  p.fill(0, 0, 1, 2, 1, 1, 'air');
  p.fill(-2, 2, 9, 9, -2, 2, 'ita');
  p.ring(-2, 2, 10, 10, -2, 2, 'saku');
  p.fill(-1, 1, 10, 10, -1, 1, 'air');
  p.set(0, 10, 0, 'todai');
  p.set(0, 11, 0, 'todai');
  p.corners(-1, 1, 10, 11, -1, 1, 'tetsu_b');
  p.hip(-2, 2, -2, 2, 12, 3);
  return p.done();
}

function shiro(): Cell[] {
  const p = new Plan();
  // 石垣（上へ行くほどせまい）
  p.ring(-5, 5, 0, 1, -5, 5, 'ishigaki');
  p.ring(-4, 4, 2, 3, -4, 4, 'ishigaki');
  p.fill(-4, 4, 3, 3, -4, 4, 'ishigaki');
  // 正面の石段
  for (let k = 0; k < 4; k++) p.fill(-1, 1, k, k, 8 - k, 8 - k, 'ishidatami');
  for (let k = 0; k < 3; k++) p.fill(-1, 1, 0, k, 7 - k, 7 - k, 'ishidatami');
  p.fill(-1, 1, 4, 5, 4, 4, 'air');
  // 一重
  p.fill(-3, 3, 4, 6, -3, 3, 'air');
  p.fill(-2, 2, 3, 3, -2, 2, 'tatami');
  p.ring(-3, 3, 4, 6, -3, 3, 'shirakabe');
  p.corners(-3, 3, 4, 6, -3, 3, 'maruta');
  for (const x of [-2, 2]) { p.set(x, 5, 3, 'shoji'); p.set(x, 5, -3, 'shoji'); p.set(3, 5, x, 'shoji'); p.set(-3, 5, x, 'shoji'); }
  p.fill(0, 0, 4, 5, 3, 3, 'air');
  for (const x of [-2, 2]) for (const z of [-2, 0]) p.set(x, 4, z, 'futon');
  p.set(-1, 6, -1, 'chochin');
  p.set(1, 6, 1, 'chochin');
  p.hip(-4, 4, -4, 4, 7, 2);
  // 二重
  p.fill(-2, 2, 7, 7, -2, 2, 'ita');
  p.fill(-2, 2, 8, 10, -2, 2, 'air');
  p.ring(-2, 2, 8, 10, -2, 2, 'shirakabe');
  p.corners(-2, 2, 8, 10, -2, 2, 'maruta');
  for (const s of [-1, 1]) { p.set(s, 9, 2, 'shoji'); p.set(s, 9, -2, 'shoji'); p.set(2, 9, s, 'shoji'); p.set(-2, 9, s, 'shoji'); }
  p.set(0, 10, 0, 'chochin');
  p.hip(-3, 3, -3, 3, 11, 2);
  // 三重と、金のしゃちほこ・旗
  p.fill(-1, 1, 11, 11, -1, 1, 'ita');
  p.ring(-1, 1, 12, 13, -1, 1, 'shirakabe');
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) p.set(x, 13, z, 'shoji');
  p.set(0, 12, 0, 'air');
  p.set(0, 13, 0, 'todai');
  p.hip(-2, 2, -2, 2, 14, 2);
  p.fill(-1, 1, 14, 14, -1, 1, 'kawara');
  p.set(-1, 15, 0, 'kin_b');
  p.set(1, 15, 0, 'kin_b');
  p.set(0, 15, 0, 'kawara');
  p.set(0, 16, 0, 'hata');
  return p.done();
}

// ===== ストーリーで増える建物 =====

function hatake(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 1, 2, -2, 2, 'air');
  p.fill(-2, 2, 0, 0, -2, 2, 'tsuchi');
  p.ring(-3, 3, 0, 0, -3, 3, 'ishidatami');
  p.ring(-3, 3, 1, 1, -3, 3, 'saku');
  p.set(0, 1, 3, 'air');
  for (const [x, z] of [[-2, -2], [0, -1], [2, -2], [-1, 1]]) p.set(x, 1, z, 'kabocha');
  for (const [x, z] of [[-2, 0], [1, 1], [2, 0]]) p.set(x, 1, z, 'suika');
  for (const x of [-1, 1]) p.set(x, 1, -2, 'himawari');
  return p.done();
}
function ido(): Cell[] {
  const p = new Plan();
  p.fill(-1, 1, 1, 3, -1, 1, 'air');
  p.ring(-1, 1, 0, 0, -1, 1, 'ishigaki');
  p.set(0, 0, 0, 'mizu');
  p.set(0, -1, 0, 'ishi');
  for (const x of [-1, 1]) p.fill(x, x, 1, 2, 0, 0, 'maruta');
  p.fill(-1, 1, 3, 3, -1, 1, 'kawara_han');
  p.fill(-1, 1, 3, 3, 0, 0, 'kawara');
  p.set(0, 2, 0, 'taru');
  return p.done();
}
function kaya(): Cell[] {
  const p = new Plan();
  p.fill(-3, 3, 1, 3, -2, 2, 'air');
  p.fill(-3, 3, 0, 0, -2, 2, 'ita');
  p.fill(-1, 2, 0, 0, -1, 1, 'tatami');
  p.ring(-3, 3, 1, 2, -2, 2, 'hinoki');
  p.corners(-3, 3, 1, 2, -2, 2, 'maruta');
  p.set(-1, 1, 2, 'tobira');
  p.set(-1, 2, 2, 'tobira');
  p.set(1, 2, 2, 'mado');
  p.set(-3, 2, 0, 'mado');
  p.set(3, 2, 0, 'mado');
  for (const x of [-2, 0, 2]) p.set(x, 1, -1, 'futon');
  p.set(-2, 1, 1, 'kamado');
  // 高いかやぶきの屋根
  for (let k = 0; k <= 3; k++) { p.ring(-4 + k, 4 - k, 3 + k, 3 + k, -3 + k, 3 - k, 'kayabuki'); if (k > 0) p.ring(-4 + k, 4 - k, 2 + k, 2 + k, -3 + k, 3 - k, 'kayabuki'); }
  p.fill(-1, 1, 7, 7, 0, 0, 'maruta');
  p.set(0, 3, 0, 'chochin');
  return p.done();
}
function sanbashi(): Cell[] {
  const p = new Plan();
  for (let x = -4; x <= 4; x++) {
    p.fill(x, x, 1, 3, -1, 1, 'air');
    p.fill(x, x, 0, 0, -1, 1, 'ita');
    if (x % 4 === 0) for (const z of [-1, 1]) p.fill(x, x, -3, 1, z, z, 'maruta');
  }
  p.set(-4, 2, 1, 'chochin');
  p.set(4, 2, -1, 'chochin');
  p.set(1, 1, -1, 'taru');
  p.set(2, 1, -1, 'hako');
  return p.done();
}
function yagura(): Cell[] {
  const p = new Plan();
  p.fill(-1, 1, 0, 9, -1, 1, 'air');
  p.corners(-1, 1, 0, 8, -1, 1, 'maruta');
  for (const y of [2, 5]) p.ring(-1, 1, y, y, -1, 1, 'ita_han');
  p.set(0, 2, 1, 'air');
  p.fill(-2, 2, 6, 6, -2, 2, 'ita');
  p.set(0, 6, 0, 'hashigo');
  for (let y = 0; y < 6; y++) { p.set(0, y, -1, 'maruta'); p.set(0, y, 0, 'hashigo'); }
  p.ring(-2, 2, 7, 7, -2, 2, 'saku');
  p.hip(-2, 2, -2, 2, 9, 3);
  p.set(0, 9, 0, 'chochin');
  p.set(1, 7, 1, 'taiko');
  return p.done();
}
function suisha(): Cell[] {
  const p = new Plan();
  p.fill(-2, 3, 1, 3, -2, 2, 'air');
  p.fill(-2, 3, 0, 0, -2, 2, 'ishidatami');
  p.ring(-2, 3, 1, 3, -2, 2, 'takeita');
  p.corners(-2, 3, 1, 3, -2, 2, 'maruta');
  p.set(1, 1, 2, 'tobira');
  p.set(1, 2, 2, 'tobira');
  p.set(3, 2, 0, 'mado');
  p.set(0, 1, -1, 'tawara');
  p.set(1, 1, -1, 'tawara');
  p.set(0, 2, -1, 'tawara');
  p.gable(-3, 4, -3, 3, 4, 'kayabuki', 'ita_han', 'takeita');
  p.set(2, 3, 1, 'chochin');
  // 水車（左の外側）と水路
  for (let z = -3; z <= 3; z++) { p.set(-4, 0, z, 'mizu'); p.set(-5, 0, z, 'ishigaki'); p.set(-4, -1, z, 'ishigaki'); p.set(-3, 0, z, 'ishigaki'); }
  for (let y = 0; y <= 6; y++) for (let z = -3; z <= 3; z++) {
    const d = Math.hypot(y - 3, z);
    if (d > 2.4 && d < 3.5) p.set(-4, y, z, 'hinoki');
    else if (d < 3 && (y === 3 || z === 0)) p.set(-4, y, z, 'maruta');
  }
  return p.done();
}
function dangoya(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 1, 4, -2, 3, 'air');
  p.fill(-2, 2, 0, 0, -2, 3, 'ishidatami');
  p.ring(-2, 2, 1, 3, -2, 1, 'kuroita');
  p.corners(-2, 2, 1, 3, -2, 1, 'maruta');
  for (let x = -1; x <= 1; x++) { p.set(x, 3, 1, 'noren'); p.set(x, 2, 1, 'air'); p.set(x, 1, 1, x === 1 ? 'air' : 'hinoki'); }
  p.set(-1, 1, -1, 'futon');
  p.set(1, 1, -1, 'kamado');
  // 赤い野点がさと長いす
  p.fill(-2, 0, 1, 1, 3, 3, 'ita_han');
  for (let y = 1; y <= 3; y++) p.set(2, y, 3, 'saku');
  p.gable(-3, 3, -3, 2, 4, 'akagawara', 'akagawara_han', 'kuroita');
  p.set(2, 4, 3, 'iro_aka');
  p.set(0, 3, 0, 'chochin');
  p.set(-3, 2, 1, 'chochin');
  return p.done();
}
function onsen(): Cell[] {
  const p = new Plan();
  p.fill(-4, 4, 1, 4, -3, 3, 'air');
  p.fill(-4, 4, 0, 0, -3, 3, 'ishidatami');
  // 岩にかこまれた湯
  p.fill(-3, 0, 0, 0, -2, 2, 'mizu');
  p.fill(-3, 0, -1, -1, -2, 2, 'ishi');
  for (const [x, y, z] of [[-4, 1, -2], [-4, 1, 0], [-3, 1, -3], [-1, 1, -3], [-4, 1, 3], [-2, 1, 3], [-4, 2, -3]]) p.set(x, y, z, 'mikage');
  p.set(1, 0, 0, 'ishidatami');
  p.set(-4, 1, 1, 'toro');
  // 脱衣所
  p.ring(2, 4, 1, 3, -3, 1, 'hinoki');
  p.fill(3, 3, 1, 1, -2, 0, 'tana');
  p.fill(3, 3, 1, 2, 1, 1, 'air');
  p.set(3, 3, 1, 'noren');
  p.fill(2, 2, 1, 2, -1, -1, 'air');
  p.fill(1, 5, 4, 4, -4, 2, 'kawara_han');
  p.fill(2, 4, 4, 4, -3, 1, 'kawara');
  p.fill(-4, 4, 1, 2, 3, 3, 'takeita');
  p.fill(2, 4, 1, 2, 3, 3, 'air');
  p.set(1, 1, 3, 'sakura_nae');
  p.set(1, 0, 3, 'tsuchi');
  return p.done();
}
function taikobashi(): Cell[] {
  const p = new Plan();
  const rise = [0, 1, 2, 3, 3, 3, 2, 1, 0];
  rise.forEach((y, i) => {
    const x = i - 4;
    p.fill(x, x, y, y + 3, -1, 1, 'air');
    for (let z = -1; z <= 1; z++) { p.set(x, y, z, 'shuiro'); if (y > 0) p.set(x, y - 1, z, 'shuiro'); }
    for (const z of [-1, 1]) { p.set(x, y + 1, z, 'saku_aka'); if (y < 3 && y > 0) p.set(x, y + 2, z, 'saku_aka'); }
  });
  for (const x of [-4, 4]) for (const z of [-1, 1]) { p.set(x, 1, z, 'shuiro'); p.set(x, 2, z, 'kin_b'); }
  return p.done();
}
function kura(): Cell[] {
  const p = new Plan();
  p.fill(-2, 2, 1, 5, -3, 3, 'air');
  p.fill(-2, 2, 0, 0, -3, 3, 'ishigaki');
  p.ring(-2, 2, 1, 2, -3, 3, 'namako');
  p.ring(-2, 2, 3, 5, -3, 3, 'shirakabe');
  p.fill(0, 0, 1, 2, 3, 3, 'air');
  p.set(0, 1, 3, 'tobira');
  p.set(0, 2, 3, 'tobira');
  p.set(0, 4, 3, 'mado');
  p.set(0, 4, -3, 'mado');
  for (const [x, y, z] of [[-1, 1, -2], [0, 1, -2], [1, 1, -2], [0, 2, -2], [-1, 1, -1]]) p.set(x, y, z, 'tawara');
  p.set(1, 1, 0, 'hako');
  p.set(1, 1, 1, 'taru');
  for (let k = 0; k <= 3; k++) for (const x of [-3 + k, 3 - k]) p.fill(x, x, 6 + Math.floor(k / 2), 6 + Math.floor(k / 2), -4, 4, k % 2 ? 'kawara' : 'kawara_han');
  for (const z of [-3, 3]) p.fill(-1, 1, 6, 6, z, z, 'shirakabe');
  p.set(0, 5, 0, 'chochin');
  return p.done();
}
function jinja(): Cell[] {
  const p = new Plan();
  p.fill(-3, 3, 1, 5, -2, 4, 'air');
  p.fill(-3, 3, 0, 0, -2, 2, 'ishigaki');
  p.fill(-3, 3, 1, 1, -2, 2, 'hinoki');
  p.fill(-1, 1, 0, 0, 3, 4, 'ishidatami');
  p.ring(-2, 2, 2, 4, -1, 1, 'shirakabe');
  p.corners(-2, 2, 2, 4, -1, 1, 'shuiro');
  p.fill(0, 0, 2, 3, 1, 1, 'air');
  p.ring(-3, 3, 2, 2, -2, 2, 'saku_aka');
  p.set(0, 2, 2, 'air');
  p.set(0, 2, 0, 'kin_b');
  p.gable(-4, 4, -3, 3, 5, 'dou_yane', 'dou_han');
  p.set(0, 4, 0, 'chochin');
  for (const x of [-2, 2]) p.set(x, 0, 4, 'toro');
  return p.done();
}
function niwa(): Cell[] {
  const p = new Plan();
  p.fill(-5, 5, 1, 4, -4, 4, 'air');
  p.fill(-5, 5, 0, 0, -4, 4, 'kusa');
  // 池と赤い橋・石どうろう・さくらともみじ
  for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) {
    const d = Math.hypot((x + 1) / 3.4, z / 2.6) + Math.sin(x * 1.3) * 0.08;
    if (d < 1) { p.set(x, 0, z, 'mizu'); p.set(x, -1, z, 'ishi'); } else if (d < 1.32) p.set(x, 0, z, 'suna');
  }
  for (let x = -4; x <= 2; x++) p.set(x, x === -4 || x === 2 ? 0 : 1, 0, x === -4 || x === 2 ? 'ishidatami' : 'ita_han');
  p.set(4, 1, -3, 'sakura_nae');
  p.set(-5, 1, -4, 'momiji_nae');
  p.set(4, 1, 3, 'toro');
  p.set(-4, 1, 3, 'toro');
  for (const [x, z] of [[3, -1], [4, 0], [-5, 2], [0, 4]]) p.set(x, 1, z, 'ajisai');
  for (const [x, z] of [[3, 2], [-3, -4], [1, -4]]) p.set(x, 1, z, 'mikage');
  p.fill(5, 5, 1, 1, -4, 4, 'takeita');
  return p.done();
}
function gakkou(): Cell[] {
  const p = new Plan();
  p.fill(-6, 6, 1, 7, -2, 2, 'air');
  p.fill(-6, 6, 0, 0, -2, 2, 'ita');
  p.ring(-6, 6, 1, 6, -2, 2, 'hinoki');
  p.fill(-5, 5, 4, 4, -1, 1, 'ita');
  p.corners(-6, 6, 1, 6, -2, 2, 'maruta');
  for (const y of [2, 5]) for (const x of [-5, -4, -2, 2, 4, 5]) { p.set(x, y, 2, 'mado'); p.set(x, y, -2, 'mado'); }
  p.set(0, 1, 2, 'tobira');
  p.set(0, 2, 2, 'tobira');
  p.fill(0, 0, 5, 5, 2, 2, 'todai'); // 時計のかわりの あかり
  for (const x of [-4, -2, 2, 4]) p.set(x, 1, 0, 'ita_han');
  p.set(-5, 1, -1, 'tana');
  p.set(5, 1, -1, 'tana');
  for (const x of [-3, 3]) { p.set(x, 3, 0, 'chochin'); p.set(x, 6, 0, 'chochin'); }
  p.set(5, 1, 0, 'hashigo');
  p.gable(-7, 7, -3, 3, 7, 'akagawara', 'akagawara_han', 'hinoki');
  p.fill(0, 0, 9, 10, 0, 0, 'hinoki');
  p.set(0, 11, 0, 'kin_b');
  return p.done();
}
function butai(): Cell[] {
  const p = new Plan();
  p.fill(-3, 3, 0, 7, -3, 3, 'air');
  p.ring(-2, 2, 0, 2, -2, 2, 'iro_aka');
  p.ring(-2, 2, 1, 1, -2, 2, 'iro_shiro');
  p.fill(-2, 2, 3, 3, -2, 2, 'ita');
  p.ring(-2, 2, 4, 4, -2, 2, 'saku_aka');
  p.corners(-2, 2, 4, 6, -2, 2, 'shuiro');
  p.set(0, 4, 0, 'taiko');
  p.hip(-3, 3, -3, 3, 7, 4, 'akagawara', 'akagawara_han');
  for (let y = 0; y < 4; y++) p.set(0, y, 3, 'hashigo');
  p.set(0, 4, 2, 'air');
  // 四方へのびる ちょうちん
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const k of [4, 6]) { p.fill(dx * k, dx * k, 0, 2, dz * k, dz * k, 'saku'); p.set(dx * k, 3, dz * k, 'chochin'); }
  for (let y = 0; y < 3; y++) { p.set(0, y, 4, 'air'); p.set(0, y, 6, 'air'); }
  p.set(0, 3, 4, 'air');
  p.set(0, 3, 6, 'air');
  return p.done();
}
function mon(): Cell[] {
  const p = new Plan();
  p.fill(-5, 5, 0, 8, -2, 2, 'air');
  for (const x of [-4, -2, 2, 4]) for (const z of [-1, 1]) p.fill(x, x, 0, 4, z, z, 'shuiro');
  for (const s of [-1, 1]) { p.fill(Math.min(s * 3, s * 3), Math.max(s * 3, s * 3), 0, 4, 0, 0, 'shirakabe'); p.set(s * 3, 0, 1, 'saku_aka'); }
  p.fill(-5, 5, 5, 5, -2, 2, 'hinoki');
  p.ring(-5, 5, 6, 6, -2, 2, 'saku_aka');
  p.ring(-4, 4, 6, 7, -1, 1, 'shirakabe');
  for (const x of [-4, -2, 0, 2, 4]) for (const z of [-1, 1]) p.fill(x, x, 6, 7, z, z, 'shuiro');
  p.gable(-6, 6, -3, 3, 8);
  p.set(0, 4, 0, 'chochin');
  p.set(0, 4, 1, 'kin_b');
  p.fill(-1, 1, 0, 0, -2, 2, 'ishidatami');
  return p.done();
}
function eki(): Cell[] {
  const p = new Plan();
  p.fill(-7, 7, 1, 5, -3, 3, 'air');
  p.fill(-7, 7, 0, 0, -3, 0, 'ishidatami');
  p.fill(-7, 7, 0, 0, 1, 3, 'ishi');
  for (let x = -7; x <= 7; x++) { p.set(x, 1, 2, x % 2 ? 'air' : 'ita_han'); }
  p.ring(-4, 4, 1, 3, -3, 0, 'renga');
  p.corners(-4, 4, 1, 3, -3, 0, 'hashira');
  for (const x of [-3, -2, 2, 3]) { p.set(x, 2, 0, 'mado'); p.set(x, 2, -3, 'mado'); }
  p.set(0, 1, 0, 'tobira');
  p.set(0, 2, 0, 'tobira');
  p.set(0, 1, -3, 'tobira');
  p.set(0, 2, -3, 'tobira');
  p.fill(-3, 3, 1, 1, -2, -2, 'ita_han');
  p.set(0, 1, -2, 'air');
  p.fill(-5, 5, 4, 4, -4, 1, 'aogawara_han');
  p.fill(-4, 4, 4, 4, -3, 0, 'aogawara');
  p.fill(-1, 1, 5, 6, -2, -1, 'renga');
  p.set(0, 6, -1, 'todai');
  p.fill(-2, 2, 7, 7, -3, 0, 'aogawara_han');
  p.set(0, 3, -1, 'chochin');
  for (const x of [-6, 6]) { p.fill(x, x, 1, 2, 0, 0, 'saku'); p.set(x, 3, 0, 'andon'); }
  return p.done();
}

export const BLUEPRINTS: readonly Blueprint[] = [
  { id: 'tent', name: 'はっぱの テント', desc: 'じぶんが ねる ところ', ch: 0, cost: 0, cells: tent() },
  { id: 'koya', name: 'ちいさな いえ', desc: 'ふたり すめる', ch: 2, cost: 0, cells: koya() },
  { id: 'tanbo', name: 'たんぼ', desc: 'たべものが そだつ', ch: 2, cost: 0, cells: tanbo() },
  { id: 'hashi', name: 'あかい はし', desc: 'となりの しまへ', ch: 2, cost: 0, cells: hashi(), float: true },
  { id: 'ido', name: 'いど', desc: 'きれいな みず', ch: 2, cost: 1, cells: ido() },
  { id: 'hatake', name: 'やさいばたけ', desc: 'かぼちゃと すいか', ch: 3, cost: 1, cells: hatake() },
  { id: 'torii', name: 'とりい', desc: 'まちの めじるし', ch: 3, cost: 1, cells: torii() },
  { id: 'kaya', name: 'かやぶきの いえ', desc: '3にん すめる', ch: 3, cost: 2, cells: kaya() },
  { id: 'sanbashi', name: 'ふねの さんばし', desc: 'うみの うえを あるける', ch: 3, cost: 1, cells: sanbashi(), float: true },
  { id: 'yagura', name: 'ひの みやぐら', desc: 'はしごで うえまで いける', ch: 3, cost: 2, cells: yagura() },
  { id: 'mise', name: 'おみせ', desc: 'のれんが 5つ。ひとり すめる', ch: 4, cost: 0, cells: mise() },
  { id: 'suisha', name: 'すいしゃごや', desc: 'みずの ちからで おこめを つく', ch: 4, cost: 3, cells: suisha() },
  { id: 'nagaya', name: 'ながや', desc: '4にん すめる', ch: 5, cost: 0, cells: nagaya() },
  { id: 'dangoya', name: 'だんごや', desc: 'のれんが 3つ。ひとり すめる', ch: 5, cost: 2, cells: dangoya() },
  { id: 'onsen', name: 'おんせん', desc: 'いわの おふろ', ch: 5, cost: 3, cells: onsen() },
  { id: 'taikobashi', name: 'たいこばし', desc: 'まるく もりあがった はし', ch: 5, cost: 2, cells: taikobashi() },
  { id: 'todai', name: 'とうだい', desc: 'よるの うみを てらす', ch: 6, cost: 2, cells: todai() },
  { id: 'kura', name: 'なまこの くら', desc: 'おこめを しまう', ch: 6, cost: 2, cells: kura() },
  { id: 'jinja', name: 'じんじゃ', desc: 'みどりの やねの おやしろ', ch: 6, cost: 3, cells: jinja() },
  { id: 'niwa', name: 'にほんの にわ', desc: 'いけと はしと とうろう', ch: 7, cost: 3, cells: niwa() },
  { id: 'gakkou', name: 'がっこう', desc: 'まどの おおい 2かいだて', ch: 7, cost: 4, cells: gakkou() },
  { id: 'butai', name: 'おまつりの やぐら', desc: 'うえに たいこが あるよ', ch: 7, cost: 3, cells: butai() },
  { id: 'mon', name: 'おおきな もん', desc: 'みやこの いりぐち', ch: 8, cost: 3, cells: mon() },
  { id: 'eki', name: 'えきしゃ', desc: 'れんがの えき', ch: 8, cost: 4, cells: eki() },
  { id: 'shiro', name: 'おしろ', desc: '4にん すめて、はたも たつ', ch: 9, cost: 0, cells: shiro() },
  ...BIG_WORKS,
  ...AQUA_WORKS,
  ...UMI_WORKS,
  ...RUIN_WORKS,
];
export const BIG_COUNT = BIG_WORKS.length;
export const BP_BY_ID: ReadonlyMap<string, Blueprint> = new Map(BLUEPRINTS.map(b => [b.id, b]));

/** 大物は、だいくさんが じょうずに 使うので、見えるブロックの この分の1 の素材で建つ */
export const BIG_SAVE = 3;

/** 建てるのに要る だいくさんの数（見えるブロックの数から。テントは自分で建てる） */
export const WORK = { per: 18, max: 30 } as const;
export function workOf(bp: Blueprint): number {
  if (bp.id === 'tent') return 0;
  return Math.max(1, Math.min(WORK.max, Math.round(bp.cells.filter(c => c.b !== AIR && !(bp.book && c.b === MIZU)).length / WORK.per)));
}

/** 必要なブロックの数と、だいくさんの数 */
export function blueprintCost(bp: Blueprint): Items {
  const out: Items = {};
  for (const c of bp.cells) {
    const def = BLOCK_BY_ID[c.b];
    // そのままでは手に入らない物（くさの生えた土・せきたんの石）は、こわして出る物で数える。水は数えない
    const key = def?.drop?.key ?? def?.key;
    if (key && key !== 'mizu') out[key] = (out[key] ?? 0) + 1;
  }
  if (bp.big || bp.book) for (const k of Object.keys(out)) out[k] = Math.ceil(out[k] / BIG_SAVE);
  const work = workOf(bp);
  if (work) out.daiku = work;
  return out;
}

/** 向き（0〜3 = 90度ずつ）を付けて島の座標に直す */
export function placeCells(bp: Blueprint, ax: number, ay: number, az: number, rot: number): Cell[] {
  return bp.cells.map(c => {
    const [x, z] = rot === 1 ? [c.z, -c.x] : rot === 2 ? [-c.x, -c.z] : rot === 3 ? [-c.z, c.x] : [c.x, c.z];
    return { x: ax + x, y: ay + c.y, z: az + z, b: c.b };
  });
}

/** 1マスの書きかえ（もどす・表示の更新に使う） */
export interface Change { i: number; from: number; to: number }

export type BuildResult =
  | { ok: true; changes: Change[]; items: Items }
  | { ok: false; reason: 'outside' | 'missing'; missing?: Items };

/** せっけいずどおりに建てたときの結果。島は書きかえない。can は、その作り方が いま使えるか（さぎょうだい・かまどが島にあるか） */
export function planBuild(w: World, have: Items, bp: Blueprint, ax: number, ay: number, az: number, rot: number, free = false, can: (r: Recipe) => boolean = () => true): BuildResult {
  const cells = placeCells(bp, ax, ay, az, rot);
  if (cells.some(c => !inWorld(c.x, c.y, c.z) || BLOCK_BY_ID[at(w, c.x, c.y, c.z)]?.fixed)) return { ok: false, reason: 'outside' };
  let items = have;
  if (!free) {
    const plan = planCraft(have, blueprintCost(bp), can);
    if (!plan.ok) return { ok: false, reason: 'missing', missing: plan.missing };
    items = plan.items;
  }
  const changes: Change[] = [];
  const back: Items = {};
  for (const c of cells) {
    const i = idx(c.x, c.y, c.z);
    const from = w[i];
    if (from === c.b) continue;
    changes.push({ i, from, to: c.b });
    const def = BLOCK_BY_ID[from];
    if (def && def.shape !== 'liquid') { const d = def.drop ?? { key: def.key, n: 1 }; back[d.key] = (back[d.key] ?? 0) + d.n; }
  }
  // 斜面や浅い海の上でも浮かないように、下を石で支える（石は減らない）
  if (!bp.float && !bp.sea) {
    const stone = bid('ishi');
    const own = new Set(cells.map(c => idx(c.x, c.y, c.z)));
    for (const c of cells) {
      if (c.y !== ay || c.b === AIR) continue;
      for (let y = ay - 1; y >= 1; y--) {
        const i = idx(c.x, y, c.z);
        // 石で埋めるのは空きと草花だけ。下に家の屋根などがあれば、それに乗せる（中の物をこわさない）
        const under = BLOCK_BY_ID[w[i]];
        if ((under && under.shape !== 'cross' && under.shape !== 'liquid') || own.has(i)) break;
        changes.push({ i, from: w[i], to: stone });
      }
    }
  }
  return { ok: true, changes, items: addItems(items, back) };
}

export interface Spot { x: number; y: number; z: number; rot: number }

/** 地面になっている自然のブロック（木と草花は、どけて建てられる） */
const GROUND = new Set(['kusa', 'tsuchi', 'suna', 'ishi', 'yuki', 'ko_nendo', 'ko_sekitan', 'ko_tetsu', 'ko_dou', 'ko_ruri', 'ko_kin', 'iwa', 'kuroishi', 'mikage', 'kokeishi', 'koori', 'kumo', 'sagan', 'kurimu', 'kukki', 'magma'].map(k => BLOCK_BY_KEY.get(k)?.id).filter(n => n !== undefined));
const MIZU = bid('mizu');

/** その柱の地面の高さ（いちばん上の自然のブロック）と、木があるか・人が建てた物があるか */
function columnOf(w: World, x: number, z: number): { ground: number; tree: boolean; built: boolean } {
  let ground = -1;
  let tree = false;
  let built = false;
  for (let y = H - 1; y >= 0; y--) {
    const b = w[idx(x, y, z)];
    if (b === AIR || b === MIZU) continue;
    if (GROUND.has(b)) { ground = y; break; }
    if (BLOCK_BY_ID[b]?.cat === 'shizen') tree = true;
    else built = true;
  }
  return { ground, tree, built };
}

/** 見本の高さを決める: 海の大物は海面、ほかは押した面の上（海の中には沈めない） */
export function spotY(bp: Blueprint, y: number): number {
  return bp.sea ? SEA : Math.max(SEA, y);
}

/**
 * せっけいずの、はじめの置き場所をさがす。near（いま見ている所）に近くて平らで、建てた物に重ならない所。
 * 橋は、はしが陸で、まんなかが海の所。見つからなければ null。
 */
export function findSpot(w: World, bp: Blueprint, rot: number, near: readonly [number, number]): Spot | null {
  const cols = Array.from({ length: W * D }, (_, i) => columnOf(w, Math.floor(i / D), i % D));
  let best: Spot | null = null;
  let score = Infinity;
  for (const r of bp.float ? [0, 1] : [rot]) {
    // 足もとの広がり（同じ柱のマスは1つにまとめる）
    const foot = [...new Map(placeCells(bp, 0, 0, 0, r).map(c => [`${c.x},${c.z}`, c])).values()];
    const along = (c: Cell) => (r % 2 === 0 ? c.x : c.z);
    const lo = Math.min(...foot.map(along));
    const hi = Math.max(...foot.map(along));
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      let s = Math.hypot(x - near[0], z - near[1]);
      if (s >= score) continue;
      let top = -1;
      let low = H;
      let ok = true;
      let wet = 0;
      let loDry = true;
      let hiDry = true;
      for (const c of foot) {
        const cx = x + c.x;
        const cz = z + c.z;
        if (cx < 1 || cz < 1 || cx >= W - 1 || cz >= D - 1) { ok = false; break; }
        const col = cols[cx * D + cz];
        if (col.built) { ok = false; break; }
        if (col.tree) s += bp.float ? 0.5 : 1.2;
        const dry = col.ground >= SEA - 1;
        if (bp.sea) {
          // 海の大物: 体がつかる深さの海
          if (dry || col.tree || col.ground > SEA - 4) { ok = false; break; }
          continue;
        }
        if (bp.float) {
          // 片方のはしは陸。もう片方も陸ならいちばん良いが、広い海なら途中まででもよい（つぎの橋でつなぐ）
          if (!dry) wet++;
          if (along(c) === lo) loDry &&= dry;
          else if (along(c) === hi) hiDry &&= dry;
          else continue;
          if (!dry) continue;
        } else if (!dry) s += 1.5; // 海にはみ出す所は、石の土台で支える
        top = Math.max(top, col.ground);
        low = Math.min(low, Math.max(col.ground, SEA - 1));
      }
      if (bp.float && ok) {
        if (!loDry && !hiDry) ok = false;
        else if (!loDry || !hiDry) s += 14;
      }
      if (ok && bp.sea) { score = s; best = { x, y: SEA, z, rot: r }; continue; }
      if (!ok || top < SEA - 1 || top - low > (bp.float ? 1 : 3) || (bp.float && wet < foot.length * 0.4)) continue;
      s += (top - low) * 6;
      if (s >= score || !fitsHeight(bp, top + 1)) continue;
      score = s;
      best = { x, y: Math.max(SEA, top + 1), z, rot: r };
    }
  }
  return best;
}

/** 高さの上限までに収まるか（置く前の見本の色分けに使う） */
export function fitsHeight(bp: Blueprint, ay: number): boolean {
  return bp.cells.every(c => ay + c.y < H);
}
