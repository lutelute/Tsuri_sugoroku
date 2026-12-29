// くにづくり: 島の調べ（住める家・食べ物・あかり…）と、むじんとう → むら → まち → みやこ → くに の段。
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import type { Items } from './blocks';
import type { Change } from './blueprints';
import { D, H, SEA, SIZE, W, at, idx, posOf, treeCells } from './world';
import type { World } from './world';
import { LEAF_KEYS, computeLight } from './light';
import { RANK_NAMES } from './basics';
import { findTanks, tankRoom } from './tanks';
import type { LightMap } from './light';

/** たんぼ1つ・いけす1つで、何人ぶんの食べ物になるか */
export const FOOD = { tanbo: 1, ikesu: 3 } as const;
/** ふとんの所に、これより明るいあかりが届いていれば「あかるい家」 */
export const HOME_LIGHT = 7;
/** 屋根をさがす高さ */
const ROOF_REACH = 9;
/** 島を歩く住人の上限（数え方には効かない） */
export const MAX_WALKERS = 24;
/** 住人がこの人数いるごとに、すごろくで拾う素材が1つ増える */
export const HELPER_PER = 3;

export interface Census {
  /** 住人の数（住める家・食べ物・すみたい ひとの、いちばん少ないもの） */
  people: number;
  /** すみたい ひとの数（さかなの ずかんから。島だけを調べたときは かぎりなし） */
  wish: number;
  futon: number;
  /** 屋根もあかりもあるふとんの数と場所 */
  homes: number;
  homeAt: [number, number, number][];
  noRoof: number;
  dark: number;
  food: number;
  tanbo: number;
  ikesu: number;
  lamps: number;
  noren: number;
  ishigaki: number;
  kinB: number;
  /** いちばん高い旗の、海からの高さ（旗がなければ 0） */
  flag: number;
  /** 旗と、遠くを照らす灯台の場所（描画に使う） */
  flagAt: [number, number, number][];
  towerAt: [number, number, number][];
  /** さぎょうだい・かまどが島にあるか */
  dai: boolean;
  kama: boolean;
  /** すいそうに入る魚の数 */
  tank: number;
}

const ID = {
  todai: bid('todai'),
  nae: bid('nae'), sakuraNae: bid('sakura_nae'), momijiNae: bid('momiji_nae'), tsuchi: bid('tsuchi'), kusa: bid('kusa'),
};
/** 数えるブロックの印（ほとんどのブロックは 0 で、読みとばす） */
const MARK = (() => {
  const a = new Uint8Array(256);
  const put = (n: number, ...keys: string[]) => keys.forEach(k => { a[bid(k)] = n; });
  put(1, 'futon'); put(2, 'tanbo'); put(3, 'ikesu'); put(4, 'chochin', 'todai', 'andon', 'toro', 'hikari_b'); put(5, 'noren');
  put(6, 'ishigaki'); put(7, 'kin_b'); put(8, 'hata'); put(9, 'sagyoudai'); put(10, 'kamado');
  return a;
})();

function hasRoof(w: World, x: number, y: number, z: number): boolean {
  for (let k = 1; k <= ROOF_REACH && y + k < H; k++) {
    const b = at(w, x, y + k, z);
    const def = BLOCK_BY_ID[b];
    if (def && def.solid >= 0.5 && !LEAF_KEYS.has(def.key)) return true;
  }
  return false;
}

