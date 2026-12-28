// くにづくり: 大物（おおもの）。島の名物になる大きな作り物を、形の式から組む。中は空で、見える所だけにブロックを使う。
import { Plan } from './plan';
import type { Cell } from './plan';
import type { Blueprint } from './blueprints';

const ball = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number): boolean =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1;

/** だるま: 顔は平らな面に描いて、どこから見ても目が見えるようにする */
function daruma(): Cell[] {
  const p = new Plan();
  const face = (x: number, y: number) => ((x / 3.9) ** 2 + ((y - 7) / 2.9) ** 2) <= 1;
  p.shape(-6, 6, 0, 12, -6, 5, (x, y, z) => {
    if (!ball(x, y, z, 0, 5.4, 0, 6.3, 6.6, 6)) return null;
    if (z > 4) return null;
    return z === 4 && face(x, y) ? 'iro_shiro' : 'iro_aka';
  });
  // 目・まゆ・ひげ
  for (const s of [-1, 1]) {
    for (const y of [7, 8]) p.set(s * 2, y, 4, 'iro_kuro');
    p.set(s, 7, 4, 'iro_shiro');
    for (const x of [1, 2, 3]) p.set(s * x, x === 3 ? 9 : 10, 4, 'iro_kuro');
    for (const [x, y] of [[2, 5], [3, 5], [4, 6]]) p.set(s * x, y, 4, 'iro_kuro');
  }
  p.set(0, 6, 4, 'iro_momo');
  p.set(0, 5, 4, 'iro_aka');
  // おなかの 金の もよう
  for (const [x, y] of [[0, 3], [-1, 2], [0, 2], [1, 2], [0, 1], [-3, 2], [3, 2], [-3, 1], [3, 1]]) p.set(x, y, 4, 'kin_b');
  return p.done();
}

function maneki(): Cell[] {
  const p = new Plan();
  p.fill(-5, 5, 0, 0, -4, 4, 'iro_murasaki');
  for (const x of [-5, 5]) for (const z of [-4, 4]) p.set(x, 0, z, 'kin_b');
  p.shape(-4, 4, 1, 8, -3, 3, (x, y, z) => (ball(x, y, z, 0, 3.6, 0, 4.4, 4.6, 3.7) ? 'iro_shiro' : null));
  p.shape(-4, 4, 7, 14, -3, 3, (x, y, z) => (ball(x, y, z, 0, 10.4, 0, 4.5, 3.9, 3.7) ? (z === 3 ? 'iro_shiro' : x > 1 && y > 10 ? 'iro_daidai' : x < -1 && z < 0 ? 'iro_kuro' : 'iro_shiro') : null));
  for (const s of [-1, 1]) {
    p.fill(Math.min(s * 2, s * 4), Math.max(s * 2, s * 4), 13, 13, 0, 1, 'iro_shiro');
    p.fill(s * 3, s * 3, 14, 14, 0, 1, 'iro_shiro');
    p.set(s * 3, 13, 1, 'iro_momo');
    // 目とひげ
    for (const y of [10, 11]) p.set(s * 2, y, 3, 'iro_kuro');
    p.set(s * 3, 9, 3, 'iro_momo');
  }
  p.set(0, 9, 3, 'iro_momo');
  p.set(0, 8, 3, 'iro_aka');
  // くびの すず
  for (let x = -3; x <= 3; x++) p.set(x, 7, 3, 'iro_aka');
  p.set(0, 6, 3, 'kin_b');
  // あげた手と、小判をだいた手
  p.fill(4, 5, 5, 11, 1, 2, 'iro_shiro');
  p.fill(4, 5, 12, 12, 1, 3, 'iro_shiro');
  p.set(4, 11, 3, 'iro_momo');
  p.set(5, 11, 3, 'iro_momo');
  p.fill(-2, 1, 2, 5, 4, 4, 'kin_b');
  p.fill(-1, 0, 3, 4, 4, 4, 'iro_ki');
  p.fill(-4, -3, 3, 4, 3, 4, 'iro_shiro');
  for (const x of [-3, 3]) p.fill(x - 1, x, 1, 1, 3, 4, 'iro_shiro');
  return p.done();
}

