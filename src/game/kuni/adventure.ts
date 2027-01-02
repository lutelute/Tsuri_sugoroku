// 地上と洞窟のホタル、島ごとの遺跡。持ち帰った宝と途中まで解いた印は国の log に残す。
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import type { Items } from './blocks';
import { SEA, ZONES, at, idx, posOf, wayTo } from './world';
import type { World, ZoneId } from './world';
import type { Pit, PitLook } from './pit';
import type { Land } from './sea';
import { exploreCost } from './sea';
import { ISLES, STAIRS } from './isles';
import type { YokaiKind } from './creatures';
import { caverns, type Cavern } from './caverns';

type Pos = [number, number, number];
type Log = Record<string, number>;
export const RUNES = ['sun_stone', 'moon_stone', 'star_stone'] as const;
export type Rune = typeof RUNES[number];
export const RUNE_NAME = { sun_stone: 'たいよう', moon_stone: 'つき', star_stone: 'ほし' };
export const READINGS = [
  { clue: 'ひだりから じゅんに', order: [0, 1, 2] },
  { clue: 'みぎから じゅんに', order: [2, 1, 0] },
  { clue: 'まんなか、ひだり、みぎ', order: [1, 0, 2] },
  { clue: 'まんなか、みぎ、ひだり', order: [1, 2, 0] },
] as const;