export function takeCensus(w: World, light: LightMap = computeLight(w)): Census {
  const c: Census = {
    people: 0, wish: Infinity, futon: 0, homes: 0, homeAt: [], noRoof: 0, dark: 0, food: 0, tanbo: 0, ikesu: 0, lamps: 0, noren: 0, ishigaki: 0, kinB: 0, flag: 0,
    flagAt: [], towerAt: [], dai: false, kama: false, tank: 0,
  };
  for (let i = 0; i < SIZE; i++) {
    const m = MARK[w[i]];
    if (m === 0) continue;
    if (m === 1) {
      c.futon++;
      const [x, y, z] = posOf(i);
      const roof = hasRoof(w, x, y, z);
      const lit = light.lamp[i] >= HOME_LIGHT;
      if (!roof) c.noRoof++;
      else if (!lit) c.dark++;
      else { c.homes++; c.homeAt.push([x, y, z]); }
    } else if (m === 2) c.tanbo++;
    else if (m === 3) c.ikesu++;
    else if (m === 4) {
      // おにの しろに はじめからある ちょうちんは数えない
      if (i % H >= SEA) c.lamps++;
      // あかりを2つ重ねた所だけ、遠くを照らす（お城の中のあかりからは出さない）
      if (w[i] === ID.todai && w[i - 1] === ID.todai && w[i + 1] !== ID.todai) c.towerAt.push(posOf(i));
    } else if (m === 5) c.noren++;
    else if (m === 6) c.ishigaki++;
    else if (m === 7) { if (i % H >= SEA) c.kinB++; } else if (m === 8) { c.flag = Math.max(c.flag, (i % H) - SEA + 1); c.flagAt.push(posOf(i)); } else if (m === 9) c.dai = true;
    else c.kama = true;
  }
  c.food = c.tanbo * FOOD.tanbo + c.ikesu * FOOD.ikesu;
  c.people = Math.min(c.homes, c.food);
  c.tank = tankRoom(findTanks(w));
  return c;
}

export interface Goal {
  id: string;
  text: string;
  need: number;
  now: (c: Census) => number;
}

export interface Rank {
  id: string;
  name: string;
  /** この段になるための目標（むじんとうは無し） */
  goals: Goal[];
  /** なったときのごほうび */
  gift: Items;
}

export const RANKS: readonly Rank[] = [
  { id: 'mujinto', name: RANK_NAMES[0], goals: [], gift: {} },
  {
    id: 'mura', name: RANK_NAMES[1], gift: { nuno: 4, kami: 4, sekitan: 4, nendo: 8, maruta: 6, onigiri: 3 },
    goals: [
      { id: 'people', text: 'すむ ひと', need: 2, now: c => c.people },
      { id: 'tanbo', text: 'たんぼ', need: 3, now: c => c.tanbo },
    ],
  },
  {
    id: 'machi', name: RANK_NAMES[2], gift: { nuno: 8, kami: 8, tetsu: 6, nendo: 16, sakana: 6, kin: 2 },
    goals: [
      { id: 'people', text: 'すむ ひと', need: 5, now: c => c.people },
      { id: 'lamps', text: 'ちょうちん', need: 6, now: c => c.lamps },
      { id: 'noren', text: 'おみせの のれん', need: 3, now: c => c.noren },
    ],
  },
  {
    id: 'miyako', name: RANK_NAMES[3], gift: { nuno: 12, kami: 12, tetsu: 10, nendo: 40, suna: 40, ishi: 60, kin: 4 },
    goals: [
      { id: 'people', text: 'すむ ひと', need: 9, now: c => c.people },
      { id: 'ikesu', text: 'いけす', need: 2, now: c => c.ikesu },
      { id: 'ishigaki', text: 'いしがき', need: 24, now: c => c.ishigaki },
    ],
  },
  {
    id: 'kuni', name: RANK_NAMES[4], gift: { kin: 20 },
    goals: [
      { id: 'people', text: 'すむ ひと', need: 14, now: c => c.people },
      { id: 'kinB', text: 'きんの ブロック', need: 2, now: c => c.kinB },
      { id: 'flag', text: 'はたの たかさ', need: 16, now: c => c.flag },
    ],
  },
];
export const TOP_RANK = RANKS.length - 1;

export function goalsMet(rank: number, c: Census): boolean {
  return RANKS[rank].goals.every(g => g.now(c) >= g.need);
}

/** いまの島で届く段（いちど上がった段からは下がらない） */
export function nextRank(now: number, c: Census): number {
  let r = now;
  while (r < TOP_RANK && goalsMet(r + 1, c)) r++;
  return r;
}

