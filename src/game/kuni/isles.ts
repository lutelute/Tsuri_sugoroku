// くにづくり: 海の むこうの島（種類・はじめの地形・ひろげ方・まちの すがた）。家の島（world.ts）とは別の作り方。
// - 島は どれも 家の島と同じ大きさの箱（W×D×H）に入り、海図のマスに1つずつ並ぶ。箱の端は必ず深い海なので、となりとつながって見える。
// - **地形は + - * / 平方根 切り捨て だけで作る**。保存は「もとの地形とのちがい」なので、公開したあとに作り方を変えるときは
//   ISLE_GEN を増やし、前の番号の作り方も残す（world.ts の GEN と同じ約束）。
// - ひろげる（growLand）・橋（links.ts）・まち は、できあがった島への書きかえ（ちがいとして保存）なので、あとから変えてもよい。
import { mulberry32 } from '../../utils/random';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import type { Items } from './blocks';
import type { Blueprint, Cell, Change } from './blueprints';
import type { AnimalKind } from './creatures';
import { D, H, PLAZA, SEA, SIZE, W, hash2, idx, inWorld, len, makeNoise, treeCells } from './world';
import type { World } from './world';

/** 地形の作り方の番号 */
export const ISLE_GEN = 1;

export type IsleKind = 'mori' | 'yuki' | 'sabaku' | 'minami' | 'momiji' | 'sakura' | 'kinoko' | 'suishou' | 'okashi' | 'sora' | 'kazan' | 'iseki';
type Tree = 'ki' | 'sakura' | 'momiji' | 'yuki' | 'yashi' | 'saboten' | 'kinoko' | 'suishou' | 'ame' | 'kumo' | 'take';

export interface IsleDef {
  name: string;
  desc: string;
  /** 地面・その下・浜べ・岩 */
  ground: string;
  under: string;
  beach: string;
  rock: string;
  /** 丘の高さ */
  hill: number;
  trees: readonly (readonly [Tree, number])[];
  plants: readonly (readonly [string, number])[];
  /** 地下で見つかる物: 名前・数・下・上・大きさ */
  ores: readonly (readonly [string, number, number, number, number])[];
  animals: readonly (readonly [AnimalKind, number])[];
  /** とくさんひん（まちが そだつと とどく）と、たからばこ */
  gift: Items;
  loot: Items;
  /** 家の材料の置きかえ（その島らしい家になる） */
  skin: Readonly<Record<string, string>>;
  /** 海図の色 */
  color: string;
}

const ORES = [['ko_sekitan', 90, 18, 40, 6], ['ko_tetsu', 70, 8, 38, 5], ['ko_dou', 40, 12, 36, 5]] as const;

