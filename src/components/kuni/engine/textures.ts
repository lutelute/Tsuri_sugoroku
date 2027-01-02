// くにづくり: ブロックの絵（16x16 のドット絵）。画像ファイルは使わず、ここで点を打って作る。
// 色は和モダンの調子（藍・朱・金・和紙）にそろえる。立体の描画（renderer）と、持ち物の小さな絵（icons）の両方で使う。
import { MIX_SLOTS, TILE_NAMES, mixKey } from '../../../game/kuni/blocks';
import type { MixTile, TileName } from '../../../game/kuni/blocks';
import { HUES, PATTERNS, mixOf } from '../../../game/kuni/mix';
import { FISH_COLORS } from '../../../game/kuni/fishArt';
import { FLAG_COLORS, FLAG_H, FLAG_W } from '../../../game/kuni/basics';

export const TILE = 16;

/** 絵の並び（この順に描画側の層へ入る） */
export const TILES: readonly TileName[] = [...TILE_NAMES, ...Array.from({ length: MIX_SLOTS }, (_, k) => mixKey(k) as MixTile)];
export const LAYER: Readonly<Record<TileName, number>> = Object.fromEntries(TILES.map((t, i) => [t, i])) as Record<TileName, number>;

/** 'pal' の絵の色（人・ねこ・舟などの単色の箱に使う。番号 = 点の位置） */
export const PAL = [
  '#e8b98f', '#1a1510', '#c63a26', '#24496e', '#2f7d5b', '#d4a843', '#8a5a9c', '#f4ecd8', '#6b4a2e', '#b8862f',
  '#f2a7b8', '#4a7faf', '#3a3f4a', '#fff7dc', '#ef6a52', '#9aa3ad', '#f6d14a', '#5c3b20', '#7fc6e8', '#58b368',
  // 20〜: 道具の頭（石・鉄・ダイヤ）、鬼の肌（赤・青）、毛、くちばし、かめの甲、けむり
  '#8d929a', '#dfe5ea', '#5fe0e6', '#d0402f', '#3f6fc4', '#f3ead6', '#f09a2e', '#4d7f4a', '#b9a07a', '#2a2438', '#a0673c', '#ffffff',
  // 32〜: おおおにの肌・とらがら
  '#8f2a5a', '#e8b030',
  // 34〜: 釣りの魚の色（番号は FISH_PAL + fishArt の色の番号）
  ...FISH_COLORS,
] as const;
export const FISH_PAL = 34;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/** 1枚の絵に点を打つ道具。乱数は絵ごとに決まった並び（毎回同じ絵になる） */
class Px {
  readonly d = new Uint8Array(TILE * TILE * 4);
  private s: number;
  constructor(seed: number) { this.s = seed * 7919 + 13; }
  rnd(): number {
    this.s = (this.s * 1103515245 + 12345) & 0x7fffffff;
    return (this.s >> 8) % 1000 / 1000;
  }
  set(x: number, y: number, c: string | RGB, k = 1, a = 255): this {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return this;
    const [r, g, b] = typeof c === 'string' ? rgb(c) : c;
    const i = (y * TILE + x) * 4;
    this.d[i] = Math.max(0, Math.min(255, r * k));
    this.d[i + 1] = Math.max(0, Math.min(255, g * k));
    this.d[i + 2] = Math.max(0, Math.min(255, b * k));
    this.d[i + 3] = a;
    return this;
  }
  /** むらのある面 */
  grain(c: string, amt = 0.07, x0 = 0, y0 = 0, x1 = 15, y1 = 15): this {
    const col = rgb(c);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, col, 1 + (Math.floor(this.rnd() * 4) / 3 - 0.5) * 2 * amt);
    return this;
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: string, k = 1): this {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c, k);
    return this;
  }
  /** ちらばる粒 */
  specks(n: number, colors: string[]): this {
    for (let k = 0; k < n; k++) this.set(Math.floor(this.rnd() * 16), Math.floor(this.rnd() * 16), colors[k % colors.length]);
    return this;
  }
  /** 鉱石のかたまり */
  ore(colors: string[]): this {
    for (const [x, y] of [[3, 3], [10, 2], [6, 8], [12, 10], [3, 12], [9, 13]]) {
      this.set(x, y, colors[0]); this.set(x + 1, y, colors[1]); this.set(x, y + 1, colors[1]); this.set(x + 1, y + 1, colors[0]);
      this.set(x + 2, y + 1, colors[2]); this.set(x, y + 2, colors[2]);
    }
    return this;
  }
  /** 文字で描く（. は透明） */
  art(rows: string[], map: Record<string, string>): this {
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (map[ch]) this.set(x, y, map[ch]); }));
    return this;
  }
  /** 透明な所の色をそろえる（小さく見えたときに黒いふちが出ないように） */
  clear(c: string): this {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (this.d[(y * TILE + x) * 4 + 3] === 0) this.set(x, y, c, 1, 0);
    return this;
  }
}

function plain(p: Px, c: string): Px {
  // 色のブロック: 布を張った板のように、ふちをすこし濃く
  p.grain(c, 0.035);
  for (let k = 0; k < 16; k++) { p.set(k, 15, c, 0.8); p.set(15, k, c, 0.85); p.set(k, 0, c, 1.1); p.set(0, k, c, 1.06); }
  return p;
}

const FACE = (hair: string, hairRows: number): ((p: Px) => void) => p => {
  p.rect(0, 0, 15, 15, '#e8b98f');
  p.rect(0, 0, 15, hairRows, hair);
  p.rect(0, 0, 1, 9, hair);
  p.rect(14, 0, 15, 9, hair);
  for (const x of [4, 10]) { p.rect(x, 7, x + 1, 9, '#1a1510'); p.set(x, 7, '#f4ecd8'); }
  p.rect(2, 10, 3, 11, '#ef9a80');
  p.rect(12, 10, 13, 11, '#ef9a80');
  p.rect(6, 12, 9, 12, '#a0402e');
};

/** 横に細い板を並べた壁 */
const boards = (c: string, line: string): ((p: Px) => void) => p => {
  p.grain(c, 0.04);
  for (const y of [3, 7, 11, 15]) p.rect(0, y, 15, y, line);
  for (const [x, y] of [[5, 0], [11, 4], [8, 8], [3, 12]]) p.rect(x, y, x, y + 2, line);
};
/** れんが積み */
const bricks = (c: string, joint: string): ((p: Px) => void) => p => {
  p.rect(0, 0, 15, 15, joint);
  for (let row = 0; row < 4; row++) for (let k = -1; k < 3; k++) {
    const x = k * 8 + (row % 2) * 4;
    const tone = 0.9 + p.rnd() * 0.2;
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 7; dx++) p.set(x + dx, row * 4 + dy, c, tone * (dy === 0 ? 1.12 : 1));
  }
};
/** 波うつ屋根がわら */
const tiled = (c: string): ((p: Px) => void) => p => {
  for (let row = 0; row < 4; row++) for (let x = 0; x < 16; x++) {
    const k = [0.82, 1.08, 1.22, 1][(x + (row % 2) * 2) % 4];
    for (let y = 0; y < 4; y++) p.set(x, row * 4 + y, c, k * (y === 3 ? 0.62 : y === 0 ? 1.12 : 1));
  }
};
/** 色ガラス（1点おきに色を置いて、向こうが透ける） */
const stained = (c: string, edge: string): ((p: Px) => void) => p => {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2 === 0) p.set(x, y, c, 0.9 + p.rnd() * 0.2);
  for (let k = 0; k < 16; k++) { p.set(k, 0, edge); p.set(k, 15, edge, 0.8); p.set(0, k, edge); p.set(15, k, edge, 0.8); }
  p.clear(c);
};
/** 宝石のブロック */
const gem = (c: string, hi: string, lo: string): ((p: Px) => void) => p => {
  p.grain(c, 0.04);
  for (let k = 0; k < 16; k++) { p.set(k, 0, hi); p.set(0, k, hi); p.set(k, 15, lo); p.set(15, k, lo); }
  for (let k = 3; k < 13; k++) { p.set(k, 3, hi); p.set(3, k, hi); p.set(k, 12, lo); p.set(12, k, lo); }
  for (const [x, y] of [[5, 7], [6, 6], [7, 5], [8, 10], [9, 9], [10, 8]]) p.set(x, y, '#ffffff');
};
/** 動物・ようかいの顔: 地の色に、目と口もと */
const beast = (skin: string, eye: string, extra: (p: Px) => void): ((p: Px) => void) => p => {
  p.grain(skin, 0.03);
  for (const x of [3, 11]) { p.rect(x, 6, x + 1, 8, eye); p.set(x, 6, '#ffffff'); }
  extra(p);
};
const oniFace = (skin: string): ((p: Px) => void) => p => {
  p.grain(skin, 0.04);
  p.rect(0, 0, 15, 2, '#1a1510').rect(0, 3, 2, 4, '#1a1510').rect(13, 3, 15, 4, '#1a1510');
  p.rect(2, 5, 6, 5, '#1a1510').rect(9, 5, 13, 5, '#1a1510');
  for (const x of [3, 10]) { p.rect(x, 6, x + 2, 8, '#fff7dc'); p.rect(x + 1, 7, x + 1, 8, '#1a1510'); }
  p.rect(3, 11, 12, 13, '#3a0f12');
  for (const x of [4, 10]) p.rect(x, 10, x + 1, 12, '#fff7dc');
  p.rect(6, 12, 9, 12, '#fff7dc');
};

