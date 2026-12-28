// くにづくり: じぶんの いえ。だん（lv）が上がるたびに、だいくさんが同じ所に建てかえる。だんに終わりはない。
// - 広さはいつも 9×9。2だんごとに1かいずつ高くなり、5だんごとに材料（屋根・壁・かざり）が変わる。ひとまわりしたら、また かざりが増える。
// - 建てかえるときは、前のだんの形のままの所だけを変える。自分で置いた物・あけた窓は残す。
import { AIR, BLOCK_BY_ID } from './blocks';
import type { Items } from './blocks';
import { H, W, D, at, idx, inWorld } from './world';
import type { World } from './world';
import { Plan } from './plan';
import type { Cell } from './plan';
import { placeCells } from './blueprints';
import type { Blueprint, Change } from './blueprints';
import type { Home } from './mugen';

/** 1かいの高さと、屋根・かざりの分 */
const STORY = 4;
const CAP = 8;
export const MAX_FLOORS = 7;
export const homeFloors = (lv: number, ay: number): number => Math.max(1, Math.min(MAX_FLOORS, 1 + Math.floor(lv / 2), Math.floor((H - 1 - CAP - ay) / STORY)));

interface Look { name: string; roof: string; half: string; wall: string; post: string; trim: string; floor: string; rail: string }
const LOOKS: readonly Look[] = [
  { name: 'かやぶき', roof: 'kayabuki', half: 'ita_han', wall: 'ita', post: 'maruta', trim: 'maruta', floor: 'ita', rail: 'saku' },
  { name: 'くろがわら', roof: 'kawara', half: 'kawara_han', wall: 'shirakabe', post: 'maruta', trim: 'hashira', floor: 'tatami', rail: 'saku' },
  { name: 'しゅいろ', roof: 'akagawara', half: 'akagawara_han', wall: 'shirakabe', post: 'shuiro', trim: 'dou_b', floor: 'tatami', rail: 'saku_aka' },
  { name: 'るり', roof: 'aogawara', half: 'aogawara_han', wall: 'namako', post: 'hinoki', trim: 'ruri_b', floor: 'tatami', rail: 'saku' },
  { name: 'ひすい', roof: 'dou_yane', half: 'dou_han', wall: 'mikage_m', post: 'hashira', trim: 'hisui_b', floor: 'hinoki', rail: 'saku_aka' },
  { name: 'おうごん', roof: 'kawara', half: 'kawara_han', wall: 'kuroita', post: 'kin_b', trim: 'kin_b', floor: 'tatami', rail: 'saku_aka' },
  { name: 'ダイヤ', roof: 'aogawara', half: 'aogawara_han', wall: 'iro_shiro', post: 'kongou_b', trim: 'kongou_b', floor: 'mikage_m', rail: 'saku' },
  { name: 'にじの', roof: 'akagawara', half: 'akagawara_han', wall: 'suishou_b', post: 'kin_b', trim: 'kin_b', floor: 'mikage_m', rail: 'saku_aka' },
];
const lookNo = (lv: number): number => Math.floor((Math.max(1, lv) - 1) / 5) % LOOKS.length;
/** ひとまわりした数（てっぺんの かざりの玉がふえる） */
const lapOf = (lv: number): number => Math.floor((Math.max(1, lv) - 1) / (5 * LOOKS.length));
export const homeName = (lv: number): string => `${LOOKS[lookNo(lv)].name}の いえ`.replace('のの', 'の');

/** 屋根や壁が新しくなる だんで要る、その見た目の素材 */
const PRIZE: readonly Items[] = [{ happa: 16 }, { nendo: 12 }, { dou: 4 }, { ruri: 6 }, { hisui: 2 }, { kin: 3 }, { kongou: 2 }, { suishou: 6 }];
/** lv から lv+1 にするのに要る素材と だいくさん（かけらは mugen.homeCost）。5だんごとに見た目が変わるときだけ、とくべつな素材と だいくさんが要る */
export function homeNeeds(lv: number): Items {
  if (lv < 1) return { maruta: 12, happa: 16, ishi: 8, daiku: 6 };
  return lv % 5 === 0 ? { maruta: 10, ishi: 10, ...PRIZE[lookNo(lv + 1)], daiku: 4 } : { maruta: 6, ishi: 8 };
}