export const ISLES: Record<IsleKind, IsleDef> = {
  minami: {
    name: 'みなみの しま', desc: 'ヤシの きと さんごの うみ', ground: 'kusa', under: 'suna', beach: 'suna', rock: 'ishi', hill: 5,
    trees: [['yashi', 22]], plants: [['himawari', 26], ['kusamura', 40], ['hana', 24]], ores: ORES, animals: [['kani', 6], ['tori', 3]],
    gift: { yashi_mi: 2, sakana: 1 }, loot: { sango: 6, yashi_mi: 6, sakana: 6 }, skin: { kawara: 'kayabuki', kawara_han: 'ita_han', shirakabe: 'takeita' }, color: '#5cc06a',
  },
  okashi: {
    name: 'おかしの しま', desc: 'クリームの じめんに プリンの やま', ground: 'kurimu', under: 'choko', beach: 'kukki', rock: 'choko', hill: 6,
    trees: [['ame', 20]], plants: [['konpeito', 60], ['hana', 14]], ores: [['kukki', 120, 14, 40, 7], ['ame', 60, 10, 38, 5], ...ORES], animals: [['usagi', 6], ['hitsuji', 3]],
    gift: { konpeito: 2, choko: 2 }, loot: { konpeito: 10, purin: 6, ame: 12 }, skin: { kawara: 'choko', kawara_han: 'akagawara_han', shirakabe: 'kurimu', ita: 'kukki', hinoki: 'kukki' }, color: '#f7b7c4',
  },
  yuki: {
    name: 'ゆきの しま', desc: 'まっしろな ゆきと こおりの いけ', ground: 'yuki', under: 'tsuchi', beach: 'yuki', rock: 'koori', hill: 9,
    trees: [['yuki', 26]], plants: [['kusamura', 14]], ores: [['koori', 80, 16, 40, 7], ['ko_ruri', 50, 6, 30, 5], ...ORES], animals: [['pengin', 8]],
    gift: { koori: 3, sakana: 1 }, loot: { koori: 16, ruri: 6, nuno: 6 }, skin: { kawara: 'yuki', kawara_han: 'aogawara_han', shirakabe: 'iro_mizu' }, color: '#e8f3fb',
  },
  sabaku: {
    name: 'さばくの しま', desc: 'すなの うみに ピラミッド', ground: 'suna', under: 'suna', beach: 'suna', rock: 'sagan', hill: 5,
    trees: [['saboten', 24], ['yashi', 4]], plants: [['susuki', 14]], ores: [['ko_kin', 60, 6, 34, 5], ['sagan', 60, 20, 40, 7], ...ORES], animals: [['kani', 4], ['usagi', 2]],
    gift: { suna: 6, saboten: 1 }, loot: { kin: 8, saboten: 6, sagan: 16 }, skin: { kawara: 'akagawara', kawara_han: 'akagawara_han', shirakabe: 'sagan' }, color: '#ecd08a',
  },
  kinoko: {
    name: 'きのこの しま', desc: 'きのこが きよりも たかい', ground: 'kokeishi', under: 'tsuchi', beach: 'suna', rock: 'ishi', hill: 6,
    trees: [['kinoko', 20]], plants: [['kinoko', 60], ['hikari_kinoko', 30], ['kusamura', 20]], ores: ORES, animals: [['tanuki', 5], ['usagi', 3]],
    gift: { kinoko: 3, hikari_kinoko: 1 }, loot: { kinoko: 12, hikari_kinoko: 8, kinoko_kasa: 12 }, skin: { kawara: 'kinoko_kasa', kawara_han: 'akagawara_han', shirakabe: 'kinoko_jiku' }, color: '#d8705a',
  },
  momiji: {
    name: 'もみじの しま', desc: 'いちねんじゅう あきの しま', ground: 'kusa', under: 'tsuchi', beach: 'suna', rock: 'ishi', hill: 8,
    trees: [['momiji', 34]], plants: [['susuki', 50], ['kabocha', 14], ['kusamura', 30]], ores: ORES, animals: [['shika', 6], ['tanuki', 3]],
    gift: { momiji_nae: 1, kabocha: 1 }, loot: { kabocha: 8, momiji_nae: 6, dango: 4 }, skin: { kawara: 'akagawara', kawara_han: 'akagawara_han' }, color: '#e08a3a',
  },
  suishou: {
    name: 'すいしょうの しま', desc: 'ひかる いしの はしらが ならぶ', ground: 'mikage', under: 'mikage', beach: 'suna', rock: 'mikage', hill: 7,
    trees: [['suishou', 26]], plants: [['suishou', 40], ['ajisai', 20]], ores: [['suishou_b', 70, 10, 38, 5], ['ko_hisui', 30, 6, 30, 3], ['ko_kongou', 26, 3, 24, 3], ...ORES], animals: [['usagi', 4]],
    gift: { suishou: 2, hisui: 1 }, loot: { suishou: 8, hisui: 4, kongou: 2 }, skin: { kawara: 'aogawara', kawara_han: 'aogawara_han', shirakabe: 'suishou_b' }, color: '#b79be8',
  },
  kazan: {
    name: 'かざんの しま', desc: 'てっぺんで ようがんが ひかる', ground: 'kuroishi', under: 'kuroishi', beach: 'kuroishi', rock: 'kuroishi', hill: 6,
    trees: [['ki', 10]], plants: [['kusamura', 30], ['susuki', 20]], ores: [['magma', 90, 6, 40, 6], ['ko_hi', 70, 6, 36, 5], ['ko_kin', 40, 4, 30, 4], ...ORES], animals: [['kani', 4], ['tori', 2]],
    gift: { hikari: 1, sekitan: 3 }, loot: { hikari: 10, magma: 10, kin: 4 }, skin: { shirakabe: 'renga', hinoki: 'kuroita' }, color: '#6a4a4e',
  },
  sora: {
    name: 'くもの しま', desc: 'くもの うえを あるける。にじも かかる', ground: 'kumo', under: 'kumo', beach: 'kumo', rock: 'iro_mizu', hill: 7,
    trees: [['kumo', 16]], plants: [['hana', 40], ['ajisai', 20]], ores: ORES, animals: [['hitsuji', 8], ['tori', 3]],
    gift: { kumo: 4, nuno: 1 }, loot: { kumo: 24, nuno: 10, hikari: 4 }, skin: { kawara: 'iro_mizu', kawara_han: 'aogawara_han', shirakabe: 'kumo' }, color: '#cfe4f7',
  },
  sakura: {
    name: 'さくらの しま', desc: 'はなびらの ふる しま', ground: 'kusa', under: 'tsuchi', beach: 'suna', rock: 'ishi', hill: 6,
    trees: [['sakura', 34]], plants: [['hana', 60], ['ajisai', 24], ['kusamura', 24]], ores: ORES, animals: [['usagi', 5], ['shika', 3]],
    gift: { sakura_nae: 1, hana: 3 }, loot: { sakura_nae: 8, dango: 6, hana: 16 }, skin: { kawara: 'iro_momo', kawara_han: 'akagawara_han' }, color: '#f2a7b8',
  },
  iseki: {
    name: 'いせきの しま', desc: 'むかしの しんでんが ねむる', ground: 'kusa', under: 'tsuchi', beach: 'suna', rock: 'kokeishi', hill: 7,
    trees: [['ki', 18], ['take', 16]], plants: [['kusamura', 70], ['hana', 16]], ores: [['kokeishi', 80, 12, 40, 7], ['ko_ruri', 40, 6, 32, 5], ['ko_kin', 40, 6, 32, 4], ...ORES], animals: [['shika', 3], ['tanuki', 3]],
    gift: { kokeishi: 4, ruri: 1 }, loot: { kin: 6, ruri: 8, hisui: 2 }, skin: { kawara: 'dou_yane', kawara_han: 'dou_han', shirakabe: 'ishi_renga' }, color: '#7fa07a',
  },
  mori: {
    name: 'もりの しま', desc: 'てんまで とどく おおきな き', ground: 'kusa', under: 'tsuchi', beach: 'suna', rock: 'ishi', hill: 8,
    trees: [['ki', 40]], plants: [['kusamura', 80], ['kinoko', 24], ['hana', 24]], ores: ORES, animals: [['shika', 4], ['usagi', 4], ['tanuki', 2]],
    gift: { maruta: 3, happa: 4 }, loot: { maruta: 24, tamagoyaki: 4, kinoko: 8 }, skin: { kawara: 'kayabuki', shirakabe: 'takeita' }, color: '#3f9a58',
  },
};
export const ISLE_KINDS = Object.keys(ISLES) as IsleKind[];
export const isIsleKind = (v: unknown): v is IsleKind => typeof v === 'string' && v in ISLES;