function yukidaruma(): Cell[] {
  const p = new Plan();
  p.shape(-4, 4, 0, 6, -4, 4, (x, y, z) => (ball(x, y, z, 0, 3, 0, 4.5, 4, 4.5) ? 'iro_shiro' : null));
  p.shape(-3, 3, 6, 11, -3, 3, (x, y, z) => (ball(x, y, z, 0, 8.6, 0, 3.5, 3.1, 3.5) ? 'iro_shiro' : null));
  for (const s of [-1, 1]) p.set(s, 9, 3, 'iro_kuro');
  p.fill(0, 0, 8, 8, 3, 5, 'iro_daidai');
  for (const y of [2, 4]) p.set(0, y, 4, 'iro_kuro');
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.hypot(x, z) > 2.4 && Math.hypot(x, z) < 3.7) p.set(x, 6, z, 'iro_mizu');
  p.fill(2, 2, 3, 5, 4, 4, 'iro_mizu');
  // バケツのぼうし・木の うで
  p.fill(-1, 1, 12, 13, -1, 1, 'iro_aka');
  p.fill(-2, 2, 11, 11, -2, 2, 'iro_aka');
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p.set(s * (5 + k), 4 + k, 0, 'maruta');
  return p.done();
}

/** おめでたい たい（お祭りの 山車のように、台に のせる） */
function tai(): Cell[] {
  const p = new Plan();
  p.fill(-6, 6, 0, 0, -2, 2, 'hinoki');
  for (const x of [-4, 4]) p.fill(x, x, 1, 2, 0, 0, 'shuiro');
  p.shape(-7, 7, 1, 11, -2, 2, (x, y, z) => {
    if (!ball(x, y, z, 1, 6, 0, 6.2, 4.3, 2.4)) return null;
    return y < 4 ? 'iro_shiro' : (x + y) % 4 === 0 && x < 3 ? 'iro_momo' : 'iro_aka';
  });
  // しっぽ・せびれ・ひれ
  for (let k = 0; k <= 3; k++) for (const s of [-1, 1]) p.fill(-6 - Math.floor(k * 0.7), -5 - Math.floor(k * 0.7), 6 + s * k, 6 + s * k, 0, 0, 'iro_aka');
  p.fill(-7, -7, 5, 7, 0, 0, 'iro_aka');
  for (let x = -2; x <= 4; x++) p.fill(x, x, 10, x < 3 ? 12 : 11, 0, 0, x % 2 ? 'iro_momo' : 'iro_aka');
  for (const s of [-1, 1]) {
    p.fill(0, 1, 4, 5, s * 3, s * 3, 'iro_momo');
    p.set(4, 7, s * 2, 'iro_shiro');
    p.set(5, 7, s * 2, 'iro_kuro');
    p.set(4, 8, s * 2, 'iro_shiro');
    p.set(5, 8, s * 2, 'iro_shiro');
  }
  p.fill(7, 7, 5, 5, -1, 1, 'iro_shiro');
  return p.done();
}

function fusha(): Cell[] {
  const p = new Plan();
  for (let y = 0; y <= 10; y++) {
    const r = 3.6 - y * 0.13;
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const d = Math.hypot(x, z); if (d <= r && d > r - 1.1) p.set(x, y, z, y < 2 ? 'ishigaki' : y % 5 === 0 ? 'renga' : 'iro_shiro'); }
  }
  p.fill(0, 0, 0, 1, 3, 3, 'air');
  p.set(0, 5, 3, 'mado');
  for (let k = 0; k <= 3; k++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (Math.hypot(x, z) <= 3.6 - k) p.set(x, 11 + k, z, 'akagawara');
  // 4まいの はね
  p.fill(0, 0, 10, 10, 3, 5, 'maruta');
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let k = 1; k <= 7; k++) {
    p.set(dx * k, 10 + dy * k, 5, 'maruta');
    if (k > 1) for (const w of [1, 2]) p.set(dx * k - dy * w, 10 + dy * k + dx * w, 5, (k + w) % 2 ? 'iro_shiro' : 'iro_mizu');
  }
  p.set(0, 10, 5, 'kin_b');
  return p.done();
}