/** すごろくで1マス進むたびに拾いやすくなる数（住人の手伝い） */
export function helpers(people: number): number {
  return Math.floor(people / HELPER_PER);
}

/** すごろくで1回止まるごとに、島でも時がたつ: なえが木に育ち、くさちが広がる */
export function growWorld(w: World, rnd: () => number): Change[] {
  const changes = new Map<number, Change>();
  const put = (x: number, y: number, z: number, to: number, only?: number) => {
    if (x < 0 || x >= W || z < 0 || z >= D || y < 0 || y >= H) return;
    const i = idx(x, y, z);
    if (changes.has(i)) return; // 幹を葉で上書きしない
    if (only !== undefined ? w[i] !== only : w[i] !== AIR) return;
    changes.set(i, { i, from: w[i], to });
  };
  for (let i = 0; i < SIZE; i++) {
    const b = w[i];
    if ((b === ID.nae || b === ID.sakuraNae || b === ID.momijiNae) && rnd() < 0.35) {
      const [x, y, z] = posOf(i);
      const tall = 4 + Math.floor(rnd() * 2);
      // 上に屋根がある所では育たない（家をこわさない）
      let clear = y + tall + 1 < H;
      for (let k = 1; k <= tall + 1 && clear; k++) clear = at(w, x, y + k, z) === AIR;
      if (!clear) continue;
      for (const c of treeCells(x, y, z, tall, b === ID.sakuraNae ? 'sakura' : b === ID.momijiNae ? 'momiji' : 'ki')) put(c.x, c.y, c.z, c.b, c.x === x && c.y === y && c.z === z ? b : undefined);
    } else if (b === ID.tsuchi && (i % H) >= SEA && (i % H) < H - 1 && !BLOCK_BY_ID[w[i + 1]]?.opaque && rnd() < 0.3) {
      const [x, y, z] = posOf(i);
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => [-1, 0, 1].some(dy => at(w, x + dx, y + dy, z + dz) === ID.kusa));
      if (near) changes.set(i, { i, from: b, to: ID.kusa });
    }
  }
  return [...changes.values()];
}

// ===== 住人 =====

const NAMES = ['はる', 'なつ', 'あき', 'ふゆ', 'たろう', 'はなこ', 'げんた', 'おりん', 'さすけ', 'こまち', 'ごんべえ', 'おせん', 'いちろう', 'うめ', 'まつ', 'たけじ', 'つる', 'かめきち', 'ひな', 'りく', 'そら', 'うみ', 'なぎ', 'みお'];
export const personName = (k: number): string => NAMES[k % NAMES.length];

/** 住人のひとこと（押すと話す）。いま足りない物があれば、それを頼む */
export function personLine(k: number, rank: number, c: Census, night: boolean): string {
  const goals = rank < TOP_RANK ? RANKS[rank + 1].goals.filter(g => g.now(c) < g.need) : [];
  const ask = goals.map(g => `${g.text}が あと ${g.need - g.now(c)}で ${RANKS[rank + 1].name}に なれるね。`);
  const day = ['いい てんきだね。', 'やまの ふもとに、ほらあなが あるんだって。', 'たいまつを もっていくと、ほらあなでも あかるいよ。', 'いわの なかには、きれいな いしが ねむっているよ。', 'だいくさんは、あしばを くんで いえを たてるよ。', 'ここは すみごこちが いいな。', 'すごろくで ひろった ものは、ぼくらが はこんでおくよ。', 'うみの むこうに ふじさんが みえるよ。', 'たんぼの いねが よく そだっているよ。'];
  const dark = ['ちょうちんが きれいだね。', 'くらい ところには、ようかいが でるらしいよ。', 'ふとんで ねると、すぐ あさに なるよ。', 'よるは はやく ねよう。', 'ほしが いっぱい！'];
  const pool = [...ask, ...ask, ...(night ? dark : day)];
  return pool[(k * 7 + c.people + Math.floor(Date.now() / 5000)) % pool.length];
}