/** まんなかと はじめの半径。広場（PLAZA）は家の島と同じ所にある */
const CORE = { x: 48, z: 50, r: 21 } as const;
/** その島の みどころ（火山・ピラミッド…）の場所。橋の来る線（x=48・z=48）から離しておく */
const SIGHT = { x: 36, z: 39 } as const;
/** 地下の へやへ下りる道（x, 床の高さ, z）と、へや */
export const STAIRS = [[62, SEA + 1, 54], [58, 34, 64], [42, 27, 66], [38, 22, 55]] as const;
const ROOM = { x: 38, z: 55, floor: 22, r: 8, tall: 7 } as const;
const MIZU = bid('mizu');
const YOGAN = bid('yogan');

type Put = (x: number, y: number, z: number, b: number) => void;
/** 木の代わりに立つ物。空いた所にだけ置く */
function grow(kind: Tree, x: number, y: number, z: number, tall: number, put: Put): void {
  if (kind === 'ki' || kind === 'sakura' || kind === 'momiji') { for (const c of treeCells(x, y, z, tall, kind)) put(c.x, c.y, c.z, c.b); return; }
  if (kind === 'yuki') { const leaf = bid('yuki_happa'); for (const c of treeCells(x, y, z, tall, 'ki')) put(c.x, c.y, c.z, c.y >= y + tall || c.x !== x || c.z !== z ? leaf : c.b); return; }
  if (kind === 'take') { for (let k = 0; k < tall + 1; k++) put(x, y + k, z, bid('take')); return; }
  if (kind === 'saboten') {
    const b = bid('saboten');
    for (let k = 0; k < tall - 2; k++) put(x, y + k, z, b);
    if (tall > 4) { put(x + 1, y + 1, z, b); put(x + 1, y + 2, z, b); }
    return;
  }
  if (kind === 'ame') {
    // ぼうつきの まるい アメ
    for (let k = 0; k < tall; k++) put(x, y + k, z, bid('iro_shiro'));
    const c = bid(['ame', 'iro_momo', 'iro_mizu', 'iro_ki'][(x + z) % 4]);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (a * a + b * b < 6) put(x + a, y + tall + 1 + b, z, (a * a + b * b) % 2 ? c : bid('ame'));
    return;
  }
  const [stem, cap] = kind === 'yashi' ? ['maruta', 'yashi'] : kind === 'kinoko' ? ['kinoko_jiku', 'kinoko_kasa'] : kind === 'suishou' ? ['suishou_b', 'suishou_b'] : ['kumo', 'kumo'];
  const [s, c] = [bid(stem), bid(cap)];
  const h = kind === 'suishou' ? tall + 2 : kind === 'yashi' ? tall + 1 : tall;
  for (let k = 0; k < h; k++) put(x, y + k, z, s);
  const top = y + h;
  if (kind === 'yashi') {
    put(x, top, z, c);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { put(x + dx, top, z + dz, c); put(x + dx * 2, top, z + dz * 2, c); put(x + dx * 2, top - 1, z + dz * 2, c); }
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { put(x + dx, top, z + dz, c); put(x + dx * 2, top - 1, z + dz * 2, c); }
    put(x + 1, top - 1, z, bid('yashi_mi'));
    put(x, top - 1, z - 1, bid('yashi_mi'));
  } else if (kind === 'kinoko') {
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const q = dx * dx + dz * dz;
      if (q > 6) continue;
      if (q > 2) put(x + dx, top - 1, z + dz, c); else put(x + dx, top, z + dz, c);
      if (q <= 5) put(x + dx, top, z + dz, c);
    }
  } else if (kind === 'suishou') {
    for (const [dx, dz, k] of [[1, 0, h - 3], [-1, 0, h - 4], [0, 1, h - 5], [0, -1, 1]]) for (let q = 0; q < k; q++) put(x + dx, y + q, z + dz, s);
    put(x, top, z, bid('suishou'));
  } else for (let dx = -2; dx <= 2; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -2; dz <= 2; dz++) if (dx * dx + dy * dy * 3 + dz * dz < 6) put(x + dx, top + dy, z + dz, c);
}