function okame(): Cell[] {
  const p = new Plan();
  p.shape(-6, 6, 1, 7, -5, 5, (x, y, z) => (ball(x, y, z, 0, 1.5, 0, 6.5, 5.6, 5.6) ? (y < 2 ? 'iro_ki' : (x + 60) % 4 === 0 || (z + 60 + (Math.floor((x + 60) / 4) % 2) * 2) % 4 === 0 ? 'iro_cha' : 'iro_midori') : null));
  for (const [x, z] of [[4, 5], [4, -5], [-4, 5], [-4, -5]]) p.fill(x - 1, x + 1, 0, 1, z - 1, z + 1, 'iro_midori');
  // くびと あたま（右むき）
  p.fill(6, 8, 2, 4, -1, 1, 'iro_midori');
  p.shape(8, 12, 3, 7, -2, 2, (x, y, z) => (ball(x, y, z, 9.6, 5, 0, 2.5, 2.3, 2.4) ? 'iro_midori' : null));
  for (const s of [-1, 1]) { p.set(11, 6, s * 2, 'iro_kuro'); p.set(10, 6, s * 2, 'iro_shiro'); }
  p.fill(11, 12, 4, 4, -1, 1, 'iro_ki');
  p.fill(-8, -7, 1, 1, 0, 0, 'iro_midori');
  // せなかの 小さな 松と とりい
  p.set(0, 7, 0, 'tsuchi');
  p.set(0, 8, 0, 'nae');
  return p.done();
}

function kujira(): Cell[] {
  const p = new Plan();
  p.shape(-9, 9, -3, 5, -5, 5, (x, y, z) => {
    const r = x > 0 ? 1 : 1 - (x / -11) * 0.7;
    if (!ball(x, y, z, 0, 0.6, 0, 9.6, 4.6 * r, 5 * r)) return null;
    return y < 0 ? 'iro_shiro' : 'iro_ao';
  });
  // しっぽ
  for (let k = 0; k < 4; k++) p.fill(-9 - Math.min(2, k), -8 - Math.min(2, k), 1 + k, 1 + k, 0, 0, 'iro_ao');
  for (const s of [-1, 1]) { p.fill(-12, -11, 5, 5, Math.min(s, s * 3), Math.max(s, s * 3), 'iro_ao'); p.set(-13, 5, s * 3, 'iro_ao'); p.set(-12, 5, s * 4, 'iro_ao'); }
  p.fill(-11, -10, 4, 5, 0, 0, 'iro_ao');
  for (const s of [-1, 1]) { p.set(6, 1, s * 4, 'iro_kuro'); p.set(6, 2, s * 4, 'iro_shiro'); p.fill(1, 3, -1, -1, s * 5, s * 6, 'iro_ao'); }
  // しお ふき
  for (let y = 6; y <= 9; y++) p.set(3, y, 0, 'iro_mizu');
  for (const [x, y, z] of [[2, 10, 0], [4, 10, 0], [3, 10, 1], [3, 10, -1], [1, 9, 0], [5, 9, 0], [3, 9, 2], [3, 9, -2], [3, 11, 0]]) p.set(x, y, z, 'iro_mizu');
  return p.done();
}

