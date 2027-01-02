// くにづくり: むげんの つよさ（どうぐの きょうか・じぶんの いえ・むげんの あな）の数の決まり。画面や描画には依存しない。
// - どの数も、つよさ・ようかいの げんき・かかる かけら が同じ割合（20かいで 10倍、+40で 10倍）で増える。
//   だから、どこまで行っても「すこし強くすれば、つぎの かいへ行ける」が続き、序盤〜中盤で桁が急激に跳ね上がらない。
// - 数は まん・おく・ちょう…と読む。10の72乗をこえると「むげん」。そこから先も 2かいめの むげんへ続く。
import type { ToolKind } from './blocks';
import { TOOL_KINDS } from './blocks';
import { isBoss } from './creatures';
import type { YokaiKind } from './creatures';

/** むげんの分の保存（島の保存 Nation の中に入る） */
export interface Mugen {
  /** 道具ごとの きょうかの数（+N） */
  plus: Record<ToolKind, number>;
  /** じぶんの いえ。lv 1 から。場所と向き */
  home: Home | null;
  /** いちばん深くまで行った かい（着いた所） */
  best: number;
  /** うみの そこで いちばん深くまで行った ふかさ（着いた所。0 は まだ もぐっていない） */
  deep: number;
  /** さいごに島をひらいていた時（ミリ秒）。るすばんの かけらを数える */
  seen: number;
  /** ひろく ほる を使うか */
  wide: boolean;
  /** いま島で使っている まぜブロック（mix.ts の印）。並びがそのまま番号の所（空きは ''） */
  mix: string[];
  /** 見つけた まぜブロックの印（ずかん） */
  found: string[];
}
export interface Home { lv: number; x: number; y: number; z: number; rot: number }

export const newMugen = (): Mugen => ({ plus: { tsuru: 0, ono: 0, suki: 0, katana: 0, sao: 0, kabuto: 0 }, home: null, best: 0, deep: 0, seen: 0, wide: true, mix: [], found: [] });

/** 10 の何乗か。計算できる数（10の308乗）をこえないように、300 で止める */
export const p10 = (e: number): number => 10 ** Math.max(0, Math.min(300, e));
/** 持てる かけらの上限（これより上は、もう数えられない） */
export const KAKERA_MAX = 1e305;
/** 20かいで 10倍 */
export const PER_TEN = 20;
/** どうぐの きょうかは +40で 10倍（あな 1かい = +2回分） */
export const PLUS_PER_TEN = PER_TEN * 2;

// ===== 大きな数の読み方 =====

const UNITS = ['', 'まん', 'おく', 'ちょう', 'けい', 'がい', 'じょ', 'じょう', 'こう', 'かん', 'せい', 'さい', 'ごく', 'ごうがしゃ', 'あそうぎ', 'なゆた', 'ふかしぎ', 'むりょうたいすう'] as const;
/** これが「むげん」1つ分 */
export const MUGEN = 1e72;

/** 数を短く読む: 1234 / 1.2まん / 35おく / むげん 3.4まん */
export function bigNum(v: number): string {
  if (!(v > 0)) return '0';
  let n = v;
  let loops = 0;
  while (n >= MUGEN) { n /= MUGEN; loops++; }
  if (loops) return `むげん${loops > 1 ? loops : ''}${n >= 2 ? ` ${short(n)}` : ''}`;
  return short(n);
}
function short(n: number): string {
  if (n < 10000) return String(Math.floor(n + 1e-6));
  let u = 0;
  let m = n;
  while (m >= 9999.5 && u < UNITS.length - 1) { m /= 10000; u++; }
  const t = m < 10 ? (Math.floor(m * 10 + 1e-6) / 10).toString() : String(Math.floor(m + 1e-6));
  return `${t}${UNITS[u]}`;
}
/** いまの数がどの位か（0 = 一の位）。くらいが上がったお祝いに使う */
export function unitOf(v: number): number {
  let u = 0;
  let n = v;
  while (n >= 10000 && u < 200) { n /= 10000; u++; }
  return u;
}
export const unitName = (u: number): string => (u >= UNITS.length ? 'むげん' : UNITS[u]);

// ===== どうぐの きょうか =====