export interface RuinTheme extends PitLook {
  relic: string;
  tale: string;
  wall: string;
  floor: string;
  trim: string;
  lamp: string;
  guardian: YokaiKind;
  trial: 'maze' | 'bridge' | 'mine';
}
function theme(id: string, name: string, relic: string, tale: string, wall: string, floor: string, trim: string, lamp: string, guardian: YokaiKind, trial: RuinTheme['trial'], glow: Pos, fog: Pos): RuinTheme {
  return { id, name, relic, tale, wall, floor, trim, lamp, guardian, trial, glow, fog };
}
export const RUINS: Record<Land['kind'], RuinTheme> = {
  home: theme('hoshi', 'ほしふる しんでん', 'ほしの らしんばん', 'よぞらから おちた らしんばん。はりが さすのは、まだ しらない しま。', 'kuro_renga', 'mikage_m', 'ruri_b', 'suishou', 'kasa', 'bridge', [0.82, 0.98, 1.23], [0.04, 0.06, 0.17]),
  minami: theme('iwa', 'かいぞくの かくれが', 'しんじゅの いかり', 'ふねを なくした かいぞくが、さいごに のこした たからもの。', 'kuroita', 'ita', 'sango_b', 'kurage', 'kappa', 'bridge', [0.76, 1.1, 1.16], [0.01, 0.14, 0.18]),
  okashi: theme('shiro', 'おかしの めいろ', 'あめの おうかん', 'あまい においを たどって、チョコの かべの おくへ。', 'choko', 'kukki', 'kurimu', 'konpeito', 'chochin', 'maze', [1.26, 0.88, 0.97], [0.19, 0.05, 0.11]),
  yuki: theme('koori', 'こおりの きゅうでん', 'ゆきの ティアラ', 'こおりの おうさまが ねむる へやに、ゆきの はなが さいたよ。', 'koori', 'yuki', 'iro_mizu', 'suishou', 'oni_ao', 'bridge', [0.7, 1, 1.32], [0.08, 0.14, 0.26]),
  sabaku: theme('iwa', 'すなの おうの はか', 'たいようの かめん', 'すなに うもれた おうさまの へや。きんいろの ひびを さがそう。', 'sagan', 'suna', 'dou_b', 'andon', 'nurikabe', 'mine', [1.25, 0.94, 0.62], [0.14, 0.07, 0.02]),
  kinoko: theme('kinoko', 'ひかる きのこの もり', 'ほたるの かさ', 'ちいさな かさの したで、ホタルが あまやどり していたよ。', 'kokeishi', 'tsuchi', 'kinoko_jiku', 'hikari_kinoko', 'hitodama', 'maze', [0.68, 1.18, 0.98], [0.03, 0.13, 0.09]),
  momiji: theme('momiji', 'もみじの やしき', 'あきの おうぎ', 'この おうぎで あおぐと、はっぱが いっせいに あかく なるんだ。', 'hinoki', 'tatami', 'shuiro', 'andon', 'chochin', 'maze', [1.32, 0.79, 0.51], [0.17, 0.05, 0.02]),
  suishou: theme('suishou', 'むらさきの こうざん', 'すいしょうの つるぎ', 'ふると すずの おとが する つるぎ。いわの むこうで なっているよ。', 'mikage', 'mikage_m', 'suishou_b', 'suishou', 'hitodama', 'mine', [1.05, 0.8, 1.34], [0.1, 0.03, 0.16]),
  kazan: theme('oni', 'ようがんの とりで', 'ほのおの たまご', 'ひの とりの たまごは、あつい はしの むこうで まだ あたたかい。', 'kuroishi', 'kuro_renga', 'oni_ishi', 'magma', 'ooni', 'bridge', [1.37, 0.7, 0.42], [0.2, 0.025, 0.01]),
  sora: theme('hoshi', 'にじの かけはし', 'にじの はね', 'くもの したにも にじが あるよ。なないろの はねを おいかけて。', 'iro_mizu', 'kumo', 'iro_ao', 'kurage', 'kasa', 'bridge', [0.86, 1, 1.28], [0.12, 0.15, 0.29]),
  sakura: theme('shiro', 'はなふぶきの みや', 'さくらの すず', 'はなが ちっても、この すずを ならすと もういちど さくんだって。', 'shirakabe', 'hinoki', 'shuiro', 'chochin', 'oni', 'maze', [1.22, 0.88, 1.02], [0.18, 0.04, 0.12]),
  iseki: theme('hoshi', 'ときの しんでん', 'ときの すなどけい', 'とまった とけいを うごかせば、むかしの まちが みえるかな。', 'ishi_renga', 'kokeishi', 'hisui_b', 'toro', 'gasha', 'mine', [0.76, 1.13, 0.98], [0.04, 0.1, 0.14]),
  mori: theme('kinoko', 'おおきな きの ねもと', 'せかいじゅの たね', 'もりの はじまりは、てのひらに のる たった ひとつの たね。', 'maruta', 'kusa', 'kokeishi', 'hikari_kinoko', 'kappa', 'maze', [0.78, 1.14, 0.76], [0.02, 0.12, 0.05]),
};

export interface Ruin {
  /** 門の上の絵は左から。鍵の位置は解く順 */
  mural: Rune[];
  reading: typeof READINGS[number];
  keys: number[];
  gate: number[];
  secret: number;
}
export const clears = (log: Log, l: Land) => log[`relic:${l.id}`] ?? 0;
export const seals = (log: Log, l: Land) => Math.min(3, log[`seal:${l.id}`] ?? 0);
export const foundSecret = (log: Log, l: Land) => !!log[`cache:${l.id}`];
export const relicCount = (log: Log) => Object.keys(RUINS).filter(kind => log[`treasure:${kind}`]).length;
export const nextRune = (p: Pit) => p.ruin?.keys.find(i => p.world[i] !== bid('hikari_b'));

/** 門を開けても、宝箱は番人がいなくなるまで開けない */
export function ruinAction(p: Pit, i: number, open: boolean) {
  const r = p.ruin;
  if (!r) return null;
  if (r.keys.includes(i) && p.world[i] !== bid('hikari_b')) return i === nextRune(p) ? 'light' : 'wrong';
  if (p.world[i] !== bid('takara')) return null;
  if (i === r.secret) return 'secret';
  if (i !== idx(...p.exit)) return null;
  return open ? 'relic' : 'locked';
}