function kisha(): Cell[] {
  const p = new Plan();
  p.fill(-9, 9, 0, 0, -2, 2, 'ishidatami');
  for (const z of [-2, 2]) p.fill(-9, 9, 1, 1, z, z, 'tetsu_b');
  // ボイラー
  p.shape(-2, 7, 2, 8, -3, 3, (x, y, z) => (x >= -2 && x <= 7 && Math.hypot(y - 5, z) <= 2.6 ? (x === 7 ? 'tetsu_b' : x === 0 || x === 4 ? 'kin_b' : 'iro_kuro') : null));
  p.set(8, 5, 0, 'todai');
  p.fill(-2, 7, 2, 2, -2, 2, 'iro_aka');
  p.fill(8, 9, 2, 2, -2, 2, 'iro_aka');
  p.fill(5, 5, 8, 10, 0, 0, 'iro_kuro');
  p.fill(4, 6, 10, 10, -1, 1, 'iro_kuro');
  p.set(1, 8, 0, 'kin_b');
  // 運転台と炭水車
  p.fill(-6, -3, 2, 2, -2, 2, 'iro_aka');
  p.ring(-6, -3, 3, 7, -2, 2, 'iro_kuro');
  for (const z of [-2, 2]) p.fill(-5, -4, 5, 6, z, z, 'mado');
  p.fill(-6, -6, 3, 5, -1, 1, 'air');
  p.fill(-7, -2, 8, 8, -3, 3, 'iro_aka');
  p.ring(-9, -8, 2, 4, -2, 2, 'iro_kuro');
  p.fill(-9, -8, 4, 4, -1, 1, 'ko_sekitan');
  // 車輪
  for (const s of [-3, 3]) for (const cx of [-5, -1, 3, 6]) for (let a = -1; a <= 1; a++) for (let b = 0; b <= 2; b++) p.set(cx + a, 1 + b, s, a === 0 && b === 1 ? 'kin_b' : a !== 0 && b !== 1 ? 'tetsu_b' : 'iro_aka');
  // けむり
  for (const [x, y, r] of [[4, 12, 1.4], [1, 14, 1.9], [-3, 16, 2.4]] as const) p.shape(Math.floor(x - r), Math.ceil(x + r), Math.floor(y - r), Math.ceil(y + r), -3, 3, (a, b, c) => (ball(a, b, c, x, y, 0, r, r, r) ? 'iro_shiro' : null));
  return p.done();
}

function kanransha(): Cell[] {
  const p = new Plan();
  const cy = 11;
  for (const z of [-2, 2]) {
    for (let y = 0; y <= cy; y++) for (const s of [-1, 1]) p.set(Math.round(s * (1 - y / cy) * 6), y, z, 'tetsu_b');
    for (let a = 0; a < 72; a++) { const t = (a / 72) * Math.PI * 2; p.set(Math.round(Math.cos(t) * 8), cy + Math.round(Math.sin(t) * 8), z > 0 ? 1 : -1, a % 6 < 3 ? 'iro_aka' : 'iro_shiro'); }
  }
  for (let k = 0; k < 8; k++) for (let r = 1; r < 8; r++) p.set(Math.round(Math.cos((k * Math.PI) / 4) * r), cy + Math.round(Math.sin((k * Math.PI) / 4) * r), 0, 'saku');
  p.fill(0, 0, cy, cy, -2, 2, 'kin_b');
  const colors = ['iro_ki', 'iro_midori', 'iro_mizu', 'iro_momo', 'iro_daidai', 'iro_murasaki', 'iro_ao', 'iro_aka'];
  colors.forEach((c, k) => {
    const t = (k * Math.PI) / 4;
    const x = Math.round(Math.cos(t) * 9);
    const y = cy + Math.round(Math.sin(t) * 9);
    p.fill(x, x, y, y, 0, 0, 'glass');
    p.set(x, y + 1, 0, c);
    p.set(x, y - 1, 0, c);
  });
  for (let a = 0; a < 8; a++) p.set(Math.round(Math.cos((a * Math.PI) / 4) * 4), cy + Math.round(Math.sin((a * Math.PI) / 4) * 4), 1, 'hikari_b');
  p.fill(-7, 7, 0, 0, -2, 2, 'ishidatami');
  return p.done();
}