/** きょうか 1つで何倍か（+40で 10倍） */
export const power = (plus: number): number => p10(plus / PLUS_PER_TEN);
/** +N から +N+1 にするのに要る かけら */
export function forgeCost(plus: number): number {
  return Math.ceil((plus < 10 ? 2 + plus * 0.3 : 5 + 0.045 * (Math.min(110, plus) - 10)) * p10(plus / PLUS_PER_TEN));
}
/** かけら have で、plus から何回つづけて きょうかできるか（most 回まで）と、その合計 */
export function forgeRun(have: number, plus: number, most: number): { n: number; cost: number } {
  let n = 0;
  let cost = 0;
  while (n < most && cost + forgeCost(plus + n) <= have) cost += forgeCost(plus + n++);
  return { n, cost };
}
/** なまえに付く ことば。10ごとに変わり、ひとまわりしたら ★ が増える */
const TITLES = ['', 'ひかる', 'ほのおの', 'こおりの', 'いなずまの', 'もりの', 'さくらの', 'つきの', 'たいようの', 'にじの', 'ぎんがの'] as const;
export const BANDS = TITLES.length;
/** 見た目の段（0 はふつう、1〜10 をくり返す） */
export const bandOf = (plus: number): number => (plus < 10 ? 0 : ((Math.floor(plus / 10) - 1) % (BANDS - 1)) + 1);
export const starsOf = (plus: number): number => (plus < 10 ? 0 : Math.floor((Math.floor(plus / 10) - 1) / (BANDS - 1)));
export const titleOf = (plus: number): string => TITLES[bandOf(plus)];

/** 島でほる速さの倍（ゆるやかに、ずっと速くなる） */
export const digBoost = (plus: number): number => 1 + plus * 0.12;
/** もとからある物をこわしたとき、何倍とれるか */
export const yieldOf = (plus: number): number => 1 + Math.floor(plus / 10);

export type PerkId = 'yield' | 'wide' | 'vein' | 'grove' | 'sweep' | 'drain' | 'crit' | 'strong' | 'shine' | 'twin' | 'aura' | 'huge' | 'swift' | 'net' | 'calm' | 'breath';
export interface Perk { at: number; id: PerkId; text: string }
/** きまった所でふえる 力。このあとも 10ごとに「とれる かず」か「かいしん」が上がる */
export const PERKS: Record<ToolKind, readonly Perk[]> = {
  tsuru: [
    { at: 5, id: 'wide', text: 'ひろく ほれる（3かける3）' },
    { at: 10, id: 'yield', text: 'とれる かずが 2ばい' },
    { at: 15, id: 'vein', text: 'こうせきを まとめて ほる' },
  ],
  ono: [
    { at: 5, id: 'grove', text: 'となりの きも いっしょに きれる' },
    { at: 10, id: 'yield', text: 'とれる かずが 2ばい' },
  ],
  suki: [
    { at: 5, id: 'wide', text: 'ひろく ほれる（3かける3）' },
    { at: 10, id: 'yield', text: 'とれる かずが 2ばい' },
  ],
  katana: [
    { at: 5, id: 'sweep', text: 'まわりの ようかいにも あたる' },
    { at: 10, id: 'crit', text: 'ときどき かいしんの いちげき（5ばい）' },
    { at: 15, id: 'drain', text: 'かつと げんきが もどる' },
  ],
  sao: [
    { at: 5, id: 'shine', text: 'ひかる さかなが もっと くる' },
    { at: 10, id: 'twin', text: 'ときどき 2ひき いっしょに つれる' },
    { at: 15, id: 'aura', text: 'オーラと にじの さかなが もっと くる' },
  ],
  kabuto: [
    { at: 5, id: 'swift', text: 'もっと はやく およげる' },
    { at: 10, id: 'net', text: 'あみが おおきくなる' },
    { at: 15, id: 'calm', text: 'サメに ぶつかっても いきが あまり へらない' },
  ],
};
export const hasPerk = (kind: ToolKind, plus: number, id: PerkId): boolean => PERKS[kind].some(p => p.id === id && plus >= p.at);
/** つぎに ふえる 力 */
export function nextPerk(kind: ToolKind, plus: number): Perk {
  const p = PERKS[kind].find(q => q.at > plus);
  if (p) return p;
  const at = (Math.floor(plus / 10) + 1) * 10;
  if (kind === 'sao') return { at, id: 'huge', text: 'さかなが もっと おおきくなる' };
  if (kind === 'kabuto') return { at, id: 'breath', text: 'いきが もっと つづく' };
  return kind === 'katana' ? { at, id: 'strong', text: 'かたなの いろが かわる' } : { at, id: 'yield', text: `とれる かずが ${yieldOf(at)}ばい` };
}
/** 2ひき いっしょに つれる 出やすさ */
export const TWIN = 0.2;
/** かいしんの いちげき: 出やすさと強さ */
export const CRIT = { chance: 0.18, mul: 5 } as const;