/** かいごとの部屋の置き物 */
const ROOMS: readonly (readonly [string, string])[] = [['tana', 'hako'], ['tana', 'tana'], ['furo', 'taru'], ['byobu', 'andon'], ['taiko', 'mochi'], ['ikesu', 'ikesu'], ['trophy', 'byobu'], ['hikari_b', 'tana']];

const memo = new Map<string, Cell[]>();
/** その だんの形。ay は床の高さ（上の限りに合わせて かい数を決める） */
export function homeCells(lv: number, ay: number): Cell[] {
  const floors = homeFloors(lv, ay);
  const key = `${lookNo(lv)}:${(lv - 1) % 5}:${floors}:${Math.min(3, lapOf(lv))}`;
  const was = memo.get(key);
  if (was) return was;
  const k = (Math.max(1, lv) - 1) % 5;
  const l = LOOKS[lookNo(lv)];
  const p = new Plan();
  const top = floors * STORY + CAP - 1;
  p.fill(-4, 4, 1, top, -4, 4, 'air');
  // 土台と、にわ
  p.fill(-4, 4, 0, 0, -4, 4, 'kusa');
  p.fill(-3, 3, 0, 0, -3, 3, lookNo(lv) ? 'ishigaki' : 'ita');
  p.fill(-2, 2, 0, 0, -2, 2, l.floor);
  p.fill(0, 0, 0, 0, 3, 4, 'ishidatami');
  for (let f = 0; f < floors; f++) {
    const y = f * STORY;
    if (f) { p.fill(-3, 3, y, y, -3, 3, l.floor); p.ring(-3, 3, y, y, -3, 3, l.trim); }
    p.ring(-3, 3, y + 1, y + 3, -3, 3, l.wall);
    p.corners(-3, 3, y + 1, y + 3, -3, 3, l.post);
    for (const s of [-3, 3]) for (const q of [-1, 1]) { p.set(s, y + 2, q, f ? 'shoji' : 'mado'); if (f) p.set(q, y + 2, s, 'shoji'); }
    p.set(0, y + 2, -3, 'mado');
    // はしご（ひだり奥）。上の かいへ抜ける穴
    if (f < floors - 1) p.fill(-2, -2, y + 1, y + 3, -2, -2, 'hashigo');
    if (f) p.set(-2, y, -2, 'hashigo');
    p.set(2, y + 3, -2, 'chochin');
    const [a, b] = ROOMS[f % ROOMS.length];
    p.set(2, y + 1, -2, a);
    p.set(2, y + 1, -1, b);
    // かいの間の ひさし
    if (f < floors - 1) p.ring(-4, 4, y + STORY, y + STORY, -4, 4, l.half);
    if (f) { p.set(0, y + 1, 3, 'tobira'); p.set(0, y + 2, 3, 'tobira'); }
  }
  // いりぐち・ふとん
  p.fill(0, 0, 1, 2, 3, 3, 'air');
  p.set(0, 3, 3, 'noren');
  p.set(0, 1, -2, 'futon');
  p.set(1, 1, -2, 'futon');
  // 屋根
  const r = floors * STORY;
  p.fill(-3, 3, r, r, -3, 3, l.trim);
  p.hip(-4, 4, -4, 4, r, 5, l.roof, l.half);
  p.fill(-3, 3, r, r, -3, 3, l.trim);
  for (const a of [-4, 4]) for (const b of [-4, 4]) p.set(a, r, b, l.trim);
  p.fill(-1, 1, r + 2, r + 2, -1, 1, l.roof);
  p.set(0, r + 3, 0, l.trim);
  if (k >= 4 || lapOf(lv)) p.set(0, r + 4, 0, 'kin_b');
  for (let n = 0; n < Math.min(3, lapOf(lv)); n++) p.set(0, r + 5 + n, 0, 'hikari_b');
  // 1だんごとに にわが にぎやかに
  if (k >= 1) for (const x of [-4, 4]) p.set(x, 1, 4, 'toro');
  if (k >= 2) for (const [x, z] of [[-4, -4], [-4, 0], [4, 0], [4, -4], [-3, 4], [3, 4]]) p.set(x, 1, z, x < 0 ? 'ajisai' : 'himawari');
  if (k >= 3) { for (const z of [-3, -2, -1, 1, 2, 3]) for (const x of [-4, 4]) p.set(x, 1, z, l.rail); p.set(-4, 1, 3, 'hata'); }
  if (k >= 4) for (const x of [-2, 2]) { p.set(x, 1, 4, 'hana'); p.set(x, 3, 4, 'chochin'); }
  const cells = p.done();
  memo.set(key, cells);
  return cells;
}