function goju(): Cell[] {
  const p = new Plan();
  p.fill(-5, 5, 0, 0, -5, 5, 'ishigaki');
  p.fill(-1, 1, 0, 0, 6, 6, 'ishidatami');
  let y = 1;
  for (let s = 0; s < 5; s++) {
    const r = s < 2 ? 3 : s < 4 ? 2 : 2;
    p.fill(-r, r, y, y, -r, r, 'hinoki');
    p.ring(-r, r, y + 1, y + 2, -r, r, 'shirakabe');
    p.corners(-r, r, y + 1, y + 2, -r, r, 'shuiro');
    for (const [x, z] of [[0, r], [0, -r], [r, 0], [-r, 0]]) { p.set(x, y + 1, z, s === 0 && z === r ? 'air' : 'shuiro'); p.set(x, y + 2, z, s === 0 && z === r ? 'air' : 'shoji'); }
    if (s > 0) p.ring(-r - 1, r + 1, y, y, -r - 1, r + 1, 'saku_aka');
    p.set(0, y + 2, 0, 'chochin');
    p.hip(-r - 2, r + 2, -r - 2, r + 2, y + 3, s === 4 ? 5 : 3);
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.set(a * (r + 2), y + 3, b * (r + 2), 'kawara');
    y += 4;
  }
  // 相輪
  p.set(0, y + 1, 0, 'kin_b');
  for (let k = 2; k <= 6; k++) p.set(0, y + k, 0, k % 2 ? 'saku' : 'kin_b');
  return p.done();
}

function daibutsu(): Cell[] {
  const p = new Plan();
  // 台座（はすの花）
  p.shape(-7, 7, 0, 1, -6, 6, (x, y, z) => (Math.hypot(x / 7.4, z / 6.4) <= 1 - y * 0.08 ? ((x + z + 40) % 3 === 0 ? 'mikage_m' : 'iro_momo') : null));
  const c = 'dou_b';
  // 組んだ足・からだ・うで
  p.shape(-6, 6, 2, 4, -4, 5, (x, y, z) => (ball(x, y, z, 0, 2.4, 0.6, 6.6, 2.3, 4.7) ? c : null));
  p.shape(-4, 4, 4, 11, -3, 3, (x, y, z) => (ball(x, y, z, 0, 6.6, -0.6, 4.5, 5, 3.2) ? c : null));
  for (const s of [-1, 1]) { p.fill(Math.min(s * 5, s * 4), Math.max(s * 5, s * 4), 4, 8, -1, 1, c); p.fill(Math.min(s * 2, s * 4), Math.max(s * 2, s * 4), 4, 5, 2, 3, c); }
  p.fill(-1, 1, 5, 5, 3, 4, 'kin_b');
  // えりの線
  for (const [x, y] of [[-2, 10], [-1, 9], [0, 8], [1, 9], [2, 10]]) p.set(x, y, 3, 'iro_cha');
  // あたま: 顔は平らにして、半分とじた目・鼻・口
  p.shape(-3, 3, 11, 17, -3, 3, (x, y, z) => (z <= 2 && ball(x, y, z, 0, 13.6, -0.4, 3.6, 3.5, 3.5) ? (y >= 16 || (z < 1 && y >= 13) ? 'iro_ao' : c) : null));
  p.fill(-1, 1, 17, 17, -2, 0, 'iro_ao');
  p.set(0, 18, -1, 'iro_ao');
  for (const s of [-1, 1]) { p.set(s * 2, 14, 2, 'iro_kuro'); p.set(s, 14, 2, 'iro_kuro'); p.fill(s * 4, s * 4, 12, 14, 0, 0, c); }
  p.set(0, 13, 3, c);
  p.set(0, 12, 2, 'iro_cha');
  p.set(0, 15, 2, 'kin_b');
  return p.done();
}