export function treasure(l: Land, again: boolean, secret: boolean): Items {
  const value = exploreCost(Math.max(1, l.no));
  if (secret) return { kakera: Math.ceil(value / 3), kin: 2, hikari: 3 };
  // 再訪でも島の飾りは持ち帰れる。大きなかけらと島の名物は島ごとに初回だけ
  const stones = { sun_stone: 1, moon_stone: 1, star_stone: 1 };
  if (again) return { ...stones, kakera: 3 };
  // 最初の神殿では、帰ってすぐに「ほしの もん」を建てられる分を渡す
  return { ...stones, kakera: value, ...(l.kind === 'home' ? { ishi: 13, daiku: 1 } : ISLES[l.kind].gift) };
}

// 地形そのものは変えない。地上の名所の手前と洞窟の中の、体が入る所にホタルを飛ばす。
export interface Firefly { id: string; name: string; at: Pos; zone?: ZoneId; stairs?: boolean; cave?: Cavern }
function clearing(w: World, x: number, y: number, z: number, surface: boolean): Pos {
  let best = Infinity;
  let spot: Pos = [x, y, z];
  for (let a = x - 5; a <= x + 5; a++) for (let b = z - 5; b <= z + 5; b++) {
    for (let h = surface ? SEA : y - 2; h <= y + (surface ? 13 : 3); h++) {
      const d = Math.abs(a - x) + Math.abs(b - z) + Math.abs(h - y) * (surface ? 0.5 : 2);
      if (d >= best || BLOCK_BY_ID[at(w, a, h - 1, b)]?.solid !== 1 || (BLOCK_BY_ID[at(w, a, h, b)]?.solid ?? 0) || at(w, a, h + 1, b) !== AIR) continue;
      best = d;
      spot = [a, h, b];
    }
  }
  return spot;
}
export function fireflies(l: Land, w: World, expanded = false): Firefly[] {
  const bugs: Firefly[] = [];
  const add = (name: string, at: Pos, extra: Partial<Firefly> = {}) => bugs.push({ name, id: `firefly:${l.id}:${bugs.length}`, at, ...extra });
  if (l.kind === 'home') {
    for (const q of ZONES) add(q.name, clearing(w, q.x - 3, q.floor, q.z + 3, false), { zone: q.id });
  } else {
    const [x, z] = l.kind === 'yuki' ? [54, 40] : l.kind === 'kazan' ? [43, 45] : [36, 49];
    add('しまの みどころ', clearing(w, x, SEA + 2, z, true));
    const last = STAIRS[STAIRS.length - 1];
    add('ちかの へや', clearing(w, last[0], last[1], last[2], false), { stairs: true });
  }
  if (expanded) for (const [k, cave] of caverns(l).entries()) {
    const at = clearing(w, ...cave.at, false);
    add(cave.name, at, { cave, id: `event:${l.id}:${k}`, zone: l.kind === 'home' ? ZONES[k].id : undefined, stairs: true });
  }
  return bugs;
}

export function wayToFirefly(from: Pos, bug: Firefly): Pos {
  const dist = (p: readonly number[]) => Math.hypot(p[0] - from[0], (p[1] - from[1]) * 2, p[2] - from[2]);
  if (dist(bug.at) < 10) return bug.at;
  if (bug.zone) return wayTo(from, bug.zone);
  if (!bug.stairs && from[1] >= SEA - 1) return bug.at;
  // 外の島の階段を上るときは、同じ道を逆にたどる
  let k = 0;
  for (let i = 1; i < STAIRS.length; i++) if (dist(STAIRS[i]) < dist(STAIRS[k])) k = i;
  if (dist(STAIRS[k]) < 6) k += bug.stairs ? 1 : -1;
  return STAIRS[k] ? [...STAIRS[k]] : bug.at;
}

export const runePosition = (i: number): Pos => {
  const [x, y, z] = posOf(i);
  return [x, y - 1, z];
};