/** すごろくで1回止まるたびに ふえる素材の数（道具ぜんぶの きょうかから） */
export const boardBonus = (m: Mugen): number => Math.min(20, Math.floor(sumPlus(m) / 12));
/** すごろくで1回止まるたびに もらえる かけら。深くまで行った人ほど多い */
/** かけらの もとになる 深さ: あなと うみの そこの、深いほう */
export type Reach = Pick<Mugen, 'best'> & Partial<Pick<Mugen, 'deep'>>;
export const reachOf = (m: Reach): number => Math.max(1, m.best, m.deep ?? 0);
export const boardKakera = (m: Mugen): number => Math.ceil(3 * floorScale(reachOf(m)));
/** 島の こうせき1つ・島の ようかい1ぴき・はじめて見つけた まぜブロック */
export const oreKakera = (m: Reach): number => Math.ceil(floorScale(reachOf(m)));
/** 島の ようかいを倒したときの かけら（あなより 控えめ） */
export function landFoeKakera(kind: YokaiKind, m: Reach): number {
  const mul = isBoss(kind) ? 10 : kind === 'oni' || kind === 'oni_ao' || kind === 'nurikabe' ? 2 : 1;
  return oreKakera(m) * mul;
}
export const foundKakera = (m: Mugen): number => Math.ceil(4 * floorScale(reachOf(m)));
export const sumPlus = (m: Mugen): number => TOOL_KINDS.reduce((s, k) => s + m.plus[k], 0);

// ===== じぶんの いえ =====

/** lv から lv+1 にするのに要る かけら（いえの 1だんは、2かい分）。素材と だいくさんは home.homeNeeds */
export const homeCost = (lv: number): number => Math.ceil((lv < 1 ? 12 : 16) * p10((lv * 2) / PER_TEN));
/** げんきの上限（ハート1つで 2）。2だんごとに 1つ、10こまで */
export const HEARTS = { base: 10, max: 20 } as const;
export const maxHp = (home: number): number => Math.min(HEARTS.max, HEARTS.base + Math.floor(home / 2) * 2);
/** るすばん: 1分で たまる かけら */
export const restRate = (home: number): number => (home < 1 ? 0 : 0.5 * p10(((home - 1) * 2) / PER_TEN));
/** るすばんで ためられる時間（分） */
export const REST_MAX = 8 * 60;
export function restGain(home: number, seen: number, now: number): number {
  if (home < 1 || seen <= 0 || now <= seen) return 0;
  return Math.floor(restRate(home) * Math.min(REST_MAX, (now - seen) / 60000));
}

// ===== むげんの あな =====

/** その かいの大きさ（1かい = 1、21かい = 10） */
export const floorScale = (floor: number): number => p10((floor - 1) / PER_TEN);
/** ようかいの げんき・もらえる かけら（1ぴき）・ほしいし 1こ・かいを抜けたとき */
export const foeHp = (floor: number, base: number): number => Math.ceil(base * floorScale(floor));
export const foeKakera = (floor: number): number => Math.ceil(2 * floorScale(floor));
export const stoneKakera = (floor: number): number => Math.ceil(2 * floorScale(floor));
export const clearKakera = (floor: number): number => Math.ceil((isBossFloor(floor) ? 16 : 5) * floorScale(floor));
export const isBossFloor = (floor: number): boolean => floor % 5 === 0;
/** たたかれたときに へる げんき。いえが弱いまま深く行くほど いたい（1〜8） */
export function hurtAt(floor: number, home: number, base: number): number {
  return Math.max(1, Math.min(8, Math.round(base * 10 ** ((floor - 2 * home) / 22))));
}
/** ほしいし をほる秒数（つるはしの段と きょうか） */
export function stoneTime(floor: number, tier: number, plus: number): number {
  const strong = [0.35, 0.7, 1, 1.5, 2.2][tier] ?? 1;
  return Math.max(0.15, Math.min(12, (2.6 * floorScale(floor)) / (strong * power(plus))));
}
/** はじめられる かい: 1かいと、着いたことのある 5つごとの かいの つぎ */
export function startFloors(best: number): number[] {
  const out = [1];
  for (let f = 6; f <= best; f += 5) out.push(f);
  return out;
}

// ===== 保存の読み戻し =====

export function cleanMugen(v: unknown): Mugen {
  const m = newMugen();
  if (!v || typeof v !== 'object') return m;
  const o = v as Record<string, unknown>;
  const int = (n: unknown, max = 1e6) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);
  const strs = (a: unknown) => (Array.isArray(a) ? a.filter((s): s is string => typeof s === 'string') : []);
  const plus = (o.plus && typeof o.plus === 'object' ? o.plus : {}) as Record<string, unknown>;
  for (const k of TOOL_KINDS) m.plus[k] = int(plus[k]);
  const h = o.home as Record<string, unknown> | null | undefined;
  if (h && typeof h === 'object' && int(h.lv) > 0) m.home = { lv: int(h.lv), x: int(h.x), y: int(h.y), z: int(h.z), rot: int(h.rot, 3) };
  m.best = int(o.best);
  m.deep = int(o.deep);
  m.seen = int(o.seen, Number.MAX_SAFE_INTEGER);
  m.wide = o.wide !== false;
  // 並びの番号がブロックの番号になるので、おかしな物も所はつめない
  m.mix = Array.isArray(o.mix) ? o.mix.slice(0, 96).map(s => (typeof s === 'string' ? s : '')) : [];
  m.found = strs(o.found);
  return m;
}