function rocket(): Cell[] {
  const p = new Plan();
  p.fill(-5, 7, 0, 0, -5, 5, 'mikage_m');
  p.ring(-5, 7, 0, 0, -5, 5, 'iro_ki');
  for (let y = 3; y <= 21; y++) {
    const r = y < 17 ? 2.5 : 2.5 - (y - 16) * 0.48;
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      const d = Math.hypot(x, z);
      if (d <= r && (d > r - 1.15 || y > 19)) p.set(x, y, z, y >= 17 ? 'iro_aka' : y % 6 === 0 ? 'iro_ao' : 'iro_shiro');
    }
  }
  p.fill(0, 0, 21, 23, 0, 0, 'iro_aka');
  for (const y of [9, 10, 13, 14]) for (const x of [0]) { p.set(x, y, 2, 'glass'); p.set(x, y, -2, 'glass'); }
  // はね
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < 3; k++) for (let y = 1; y <= 7 - k * 2; y++) p.set(dx * (3 + k), y, dz * (3 + k), 'iro_aka');
  // ほのお
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { p.set(x, 2, z, 'tetsu_b'); p.set(x, 1, z, x === 0 && z === 0 ? 'hikari_b' : 'iro_daidai'); }
  // 発射の とう
  for (let y = 1; y <= 18; y++) { for (const z of [-1, 1]) p.set(7, y, z, 'shuiro'); if (y % 3 === 0) p.fill(6, 7, y, y, -1, 1, 'shuiro'); }
  p.fill(4, 6, 15, 15, 0, 0, 'shuiro');
  p.set(7, 19, 0, 'todai');
  p.set(7, 18, 0, 'shuiro');
  return p.done();
}

function akaito(): Cell[] {
  const p = new Plan();
  const at = (y: number) => Math.round(5.6 * Math.exp(-y / 8.2));
  for (let y = 0; y <= 25; y++) {
    const r = at(y);
    const c = Math.floor(y / 4) % 2 ? 'iro_shiro' : 'iro_daidai';
    p.corners(-r, r, y, y, -r, r, c);
    if (r > 0 && y % 3 === 0 && y > 2) p.ring(-r, r, y, y, -r, r, c);
    if (r === 0) p.set(0, y, 0, c);
  }
  p.fill(-3, 3, 11, 11, -3, 3, 'iro_shiro');
  p.ring(-3, 3, 12, 12, -3, 3, 'mado');
  p.ring(-3, 3, 13, 13, -3, 3, 'iro_shiro');
  p.fill(-2, 2, 13, 13, -2, 2, 'iro_shiro');
  p.set(0, 12, 0, 'hikari_b');
  p.fill(0, 0, 26, 28, 0, 0, 'saku_aka');
  p.set(0, 29, 0, 'todai');
  for (const x of [-6, 6]) for (const z of [-6, 6]) p.set(x, 0, z, 'mikage_m');
  return p.done();
}

