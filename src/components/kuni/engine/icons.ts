// くにづくり: 持ち物・せっけいずの小さな絵。島と同じドット絵を、ななめ上から見た立体に組む（canvas で一度だけ描いて使い回す）。
import { AIR, BLOCK_BY_ID, BLOCK_BY_KEY, TOOL_KEYS } from '../../../game/kuni/blocks';
import type { BlockDef, TileName } from '../../../game/kuni/blocks';
import type { Blueprint } from '../../../game/kuni/blueprints';
import { TILE, allTiles, drawFlag } from './textures';

const SIN = 0.5;
const COS = 0.866;
const tiles = new Map<string, HTMLCanvasElement>();
const cache = new Map<string, string>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}
function pixels(d: Uint8Array): HTMLCanvasElement {
  const [c, g] = canvas(TILE, TILE);
  const im = g.createImageData(TILE, TILE);
  im.data.set(d);
  g.putImageData(im, 0, 0);
  return c;
}
/** 面の向きの分だけ暗くした絵 */
function shaded(name: TileName, k: number): HTMLCanvasElement {
  const key = `${name}|${k}`;
  let c = tiles.get(key);
  if (!c) {
    c = pixels(allTiles().get(name)!);
    if (k < 1) {
      const g = c.getContext('2d')!;
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(14,18,30,${1 - k})`;
      g.fillRect(0, 0, TILE, TILE);
    }
    tiles.set(key, c);
  }
  return c;
}

type Box = readonly [number, number, number, number, number, number];
/** 箱を1つ。S は1マスの大きさ、(ox, oy) は原点の画面位置。faces は 上・手前（+z）・右（+x）を描くか */
function isoBox(g: CanvasRenderingContext2D, x: number, y: number, z: number, b: Box, top: TileName, side: TileName, S: number, ox: number, oy: number, faces: [boolean, boolean, boolean]): void {
  const u = S / 16;
  const X = (px: number, pz: number) => ox + ((x - z) * 16 + px - pz) * COS * u;
  const Y = (px: number, py: number, pz: number) => oy + ((x + z) * 16 + px + pz) * SIN * u - (y * 16 + py) * u;
  const [x0, y0, z0, x1, y1, z1] = b;
  // となりの面とのすき間が見えないように、ほんの少し大きく描く
  const e = 0.35;
  const put = (t: HTMLCanvasElement, m: [number, number, number, number, number, number], su: number, sv: number, w: number, h: number) => {
    if (w <= 0 || h <= 0) return;
    g.setTransform(...m);
    g.drawImage(t, su, sv, Math.min(w, 16 - su), Math.min(h, 16 - sv), 0, 0, w + e, h + e);
  };
  if (faces[0]) put(shaded(top, 1), [COS * u, SIN * u, -COS * u, SIN * u, X(x0, z0), Y(x0, y1, z0)], x0, z0, x1 - x0, z1 - z0);
  if (faces[1]) put(shaded(side, 0.84), [COS * u, SIN * u, 0, u, X(x0, z1), Y(x0, y1, z1)], x0, Math.max(0, 16 - y1), x1 - x0, y1 - y0);
  if (faces[2]) put(shaded(side, 0.68), [COS * u, -SIN * u, 0, u, X(x1, z1), Y(x1, y1, z1)], 16 - z1, Math.max(0, 16 - y1), z1 - z0, y1 - y0);
}
function isoBlock(g: CanvasRenderingContext2D, d: BlockDef, x: number, y: number, z: number, S: number, ox: number, oy: number, faces: [boolean, boolean, boolean]): void {
  const flat = (t: TileName, lift: number, k = 1) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const cx = ox + (x - z) * COS * S;
    const cy = oy + (x + z + 1) * SIN * S - y * S - lift * S;
    g.drawImage(shaded(t, 1), cx - (S * k) / 2, cy - S * k, S * k, S * k);
  };
  if (d.shape === 'cube' || d.shape === 'liquid') isoBox(g, x, y, z, [0, 0, 0, 16, 16, 16], d.top, d.side, S, ox, oy, faces);
  else if (d.shape === 'cross') flat(d.top, 0, 1.1);
  else {
    for (const p of d.parts ?? []) isoBox(g, x, y, z, p.box, p.top, p.side, S, ox, oy, [true, true, true]);
    if (d.shape === 'fence') for (const [lo, hi] of [[5, 8], [11, 14]] as const) isoBox(g, x, y, z, [0, lo, 7, 16, hi, 9], d.top, d.side, S, ox, oy, [true, true, true]);
    if (d.plant) flat(d.plant.tile, d.plant.y / 16, 1);
  }
}

/** 素材（置けない物）のドット絵 */
const MATERIAL_ART: Record<string, { rows: string[]; map: Record<string, string> }> = {
  nendo: {
    map: { a: '#b5735a', b: '#cb8c72', c: '#8f5540', k: '#4a2a1e' },
    rows: ['................', '................', '................', '......kkkk......', '....kkbbbakk....', '...kbbbbaaaak...', '..kbbbbaaaaaak..', '..kbbaaaaaaacck.', '.kbbaaaaaaaacck.', '.kbaaaaaaaaaccck', '.kaaaaaaaaaccck.', '..kcaaaaacccck..', '...kkccccccckk..', '.....kkkkkkk....', '................', '................'],
  },
  sekitan: {
    map: { a: '#2e3138', b: '#565c68', c: '#17181d', k: '#0a0b0e' },
    rows: ['................', '................', '.......kkkk.....', '.....kkbbaakk...', '....kbbbaaaack..', '...kbbaaaaaaack.', '...kbaaabbaaack.', '..kbaaabbaaaccck', '..kaaaaaaaaaccck', '..kaaaaaaaacccck', '..kcaaaaaaccccck', '...kccaaaccccck.', '....kkccccccck..', '......kkkkkkk...', '................', '................'],
  },
  tetsu: {
    map: { a: '#c3cad0', b: '#eef1f3', c: '#8f98a1', k: '#3a3f4a' },
    rows: ['................', '................', '................', '................', '.....kkkkkkkkk..', '....kbbbbbbbbak.', '...kbbbbbbbbaak.', '..kbbbbbbbbaaak.', '.kaaaaaaaaaaack.', '.kaaaaaaaaaccck.', '.kaaaaaaaacccck.', '.kaaaaaaaaccck..', '.kccccccccckk...', '..kkkkkkkkk.....', '................', '................'],
  },
  nuno: {
    map: { a: '#2f6ea8', b: '#6fa3d0', c: '#1f4d7c', w: '#f4ecd8', k: '#14304e' },
    rows: ['................', '................', '...kkkkkkkkkk...', '..kbbbbbbbbbbk..', '..kbawaaawaabk..', '..kaaaaaaaaaak..', '..kaaawaaawaak..', '..kaaaaaaaaaak..', '..kawaaawaaack..', '..kaaaaaaaaack..', '..kaaawaaawack..', '..kaaaaaaaacck..', '..kccccccccccck.', '...kkkkkkkkkkk..', '................', '................'],
  },
  kami: {
    map: { a: '#fbf6e8', b: '#ffffff', c: '#ddd0b4', k: '#8a7a64', r: '#e34a33' },
    rows: ['................', '...kkkkkkkkk....', '...kbbbbbbbkk...', '...kbaaaaaakck..', '...kaaaaaaakkkk.', '...kaaaaaaaaack.', '...kaaccccaaack.', '...kaaaaaaaaack.', '...kaacccccaack.', '...kaaaaaaaaack.', '...kaaccccaaack.', '...kaaaaaarraak.', '...kaaaaaarraak.', '...kccccccccccck', '....kkkkkkkkkkk.', '................'],
  },
  kin: {
    map: { a: '#e6b93c', b: '#fff0b0', c: '#b8862f', k: '#6b4a12' },
    rows: ['................', '................', '.....kkkkkk.....', '...kkbbbbaakk...', '..kbbaaaaaaaak..', '..kbaakkkkaack..', '.kbaaaaaaaaaack.', '.kbaakkkkkkaack.', '.kaaaaakkaaaack.', '.kaaakkkkkkacck.', '.kaaaaakkaaacck.', '..kaaaakkaacck..', '..kcaaaaaaccck..', '...kkccccccckk..', '.....kkkkkkk....', '................'],
  },
  sakana: {
    map: { a: '#ef6a52', b: '#f9b8aa', c: '#c63a26', w: '#fff7dc', k: '#5a1a12' },
    rows: ['................', '................', '................', '.......kkkk.....', '.kk..kkaaaakk...', '.kakkaaaaaaaakk.', '.kaakaaaaaaawkak', '..kaaaaaaaaawwak', '..kaabbbbbaaaaak', '.kaakbbbbbbbbbk.', '.kakkkcccbbbkk..', '.kk...kkkkkkk...', '................', '................', '................', '................'],
  },
};

/** 同じ形を色ちがいで使う素材 */
const LUMP = ['................', '................', '................', '......kkkk......', '....kkbbaakk....', '...kbbaaaaack...', '..kbbaaaaaacck..', '..kbaaakaaacck..', '..kaaakbkaacck..', '..kaaaakaaacck..', '..kcaaaaaaccck..', '...kcaaaaccck...', '....kkccccckk...', '......kkkkk.....', '................', '................'];
const JEWEL = ['................', '................', '................', '....kkkkkkkk....', '...kwbbabbaak...', '..kwbbaabbaack..', '.kkkkkkkkkkkkkk.', '..kbaawaaaaack..', '...kbaawaaack...', '....kbaaaack....', '.....kbaack.....', '......kack......', '.......kk.......', '................', '................', '................'];
const BAR = MATERIAL_ART.tetsu.rows;
Object.assign(MATERIAL_ART, {
  aradou: { rows: LUMP, map: { a: '#d8733a', b: '#f4ae84', c: '#9c4a22', k: '#4a2210' } },
  aratetsu: { rows: LUMP, map: { a: '#d9a27c', b: '#f6d8c2', c: '#a06a48', k: '#4a3022' } },
  arakin: { rows: LUMP, map: { a: '#f1c84a', b: '#fff3c0', c: '#b8862f', k: '#6b4a12' } },
  hikari: { rows: LUMP, map: { a: '#ff6a5a', b: '#ffe0b0', c: '#c42a2a', k: '#5a1414' } },
  dou: { rows: BAR, map: { a: '#d8834f', b: '#f6b994', c: '#a0562c', k: '#4a2210' } },
  ruri: { rows: JEWEL, map: { a: '#2f56c8', b: '#7f9ef2', c: '#1a3484', w: '#e8eeff', k: '#0e1f52' } },
  hisui: { rows: JEWEL, map: { a: '#38c47a', b: '#a2efc4', c: '#1c7a4a', w: '#f0fff6', k: '#0c3f26' } },
  kongou: { rows: JEWEL, map: { a: '#5fe0e6', b: '#c8f8fa', c: '#2f98a8', w: '#ffffff', k: '#14505c' } },
  tsuno: { map: { a: '#f1d893', b: '#fff7dc', c: '#b8862f', k: '#5c3b20' }, rows: ['................', '...........kk...', '..........kbk...', '.........kbak...', '........kbaak...', '.......kbaack...', '......kbbaack...', '.....kbbaaack...', '....kbbaaacck...', '...kbbaaaacck...', '...kbaaaaacck...', '...kcccccccck...', '....kkkkkkkk....', '................', '................', '................'] },
  kome: { map: { a: '#fbf7ee', b: '#ffffff', c: '#d8cfba', k: '#8a7a64' }, rows: ['................', '................', '......kk........', '.....kbak.kk....', '.....kaakkbak...', '..kk.kackkaak...', '.kbakkkk.kack...', '.kaak.kbkkkk....', '.kackkbak..kk...', '..kk.kaakkkbak..', '..kkkkackbakaak.', '.kbakkkkkaakack.', '.kaak...kackkk..', '.kack....kk.....', '..kk............', '................'] },
  tamago: { map: { a: '#fbf1dc', b: '#ffffff', c: '#e0cda8', k: '#8a7050' }, rows: ['................', '................', '......kkkk......', '.....kbbaak.....', '....kbbaaaak....', '....kbaaaaak....', '...kbbaaaaaak...', '...kbaaaaaaak...', '...kbaaaaaaack..', '...kaaaaaaacck..', '...kaaaaaaacck..', '....kaaaaacck...', '....kcccccck....', '.....kkkkkk.....', '................', '................'] },
  gyunyu: { map: { a: '#ffffff', b: '#8fc6e8', c: '#d8e2ea', k: '#4a5a6a', r: '#e34a33' }, rows: ['................', '.....kkkkkk.....', '.....krrrrk.....', '......kaak......', '......kaak......', '.....kaaaak.....', '....kaaaaaak....', '....kaaaaack....', '....kbbbbbck....', '....kbaaabck....', '....kbaaabck....', '....kbbbbbck....', '....kaaaaack....', '....kcccccck....', '.....kkkkkk.....', '................'] },
  onigiri: { map: { a: '#ffffff', b: '#e8e2d4', n: '#1f2b26', k: '#6a6052', r: '#e34a33' }, rows: ['................', '................', '.......kk.......', '......kaak......', '.....kaaaak.....', '....kaaaaaak....', '....kaarraak....', '...kaaarraaak...', '...kaaaaaaaak...', '..kaaannnnaabk..', '..kaaannnnaabk..', '.kaaaannnnaaabk.', '.kbaaannnnaabbk.', '..kkkknnnnkkkk..', '................', '................'] },
  yakizakana: { map: { a: '#b8743a', b: '#e0a860', c: '#6e3f1c', k: '#3a1f0c', s: '#d8b98a' }, rows: ['................', '................', '.............ss.', '............ss..', '......kkkk.ss...', '.kk.kkbbaakks...', '.kakkbcbacaaakk.', '.kaabbbcaacaakak', '..kaabcbbacaaaak', '.kaakkacaacaakk.', '.kakk.ssaaakk...', '.kk..sskkkk.....', '....ss..........', '...ss...........', '................', '................'] },
  tamagoyaki: { map: { a: '#f6cf4a', b: '#fff0a0', c: '#d89a2a', k: '#7a5212', p: '#f4ecd8' }, rows: ['................', '................', '................', '................', '....kkkkkkkkk...', '...kbbbbbbbakk..', '..kbbaaaaaaakak.', '.kkkkkkkkkkkaak.', '.kaaaacaaaakaak.', '.kaccccccaakack.', '.kaaaaaacaakck..', '.kaacccaaaakk...', '.kkkkkkkkkkk....', 'pppppppppppppp..', '.pppppppppppp...', '................'] },
  kinokojiru: { map: { a: '#8a5a34', b: '#c8402a', w: '#fff7dc', r: '#a8321f', c: '#6e1f12', k: '#2a120c', s: '#e8f0f4' }, rows: ['....s....s......', '.....s....s.....', '....s....s......', '................', '..kkkkkkkkkkkk..', '.kaabbwaaawaaak.', '.kabwbbaabbwaak.', '.krrrrrrrrrrrrk.', '.krrrrrrrrrrrck.', '..krrrrrrrrrck..', '..krrrrrrrrcck..', '...krrrrrrcck...', '....kccccckk....', '.....kkkkk......', '................', '................'] },
  dango: { map: { p: '#f2a7b8', w: '#fbf7ee', g: '#8fb858', s: '#b98a52', k: '#5c3b20' }, rows: ['................', '............kkk.', '...........kpppk', '..........kppppk', '........kkkpppk.', '.......kwwwkkk..', '......kwwwwk....', '....kkkwwwk.....', '...kgggkkk......', '..kggggk........', '..kgggk.........', '..skkk..........', '.ss.............', 'ss..............', '................', '................'] },
});

/** 道具の絵（柄は共通、頭の色は段ごと） */
const HEAD = [['', '', ''], ['#c2935a', '#e0b880', '#8f6535'], ['#8d929a', '#c3cad0', '#5d636d'], ['#dfe5ea', '#ffffff', '#9aa3ad'], ['#5fe0e6', '#d8fbfb', '#2f98a8']] as const;
const TOOL_ART: Record<string, string[]> = {
  tsuru: ['................', '....kkkkkkk.....', '...kbbbaaaakk...', '....kkkkbaaaak..', '........kkaaak..', '.........hkaak..', '........hhskaak.', '.......hhs.kaak.', '......hhs..kaak.', '.....hhs...kaak.', '....hhs.....kak.', '...hhs......kck.', '..hhs........k..', '.hhs............', '.ss.............', '................'],
  ono: ['................', '......kkk.......', '.....kbbakkk....', '....kbbaaaaak...', '....kbaaaaaahk..', '....kbaaaaahhk..', '.....kaaaahhsak.', '......kaahhskak.', '.......khhs.kk..', '......hhs.......', '.....hhs........', '....hhs.........', '...hhs..........', '..hhs...........', '..ss............', '................'],
  suki: ['................', '..........kkk...', '.........kbbak..', '........kbaaak..', '........kaaaack.', '.........kaack..', '........hhkck...', '.......hhs.k....', '......hhs.......', '.....hhs........', '....hhs.........', '...hhs..........', '..hhs...........', '.hhs............', '.ss.............', '................'],
  katana: ['.............kk.', '............kbk.', '...........kbak.', '..........kbak..', '.........kbak...', '........kbak....', '.......kbak.....', '......kbak......', '..g..kbak.......', '...gkbak........', '...ggak.........', '....rgg.........', '...rr..g........', '..rr............', '.rr.............', '................'],
};
function toolArt(key: string): { rows: string[]; map: Record<string, string> } {
  const [a, b, c] = HEAD[Number(key.slice(-1))];
  return { rows: TOOL_ART[key.slice(0, -1)], map: { a, b, c, k: '#241a12', h: '#8a5a34', s: '#5c3b20', g: '#d4a843', r: '#a8321f' } };
}

/** 持ち物の絵（data URL） */
export function itemIcon(key: string): string {
  let url = cache.get(key);
  if (url) return url;
  const def = BLOCK_BY_KEY.get(key);
  const [c, g] = canvas(72, 72);
  if (def) {
    const tall = def.key === 'hata' || def.key === 'koinobori';
    if (tall) isoBox(g, 0, 0, 0, [7, 0, 7, 9, 32, 9], 'kin', 'log_side', 26, 26, 50, [true, true, true]);
    else isoBlock(g, def, 0, 0, 0, 38, 36, 35, [true, true, true]);
    if (tall) { g.setTransform(1, 0, 0, 1, 0, 0); if (def.key === 'hata') g.drawImage(pixels(drawFlag('000000000000000001100000000011110000000111111000000111111000000011110000000001100000000000000000')), 0, 0, 12, 8, 29, 10, 36, 24); else [['#24304e', 8], ['#e34a33', 22], ['#4a7faf', 36]].forEach(([q, y]) => { g.fillStyle = q as string; g.fillRect(30, y as number, 30, 10); g.fillStyle = '#ffffff'; g.fillRect(33, (y as number) + 2, 5, 5); }); }
  } else {
    const art = TOOL_KEYS.has(key) ? toolArt(key) : MATERIAL_ART[key];
    if (art) art.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (art.map[ch]) { g.fillStyle = art.map[ch]; g.fillRect(4 + x * 4, 4 + y * 4, 4, 4); } }));
  }
  url = c.toDataURL();
  cache.set(key, url);
  return url;
}

/** せっけいずの完成図（data URL） */
export function blueprintPicture(bp: Blueprint): string {
  const key = `bp:${bp.id}`;
  let url = cache.get(key);
  if (url) return url;
  const cells = bp.cells.filter(c => c.b !== AIR);
  const have = new Set(cells.filter(c => BLOCK_BY_ID[c.b]?.opaque).map(c => `${c.x},${c.y},${c.z}`));
  const S = 16;
  let [l, r, t, b] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const c of cells) {
    const x = (c.x - c.z) * COS * S;
    const y = (c.x + c.z) * SIN * S - c.y * S;
    l = Math.min(l, x - S); r = Math.max(r, x + S); t = Math.min(t, y - S * 1.6); b = Math.max(b, y + S * 1.1);
  }
  const [c, g] = canvas(Math.ceil(r - l), Math.ceil(b - t));
  // 奥から手前へ、下から上へ
  const order = [...cells].sort((p, q) => p.x + p.z + p.y - (q.x + q.z + q.y) || p.y - q.y);
  for (const q of order) {
    const def = BLOCK_BY_ID[q.b];
    if (!def) continue;
    const faces: [boolean, boolean, boolean] = [!have.has(`${q.x},${q.y + 1},${q.z}`), !have.has(`${q.x},${q.y},${q.z + 1}`), !have.has(`${q.x + 1},${q.y},${q.z}`)];
    if (faces[0] || faces[1] || faces[2]) isoBlock(g, def, q.x, q.y, q.z, S, -l, -t, faces);
  }
  url = c.toDataURL();
  cache.set(key, url);
  return url;
}

/** 16×16 の絵を、そのまま大きくした物（かめじいの顔・ようかいの顔） */
export function tilePicture(name: TileName): string {
  const key = `tile:${name}`;
  let url = cache.get(key);
  if (url) return url;
  const [c, g] = canvas(64, 64);
  g.drawImage(pixels(allTiles().get(name)!), 0, 0, 64, 64);
  url = c.toDataURL();
  cache.set(key, url);
  return url;
}