/** 遺跡の石。離れても形で区別できるように、濃い縁に明るい大きな印 */
function rune(p: Px, edge: string, ink: string, rows: string[]): void {
  plain(p, edge);
  p.grain('#182441', 0.14, 1, 1, 14, 14);
  for (const x of [1, 13]) for (const y of [1, 13]) p.rect(x, y, x + 1, y + 1, '#ffdc88');
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '#') p.set(x + 2, y + 2, ink, y > 7 ? 0.84 : 1);
    if (ch === '*') p.set(x + 2, y + 2, '#fffad4');
  }));
}

const DRAW: Record<(typeof TILE_NAMES)[number], (p: Px) => void> = {
  sun_stone: p => rune(p, '#d66027', '#ff843c', [
    '.....##.....', '.#...##...#.', '..#......#..', '....####....', '...#****#...', '##.#****#.##',
    '##.#****#.##', '...#****#...', '....####....', '..#......#..', '.#...##...#.', '.....##.....',
  ]),
  moon_stone: p => rune(p, '#4b8ddd', '#73deff', [
    '....##......', '..###....*..', '.###....***.', '.##......*..', '###.........', '###.........',
    '###*........', '####*.......', '.####**....#', '.###########', '..#########.', '....#####...',
  ]),
  star_stone: p => rune(p, '#d59b2e', '#ffda50', [
    '.....##.....', '.....##.....', '....#**#....', '....#**#....', '####****####', '.###****###.',
    '..###**###..', '...######...', '...######...', '..###..###..', '..##....##..', '..#......#..',
  ]),
  cracked: p => {
    p.grain('#695967', 0.18);
    p.art(['....x#..........', '.....x#......x#.', '......x#....x#..', '.....x#....x#...', '....x#..xxx#....', '.....xxx#.......', '.....x#.........', '......x#........', '.......x#.......', '....xxx#x#......', '..xx#....x#.....', 'xx#.......x#....', '..........x#....', '.........x#.....', '........x#......', '........x#......'], { x: '#221e36', '#': '#ffd96b' });
  },
  grass_top: p => { p.grain('#6fa04a', 0.09).specks(12, ['#86b85a', '#5b8a3c']); },
  grass_side: p => {
    p.grain('#8a6240', 0.1).specks(8, ['#6e4c30', '#a27a54']);
    for (let x = 0; x < 16; x++) {
      const h = 3 + Math.floor(p.rnd() * 3);
      for (let y = 0; y < h; y++) p.set(x, y, y === h - 1 ? '#4f7c36' : '#6fa04a', 0.95 + p.rnd() * 0.12);
    }
  },
  tsuchi: p => { p.grain('#8a6240', 0.1).specks(12, ['#6e4c30', '#a27a54']); },
  suna: p => { p.grain('#e6d3a0', 0.05).specks(10, ['#d6bf86', '#f2e4bc']); },
  ishi: p => {
    p.grain('#8d929a', 0.06);
    for (const [x, y, n] of [[2, 4, 5], [9, 2, 4], [6, 9, 6], [1, 13, 4], [11, 12, 4]]) for (let k = 0; k < n; k++) p.set(x + k, y, '#747a84');
    for (const [x, y, n] of [[2, 3, 4], [6, 8, 5], [11, 11, 3]]) for (let k = 0; k < n; k++) p.set(x + k, y, '#a4a9b0');
  },
  log_side: p => {
    p.grain('#6e4a2b', 0.07);
    for (let x = 0; x < 16; x += 3) for (let y = 0; y < 16; y++) if (p.rnd() > 0.18) p.set(x + ((y >> 3) & 1), y, '#4c3119');
  },
  log_top: p => {
    p.grain('#c79a62', 0.04);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const r = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (r > 7) p.set(x, y, '#5c3b20');
      else if (Math.floor(r) % 2 === 1) p.set(x, y, '#a87b45');
    }
  },
  happa: p => { p.grain('#3f7d3a', 0.14).specks(26, ['#2c5f2b', '#569a48', '#356e32']).specks(8, ['#23491f']); },
  sakura: p => { p.grain('#f0a9bd', 0.07).specks(26, ['#f9cdd8', '#e28aa4', '#fbe3ea']).specks(6, ['#c96c89']); },
  ita: p => {
    p.grain('#c2935a', 0.04);
    for (const y of [3, 7, 11, 15]) p.rect(0, y, 15, y, '#8f6535');
    for (const [x, y] of [[4, 0], [12, 4], [7, 8], [2, 12]]) p.rect(x, y, x, y + 2, '#9c7040');
    p.specks(8, ['#b08349', '#d3a66d']);
  },
  ishigaki: p => {
    // 大きさのちがう石を組む
    p.rect(0, 0, 15, 15, '#4b515b');
    const stones: [number, number, number, number, string][] = [
      [0, 0, 5, 4, '#8f949c'], [7, 0, 11, 3, '#a2a6ac'], [13, 0, 15, 5, '#7f858f'], [0, 6, 3, 10, '#a2a6ac'], [5, 5, 11, 9, '#878c95'],
      [13, 7, 15, 11, '#989da4'], [0, 12, 6, 15, '#7f858f'], [8, 11, 11, 15, '#9da1a8'], [13, 13, 15, 15, '#8f949c'],
    ];
    for (const [x0, y0, x1, y1, c] of stones) {
      p.grain(c, 0.05, x0, y0, x1, y1);
      p.rect(x0, y0, x1, y0, c, 1.14);
      p.rect(x0, y1, x1, y1, c, 0.84);
    }
  },
  kawara: p => {
    p.rect(0, 0, 15, 15, '#46505e');
    for (let row = 0; row < 4; row++) for (let x = 0; x < 16; x++) {
      const u = (x + (row % 2) * 2) % 4;
      const k = [0.82, 1.08, 1.22, 1][u];
      for (let y = 0; y < 4; y++) p.set(x, row * 4 + y, '#46505e', k * (y === 3 ? 0.62 : y === 0 ? 1.12 : 1));
    }
  },
  shirakabe: p => { p.grain('#efe6d2', 0.02).specks(8, ['#e4d9c0', '#f8f2e4']); p.rect(0, 15, 15, 15, '#ddd0b4'); },
  shoji: p => {
    p.grain('#fbf4e2', 0.015);
    for (const x of [0, 5, 10, 15]) p.rect(x, 0, x, 15, '#6e4a2b');
    for (const y of [0, 5, 10, 15]) p.rect(0, y, 15, y, '#6e4a2b');
    p.rect(0, 12, 15, 15, '#8a6238');
    p.rect(0, 12, 15, 12, '#5c3b20');
  },
  glass: p => {
    p.rect(0, 0, 15, 0, '#d9eef2'); p.rect(0, 15, 15, 15, '#a9cdd6'); p.rect(0, 0, 0, 15, '#d9eef2'); p.rect(15, 0, 15, 15, '#a9cdd6');
    for (const [x, y] of [[3, 6], [4, 5], [5, 4], [6, 3], [4, 7], [5, 6], [6, 5], [10, 12], [11, 11], [12, 10]]) p.set(x, y, '#eef9fb');
    p.clear('#cfe7ec');
  },
  renga: p => {
    p.rect(0, 0, 15, 15, '#d8c4a8');
    for (let row = 0; row < 4; row++) for (let k = -1; k < 3; k++) {
      const x = k * 8 + (row % 2) * 4;
      const tone = 0.92 + p.rnd() * 0.16;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 7; dx++) p.set(x + dx, row * 4 + dy, '#a8503a', tone * (dy === 0 ? 1.1 : 1));
    }
  },
  tatami: p => {
    p.rect(0, 0, 15, 15, '#b9c078');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, '#b9c078', (y % 2 ? 0.93 : 1.04) * ((x + y) % 4 === 0 ? 0.96 : 1));
    p.rect(0, 0, 15, 1, '#24496e'); p.rect(0, 14, 15, 15, '#24496e');
    for (let x = 1; x < 16; x += 4) { p.set(x, 0, '#d4a843'); p.set(x, 15, '#d4a843'); }
  },
  chochin: p => {
    p.rect(0, 0, 15, 15, '#ffdf9a');
    for (let y = 0; y < 16; y++) p.rect(0, y, 15, y, y % 3 === 2 ? '#f0a850' : '#ffe9b4');
    // まんなかに朱の丸
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - 7.5, y - 8) < 3.1) p.set(x, y, '#e34a33');
  },
  sumi: p => { p.grain('#2c2620', 0.08); },
  futon_top: p => {
    p.grain('#c63a26', 0.03);
    p.rect(1, 0, 14, 4, '#f8f2e4'); p.rect(2, 1, 13, 3, '#fffaf0'); p.rect(1, 5, 14, 5, '#f1d893');
    for (const [x, y] of [[4, 8], [10, 8], [7, 11], [3, 13], [11, 13]]) { p.set(x, y, '#f1d893'); p.set(x + 1, y, '#f7c9bd'); p.set(x, y + 1, '#f7c9bd'); }
  },
  futon_side: p => { p.rect(0, 0, 15, 15, '#f4ecd8').rect(0, 12, 15, 13, '#c63a26').rect(0, 14, 15, 15, '#e9dcc0'); },
  tanbo: p => {
    p.grain('#5a4630', 0.07);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (y % 5 !== 0 && p.rnd() > 0.25) p.set(x, y, '#4a7f97', 0.9 + p.rnd() * 0.2);
    for (const [x, y] of [[3, 2], [11, 7], [6, 12]]) p.rect(x, y, x + 2, y, '#a8d4e0');
  },
  ine: p => {
    for (const x of [1, 4, 7, 10, 13]) {
      for (let y = 5; y < 16; y++) p.set(x + (y < 8 ? 1 : 0), y, y < 9 ? '#c9b04a' : '#7da443');
      p.set(x + 2, 6, '#e6c266'); p.set(x + 2, 7, '#d4a843'); p.set(x + 1, 4, '#e6c266'); p.set(x - 1, 9, '#8fb852'); p.set(x, 5, '#e6c266');
    }
    p.clear('#8fae4a');
  },
  take: p => {
    p.grain('#7faf4d', 0.05);
    for (let y = 0; y < 16; y++) { p.set(6, y, '#a6cc6c'); p.set(9, y, '#5d8a36'); }
    for (const y of [4, 12]) p.rect(0, y, 15, y, '#d3e3a0').rect(0, y + 1, 15, y + 1, '#4f7a2e');
  },
  take_ha: p => {
    for (const [x, y, s] of [[2, 4, 1], [13, 7, -1], [2, 11, 1], [13, 1, -1]]) for (let k = 0; k < 4; k++) {
      p.set(x + k * s, y + (k >> 1), '#5f9440'); p.set(x + k * s, y + 1 + (k >> 1), '#7fb558');
    }
    p.clear('#6fa04a');
  },
  shu: p => { p.grain('#cf3f28', 0.04); for (let y = 0; y < 16; y++) { p.set(2, y, '#e8604a'); p.set(13, y, '#a92e1d'); } },
  kin: p => {
    p.grain('#e0b13f', 0.05);
    for (let k = 0; k < 16; k++) { p.set(k, 0, '#fbe9a8'); p.set(0, k, '#fbe9a8'); p.set(k, 15, '#a87a22'); p.set(15, k, '#a87a22'); }
    for (const [x, y] of [[4, 4], [5, 3], [6, 2], [9, 11], [10, 10], [11, 9]]) p.set(x, y, '#fff3c4');
  },
  yuki: p => { p.grain('#f2f6f8', 0.02).specks(8, ['#dbe6ec', '#ffffff']); },
  yuki_side: p => {
    p.grain('#8d929a', 0.06);
    for (let x = 0; x < 16; x++) { const h = 5 + Math.floor(p.rnd() * 4); for (let y = 0; y < h; y++) p.set(x, y, '#f2f6f8', y === h - 1 ? 0.88 : 1); }
  },
  hana: p => {
    p.art([
      '................', '................', '................', '.....ss.........', '....sffs........', '....sffs...yy...', '.....ss...ykky..', '.....g....ykky..',
      '.....g.....yy...', '..g..g.....g....', '..gg.g..g..g....', '...ggg.gg..g.g..', '....gg.g...ggg..', '....ggg....gg...', '.....gg....g....', '.....gg...gg....',
    ], { s: '#ef6a52', f: '#f7e6b8', y: '#f4ecd8', k: '#d4a843', g: '#4f8a3a' });
    p.clear('#6fa04a');
  },
  nae: p => {
    p.art([
      '................', '................', '................', '.......gg.......', '......gGGg......', '.....gGGGGg.....', '....gGGgGGGg....', '...gGGGGGgGGg...',
      '....gGgGGGGg....', '.....gGGgGg.....', '......gGGg......', '.......bb.......', '.......bb.......', '.......bb.......', '.......bb.......', '......bbbb......',
    ], { g: '#2c5f2b', G: '#569a48', b: '#6e4a2b' });
    p.clear('#3f7d3a');
  },
  sakura_nae: p => {
    p.art([
      '................', '................', '................', '.......gg.......', '......gGGg......', '.....gGGGGg.....', '....gGGwGGGg....', '...gGwGGGgGGg...',
      '....gGgGGwGg....', '.....gGGgGg.....', '......gGGg......', '.......bb.......', '.......bb.......', '.......bb.......', '.......bb.......', '......bbbb......',
    ], { g: '#e28aa4', G: '#f6bccb', w: '#fff3f6', b: '#6e4a2b' });
    p.clear('#f0a9bd');
  },
  ikesu: p => {
    p.grain('#2f7fa6', 0.04);
    p.rect(0, 0, 15, 0, '#d9eef2'); p.rect(0, 0, 0, 15, '#d9eef2'); p.rect(15, 0, 15, 15, '#9fc4cf'); p.rect(0, 14, 15, 15, '#e6d3a0');
    p.art([
      '................', '................', '................', '......rrrr......', '..r..rrrrRr.....', '..rrrrrrkrrr....', '..r..rrrrRr.....', '......rrrr......',
      '................', '.........yyy....', '....yy..yykyy...', '.....yyyyyyy....', '....yy..yyy.....', '................', '................', '................',
    ], { r: '#ef6a52', R: '#c63a26', k: '#1a1510', y: '#f1d893' });
    p.set(12, 2, '#d9f2f8'); p.set(13, 6, '#d9f2f8'); p.set(3, 9, '#d9f2f8');
  },
  ko_sekitan: p => { DRAW.ishi(p); p.ore(['#1f2126', '#2e3138', '#14151a']); },
  ko_tetsu: p => { DRAW.ishi(p); p.ore(['#d9a27c', '#efc4a4', '#b0764f']); },
  ko_kin: p => { DRAW.ishi(p); p.ore(['#f1c84a', '#fff0b0', '#c08d22']); },
  nendo: p => { p.grain('#b5735a', 0.05).specks(10, ['#9c5e48', '#cb8c72']); for (const y of [4, 10]) p.rect(2, y, 9, y, '#a0634c'); },
  ishidatami: p => {
    p.rect(0, 0, 15, 15, '#5d636d');
    for (const [x0, y0, x1, y1, c] of [[0, 0, 6, 6, '#a9adb3'], [8, 0, 15, 4, '#999ea6'], [8, 6, 15, 10, '#b0b3b8'], [0, 8, 6, 15, '#9da2a9'], [8, 12, 15, 15, '#a5a9b0']] as [number, number, number, number, string][]) p.grain(c, 0.04, x0, y0, x1, y1);
  },
  noren: p => {
    p.grain('#24496e', 0.04);
    p.rect(0, 0, 15, 1, '#1b3a5b');
    for (const x of [5, 10]) p.rect(x, 5, x, 15, '#0c1f33');
    // 魚の紋
    p.art(['', '', '', '', '', '', '......www.......', '..w..wwwww......', '..wwwwwwkww.....', '..w..wwwww......', '......www.......'], { w: '#f4ecd8', k: '#24496e' });
  },
  tetsu: p => { p.grain('#aab2ba', 0.03); for (let k = 0; k < 16; k++) { p.set(k, 0, '#d5dade'); p.set(k, 15, '#7c858e'); } p.rect(0, 5, 15, 5, '#8f98a1').rect(0, 10, 15, 10, '#8f98a1'); },
  todai: p => {
    p.rect(0, 0, 15, 15, '#fff3c4');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); p.set(x, y, r < 3.5 ? '#ffffff' : r < 6 ? '#fff0b0' : '#ffd878'); }
    p.rect(0, 0, 15, 0, '#7c858e').rect(0, 15, 15, 15, '#7c858e').rect(0, 0, 0, 15, '#7c858e').rect(15, 0, 15, 15, '#7c858e');
  },
  iwa: p => { p.grain('#3a3f4a', 0.12).specks(14, ['#2a2e37', '#4d5461']); },
  iro_aka: p => { plain(p, '#d8442e'); },
  iro_ao: p => { plain(p, '#2f6ea8'); },
  iro_ki: p => { plain(p, '#ecc344'); },
  iro_midori: p => { plain(p, '#3f9463'); },
  iro_momo: p => { plain(p, '#f0a3b6'); },
  iro_kuro: p => { plain(p, '#33302e'); },
  face_a: FACE('#1a1510', 3),
  face_b: p => { FACE('#2b1d14', 4)(p); p.rect(5, 0, 10, 1, '#d4a843'); },
  face_c: p => { FACE('#9aa3ad', 2)(p); p.rect(5, 13, 10, 15, '#d5dade'); },
  face_cat: p => {
    p.rect(0, 0, 15, 15, '#fbf6e8');
    p.rect(0, 0, 6, 5, '#e2954a').rect(11, 0, 15, 4, '#3a3f4a');
    for (const x of [3, 11]) p.rect(x, 6, x + 1, 9, '#1a1510');
    p.rect(7, 10, 8, 10, '#ef6a52'); p.rect(6, 12, 9, 12, '#8a6a58');
  },
  // ----- 地下と自然 -----
  mizu: p => { p.grain('#3f8fbf', 0.05); for (const [x, y, n] of [[1, 3, 5], [9, 6, 5], [3, 11, 6], [12, 13, 3]]) p.rect(x, y, x + n, y, '#8fcbe4'); },
  yogan: p => {
    p.grain('#ff8a1e', 0.08).specks(26, ['#ffc23a', '#ffe06a', '#f0551a']);
    for (const [x, y, n] of [[2, 4, 4], [9, 9, 5], [4, 13, 3]]) p.rect(x, y, x + n, y, '#c9340f');
  },
  kuroishi: p => { p.grain('#43454f', 0.1).specks(10, ['#5a5d69', '#33353e']); for (const [x, y, n] of [[1, 5, 5], [8, 2, 5], [5, 10, 7], [0, 14, 4]]) p.rect(x, y, x + n, y, '#2f313a'); },
  ko_dou: p => { DRAW.ishi(p); p.ore(['#d8733a', '#f0a070', '#6fb09a']); },
  ko_ruri: p => { DRAW.ishi(p); p.ore(['#2f56c8', '#6f92ee', '#1d3a92']); },
  ko_hisui: p => { DRAW.kuroishi(p); p.ore(['#38c47a', '#9af0be', '#1f8a52']); },
  ko_kongou: p => { DRAW.kuroishi(p); p.ore(['#5fe0e6', '#d8fbfb', '#2fa4b4']); },
  ko_hi: p => { DRAW.kuroishi(p); p.ore(['#ff5a4a', '#ffd0a0', '#c42a2a']); },
  kokeishi: p => { DRAW.ishi(p); for (let k = 0; k < 90; k++) { const x = Math.floor(p.rnd() * 16); const y = Math.floor(p.rnd() * 16); if ((x * 7 + y * 5) % 11 < 6) p.set(x, y, '#5f8f4a', 0.85 + p.rnd() * 0.3); } },
  mikage: p => { p.grain('#c7a694', 0.06).specks(34, ['#e6cfc0', '#9c7f72', '#8a8f96', '#d8b8a8']); },
  suishou: p => {
    p.art(['................', '.......w........', '......wcp.......', '......wcp.......', '...w..wccp......', '..wcp.wccp..w...', '..wcp.wccp.wcp..', '..wccpwccp.wcp..', '..wccpwccpwccp..', '...wcpwccpwccp..', '...wcpwccpwcp...', '...wcpwccpwcp...', '....wcwccpcp....', '....wcccccpp....', '.....cccccp.....', '.....pppppp.....'], { w: '#ffffff', c: '#c9a8f4', p: '#8a5fd0' });
    p.clear('#c9a8f4');
  },
  suishou_b: p => { p.grain('#b48cec', 0.05); for (const [x, y, n] of [[1, 2, 6], [6, 6, 7], [2, 10, 5], [9, 12, 5]]) for (let k = 0; k < n; k++) { p.set(x + k, y + (k >> 1), '#f0e4ff'); p.set(x + k, y + 1 + (k >> 1), '#8a5fd0'); } },
  kinoko: p => {
    p.art(['................', '................', '................', '................', '......rrrr......', '....rrwrrrr.....', '...rwrrrrwrr....', '...rrrrwrrrr....', '...rrrrrrrrr....', '.....sttts......', '......ttt....rr.', '......ttt...rwrr', '......ttt...rrrr', '......ttt....tt.', '.....ttts....tt.', '.....tttt....tt.'], { r: '#c8402a', w: '#fff7dc', s: '#d8c4a0', t: '#f4ecd8' });
    p.clear('#c8402a');
  },
  hikari_kinoko: p => {
    p.art(['................', '................', '....cccc........', '...cwcccc.......', '..ccccwccc......', '..cccccccc......', '....dttd........', '.....tt....ccc..', '.....tt...cwccc.', '.....tt...ccccc.', '.....tt....dtd..', '.cc..tt.....t...', 'cwcc.tt.....t...', '.dd..tt.....t...', '.tt..tt....tt...', '.tt.ttt....tt...'], { c: '#5fe8c8', w: '#e6fff6', d: '#2f9e8e', t: '#d8f4e8' });
    p.clear('#5fe8c8');
  },
  kinoko_kasa: p => { p.grain('#c8402a', 0.05); for (const [x, y] of [[2, 2], [10, 3], [6, 8], [12, 11], [2, 12]]) p.rect(x, y, x + 2, y + 2, '#fff1d0'); },
  kinoko_jiku: p => { p.grain('#efe3c8', 0.04); for (const x of [2, 6, 11]) p.rect(x, 0, x, 15, '#d8c7a2'); },
  momiji: p => { p.grain('#d5562a', 0.12).specks(26, ['#e8803a', '#b83a1e', '#f0a83a']).specks(8, ['#8f2a18']); },
  momiji_nae: p => {
    p.art(['................', '................', '................', '.......gg.......', '......gGGg......', '.....gGGwGg.....', '....gGGgGGGg....', '...gGwGGGgGGg...', '....gGgGGGGg....', '.....gGGgGg.....', '......gGGg......', '.......bb.......', '.......bb.......', '.......bb.......', '.......bb.......', '......bbbb......'], { g: '#b83a1e', G: '#e8803a', w: '#f6c25a', b: '#6e4a2b' });
    p.clear('#d5562a');
  },
  kumo: p => { p.grain('#f4f8fc', 0.025); for (const [x, y, n] of [[1, 3, 6], [8, 6, 7], [3, 10, 6], [9, 13, 5]]) p.rect(x, y, Math.min(15, x + n), y, '#d8e6f2').rect(x + 1, y - 1, Math.min(15, x + n - 1), y - 1, '#ffffff'); },
  saboten: p => { p.grain('#3f8a4a', 0.05); for (const x of [1, 5, 10, 14]) p.rect(x, 0, x, 15, '#2c6a38'); for (const [x, y] of [[3, 2], [8, 4], [12, 1], [3, 8], [8, 11], [12, 7], [3, 14], [12, 13]]) p.set(x, y, '#fff7dc'); },
  saboten_top: p => { p.grain('#4f9a56', 0.05).rect(5, 5, 10, 10, '#f2a7b8').rect(7, 7, 8, 8, '#f6d14a'); },
  yashi: p => { p.grain('#3f9a4a', 0.12); for (let k = 0; k < 16; k++) { p.set(k, k, '#7fc85a'); p.set(15 - k, k, '#2f7a3a'); } p.specks(14, ['#58b368', '#2a6a34']); },
  yashi_mi: p => { p.grain('#7a4e2a', 0.1); p.set(6, 6, '#3a2412').set(9, 6, '#3a2412'); p.set(8, 9, '#3a2412'); p.specks(16, ['#8f6034', '#5c3b20']); },
  sango: p => { for (const [x, y0, c] of [[3, 7, '#ef6a7a'], [7, 3, '#f28aa0'], [11, 6, '#ef6a7a']] as const) { p.rect(x, y0, x + 1, 15, c); p.rect(x - 1, y0 + 3, x - 1, y0 + 6, c).rect(x + 2, y0 + 1, x + 2, y0 + 5, c); p.set(x, y0, '#ffd0d8'); } p.clear('#ef6a7a'); },
  kurimu: p => { p.grain('#fff3e6', 0.03); for (const [x, y] of [[2, 3], [9, 2], [5, 8], [12, 10], [3, 13]]) p.rect(x, y, x + 2, y, '#ffe0d0'); p.specks(9, ['#f28aa0', '#7fc6e8', '#f6d14a']); },
  kurimu_side: p => { p.grain('#6b4028', 0.06).rect(0, 0, 15, 5, '#fff3e6'); for (const [x, n] of [[1, 9], [5, 7], [9, 10], [13, 8]]) p.rect(x, 5, x + 1, n, '#fff3e6'); p.rect(0, 0, 15, 0, '#ffffff'); },
  choko: p => { p.rect(0, 0, 15, 15, '#4a2a18'); for (const x of [0, 8]) for (const y of [0, 8]) { p.rect(x + 1, y + 1, x + 6, y + 6, '#6b4028').rect(x + 1, y + 1, x + 6, y + 1, '#8a5a3c').rect(x + 1, y + 1, x + 1, y + 6, '#7a4c30'); } },
  kukki: p => { p.grain('#d9a066', 0.06); for (const [x, y] of [[2, 2], [10, 3], [6, 7], [12, 11], [3, 12]]) p.rect(x, y, x + 1, y + 1, '#5a3420').set(x, y, '#7a4c30'); p.specks(10, ['#e8b880', '#c08a50']); },
  ame: p => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, (x + y) % 8 < 4 ? '#e8465a' : '#fff7f4', (x + y) % 8 === 0 ? 1.12 : 1); },
  konpeito: p => { for (const [x, y, c, d] of [[2, 9, '#f28aa0', '#ffd0d8'], [9, 7, '#7fc6e8', '#d8f0ff'], [6, 12, '#f6d14a', '#fff3b0'], [12, 12, '#a0dc8a', '#e0ffd0']] as const) { p.rect(x, y - 1, x + 1, y + 2, c).rect(x - 1, y, x + 2, y + 1, c); p.set(x, y, d); } p.clear('#f28aa0'); },
  purin_top: p => { p.grain('#7a3a14', 0.05).rect(3, 3, 6, 4, '#a85a28').rect(4, 5, 4, 5, '#c07838'); },
  purin: p => { p.grain('#f6d06a', 0.03).rect(0, 0, 15, 3, '#7a3a14'); for (const [x, n] of [[2, 6], [7, 5], [12, 7]]) p.rect(x, 3, x + 1, n, '#7a3a14'); p.rect(4, 9, 4, 13, '#ffe6a0'); },
  yuki_happa: p => { p.grain('#3f7a5a', 0.1); for (let k = 0; k < 46; k++) p.set(Math.floor(p.rnd() * 16), Math.floor(p.rnd() * 11), k % 3 ? '#f4fbff' : '#d4e8f4'); p.specks(10, ['#2c5c44']); },
  sagan: p => { p.grain('#d9b878', 0.04); for (const y of [4, 9, 14]) p.rect(0, y, 15, y, '#c09a5c'); p.rect(0, 5, 15, 5, '#e8cc92').rect(0, 10, 15, 10, '#e8cc92'); for (const [x, y] of [[4, 0], [11, 5], [6, 10]]) p.rect(x, y, x, y + 3, '#c09a5c'); },
  magma: p => { p.grain('#3a2a2c', 0.1); for (const [x, y, n] of [[1, 4, 5], [6, 5, 4], [10, 3, 5], [3, 11, 4], [7, 12, 6], [12, 9, 3]]) for (let k = 0; k < n; k++) p.set(x + k, y + (k % 3 === 1 ? 1 : 0), k % 2 ? '#ff8a2a' : '#ffc84a'); p.specks(8, ['#d0402f']); },
  face_pengin: p => { p.rect(0, 0, 15, 15, '#24344a').rect(3, 5, 12, 15, '#fbf7f2').rect(6, 4, 9, 5, '#24344a'); for (const x of [4, 10]) p.rect(x, 7, x + 1, 9, '#1a1510').set(x, 7, '#ffffff'); p.rect(6, 10, 9, 11, '#f09a2e').rect(6, 11, 9, 11, '#d07a1a'); p.rect(3, 10, 4, 11, '#f2a7b8').rect(11, 10, 12, 11, '#f2a7b8'); },
  face_kani: p => { p.grain('#d8492e', 0.05).rect(0, 12, 15, 15, '#f2c0a0'); for (const x of [3, 10]) p.rect(x, 3, x + 2, 7, '#fff7dc').rect(x + 1, 4, x + 1, 6, '#1a1510'); p.rect(6, 9, 9, 9, '#7a1f12'); },
  face_tanuki: p => { p.rect(0, 0, 15, 15, '#a0704a').rect(4, 9, 11, 15, '#f3e2c4').rect(1, 5, 6, 9, '#4a3426').rect(9, 5, 14, 9, '#4a3426'); for (const x of [3, 11]) p.rect(x, 6, x + 1, 8, '#1a1510').set(x, 6, '#ffffff'); p.rect(7, 9, 8, 10, '#1a1510').rect(6, 12, 9, 12, '#7a4a34'); },
  koori: p => { p.grain('#a8d8ee', 0.03); for (const [x, y, n] of [[2, 3, 5], [8, 8, 6], [3, 12, 4]]) for (let k = 0; k < n; k++) p.set(x + k, y + (k >> 1), '#e8f8ff'); for (let k = 0; k < 16; k++) { p.set(k, 15, '#7fb8d4'); p.set(15, k, '#8cc4de'); } },
  himawari: p => {
    p.art(['................', '.....yyyyy......', '....yyyyyyy.....', '...yyybbbyyy....', '...yybbbbbyy....', '...yybbbbbyy....', '...yyybbbyyy....', '....yyyyyyy.....', '.....yygyy......', '.......g........', '..gg...g........', '..ggg..g..gg....', '....g..g.ggg....', '.....gggg.......', '.......g........', '.......g........'], { y: '#f6c62e', b: '#6b3f1c', g: '#4f8a3a' });
    p.clear('#6fa04a');
  },
  ajisai: p => {
    p.art(['................', '................', '................', '.....abab.......', '...abababab.....', '..babwbabwba....', '..ababababab....', '..bawbabwbab....', '..ababababab....', '...babababa.....', '..g.gabag.gg....', '.ggg..g..ggg....', '..ggg.g.ggg.....', '....gggg........', '......g.........', '......g.........'], { a: '#6f8fe0', b: '#a08ae6', w: '#f0f0ff', g: '#3f7d3a' });
    p.clear('#6fa04a');
  },
  susuki: p => {
    for (const [x, l] of [[2, 1], [5, 0], [8, 3], [11, 1], [13, 4]]) { for (let y = l + 5; y < 16; y++) p.set(x - (y > 11 ? 0 : 0), y, '#b59a4e'); for (let k = 0; k < 6; k++) { p.set(x + (k < 3 ? 1 : 0), l + k, '#f0e4c0'); p.set(x + (k < 3 ? 2 : 1), l + k + 1, '#dcc99a'); } }
    p.clear('#c9b070');
  },
  kusamura: p => {
    for (const [x, t, d] of [[1, 7, 1], [3, 4, 0], [5, 8, -1], [7, 5, 1], [9, 3, 0], [11, 7, 1], [13, 5, -1], [14, 9, 0]]) for (let y = t; y < 16; y++) p.set(x + (y < t + 3 ? d : 0), y, y < t + 2 ? '#9cc766' : '#5f9440');
    p.clear('#6fa04a');
  },
  kabocha: p => { p.grain('#e0862a', 0.05); for (const x of [0, 4, 8, 12]) p.rect(x, 0, x, 15, '#b8641a'); p.art(['', '', '', '', '...kk....kk.....', '...kkk..kkk.....', '................', '.......kk.......', '................', '..k..k..k..k....', '..kkkkkkkkkk....', '...kk.kk.kk.....'], { k: '#5a2a0a' }); },
  kabocha_top: p => { p.grain('#e0862a', 0.05); for (const k of [0, 4, 8, 12]) { p.rect(k, 0, k, 15, '#c8731f'); p.rect(0, k, 15, k, '#c8731f'); } p.rect(6, 6, 9, 9, '#5f7a34'); },
  suika: p => { p.grain('#3f8a3a', 0.05); for (const x of [1, 5, 9, 13]) for (let y = 0; y < 16; y++) { p.set(x + ((y >> 1) % 2), y, '#1f4a22'); p.set(x + 1 + ((y >> 1) % 2), y, '#1f4a22'); } },
  suika_top: p => { p.grain('#4f9a46', 0.05); p.rect(7, 0, 8, 15, '#2a5f2a').rect(0, 7, 15, 8, '#2a5f2a').rect(6, 6, 9, 9, '#8aa850'); },
  // ----- たてる -----
  takeita: p => { for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) p.set(x, y, '#b9c46a', [0.72, 1, 1.16, 0.94][x % 4]); for (const y of [2, 13]) p.rect(0, y, 15, y + 1, '#6e4a2b'); },
  ishi_renga: bricks('#8d929a', '#5d636d'),
  kuro_renga: bricks('#4a4d59', '#26282f'),
  namako: p => { p.rect(0, 0, 15, 15, '#3c434f'); for (let k = 0; k < 16; k++) for (const d of [0, 1]) { p.set(k, (k + d) % 16, '#f4ecd8'); p.set(k, (15 - k + d + 16) % 16, '#f4ecd8'); } p.rect(0, 0, 15, 0, '#f4ecd8'); },
  hinoki: boards('#e6c694', '#c39a62'),
  kuroita: boards('#4a3a2e', '#2a2019'),
  mikage_m: p => { p.grain('#d6b8a8', 0.03).specks(18, ['#efdccf', '#b2968a']); for (let k = 0; k < 16; k++) { p.set(k, 0, '#efdccf'); p.set(k, 15, '#a88c80'); p.set(15, k, '#a88c80'); } },
  dou: p => { p.grain('#c9713f', 0.05); for (let k = 0; k < 16; k++) { p.set(k, 0, '#eda57c'); p.set(k, 15, '#8f4a26'); } p.rect(0, 7, 15, 7, '#a85a30'); },
  dou_yane: tiled('#5fa58c'),
  akagawara: tiled('#b8482e'),
  aogawara: tiled('#2f5fa0'),
  kayabuki: p => { p.grain('#b59a5c', 0.1); for (let x = 0; x < 16; x += 2) for (let y = 0; y < 16; y++) if (p.rnd() > 0.35) p.set(x, y, '#8f7640'); for (const y of [5, 11]) p.rect(0, y, 15, y, '#7a6233'); },
  hashira: p => { p.grain('#f0e8d8', 0.02); for (const x of [2, 6, 10, 14]) p.rect(x, 0, x, 15, '#d4c8b0'); for (const x of [0, 4, 8, 12]) p.rect(x, 0, x, 15, '#ffffff'); },
  hashigo: p => { for (const x of [1, 2, 13, 14]) p.rect(x, 0, x, 15, x % 2 ? '#c2935a' : '#8f6535'); for (const y of [2, 7, 12]) p.rect(1, y, 14, y + 1, '#c2935a').rect(1, y + 1, 14, y + 1, '#8f6535'); p.clear('#a87b45'); },
  tobira: p => { p.grain('#a87b45', 0.04); for (const x of [0, 15]) p.rect(x, 0, x, 15, '#6e4a2b'); for (const y of [0, 15]) p.rect(0, y, 15, y, '#6e4a2b'); for (const x of [5, 10]) p.rect(x, 1, x, 14, '#8f6535'); p.rect(12, 7, 13, 8, '#d4a843'); },
  mado: p => { for (const x of [0, 1, 7, 8, 14, 15]) p.rect(x, 0, x, 15, '#7a5230'); for (const y of [0, 1, 7, 8, 14, 15]) p.rect(0, y, 15, y, '#7a5230'); for (const [x, y] of [[4, 4], [5, 3], [11, 12], [12, 11]]) p.set(x, y, '#eef9fb'); p.clear('#cfe7ec'); },
  glass_aka: stained('#e0483a', '#f6b0a4'),
  glass_ao: stained('#3f7fd8', '#a8cbf4'),
  glass_ki: stained('#f0c43a', '#fbe9a8'),
  glass_midori: stained('#3fae6a', '#a8e6c0'),
  oni_ishi: p => { bricks('#6e2430', '#2a0f16')(p); p.specks(6, ['#a03a3a', '#3f141c']); },
  // ----- くらし・かざり -----
  dai_top: p => { p.grain('#c79a62', 0.04); for (let k = 0; k < 16; k++) { p.set(k, 0, '#6e4a2b'); p.set(k, 15, '#6e4a2b'); p.set(0, k, '#6e4a2b'); p.set(15, k, '#6e4a2b'); } for (const k of [5, 10]) { p.rect(k, 1, k, 14, '#8f6535'); p.rect(1, k, 14, k, '#8f6535'); } },
  dai_side: p => { DRAW.ita(p); p.rect(0, 0, 15, 2, '#c79a62').rect(0, 3, 15, 3, '#6e4a2b'); p.art(['', '', '', '', '', '..sss....h......', '.s.w.....hhh....', '...w......wh....', '...w.....w......', '...w....w.......', '...w...w........', '...w............'], { s: '#c3cad0', w: '#6e4a2b', h: '#9aa3ad' }); },
  kamado_top: p => { DRAW.ishi_renga(p); p.rect(4, 4, 11, 11, '#2c2620').rect(5, 5, 10, 10, '#15110d'); },
  kamado_side: p => { DRAW.ishi_renga(p); p.rect(3, 5, 12, 15, '#2c2620'); p.art(['', '', '', '', '', '', '', '........o.......', '.....o..oo......', '.....oo.oyo.....', '....ooyooyo.....', '....oyyoyyoo....', '....oyyyyyyo....', '....oywyywyo....', '....oywwwwyo....', '....yywwwwyy....'], { o: '#f0651e', y: '#ffb02e', w: '#fff0a0' }); },
  hi: p => { p.grain('#ffb43a', 0.08).specks(30, ['#ffe88a', '#fff6cc', '#ff8a2a']); },
  takara_top: p => { p.grain('#a8602e', 0.05); for (let k = 0; k < 16; k++) for (const e of [0, 1, 14, 15]) { p.set(k, e, '#e6b93c'); p.set(e, k, '#e6b93c'); } },
  takara_side: p => { p.grain('#a8602e', 0.05); for (let k = 0; k < 16; k++) for (const e of [0, 15]) { p.set(k, e, '#e6b93c'); p.set(e, k, '#e6b93c'); } p.rect(0, 6, 15, 7, '#e6b93c').rect(6, 5, 9, 10, '#fff0b0').rect(7, 7, 8, 9, '#6b4a12'); },
  hako: p => { boards('#b98a52', '#7c5730')(p); for (let k = 0; k < 16; k++) for (const e of [0, 15]) { p.set(k, e, '#7c5730'); p.set(e, k, '#7c5730'); } for (let k = 1; k < 15; k++) p.set(k, k, '#7c5730'); },
  andon: p => { p.rect(0, 0, 15, 15, '#ffe9b4'); for (const k of [0, 5, 10, 15]) p.rect(k, 0, k, 15, '#8a5a34').rect(0, k, 15, k, '#8a5a34'); },
  hikari_b: p => { p.rect(0, 0, 15, 15, '#fff2b8'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 5 === 0 || (x - y + 16) % 5 === 0) p.set(x, y, '#ffd45a'); p.rect(5, 5, 10, 10, '#ffffff'); },
  tana: p => { DRAW.ita(p); for (const y of [1, 9]) { p.rect(1, y, 14, y + 5, '#3a2616'); const c = ['#c63a26', '#24496e', '#2f7d5b', '#d4a843', '#8a5a9c', '#efe6d2']; for (let x = 1; x < 15; x += 2) { const t = Math.floor(p.rnd() * 2); p.rect(x, y + t, x + 1, y + 5, c[Math.floor(p.rnd() * c.length)], 0.9 + p.rnd() * 0.2); } } },
  taru: p => { p.grain('#b07a42', 0.05); for (const x of [0, 4, 8, 12]) p.rect(x, 0, x, 15, '#7c5230'); for (const y of [2, 12]) p.rect(0, y, 15, y + 1, '#d3e3a0').rect(0, y + 1, 15, y + 1, '#8fae5a'); },
  taru_top: p => { p.grain('#c79a62', 0.05); for (const x of [4, 9]) p.rect(x, 0, x, 15, '#8f6535'); for (let k = 0; k < 16; k++) for (const e of [0, 15]) { p.set(k, e, '#7c5230'); p.set(e, k, '#7c5230'); } },
  tawara: p => { p.grain('#d8b96a', 0.07); for (let x = 0; x < 16; x += 2) for (let y = 0; y < 16; y++) if (p.rnd() > 0.5) p.set(x, y, '#bf9c4c'); for (const y of [2, 7, 12]) p.rect(0, y, 15, y + 1, '#9c7a34'); },
  taiko: p => { p.rect(0, 0, 15, 15, '#efe3c8'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); if (r > 7.2) p.set(x, y, '#8f2a18'); else if (r > 2 && r < 4.6 && (Math.atan2(y - 7.5, x - 7.5) * 3 + r * 1.6 + 30) % 6.28 < 3.4) p.set(x, y, '#1a1510'); } },
  taiko_side: p => { p.grain('#a8321f', 0.05); for (const y of [1, 14]) for (let x = 0; x < 16; x += 2) p.set(x, y, '#f1d893'); p.rect(0, 0, 15, 0, '#6e1f12').rect(0, 15, 15, 15, '#6e1f12'); },
  furo: p => { p.grain('#e6c694', 0.03); p.rect(2, 2, 13, 13, '#7fc6d8'); for (const [x, y, n] of [[3, 4, 4], [8, 7, 4], [4, 11, 5]]) p.rect(x, y, x + n, y, '#d8f2f6'); },
  byobu: p => { p.grain('#e6be55', 0.05); p.art(['................', '..........ggg...', '........gggggg..', '..........bb....', '.........bb.....', '........bb......', '..ggg..bb.......', '.ggggg.bb.......', '...bbbbb........', '......bb........', '......bb..ww....', '.....bbb.wwww...', 'aaaaaaaaaaaaaaaa', 'aaawaaaawaaaawaa', 'aaaaaaaaaaaaaaaa', 'kkkkkkkkkkkkkkkk'], { g: '#2f7d5b', b: '#5c3b20', a: '#24496e', w: '#f4ecd8', k: '#1a1510' }); },
  hanabi: p => { p.rect(0, 0, 15, 15, '#24304e'); for (const [x, y, c] of [[4, 4, '#ff8a6a'], [11, 6, '#ffe06a'], [6, 11, '#8fe0ff']] as const) for (let a = 0; a < 8; a++) for (const r of [1, 2, 3]) p.set(Math.round(x + Math.cos((a * Math.PI) / 4) * r), Math.round(y + Math.sin((a * Math.PI) / 4) * r), c); p.rect(0, 0, 15, 0, '#d4a843').rect(0, 15, 15, 15, '#d4a843'); },
  mochi: p => { p.grain('#fbf7ee', 0.012); p.rect(0, 15, 15, 15, '#e4dccb'); },
  matsuba: p => { for (const [x, y] of [[4, 6], [11, 4], [8, 9]]) for (const [dx, dy] of [[-3, -1], [-2, -3], [0, -4], [2, -3], [3, -1], [-3, 1], [3, 1]]) for (let k = 0; k <= 3; k++) p.set(Math.round(x + (dx * k) / 3), Math.round(y + (dy * k) / 3), k > 1 ? '#5f9440' : '#2f6a30'); p.rect(7, 9, 8, 15, '#6e4a2b'); p.clear('#4f8a3a'); },
  trophy: p => { p.rect(0, 0, 15, 15, '#3a1a24'); oniFace('#d0402f')(p); for (let k = 0; k < 16; k++) for (const e of [0, 15]) { p.set(k, e, '#e6b93c'); p.set(e, k, '#e6b93c'); } },
  ruri_b: gem('#2f56c8', '#7f9ef2', '#1a3484'),
  hisui_b: gem('#38b878', '#a2efc4', '#1c7a4a'),
  kongou_b: gem('#5fd8e0', '#d8fbfb', '#2f98a8'),
  iro_shiro: p => { plain(p, '#f4f0e6'); },
  iro_mizu: p => { plain(p, '#7fc6e8'); },
  iro_daidai: p => { plain(p, '#ee8a2e'); },
  iro_murasaki: p => { plain(p, '#8a5aac'); },
  iro_cha: p => { plain(p, '#8a5a34'); },
  iro_hai: p => { plain(p, '#8f959e'); },
  // ----- 生きもの・ようかい -----
  face_tori: beast('#fbf7ee', '#1a1510', p => { p.rect(5, 9, 10, 11, '#f09a2e').rect(6, 12, 9, 14, '#d0402f').rect(5, 0, 10, 2, '#d0402f'); }),
  face_ushi: beast('#f4ecd8', '#1a1510', p => { p.rect(0, 0, 5, 5, '#3a3432').rect(11, 0, 15, 4, '#3a3432'); p.rect(3, 10, 12, 15, '#f2b8b0').rect(5, 12, 6, 13, '#8a5a50').rect(9, 12, 10, 13, '#8a5a50'); }),
  face_hitsuji: beast('#e8cfae', '#1a1510', p => { p.rect(0, 0, 15, 4, '#fbf7ee').rect(0, 5, 1, 9, '#fbf7ee').rect(14, 5, 15, 9, '#fbf7ee').rect(6, 11, 9, 12, '#c08a78'); }),
  face_shika: beast('#b9804a', '#1a1510', p => { p.rect(4, 10, 11, 15, '#efe0c4').rect(6, 10, 9, 11, '#2a1a10').rect(6, 0, 9, 3, '#a06a38'); }),
  face_usagi: beast('#fbf7f2', '#b8283a', p => { p.rect(7, 10, 8, 10, '#ef8a9a').rect(6, 12, 9, 12, '#c9b8b0'); }),
  face_kasa: p => { p.grain('#7a4a9c', 0.05); for (const x of [0, 5, 10, 15]) p.rect(x, 0, x, 15, '#5a3278'); p.rect(4, 3, 11, 9, '#fff7dc').rect(3, 4, 12, 8, '#fff7dc').rect(7, 5, 9, 8, '#1a1510').set(7, 5, '#ffffff'); p.rect(5, 11, 10, 12, '#3a0f12').rect(6, 12, 9, 15, '#ef6a7a'); },
  face_chochin: p => { p.rect(0, 0, 15, 15, '#ffb85a'); for (let y = 2; y < 16; y += 3) p.rect(0, y, 15, y, '#e8803a'); for (const x of [3, 10]) p.rect(x, 4, x + 2, 7, '#fff7dc').rect(x + 1, 5, x + 1, 7, '#1a1510'); p.rect(2, 10, 13, 12, '#5a1a12').rect(6, 11, 9, 15, '#ef5a6a'); for (const x of [3, 11]) p.rect(x, 10, x + 1, 11, '#fff7dc'); },
  face_oni: oniFace('#d0402f'),
  face_oni_ao: oniFace('#3f6fc4'),
  face_ooni: p => { oniFace('#8f2a5a')(p); p.rect(6, 3, 9, 4, '#ffe06a'); },
  face_kame: p => { p.grain('#7fa05a', 0.04); for (const x of [3, 10]) p.rect(x, 6, x + 2, 7, '#1a1510'); p.rect(2, 4, 6, 4, '#fbf7ee').rect(9, 4, 13, 4, '#fbf7ee'); p.rect(4, 10, 11, 13, '#fbf7ee').rect(6, 14, 9, 15, '#fbf7ee').rect(6, 10, 9, 10, '#5a3a2a'); },
  hibi: p => { p.clear('#000000'); },
  // ----- むげんの あな -----
  hoshi_ishi: p => { p.art(['................', '.......y........', '.......yy.......', '......wyy.......', '......wyyo......', '..y..wwyyo..y...', '..yy.wyyyo.yy...', '..wyywyyyyyyo...', '..wyyyyyyyyyo...', '...wyyyyyyyo....', '...wyyyyyyyo....', '....wyyyyyo.....', '...bwyyyyyob....', '..bbwyyoyyobb...', '.bbbwyoooyobbb..', '.bbbbbbbbbbbbb..'], { y: '#ffe06a', w: '#fffbd8', o: '#e09a2a', b: '#4a4f62' }); p.clear('#ffe06a'); },
  fuin: p => { p.grain('#2b2150', 0.08); for (let k = 0; k < 16; k++) { p.set(k, 0, '#8a6ae0'); p.set(k, 15, '#8a6ae0'); p.set(0, k, '#8a6ae0'); p.set(15, k, '#8a6ae0'); } for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d > 4.6 && d < 5.8) p.set(x, y, '#d8b8ff'); } p.art(['', '', '', '.......r........', '.....rrrrr......', '.......r........', '....rrrrrrr.....', '.....r.r.r......', '....rr.r.rr.....', '.......r........', '......rrr.......'], { r: '#ffe06a' }); },
  face_hitodama: p => { p.grain('#7fd0f4', 0.06); p.rect(0, 0, 15, 3, '#c8f0ff').rect(2, 4, 13, 14, '#dff6ff'); for (const x of [4, 10]) p.rect(x, 6, x + 1, 9, '#1a2a44').set(x, 6, '#ffffff'); p.rect(6, 11, 9, 13, '#1a2a44'); },
  face_kappa: p => { p.grain('#5aa04a', 0.05); p.rect(0, 0, 15, 3, '#2a3a24').rect(3, 0, 12, 1, '#bfe8f4'); for (const x of [2, 11]) p.rect(x, 5, x + 2, 8, '#fff7dc').rect(x + 1, 6, x + 1, 8, '#1a1510'); p.rect(4, 9, 11, 13, '#f2c23a').rect(4, 11, 11, 11, '#a8761a').rect(6, 10, 6, 10, '#a8761a').rect(9, 10, 9, 10, '#a8761a'); },
  face_kabe: p => { DRAW.ishigaki(p); p.rect(2, 4, 6, 5, '#2a2622').rect(9, 4, 13, 5, '#2a2622'); for (const x of [3, 10]) p.rect(x, 6, x + 2, 8, '#fff7dc').rect(x + 1, 7, x + 1, 8, '#1a1510'); p.rect(4, 11, 11, 12, '#2a2622'); },
  face_gasha: p => { p.grain('#efe8d8', 0.05); for (const x of [2, 9]) p.rect(x, 4, x + 4, 8, '#160f14').rect(x + 1, 5, x + 2, 7, '#c0301e').set(x + 1, 5, '#ffd34a'); p.rect(7, 9, 8, 10, '#160f14'); p.rect(2, 12, 13, 15, '#160f14'); for (let x = 2; x < 14; x += 2) p.rect(x, 12, x, 15, '#efe8d8'); for (const [x, y] of [[4, 1], [5, 2], [11, 0], [10, 1]]) p.set(x, y, '#a89a84'); },
  // ----- うみの そこ -----
  kaisou: p => {
    for (const [x, s] of [[3, 0], [7, 2], [11, 1]] as const) for (let y = 0; y < 16; y++) {
      const q = x + [0, 1, 1, 0, -1, -1][(y + s * 2) % 6];
      p.set(q, y, '#4f9a4a'); p.set(q + 1, y, '#2f6e3c');
      if ((y + s) % 4 === 0) { p.set(q + 2, y, '#7fc05a'); p.set(q + 3, y - 1, '#a4dc74'); }
      if ((y + s) % 4 === 2) { p.set(q - 1, y, '#7fc05a'); p.set(q - 2, y - 1, '#a4dc74'); }
    }
    p.clear('#3f8a44');
  },
  sango_b: p => { p.grain('#f0a08e', 0.05); for (const [x, y] of [[2, 2], [8, 1], [13, 5], [4, 7], [10, 8], [1, 12], [7, 13], [13, 13]]) p.rect(x, y, x + 1, y + 1, '#c8685e').set(x, y, '#a84a48'); p.specks(14, ['#ffd0c0', '#ffbcae']); },
  sango_ao: p => { for (const [x, y0, c] of [[3, 5, '#3f8fd8'], [8, 2, '#5fb8f0'], [12, 7, '#3f8fd8']] as const) { p.rect(x, y0, x, 15, c); for (let k = 0; k < 3; k++) { const y = y0 + 2 + k * 3; p.set(x - 1, y, c); p.set(x - 2, y - 1, c); p.set(x + 1, y + 1, c); p.set(x + 2, y, c); p.set(x - 2, y - 2, '#c8ecff'); p.set(x + 2, y - 1, '#c8ecff'); } p.set(x, y0, '#c8ecff'); } p.clear('#3f8fd8'); },
  kurage: p => { p.grain('#ffd8ec', 0.03); p.rect(0, 0, 15, 2, '#fff4fa'); for (const [x, y] of [[3, 5], [9, 4], [6, 9], [12, 10], [2, 12]]) p.rect(x, y, x + 1, y + 1, '#ffffff'); for (const x of [1, 6, 11]) p.rect(x, 13, x + 2, 15, '#f2a7d0'); },
  shinju_b: p => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p.set(x, y, ['#f6f0f8', '#fbe8f0', '#e8f2fb', '#f4f8ee'][Math.floor((x + y * 2) / 5) % 4], 0.98 + p.rnd() * 0.05); for (let k = 0; k < 16; k++) { p.set(k, 15, '#cdbfd8'); p.set(15, k, '#d8cce2'); } p.rect(3, 2, 6, 3, '#ffffff').rect(2, 4, 3, 5, '#ffffff'); },
  kai: p => { p.grain('#8a6a9c', 0.04); for (const x of [1, 4, 7, 10, 13]) p.rect(x, 0, x, 15, '#6a4a7e').rect(x + 1, 0, x + 1, 15, '#c0a0d4'); for (const y of [4, 10]) p.rect(0, y, 15, y, '#a888bc'); },
  kai_uchi: p => { p.grain('#ffd6e0', 0.03); p.rect(0, 0, 15, 1, '#c0a0d4').rect(0, 14, 15, 15, '#c0a0d4').rect(0, 0, 1, 15, '#c0a0d4').rect(14, 0, 15, 15, '#c0a0d4'); p.rect(4, 5, 11, 10, '#fff4f6'); },
  ryu_kawara: p => { tiled('#2fa89a')(p); for (let x = 0; x < 16; x += 4) p.set(x + 2, 3, '#f0c04a').set(x, 11, '#f0c04a'); },
  flag: p => { p.rect(0, 0, 15, 15, '#f4ecd8'); },
  pal: p => { p.rect(0, 0, 15, 15, '#ff00ff'); PAL.forEach((c, i) => p.set(i % 16, i >> 4, c)); },
};