/** 新しい島の、はじめの地形。同じ種類と種なら、いつも同じ形になる */
export function createIsle(kind: IsleKind, seed: number): World {
  const def = ISLES[kind];
  const w = new Uint8Array(SIZE);
  const n1 = makeNoise(seed);
  const n2 = makeNoise(seed + 77);
  const rnd = mulberry32(seed);
  const [ground, under, beach, rock, stone, dark, iwa] = [def.ground, def.under, def.beach, def.rock, 'ishi', 'kuroishi', 'iwa'].map(bid);
  const height = new Int16Array(W * D);
  const cone = kind === 'kazan' ? 25 : kind === 'yuki' ? 13 : 0;

  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
    const wob = (n1(x / 8, z / 8) - 0.5) * 0.5 + (n2(x / 3, z / 3) - 0.5) * 0.12;
    const land = (1 - len(x - CORE.x, z - CORE.z) / CORE.r + wob * 0.6) * 12;
    let h: number;
    if (land > 0) {
      const flat = len(x - PLAZA[0], z - PLAZA[1]);
      // 広場と、橋の来る線のまわりは平らにしておく
      const lane = Math.min(Math.abs(x - 48), Math.abs(z - 48));
      const hill = Math.max(0, n1(x / 9 + 9, z / 9) - 0.4) * Math.min(1, Math.max(0, (flat - 8) / 6)) * Math.min(1, Math.max(0, (lane - 3) / 5)) * def.hill;
      h = SEA + Math.min(2, Math.floor(land * 0.9)) + (land > 2 ? Math.floor(hill) : 0);
      const m = 1 - len(x - SIGHT.x, z - SIGHT.z) / 11;
      if (cone && m > 0 && land > 0.6) h += Math.floor(m * m * cone + m * n2(x / 3, z / 3) * 4);
    } else h = SEA - 1 - Math.min(9, Math.floor(-land * 0.9 + 0.4));
    const edge = Math.min(x, z, W - 1 - x, D - 1 - z);
    if (edge < 2) h = Math.min(h, SEA - 7);
    height[x * D + z] = h;
    const c = (x * D + z) * H;
    for (let y = 0; y < h; y++) {
      const depth = h - 1 - y;
      let b: number;
      if (y === 0) b = iwa;
      else if (h <= SEA || (h === SEA + 1 && land < 1.3)) b = depth < 3 ? beach : stone;
      else if (h > SEA + 7) b = rock;
      else b = depth === 0 ? ground : depth < 4 ? under : stone;
      if (b === stone) b = y < 12 + n1(x / 5, z / 5) * 6 ? dark : n2(x / 7 + 30, z / 7 + y / 9) > 0.7 ? rock : stone;
      w[c + y] = b;
    }
    for (let y = h; y < SEA; y++) w[c + y] = MIZU;
  }
  const surface = (x: number, z: number): number => height[x * D + z];
  const set: Put = (x, y, z, b) => { if (x > 1 && z > 1 && x < W - 2 && z < D - 2 && y > 0 && y < H) w[idx(x, y, z)] = b; };
  const put: Put = (x, y, z, b) => { if (inWorld(x, y, z) && w[idx(x, y, z)] === AIR) w[idx(x, y, z)] = b; };

  // ----- 鉱石 -----
  const stones = new Set([stone, dark, rock]);
  for (const [key, count, lo, hi, size] of def.ores) {
    const ore = bid(key);
    for (let k = 0; k < count; k++) {
      let x = 14 + Math.floor(rnd() * (W - 28));
      let y = lo + Math.floor(rnd() * (hi - lo));
      let z = 14 + Math.floor(rnd() * (D - 28));
      for (let q = 0; q < size; q++) {
        if (inWorld(x, y, z) && y < surface(x, z) - 3 && stones.has(w[idx(x, y, z)])) w[idx(x, y, z)] = ore;
        const step = Math.floor(rnd() * 6);
        if (step < 2) x += step * 2 - 1; else if (step < 4) y += (step - 2) * 2 - 1; else z += (step - 4) * 2 - 1;
      }
    }
  }

  // ----- 地下の へや と、下りる道 -----
  for (let x = ROOM.x - ROOM.r; x <= ROOM.x + ROOM.r; x++) for (let z = ROOM.z - ROOM.r; z <= ROOM.z + ROOM.r; z++) {
    const d = len(x - ROOM.x, z - ROOM.z) / (ROOM.r * (0.86 + n1(x / 4 + 30, z / 4) * 0.2));
    if (d >= 1) continue;
    const tall = Math.floor(Math.sqrt(1 - d * d) * ROOM.tall) + 1;
    for (let y = ROOM.floor; y < ROOM.floor + tall; y++) set(x, y, z, AIR);
    set(x, ROOM.floor - 1, z, rock);
  }
  const treads: [number, number, number][] = [];
  const lamps: [number, number, number][] = [];
  for (let k = 0; k + 1 < STAIRS.length; k++) {
    const [ax, ay, az] = STAIRS[k];
    const [bx, by, bz] = STAIRS[k + 1];
    const steps = Math.ceil(len(bx - ax, bz - az) * 2);
    for (let q = 0; q <= steps; q++) {
      const t = q / steps;
      const [cx, cz, fy] = [Math.floor(ax + (bx - ax) * t), Math.floor(az + (bz - az) * t), Math.floor(ay + (by - ay) * t)];
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        const r = dx * dx + dz * dz;
        if (r > 5) continue;
        if (r <= 2) treads.push([cx + dx, fy - 1, cz + dz]);
        for (let y = fy; y < fy + (r > 3 ? 3 : 4); y++) set(cx + dx, y, cz + dz, AIR);
      }
      if (q % 14 === 9) lamps.push([cx, fy, cz]);
    }
  }
  for (const [x, y, z] of treads) { const low = w[idx(x, y, z)]; if (low === AIR || low === MIZU) set(x, y, z, stone); }
  for (const [x, y, z] of lamps) for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [0, 0]]) {
    const i = idx(x + dx, y, z + dz);
    if (w[i] === AIR && BLOCK_BY_ID[w[i - 1]]?.opaque) { w[i] = bid('taimatsu'); break; }
  }
  put(ROOM.x, ROOM.floor, ROOM.z - 4, bid('takara'));
  const glow = bid(kind === 'kinoko' || kind === 'mori' ? 'hikari_kinoko' : 'suishou');
  for (let k = 0; k < 26; k++) { const x = ROOM.x - 6 + Math.floor(rnd() * 13); const z = ROOM.z - 5 + Math.floor(rnd() * 11); if (w[idx(x, ROOM.floor - 1, z)] === rock && len(x - ROOM.x, z - ROOM.z + 4) > 1.5) put(x, ROOM.floor, z, glow); }

  sight(kind, surface, set, put, rock);

  // ----- 木と草花 -----
  const mouth = STAIRS[0];
  const free = (x: number, z: number) => {
    const y = surface(x, z);
    return y > SEA && y < SEA + 14 && w[idx(x, y, z)] === AIR && w[idx(x, y - 1, z)] === ground;
  };
  const spots: [number, number][] = [];
  for (const [t, n] of def.trees) for (let k = 0, f = 0; k < 1500 && f < n; k++) {
    const x = 20 + Math.floor(rnd() * 56);
    const z = 22 + Math.floor(rnd() * 56);
    if (!free(x, z) || len(x - PLAZA[0], z - PLAZA[1]) < 8.5 || len(x - mouth[0], z - mouth[2]) < 5 || len(x - SIGHT.x, z - SIGHT.z) < 9) continue;
    if (Math.abs(x - 48) < 4 || Math.abs(z - 48) < 4 || spots.some(([a, b]) => len(a - x, b - z) < 4.2)) continue;
    spots.push([x, z]);
    grow(t, x, surface(x, z), z, 4 + Math.floor(rnd() * 3), put);
    f++;
  }
  for (const [key, n] of def.plants) for (let k = 0, f = 0; k < n * 30 && f < n; k++) {
    const x = 20 + Math.floor(rnd() * 56);
    const z = 22 + Math.floor(rnd() * 56);
    if (!free(x, z)) continue;
    w[idx(x, surface(x, z), z)] = bid(key);
    f++;
  }
  if (kind === 'minami') for (let k = 0; k < 500; k++) {
    // 浅い海の さんご（水の中なので、水を1マスだけ入れかえる）
    const x = 12 + Math.floor(rnd() * 72);
    const z = 14 + Math.floor(rnd() * 72);
    const y = surface(x, z);
    if (y < SEA - 1 && y > SEA - 6 && w[idx(x, y, z)] === MIZU) w[idx(x, y, z)] = bid('sango');
  }
  return w;
}

