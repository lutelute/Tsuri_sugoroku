// くにづくり: だいくさん（建てる手）・すみたい ひと・まちづくりで おぼえる せっけいず の決まり。
// 4つの遊びが、いえの ちがう所を受けもつ: しま＝もの / 釣り＝ひと / まちづくり＝かたち / おてつだいと すごろく＝て。
// - だいくさんは持ち物の 'daiku'（ひとり＝1）。数は blueprints.workOf が決める（ちいさな いえ で6にん）。
// - 数の大きさは balance.kuni.sim.test.ts で確かめる（釣り旅だけなら、いえ 5回・ふたり 8回ごろ。1局は80回ほど止まる）。

/** だいくさんが来る数 */
export const CREW = {
  /** すごろくで1回止まる */
  stop: 1,
  /** まちづくりで工事を1つする */
  build: 1,
  /** おてつだい1ポイント（いっしょに ひらめきも1つ） */
  point: 3,
  /** 島で朝になる（＋ すむ ひと perPeople にんごとに ひとり） */
  morning: 1,
  perPeople: 4,
  /** v6.2 までの くにを はじめて開いたとき */
  veteran: 30,
} as const;
export const morningCrew = (people: number): number => CREW.morning + Math.floor(people / CREW.perPeople);
/** まちづくりの年度末に、称号1つで もらえる ひらめき */
export const AWARD_IDEA = 2;

/** p にんが すみたくなる、さかなの しゅるいの数（2にんで10、5にんで29、9にんで61、24にんで252）。人がふえるほど、つぎの ひとりが遠くなる */
export const speciesFor = (p: number): number => Math.ceil((p * (p + 18)) / 4);
/** さかなを fish しゅるい釣った人の島に、すみたい ひとの数 */
export function wishOf(fish: number): number {
  let p = 0;
  while (speciesFor(p + 1) <= fish) p++;
  return p;
}

/** まちづくりで建てた物（city.BuildingKind と、線路）→ 島で使えるようになる せっけいず */
export const TOWN_PLANS: Readonly<Record<string, readonly string[]>> = {
  res: ['kaya', 'nagaya'], com: ['mise', 'dangoya'], ind: ['suisha', 'kura'], park: ['niwa', 'hatake'],
  power: ['yagura', 'fusha'], port: ['sanbashi', 'todai'], tourism: ['onsen', 'jinja'], rail: ['eki', 'taikobashi'],
};
/** まちづくりの建物の、くにでの よび名 */
export const TOWN_NAMES: Readonly<Record<string, string>> = {
  res: 'じゅうたく', com: 'しょうてん', ind: 'こうじょう', park: 'こうえん', power: 'はつでんしょ', port: 'ぎょこう', tourism: 'かんこう めいしょ', rail: 'せんろ',
};
/** その せっけいずを おぼえられる、まちづくりの建物 */
export const townFor = (bp: string): string | undefined => Object.keys(TOWN_PLANS).find(k => TOWN_PLANS[k].includes(bp));
/** すごろくから島へ届く物のうち、持ち物ではない物の名前: せっけいずの たね（plan_res など）と ひらめき */
export const PLAN_KEY = 'plan_';
export const IDEA_KEY = 'idea';
export const isNews = (k: string): boolean => k === IDEA_KEY || (k.startsWith(PLAN_KEY) && k.slice(PLAN_KEY.length) in TOWN_PLANS);