/** 絵1枚（RGBA） */
export function drawTile(name: TileName): Uint8Array {
  const p = new Px(LAYER[name] + 1);
  // まぜブロックの所は、島を開いたときに drawMix の絵が入る
  if (name in DRAW) DRAW[name as keyof typeof DRAW](p); else p.rect(0, 0, 15, 15, '#c9b8d8');
  return p.d;
}

/** まぜブロックの絵: もよう の式で色を選び、ちから の かざりを重ねる */
export function drawMix(code: string): Uint8Array {
  const p = new Px(3 + [...code].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 9973);
  const m = mixOf(code);
  if (!m) return p.rect(0, 0, 15, 15, '#c9b8d8').d;
  const at = PATTERNS[m.p][1];
  const A = HUES[m.c];
  const B = HUES[m.d];
  const side = m.c === m.d ? A[3] : B[1];
  const cols = [A[1], side, m.c === m.d ? A[2] : B[2], A[3]].map(rgb);
  const rainbow = ['#f0584a', '#f49a2e', '#f2df4a', '#58b368', '#5aa8e8', '#8a6ae0'].map(rgb);
  const soft = m.e === 3;
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const t = at(x, y);
    let c = cols[t];
    if (m.e === 7 && t !== 3) { const r = rainbow[Math.floor(((x + y) / 31) * 6) % 6]; c = c.map((v, k) => v * (t ? 0.25 : 0.45) + r[k] * (t ? 0.75 : 0.55)) as RGB; }
    if (m.e === 11) c = [c[0] * 0.7 + 60, c[1] * 0.55 + 30, c[2] * 0.7 + 90];
    p.set(x, y, c, 1 + (p.rnd() - 0.5) * (soft ? 0.16 : 0.07));
  }
  const frame = (hi: string, mid: string, lo: string) => { for (let k = 0; k < 16; k++) { p.set(k, 0, hi); p.set(0, k, hi); p.set(k, 15, lo); p.set(15, k, lo); } for (let k = 1; k < 15; k++) { p.set(k, 1, mid); p.set(1, k, mid); p.set(k, 14, mid); p.set(14, k, mid); } };
  const twinkle = (list: readonly (readonly [number, number])[], c: string) => { for (const [x, y] of list) { p.set(x, y, '#ffffff'); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.set(x + a, y + b, c); } };
  switch (m.e) {
    case 1: for (let k = 0; k < 7; k++) { p.set(2 + k, 8 - k, '#ffffff'); p.set(3 + k, 8 - k, A[2]); p.set(9 + (k >> 1), 13 - (k >> 1), '#ffffff'); } break;
    case 2: twinkle([[3, 4], [11, 2], [8, 9], [13, 12], [3, 13]], A[2]); break;
    case 3: for (let k = 0; k < 26; k++) p.set(Math.floor(p.rnd() * 16), Math.floor(p.rnd() * 16), A[2]); break;
    case 4: frame('#fff0a8', '#e6b93c', '#a97a1e'); break;
    case 5: for (const [x, y] of [[4, 4], [11, 11]]) for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (Math.hypot(a, b) < 3.2) p.set(x + a, y + b, Math.hypot(a, b) < 1.6 ? '#ffffff' : '#fff6c0'); break;
    case 6: frame('#ffffff', '#c8f0ff', '#7fc0e0'); for (const [x, n] of [[3, 4], [6, 6], [9, 3], [12, 5]]) p.rect(x, 2, x, 1 + n, '#e8faff'); break;
    case 8: for (let x = 0; x < 16; x++) { const n = 4 + ((x * 7) % 5) + (x % 3); for (let k = 0; k < n; k++) p.set(x, 15 - k, k > n - 3 ? '#e0401e' : k > n - 6 ? '#ff9a2e' : '#ffe06a'); } break;
    case 9: twinkle([[2, 3], [7, 6], [12, 3], [4, 11], [11, 12]], '#ffe06a'); for (let k = 0; k < 9; k++) p.set((k * 5 + 2) % 16, (k * 7 + 1) % 16, '#fff6c0'); break;
    case 10: frame('#fff0a8', '#e6b93c', '#a97a1e'); p.art(['', '', '', '....g..g..g.....', '....gg.g.gg.....', '....ggggggg.....', '....grgbgrg.....', '....ggggggg.....'], { g: '#ffe06a', r: '#d83428', b: '#2f56c8' }); break;
    case 11: twinkle([[4, 4], [11, 7], [6, 12]], '#d8a8ff'); break;
    case 12: frame('#fffbd8', '#ffd34a', '#c0801e'); twinkle([[4, 4], [11, 4], [4, 11], [11, 11]], '#ffe06a'); for (const [x, y] of [[7, 6], [8, 6], [6, 7], [7, 7], [8, 7], [9, 7], [6, 8], [7, 8], [8, 8], [9, 8], [7, 9], [8, 9]]) p.set(x, y, '#e34a33'); break;
    default:
  }
  return p.d;
}