/** 島ごとの みどころ */
function sight(kind: IsleKind, surface: (x: number, z: number) => number, set: Put, put: Put, rock: number): void {
  const { x: X, z: Z } = SIGHT;
  const base = SEA + 2;
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, b: number) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) set(X + x, y, Z + z, b); };
  /** 水や低い所に はみ出しても、下をうめる */
  const foot = (r: number, b: number) => { for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) for (let y = Math.min(base, surface(X + x, Z + z)); y < base; y++) set(X + x, y, Z + z, b); };
  const chest = (x: number, y: number, z: number) => set(X + x, y, Z + z, bid('takara'));
  if (kind === 'kazan') {
    let top = 0;
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) top = Math.max(top, surface(X + x, Z + z));
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (x * x + z * z < 11) { for (let y = top - 4; y < H - 4; y++) set(X + x, y, Z + z, AIR); set(X + x, top - 5, Z + z, YOGAN); set(X + x, top - 6, Z + z, rock); }
    // 山はだを ながれる 赤い すじ
    for (const [dx, dz] of [[1, 0.35], [-0.4, 1], [0.6, -1]]) for (let k = 3; k < 10; k++) { const x = X + Math.floor(dx * k); const z = Z + Math.floor(dz * k); set(x, surface(x, z) - 1, z, bid('magma')); }
    put(X + 9, surface(X + 9, Z + 7), Z + 7, bid('takara'));
  } else if (kind === 'sabaku') {
    foot(9, rock);
    for (let k = 0; k <= 9; k++) box(-9 + k, 9 - k, base + k, base + k, -9 + k, 9 - k, rock);
    set(X, base + 9, Z, bid('kin_b'));
    box(-3, 3, base, base + 3, -3, 3, AIR);
    box(-1, 1, base, base + 2, 3, 9, AIR);
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) set(X + x, base, Z + z, bid('taimatsu'));
    chest(0, base, -2);
  } else if (kind === 'yuki') {
    // かまくら（広場のおく）
    const [cx, cz] = [59, 40];
    const y0 = surface(cx, cz);
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) for (let y = 0; y <= 4; y++) {
      const q = x * x + z * z + y * y * 1.1;
      if (q < 19) set(cx + x, y0 + y, cz + z, q > 10 ? bid('yuki') : AIR);
    }
    for (let y = 0; y < 2; y++) for (let x = -5; x <= -3; x++) set(cx + x, y0 + y, cz, AIR);
    set(cx + 1, y0, cz, bid('andon'));
    set(cx + 1, y0, cz + 2, bid('takara'));
  } else if (kind === 'okashi') {
    foot(7, bid('choko'));
    for (let y = 0; y < 9; y++) { const r = 7.4 - y * 0.32; for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) if (len(x, z) < r) set(X + x, base + y, Z + z, bid('purin')); }
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (len(x, z) < 3.4) set(X + x, base + 9, Z + z, bid('kurimu'));
    for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (const y of [10, 11]) set(X + x, base + y, Z + z, bid('iro_aka'));
    set(X, base + 12, Z, bid('saku'));
    box(-1, 1, base, base + 2, 3, 8, AIR);
    box(-2, 2, base, base + 3, -2, 2, AIR);
    set(X + 2, base, Z - 2, bid('andon'));
    chest(0, base, -2);
  } else if (kind === 'sora') {
    // 7色の にじ と、段だんに のぼれる くも
    ['iro_aka', 'iro_daidai', 'iro_ki', 'iro_midori', 'iro_mizu', 'iro_ao', 'iro_murasaki'].forEach((key, k) => {
      const r = 17 - k;
      for (let x = -17; x <= 17; x++) for (let y = 0; y <= 17; y++) { const d = len(x, y); if (d <= r && d > r - 1.02) set(X + 6 + x, base + y, Z - 6, bid(key)); }
    });
    for (let k = 0; k < 9; k++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) set(X - 4 + k * 2 + x, base + 1 + k, Z + 4 + z + (k % 2), bid('kumo'));
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) if (len(x, z) < 3.5) set(X + 15 + x, base + 9, Z + 3 + z, bid('kumo'));
    set(X + 15, base + 10, Z + 3, bid('takara'));
  } else if (kind === 'iseki') {
    foot(8, rock);
    box(-8, 8, base, base, -8, 8, bid('ishi_renga'));
    box(-6, 6, base + 1, base + 1, -6, 6, bid('kokeishi'));
    for (const x of [-6, -2, 2, 6]) for (const z of [-6, 6]) for (let y = 0; y < 3 + ((x * x + z) % 5 + 5) % 5; y++) set(X + x, base + 2 + y, Z + z, bid(y % 3 ? 'ishi_renga' : 'kokeishi'));
    box(-3, 3, base + 2, base + 5, -3, 3, bid('ishi_renga'));
    box(-2, 2, base + 2, base + 4, -2, 2, AIR);
    box(-4, 4, base + 6, base + 6, -4, 4, bid('dou_yane'));
    box(0, 0, base + 2, base + 3, 3, 3, AIR);
    for (const z of [7, 8]) set(X, base + 1, Z + z, bid('ishi_renga'));
    set(X + 2, base + 2, Z - 2, bid('toro'));
    chest(0, base + 2, -2);
  } else if (kind === 'mori') {
    // てんまで とどく き。みきの中を はしごで のぼれる
    foot(3, bid('tsuchi'));
    const log = bid('hinoki');
    for (let y = 0; y < 22; y++) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) if (len(x, z) < 2.6) set(X + x, base + y, Z + z, len(x, z) > 1.3 ? log : AIR);
    for (let y = 0; y < 22; y++) set(X, base + y, Z - 1, bid('hashigo'));
    box(0, 0, base, base + 1, 2, 2, AIR);
    for (const [cx, cy, cz, r] of [[0, 23, 0, 7], [5, 19, 2, 5], [-5, 20, -2, 5], [1, 18, -5, 4]]) for (let x = -r; x <= r; x++) for (let y = -3; y <= 4; y++) for (let z = -r; z <= r; z++) if (len(len(x, z), y * 1.5) < r - 0.3) put(X + cx + x, base + cy + y, Z + cz + z, bid('happa'));
    box(-2, 2, base + 22, base + 24, -2, 2, AIR);
    box(-2, 2, base + 21, base + 21, -2, 2, log);
    set(X, base + 21, Z - 1, bid('hashigo'));
    chest(1, base + 22, 1);
  } else if (kind === 'kinoko') {
    // おおきな きのこの いえ
    foot(5, bid('tsuchi'));
    for (let y = 0; y < 5; y++) for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const d = len(x, z); if (d < 4.5) set(X + x, base + y, Z + z, d > 3.3 ? bid('kinoko_jiku') : AIR); }
    for (let y = 0; y < 6; y++) { const r = [8, 8.2, 7.4, 6, 4.4, 2.4][y]; for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) if (len(x, z) < r) set(X + x, base + 5 + y, Z + z, bid('kinoko_kasa')); }
    box(0, 0, base, base + 1, 3, 4, AIR);
    set(X + 2, base, Z, bid('hikari_kinoko'));
    chest(0, base, -2);
  } else if (kind === 'suishou') {
    foot(5, rock);
    for (const [x, z, h] of [[0, 0, 19], [2, 1, 14], [-2, 1, 12], [1, -2, 13], [-1, 3, 9], [4, -1, 7], [-4, -1, 8]]) for (let y = 0; y < h; y++) { set(X + x, base + y, Z + z, bid('suishou_b')); if (y < h - 4) { set(X + x + 1, base + y, Z + z, bid('suishou_b')); set(X + x, base + y, Z + z + 1, bid('suishou_b')); } }
    chest(0, base, 6);
  } else if (kind === 'sakura' || kind === 'momiji') {
    // まるい いけと、赤い とりい
    for (let x = -7; x <= 7; x++) for (let z = -6; z <= 6; z++) if (len(x / 7, z / 6) < 1) { for (let y = base - 3; y < base; y++) set(X + x, y, Z + z, len(x / 7, z / 6) > 0.82 ? rock : y === base - 3 ? bid('suna') : MIZU); for (let y = base; y < base + 9; y++) set(X + x, y, Z + z, AIR); }
    for (const x of [-2, 2]) for (let y = base - 3; y < base + 5; y++) set(X + x, y, Z, bid('shuiro'));
    box(-4, 4, base + 5, base + 5, 0, 0, bid('shuiro'));
    box(-3, 3, base + 3, base + 3, 0, 0, bid('shuiro'));
    chest(0, base, 7);
  } else {
    // みなみの しま: かいぞくの ふねの あと
    for (let z = -6; z <= 6; z++) { const r = z < -4 ? 1 : z > 4 ? 2 : 3; for (let x = -r; x <= r; x++) for (let y = 0; y < 4; y++) set(X + x, base + y, Z + z, y === 0 || Math.abs(x) === r || Math.abs(z) === 6 ? bid('kuroita') : AIR); }
    for (let y = 1; y < 12; y++) set(X, base + y, Z, bid('maruta'));
    for (let x = -3; x <= 3; x++) for (let y = 6; y < 10; y++) set(X + x, base + y, Z + 1, bid((x + y) % 4 ? 'iro_shiro' : 'iro_kuro'));
    chest(1, base + 1, 4);
  }

}