/** 置き場所をさがす・見本を出す・絵にするための せっけいず */
export function homeBlueprint(lv: number, ay: number): Blueprint {
  return { id: `ie:${lookNo(lv)}:${(lv - 1) % 5}:${homeFloors(lv, ay)}:${Math.min(3, lapOf(lv))}`, name: homeName(lv), desc: '', ch: 0, cost: 0, cells: homeCells(lv, ay) };
}
const cellsAt = (h: Home): Cell[] => placeCells(homeBlueprint(h.lv, h.y), h.x, h.y, h.z, h.rot);

/** ふとんの所（めをさます所） */
export function homeBed(h: Home): [number, number, number] {
  const [c] = placeCells({ id: '', name: '', desc: '', ch: 0, cost: 0, cells: [{ x: 0, y: 1, z: -2, b: 0 }] }, h.x, h.y, h.z, h.rot);
  return [c.x, c.y, c.z];
}

function dropped(back: Items, id: number): void {
  const def = BLOCK_BY_ID[id];
  if (!def || def.shape === 'liquid' || def.fixed) return;
  const d = def.drop ?? { key: def.key, n: 1 };
  back[d.key] = (back[d.key] ?? 0) + d.n;
}

/** いえを from から to にするときの書きかえ（from が null なら新しく建てる、to が null ならかたづける） */
export function homeChanges(w: World, from: Home | null, to: Home | null): { changes: Change[]; back: Items } {
  const old = new Map((from ? cellsAt(from) : []).filter(c => inWorld(c.x, c.y, c.z)).map(c => [idx(c.x, c.y, c.z), c.b]));
  const next = new Map((to ? cellsAt(to) : []).map(c => [idx(c.x, c.y, c.z), c.b]));
  const out = new Map<number, number>();
  const back: Items = {};
  // かたづける所: 前の形のままの物だけ
  for (const [i, b] of old) if (!next.has(i) && b !== AIR && w[i] === b) out.set(i, AIR);
  for (const [i, b] of next) {
    const now = w[i];
    if (now === b) continue;
    // 自分で変えた所は、そのまま残す（同じ場所で建てかえるとき）
    if (old.has(i) && now !== old.get(i)) continue;
    if (!old.has(i)) dropped(back, now);
    out.set(i, b);
  }
  // 斜面でも浮かないように、下を石で支える
  if (to && !(from && from.x === to.x && from.y === to.y && from.z === to.z)) {
    for (const c of cellsAt(to)) {
      if (c.y !== to.y) continue;
      for (let y = to.y - 1; y >= 1; y--) {
        const under = BLOCK_BY_ID[at(w, c.x, y, c.z)];
        if (under && under.shape !== 'cross' && under.shape !== 'liquid') break;
        out.set(idx(c.x, y, c.z), 4);
      }
    }
  }
  return { changes: [...out].map(([i, b]) => ({ i, from: w[i], to: b })).filter(c => c.from !== c.to), back };
}

/** そこに いえを建てられるか（島の中で、こわせない岩がない） */
export function homeFits(w: World, h: Home): boolean {
  return h.x >= 5 && h.z >= 5 && h.x < W - 5 && h.z < D - 5 && h.y + STORY + CAP < H && cellsAt(h).every(c => inWorld(c.x, c.y, c.z) && !BLOCK_BY_ID[at(w, c.x, c.y, c.z)]?.fixed);
}