function ryu(): Cell[] {
  const p = new Plan();
  // くもの上を うねる からだ
  for (let t = 0; t <= 1; t += 0.01) {
    const x = -10 + t * 18;
    const y = 6 + Math.sin(t * Math.PI * 3) * 2.6 + t * 3;
    const z = Math.cos(t * Math.PI * 3) * 2.4;
    const r = 0.7 + Math.min(1, t * 2.4) * 0.75;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) if (Math.hypot(a, b, c) <= r) p.set(Math.round(x) + a, Math.round(y) + b, Math.round(z) + c, b < 0 ? 'iro_ki' : b > 1 || (b === 1 && Math.round(x) % 2 === 0) ? 'kin_b' : 'iro_midori');
  }
  // あたま（右むき）
  const [hx, hy, hz] = [9, 8, -2];
  p.shape(hx - 1, hx + 5, hy - 2, hy + 3, hz - 2, hz + 2, (x, y, z) => (ball(x, y, z, hx + 1.4, hy + 0.6, hz, 3.4, 2.4, 2.3) ? 'iro_midori' : null));
  p.fill(hx + 4, hx + 6, hy, hy, hz - 1, hz + 1, 'iro_midori');
  p.fill(hx + 4, hx + 5, hy - 2, hy - 2, hz - 1, hz + 1, 'iro_midori');
  p.fill(hx + 4, hx + 5, hy - 1, hy - 1, hz, hz, 'iro_aka');
  for (const s of [-1, 1]) {
    p.set(hx + 3, hy + 2, hz + s * 2, 'iro_kuro');
    p.set(hx + 2, hy + 2, hz + s * 2, 'iro_shiro');
    for (let k = 0; k < 4; k++) p.set(hx - k, hy + 3 + (k >> 1) + (k > 0 ? 1 : 0), hz + s * 1, 'kin_b');
    for (let k = 1; k <= 4; k++) p.set(hx + 6 - (k > 2 ? 1 : 0), hy + (k > 2 ? 2 : 1), hz + s * k, 'iro_ki');
  }
  // 玉と 雲の あし
  p.set(hx + 7, hy - 1, hz + 2, 'hikari_b');
  for (const [cx, cz, top] of [[-8, 1, 3], [-2, -1, 3], [4, 1, 5]] as const) {
    p.fill(cx, cx, 0, top, cz, cz, 'iro_shiro');
    p.shape(cx - 3, cx + 3, 0, 2, cz - 2, cz + 2, (x, y, z) => (ball(x, y, z, cx, 0.4, cz, 3.3, 2.2, 2.4) ? 'iro_shiro' : null));
  }
  return p.done();
}

/** くもの おしろ: くもに のった、とんがり屋根が 3つの しろ */
function kumoshiro(): Cell[] {
  const p = new Plan();
  // したの くも
  for (const [cx, cz, r] of [[0, 0, 7.2], [-6, 2, 4.2], [6, 2, 4.2], [0, 6, 4], [-4, -4, 4], [4, -4, 4]]) p.shape(-10, 10, 0, 3, -8, 9, (x, y, z) => (ball(x, y, z, cx, 1.4, cz, r, 2.1, r) ? 'kumo' : null));
  // まんなかの てんしゅ
  p.fill(-3, 3, 4, 10, -3, 3, 'air');
  p.ring(-3, 3, 4, 10, -3, 3, 'iro_shiro');
  p.fill(-3, 3, 3, 3, -3, 3, 'suishou_b');
  p.fill(-1, 1, 4, 6, 3, 3, 'air');
  for (const s of [-1, 1]) { p.set(s * 2, 5, 4, 'andon'); for (const y of [8, 9]) { p.set(s, y, 3, 'glass_ao'); p.set(s * 3, y, 0, 'glass_ao'); } }
  p.ring(-4, 4, 11, 11, -4, 4, 'iro_momo');
  for (let k = 0; k < 6; k++) { const r = 4 - k * 0.75; p.shape(-4, 4, 12 + k, 12 + k, -4, 4, (x, _y, z) => (Math.hypot(x, z) <= r ? 'iro_murasaki' : null)); }
  p.fill(0, 0, 18, 19, 0, 0, 'kin_b');
  // 左右の とう
  for (const s of [-1, 1]) {
    p.shape(s * 6 - 2, s * 6 + 2, 3, 8, 0, 4, (x, _y, z) => { const d = Math.hypot(x - s * 6, z - 2); return d <= 2.3 && d > 1.2 ? 'iro_shiro' : null; });
    p.set(s * 6, 6, 4, 'glass_ao');
    for (let k = 0; k < 4; k++) p.shape(s * 6 - 3, s * 6 + 3, 9 + k, 9 + k, -1, 5, (x, _y, z) => (Math.hypot(x - s * 6, z - 2) <= 3 - k * 0.9 ? 'iro_momo' : null));
    p.set(s * 6, 13, 2, 'kin_b');
  }
  return p.done();
}
/** おかしの いえを そのまま大きくした、2だんの ケーキ */
function keki(): Cell[] {
  const p = new Plan();
  const disc = (r: number, y0: number, y1: number, key: string) => p.shape(-6, 6, y0, y1, -6, 6, (x, _y, z) => (Math.hypot(x, z) <= r ? key : null));
  disc(6.3, 0, 0, 'kukki');
  disc(5.7, 1, 2, 'choko');
  disc(5.7, 3, 3, 'kurimu');
  disc(5.7, 4, 4, 'choko');
  disc(5.9, 5, 5, 'kurimu');
  disc(3.6, 6, 7, 'purin');
  disc(3.8, 8, 8, 'kurimu');
  // クリームの ふちどり・いちご・ろうそく
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; const [x, z] = [Math.round(Math.cos(a) * 5), Math.round(Math.sin(a) * 5)]; p.set(x, 6, z, k % 2 ? 'iro_aka' : 'kurimu'); }
  for (const [x, z] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) { p.fill(x, x, 9, 10, z, z, 'ame'); p.set(x, 11, z, 'andon'); }
  p.set(0, 9, 0, 'iro_aka');
  return p.done();
}