// ===== まち =====

/** まちの 1だん ごとに、だいくさんが建てる物（終わったら はじめから くり返す） */
const TOWN = ['koya', 'tanbo', 'tanbo', 'ido', 'kaya', 'tanbo', 'tanbo', 'mise', 'torii', 'tanbo', 'nagaya', 'tanbo', 'tanbo', 'dangoya', 'yagura', 'onsen', 'tanbo', 'todai', 'jinja', 'niwa', 'kura'] as const;
export const townPlan = (town: number): string => TOWN[town % TOWN.length];

/** その島らしい材料に置きかえた せっけいず */
export function skinned(bp: Blueprint, kind: IsleKind | 'home'): Blueprint {
  if (kind === 'home') return bp;
  const map = new Map(Object.entries(ISLES[kind].skin).map(([a, b]) => [bid(a), bid(b)]));
  return { ...bp, cells: bp.cells.map((c): Cell => (map.has(c.b) ? { ...c, b: map.get(c.b)! } : c)) };
}

// ===== ひろげる =====

/** ひろげられる いちばん外（まるみのある四角） */
const LIMIT = 43.5;
/** これより ふえないなら、もう いっぱい */
export const GROW_LEAST = 60;
const BRIDGE = new Set(['hinoki', 'saku_aka', 'senro', 'shuiro', 'andon'].map(bid));