/** ほっているときの、ひびの絵（0〜7 段） */
export const CRACKS = 8;
export function drawCrack(step: number): Uint8Array {
  const p = new Px(4);
  const lines = [[8, 8, 1, 0], [8, 8, -1, -1], [8, 8, 0, 1], [8, 8, -1, 1], [8, 8, 1, -1], [8, 8, 0, -1], [8, 8, 1, 1], [8, 8, -1, 0]];
  lines.slice(0, step + 1).forEach(([x, y, dx, dy]) => {
    let [a, b] = [x, y];
    for (let k = 0; k < 3 + step; k++) {
      p.set(a, b, '#14100c');
      if (step > 3) p.set(a + 1, b, '#2a221a');
      a += p.rnd() < 0.75 ? dx : 0;
      b += p.rnd() < 0.75 ? dy : p.rnd() < 0.5 ? 1 : -1;
    }
  });
  return p.clear('#14100c').d;
}

/** 旗の絵。12x8 のドットを、16x16 の上のほうへ引きのばさずに置く（使うのは左上の 12x8 だけ） */
export function drawFlag(flag: string): Uint8Array {
  const p = new Px(1);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const fx = Math.min(FLAG_W - 1, x);
    const fy = Math.min(FLAG_H - 1, y);
    p.set(x, y, FLAG_COLORS[Number(flag[fy * FLAG_W + fx])] ?? FLAG_COLORS[0]);
  }
  return p.d;
}

let cache: Map<TileName, Uint8Array> | null = null;
/** すべての絵（一度だけ作る） */
export function allTiles(): Map<TileName, Uint8Array> {
  cache ??= new Map(TILES.map(t => [t, drawTile(t)]));
  return cache;
}