export const BIG_WORKS: readonly Blueprint[] = [
  { id: 'yukidaruma', name: 'おおきな ゆきだるま', desc: 'バケツの ぼうし', ch: 4, cost: 3, big: true, cells: yukidaruma() },
  { id: 'daruma', name: 'おおだるま', desc: 'ねがいが かなう', ch: 5, cost: 4, big: true, cells: daruma() },
  { id: 'maneki', name: 'まねきねこ', desc: 'おきゃくさんを よぶ', ch: 5, cost: 4, big: true, cells: maneki() },
  { id: 'tai', name: 'おめでたい', desc: 'おまつりの たい', ch: 6, cost: 4, big: true, cells: tai() },
  { id: 'fusha', name: 'ふうしゃ', desc: 'かぜの とう', ch: 6, cost: 5, big: true, cells: fusha() },
  { id: 'kujira', name: 'くじら', desc: 'うみに うかぶ', ch: 7, cost: 5, big: true, sea: true, cells: kujira() },
  { id: 'kisha', name: 'きかんしゃ', desc: 'けむりが もくもく', ch: 7, cost: 5, big: true, cells: kisha() },
  { id: 'okame', name: 'おおがめ', desc: 'せなかに きが はえている', ch: 8, cost: 5, big: true, cells: okame() },
  { id: 'kanransha', name: 'かんらんしゃ', desc: 'よるに ひかる', ch: 8, cost: 6, big: true, cells: kanransha() },
  { id: 'goju', name: 'ごじゅうのとう', desc: 'やねが 5つ', ch: 9, cost: 7, big: true, cells: goju() },
  { id: 'daibutsu', name: 'だいぶつ', desc: 'どうで できている', ch: 10, cost: 8, big: true, cells: daibutsu() },
  { id: 'rocket', name: 'ロケット', desc: 'うちゅうへ いけるかも', ch: 10, cost: 8, big: true, cells: rocket() },
  { id: 'akaito', name: 'あかい とう', desc: 'しまで いちばん たかい', ch: 11, cost: 8, big: true, cells: akaito() },
  { id: 'ryu', name: 'りゅう', desc: 'くもの うえを とぶ', ch: 11, cost: 10, big: true, cells: ryu() },
  { id: 'keki', name: 'おおきな ケーキ', desc: 'おかしの しまの そざいで できる', ch: 3, cost: 4, big: true, cells: keki() },
  { id: 'kumoshiro', name: 'くもの おしろ', desc: 'そらの しまの くもで できる', ch: 12, cost: 8, big: true, cells: kumoshiro() },
];