/** 島の地面か（いちばん上が、海面より上の 自然の土や石） */
function dryAt(w: World, x: number, z: number): boolean {
  const b = BLOCK_BY_ID[w[idx(x, SEA - 1, z)]];
  return !!b?.opaque;
}
/** 陸の広さ（マス） */
export function landArea(w: World): number {
  let n = 0;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (dryAt(w, x, z)) n++;
  return n;
}

/**
 * 島を ひとまわり大きくする書きかえ。いまの海ぎわから外へ土をもり、前の浜べは草地にする。
 * 人が海に建てた物のある所は、うめずに残す。
 */
export function growLand(w: World, kind: IsleKind | 'home', seed: number, step: number): Change[] {
  const def = kind === 'home' ? ISLES.mori : ISLES[kind];
  const [ground, under, beach] = [def.ground, def.under, def.beach].map(bid);
  const noise = makeNoise(seed + 900 + step * 31);
  const rnd = mulberry32(seed + 77 * (step + 1));
  // 海ぎわからの はなれ具合（7・10 で数える、ななめも近い道のり）
  const far = new Float64Array(W * D).fill(99);
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (dryAt(w, x, z)) far[x * D + z] = 0;
  const pass = (x: number, z: number, dx: number, dz: number, c: number) => { const [a, b] = [x + dx, z + dz]; if (a >= 0 && b >= 0 && a < W && b < D) far[x * D + z] = Math.min(far[x * D + z], far[a * D + b] + c); };
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) { pass(x, z, -1, 0, 1); pass(x, z, 0, -1, 1); pass(x, z, -1, -1, 1.4); pass(x, z, -1, 1, 1.4); }
  for (let x = W - 1; x >= 0; x--) for (let z = D - 1; z >= 0; z--) { pass(x, z, 1, 0, 1); pass(x, z, 0, 1, 1); pass(x, z, 1, 1, 1.4); pass(x, z, 1, -1, 1.4); }
  const busy = (x: number, z: number): boolean => {
    for (let y = SEA - 6; y <= SEA + 3; y++) { const b = BLOCK_BY_ID[w[idx(x, y, z)]]; if (b && b.cat !== 'shizen' && b.cat !== 'chika' && b.shape !== 'liquid' && !BRIDGE.has(b.id) && b.key !== 'ishi') return true; }
    return false;
  };
  const wide = (x: number, z: number) => 4 + noise(x / 6, z / 6) * 3.4;
  const inside = (x: number, z: number) => { const [a, b] = [(x - 47.5) / LIMIT, (z - 47.5) / LIMIT]; return a * a * a * a + b * b * b * b < 1; };
  const fresh = (x: number, z: number) => x > 2 && z > 2 && x < W - 3 && z < D - 3 && far[x * D + z] > 0 && far[x * D + z] <= wide(x, z) && inside(x, z);
  const out = new Map<number, Change>();
  const put = (x: number, y: number, z: number, b: number, only = true) => { if (!inWorld(x, y, z)) return; const i = idx(x, y, z); if (only && (out.get(i)?.to ?? w[i]) !== AIR) return; if (w[i] !== b) out.set(i, { i, from: w[i], to: b }); };
  const tops: [number, number][] = [];
  for (let x = 3; x < W - 3; x++) for (let z = 3; z < D - 3; z++) {
    const near = far[x * D + z];
    if (near === 0) {
      // 前の浜べ: 外に陸ができたら、草地にする
      if (w[idx(x, SEA, z)] !== AIR || w[idx(x, SEA - 1, z)] !== beach) continue;
      let shore = false;
      for (let a = -3; a <= 3 && !shore; a++) for (let b = -3; b <= 3 && !shore; b++) if (far[(x + a) * D + z + b] > 0 && !fresh(x + a, z + b)) shore = true;
      if (!shore) { put(x, SEA, z, ground); tops.push([x, z]); }
      continue;
    }
    if (!fresh(x, z) || busy(x, z)) continue;
    const inner = near < wide(x, z) - 2.2;
    for (let y = SEA - 1; y > 0 && w[idx(x, y, z)] === MIZU; y--) put(x, y, z, y < SEA - 4 ? bid('ishi') : inner ? under : beach, false);
    if (inner && w[idx(x, SEA, z)] === AIR) { put(x, SEA, z, ground); tops.push([x, z]); }
  }
  // 新しい地面にも、木や草花
  const trees = def.trees[0][0];
  const taken: [number, number][] = [];
  for (const [x, z] of tops) {
    const u = rnd();
    if (u > 0.2 || out.get(idx(x, SEA + 1, z)) || w[idx(x, SEA + 1, z)] !== AIR) continue;
    if (u < 0.045 && Math.abs(x - 48) > 5 && Math.abs(z - 48) > 5 && !taken.some(([a, b]) => len(a - x, b - z) < 5)) {
      taken.push([x, z]);
      grow(trees, x, SEA + 1, z, 4 + Math.floor(rnd() * 3), (a, y, b, c) => put(a, y, b, c));
    } else if (u > 0.05) put(x, SEA + 1, z, bid(def.plants[Math.floor(hash2(seed, x, z) * def.plants.length)][0]));
  }
  return [...out.values()];
}

/** その島の たからばこ */
export const isleLoot = (kind: IsleKind): { items: Items; idea: number } => ({ items: ISLES[kind].loot, idea: 2 });
