// 遺跡の部屋は島の地形とは別。門に向かって左右の回廊と、背後の階段に印が一つずつ。
// 門を抜けると下り坂、広間、隠し部屋。解いた印だけを保存し、再開するときに反映する。
import { mulberry32 } from '../../utils/random';
import { READINGS, RUINS, RUNES, clears, foundSecret, seals } from './adventure';
import type { RuinTheme } from './adventure';
import { AIR, bid } from './blocks';
import type { Pit } from './pit';
import type { Land } from './sea';
import { SIZE, idx } from './world';

const RAINBOW = ['iro_aka', 'iro_daidai', 'iro_ki', 'iro_midori', 'iro_mizu', 'iro_ao', 'iro_murasaki'];
const TRIALS = ['bridge', 'maze', 'mine'] as const;

export function createRuin(l: Land, log: Record<string, number>, fight: boolean): Pit {
  const theme = RUINS[l.kind];
  const { wall, floor, trim, lamp } = theme;
  const round = clears(log, l);
  const lit = seals(log, l);
  const rnd = mulberry32(l.seed ^ Math.imul(7117, round + 1));
  const shuffle = <T,>(a: readonly T[]) => {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
  const reading = READINGS[!l.no && !round ? 0 : Math.floor(rnd() * READINGS.length)];
  const mural = shuffle(RUNES);
  const world = new Uint8Array(SIZE);
  const set = (x: number, y: number, z: number, k: string) => { world[idx(x, y, z)] = bid(k); };
  function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, key: string) {
    const id = bid(key);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) world.fill(id, idx(x, y0, z), idx(x, y1, z) + 1);
  }
  function room(x0: number, x1: number, z0: number, z1: number, y: number, height: number) {
    box(x0, x1, y, y + height - 1, z0, z1, 'air');
    box(x0, x1, y - 1, y - 1, z0, z1, floor);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
      if (!edge || rnd() < 0.055) set(x, y - 1, z, trim);
      const top = y + height - 1;
      if (edge < 2) box(x, x, top - (1 - edge), top, z, z, edge ? trim : wall);
      else if (rnd() < 0.06) set(x, top + 1, z, 'hikari_b');
    }
  }
  function column(x: number, y: number, z: number, h: number) {
    box(x, x, y, y + h - 1, z, z, trim);
    for (const k of [0, h - 2]) set(x, y + k, z, 'kin_b');
    set(x, y + h - 3, z, 'hikari_b');
    for (const dx of [-1, 1]) set(x + dx, y + h - 1, z, trim);
  }

  box(9, 87, 8, 29, 22, 84, wall);
  room(39, 57, 49, 63, 16, 11);
  // 門の上の絵と、灯りが点々と続く参道
  const gate: number[] = [];
  for (let x = 46; x <= 50; x++) for (let y = 16; y < 20; y++) {
    gate.push(idx(x, y, 48));
    set(x, y, 48, lit === 3 ? 'air' : 'fuin');
  }
  for (const x of [45, 51]) column(x, 16, 49, 6);
  box(44, 52, 20, 20, 49, 49, 'kin_b');
  box(43, 53, 21, 21, 49, 49, trim);
  for (let k = 0; k < 3; k++) set(47 + k, 20, 49, mural[k]);
  for (const z of [51, 55, 59, 62]) {
    for (const x of [46, 50]) set(x, 15, z, 'hikari_b');
    if (z === 55) continue;
    for (const x of [41, 55]) column(x, 16, z, 9);
  }
  for (const x of [43, 53]) for (const z of [51, 60]) {
    box(x - 1, x + 1, 15, 15, z - 1, z + 1, l.kind === 'kazan' ? 'magma' : 'mizu');
    set(x, 15, z, trim);
    set(x, 16, z, lamp);
    if (l.kind === 'kinoko' || l.kind === 'mori' || l.kind === 'sakura' || l.kind === 'momiji') {
      box(x, x, 16, 19, z, z, l.kind === 'kinoko' ? 'kinoko_jiku' : 'maruta');
      const leaves = l.kind === 'kinoko' ? 'kinoko_kasa' : l.kind === 'mori' ? 'happa' : l.kind;
      box(x - 2, x + 2, 20, 20, z - 2, z + 2, leaves);
      box(x - 1, x + 1, 21, 21, z - 1, z + 1, leaves);
      for (const dx of [-2, 2]) set(x + dx, 19, z, 'chochin');
    } else {
      const h = l.kind === 'suishou' || l.kind === 'yuki' ? 4 : 1;
      box(x, x, 16, 15 + h, z, z, trim);
      set(x, 16 + h, z, lamp);
    }
  }

  // 左右の回廊は奥行き・曲がり方向・試練の形を別々に決める。
  // 外装用の乱数と切り分けて、飾りを増やしても通路は変わらないようにする。
  const layout = mulberry32(l.seed ^ Math.imul(17393, round + 1) ^ Math.imul(l.no, 883));
  const roll = (n: number) => Math.floor(layout() * n);
  const trials = shuffle([theme.trial, shuffle(TRIALS.filter(t => t !== theme.trial))[0]]);
  const pedestals: number[] = [];
  function wing(side: number, trial: RuinTheme['trial']) {
    // 奥に折れる場合は、閉じた門の向こうの隠し部屋との間に岩を残す。
    const dir = roll(2) ? 1 : -1;
    const x = 48 + side * (dir < 0 ? 27 + roll(6) : 19 + roll(13));
    const mouth = dir < 0 ? 47 + roll(10) : 51 + roll(13);
    const zAt = (n: number) => mouth + n * dir;
    const len = 11 + roll(5);
    const bend = 48 + side * (11 + roll(Math.abs(x-48)-17));
    function corridor(a: number, b: number, z: number) {
      const lo = Math.min(a,b), hi = Math.max(a,b);
      box(lo,hi,16,20,z-1,z+1,'air');
      box(lo,hi,15,15,z-1,z+1,floor);
      for (let i = lo; i <= hi; i += 4) set(i,15,z,'hikari_b');
    }
    corridor(48 + side*10, bend, 55);
    box(bend-1,bend+1,16,20,Math.min(mouth,55)-1,Math.max(mouth,55)+1,'air');
    box(bend-1,bend+1,15,15,Math.min(mouth,55)-1,Math.max(mouth,55)+1,trim);
    set(bend,15,mouth,'hikari_b');
    corridor(bend, x, mouth);
    room(x - 5, x + 5, Math.min(zAt(-3),zAt(len+3)), Math.max(zAt(-3),zAt(len+3)), 16, 8);
    for (const z of [-2, 0, 5, len-1].map(zAt)) for (const a of [-4, 4]) {
      set(x + a, 20, z, 'hikari_b');
      set(x + a, 16, z, lamp);
    }
    if (trial === 'bridge') {
      // 水や溶岩と同じ高さの飛び石。落ちても1段で戻れる
      const waves = 1 + roll(3);
      for (let k = 2; k <= len-3; k++) {
        const z = zAt(k);
        const a = x + side * Math.round(2 * Math.sin(Math.PI * waves * (k-2)/(len-5)));
        box(x-5,x+5,15,15,z,z,l.kind === 'kazan' ? 'yogan' : 'mizu');
        box(a-1,a+1,15,15,z,z,l.kind === 'sora' ? RAINBOW[(k-2)%7] : trim);
        if (k % 2 === 0) set(a,15,z,'hikari_b');
      }
    } else if (trial === 'maze') {
      // 両側から交互にせり出す壁。小窓から奥の灯りが見える
      let d = roll(2) ? 1 : -1;
      for (let row = 2; row <= len-3; row += 3) {
        const z = zAt(row);
        const end = 1 + roll(3);
        d *= -1;
        for (let k = -5; k <= end; k++) box(x + k * d, x + k * d, 16, 20, z, z, trim);
        set(x, 17, z, 'glass_ao');
        set(x + d * end, 18, z, 'hikari_b');
      }
    } else {
      // 鉱山では金色のひびのある所だけを掘り進める
      for (let row = 3; row <= len-3; row += 4) {
        const z = zAt(row), d = roll(7)-3;
        box(x - 5, x + 5, 16, 20, z, z, wall);
        set(x + d, 18, z, 'hikari_b');
        box(x + d - 1, x + d + 1, 16, 17, z, z, 'cracked');
        for (const a of [-4, 4]) set(x + a, 17, z, 'ko_kin');
      }
    }
    const px = x + roll(5) - 2;
    set(px, 16, zAt(len), 'kin_b');
    pedestals.push(idx(px, 17, zAt(len)));
  }
  wing(-1, trials[0]);
  wing(1, trials[1]);

  // 背後は段々の祭壇。入口側から印を直接押せない距離をとる
  const rear = 44 + roll(9), depth = 70 + roll(11);
  room(39, 57, 64, depth+1, 16, 11);
  for (let k = 0; k < 4; k++) {
    const z = 64 + Math.floor(k * (depth-65)/4);
    const mid = 48 + Math.round((rear-48)*(k+1)/4);
    box(mid-3,mid+3,16,16+k,z,depth+1,k % 2 ? trim : floor);
    for (const x of [mid-3,mid+3]) set(x,17+k,z,lamp);
    set(mid,16+k,z,'hikari_b');
  }
  set(rear,20,depth,'kin_b');
  pedestals.push(idx(rear,21,depth));
  const keys = shuffle(pedestals);
  keys.forEach((i, k) => { world[i] = bid(k < lit ? 'hikari_b' : mural[reading.order[k]]); });

  // 奥の広間と、宝箱へ続く階段
  room(37, 59, 26, 43, 12, 13);
  for (let k = 0; k < 4; k++) {
    box(46, 50, 16 - k, 20, 47 - k, 47 - k, 'air');
    box(46, 50, 15 - k, 15 - k, 47 - k, 47 - k, trim);
    for (const x of [46, 50]) set(x, 15 - k, 47 - k, 'hikari_b');
  }
  for (const x of [39, 57]) for (const z of [28, 33, 40]) column(x, 12, z, 11);
  for (let k = 0; k <= 2; k++) {
    box(43 + k, 53 - k, 12 + k, 12 + k, 26, 31 - k, k === 2 ? 'kin_b' : trim);
    for (const x of [43 + k, 53 - k]) set(x, 13 + k, 31 - k, 'toro');
  }
  set(48, 15, 28, 'takara');
  // 島ごとの宝殿。中央は番人が動き回れるようにあけておく
  if (l.kind === 'minami') {
    // 沈んだ船のマストと、風をはらんだ帆
    box(48, 48, 15, 23, 26, 26, 'maruta');
    box(42, 54, 22, 22, 27, 27, 'maruta');
    for (let k = 0; k < 5; k++) {
      const z = [27, 28, 29, 29, 28][k];
      for (let i = -5; i <= 5; i++) set(48 + i, 21 - k, z, i % 2 ? 'iro_aka' : 'shinju_b');
    }
    for (const x of [41, 55]) {
      box(x - 2, x + 2, 11, 11, 29, 32, 'mizu');
      for (const d of [-1, 1]) set(x + d, 12, 30, d === 1 ? 'sango' : 'sango_ao');
      set(x, 12, 31, 'kurage');
    }
  } else if (l.kind === 'sora') {
    // 虹をくぐって宝箱へ
    for (let i = -8; i <= 8; i++) {
      const h = Math.round(Math.sqrt(64 - i * i));
      for (const [k, color] of RAINBOW.entries()) set(48 + i, 16 + h - k, 31, color);
    }
    for (const x of [40, 56]) box(x - 2, x + 2, 12, 15, 30, 32, 'kumo');
  } else if (l.kind === 'momiji' || l.kind === 'sakura') {
    for (const z of [29, 33]) {
      for (const x of [44, 52]) {
        box(x, x, 12, 20, z, z, 'shuiro');
        set(x, 13, z, 'kuroita');
        set(x, 18, z + 1, 'chochin');
      }
      box(43, 53, 19, 19, z, z, 'shuiro');
      box(42, 54, 21, 21, z, z, 'kuroita');
      box(41, 55, 22, 22, z, z, l.kind);
      set(48, 20, z, 'kin_b');
    }
  } else if (l.kind === 'iseki' || l.kind === 'home') {
    // 星の羅針盤と、止まった時計
    for (const x of [43, 53]) column(x, 12, 27, 10);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const r = i * i + j * j;
      if (r >= 8 && r <= 12) set(48 + i, 19 + j, 26, i * j ? 'kin_b' : 'hikari_b');
      if (l.kind === 'home' ? Math.abs(i * j) <= 1 && r < 8 : (!i && j >= 0) || (i === -j && i > 0 && i < 3))
        set(48 + i, 19 + j, 27, !i && !j ? trim : 'hikari_b');
    }
  } else for (const x of [41, 55]) {
    if (l.kind === 'kazan') {
      box(x - 1, x + 1, 12, 24, 27, 27, 'yogan');
      box(x - 2, x + 2, 11, 11, 26, 32, 'yogan');
      box(x - 2, x + 2, 11, 11, 33, 33, 'magma');
    } else if (l.kind === 'sabaku') {
      for (let k = 0; k < 4; k++) box(x - 3 + k, x + 3 - k, 12 + k, 12 + k, 26 + k, 32 - k, k === 3 ? 'kin_b' : 'sagan');
      set(x, 16, 29, 'hikari_b');
    } else if (l.kind === 'yuki' || l.kind === 'suishou') {
      const crystal = l.kind === 'yuki' ? 'koori' : 'suishou_b';
      for (const d of [-2, 0, 2]) {
        const h = d === 0 ? 18 : 15;
        box(x + d, x + d, 12, h, 30, 30, crystal);
        set(x + d, h + 1, 30, 'suishou');
        box(x + d, x + d, h + 3, 24, 31, 31, crystal);
        set(x + d, h + 3, 31, 'hikari_b');
      }
    } else {
      const stem = l.kind === 'mori' ? 'maruta' : l.kind === 'okashi' ? 'ame' : 'kinoko_jiku';
      const cap = l.kind === 'mori' ? 'happa' : l.kind === 'okashi' ? 'kurimu' : 'kinoko_kasa';
      box(x - 1, x + 1, 12, 18, 28, 30, stem);
      for (let k = 0; k <= 2; k++) box(x - 4 + k, x + 4 - k, 19 + k, 19 + k, 26, 33 - k, cap);
      for (const d of [-3, 0, 3]) set(x + d, 18, 33, lamp);
    }
  }
  // かくし部屋は左右いずれか。宝箱を持ち帰ったあとは空になる
  const dir = rnd() < 0.5 ? -1 : 1;
  const sx = 48 + dir * 17;
  room(sx - 3, sx + 3, 32, 40, 12, 7);
  box(sx - 5 * dir, sx - 5 * dir, 12, 14, 35, 37, 'cracked');
  box(sx - 4 * dir, sx - 4 * dir, 12, 14, 35, 37, 'air');
  for (const z of [33, 39]) set(sx, 12, z, 'hikari_b');
  const secret = idx(sx + dir * 2, 12, 36);
  world[secret] = foundSecret(log, l) ? AIR : bid('takara');

  return {
    floor: 1 + Math.min(4, Math.floor(l.no / 4)), theme, goal: 'relic', world, start: [48, 16, 61], exit: [48, 15, 28],
    stones: [], seal: [], ruin: { mural, reading, keys, gate, secret },
    foes: fight ? [{ kind: theme.guardian, x: 48, y: 12, z: 36, big: true }] : [],
  };
}
