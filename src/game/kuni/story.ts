// くにづくり: ストーリー（章と おねがい）・ひらめき・はつめい・たからばこの中身・村の おねがい。
// - おねがいを かなえると「ひらめき」がもらえ、その章のを ぜんぶ かなえると つぎの章へ進む。章が進むと、作れる物が増える。
// - ひらめきは「はつめい」（せっけいずと作り方を開く）と、むずかしい おねがいを とばすのに使う。おてつだいポイントからも もらえる。
// - いえは3つめの章。もの（しま）・だいくさん（すごろくと おてつだい）・ひと（さかなの ずかん）が そろって、はじめて ひとが すむ。
// - ひらめきが無くても、ストーリーは最後まで進める（作り方が開くのが遅くなるだけ）。
import { bestTier, countOf } from './blocks';
import type { Items, Recipe } from './blocks';
import { BIG_COUNT, BLUEPRINTS } from './blueprints';
import { kindsOf } from './tsuri';
import { relicCount } from './adventure';
import { TOWN_PLANS } from './crew';
import type { Blueprint } from './blueprints';
import type { Census } from './nation';
import type { Nation } from './save';
import type { ZoneId } from './world';

/** 手引きの指が指す所。tree・cave は島の中、ほかは画面の data-kuni の名前 */
export type HintTarget = 'tree' | 'craft' | 'plan' | 'place' | 'sea' | ZoneId;

export interface Quest {
  id: string;
  text: string;
  /** どうやるか（短く） */
  how: string;
  need: number;
  now: (n: Nation, c: Census) => number;
  /** かなえると もらえる ひらめき */
  idea: number;
  /** 指さす所と、開いた画面の中で指す物 */
  at?: HintTarget;
  pick?: string;
}

export interface Chapter {
  id: string;
  name: string;
  /** かめじいの はなし */
  tale: string;
  quests: readonly Quest[];
  /** 章が終わったときの おくりもの */
  gift: Items;
}

/** したことの記録（nation.log）の数 */
export const did = (n: Nation, key: string): number => n.log[key] ?? 0;
const q = (id: string, text: string, how: string, need: number, idea: number, now: Quest['now'], at?: HintTarget, pick?: string): Quest => ({ id, text, how, need, idea, now, at, pick });
const has = (v: boolean): number => (v ? 1 : 0);
/** いままでに建てた大物の種類 */
export const bigsDone = (n: Nation): number => BLUEPRINTS.filter(b => b.big && did(n, `bp:${b.id}`) > 0).length;

/** はじめての いえと ひと。さかなの ずかんが 10しゅるいで、ふたり やって くる（crew.speciesFor） */
const FIRST_HOME: readonly Quest[] = [
  q('koya', 'ちいさな いえを たてよう', 'せっけいず → ちいさな いえ', 2, 2, (_, c) => c.homes, 'plan', 'koya'),
  q('tanbo', 'たんぼを つくろう', 'せっけいず → たんぼ', 3, 2, (_, c) => c.tanbo, 'plan', 'tanbo'),
  q('people', 'ふたり すむ しまに しよう', 'いえと たべものと、10しゅるいの さかなで ひとが くる', 2, 1, (_, c) => c.people),
];

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'mujinto', name: 'むじんとう', tale: 'わしは かめじい。この しまに くるのは きみが はじめてじゃ。まずは きを きって、ねる ところを つくろう。', gift: { onigiri: 3, sekitan: 4, kami: 3 },
    quests: [
      q('logs', 'まるたを 10こ あつめよう', 'きを ゆびで ながおし', 10, 1, n => did(n, 'get:maruta'), 'tree'),
      q('dai', 'さぎょうだいを つくって おこう', 'つくる → さぎょうだい → おく', 1, 1, (_, c) => has(c.dai), 'craft', 'sagyoudai'),
      q('tent', 'はっぱの テントを たてよう', 'せっけいず → はっぱの テント', 1, 1, (n, c) => Math.max(did(n, 'bp:tent'), c.homes), 'plan', 'tent'),
    ],
  },
  {
    id: 'ishi', name: 'いしの どうぐ', tale: 'これで あめが ふっても だいじょうぶ。じゃが、いえを たてるには かわらが いる。いしを ほって、かまどを つくろう。', gift: { nendo: 26, suna: 14, nuno: 3, sekitan: 4 },
    quests: [
      q('tsuru', 'きの つるはしを つくろう', 'さぎょうだいが あると つくれる', 1, 1, n => has(bestTier(n.items, 'tsuru') >= 1), 'craft', 'tsuru1'),
      q('stone', 'いしを 20こ ほろう', 'つちを したに ほると いしが でる', 20, 2, n => did(n, 'get:ishi')),
      q('kamado', 'かまどを つくって おこう', 'いし 8こで つくれる', 1, 2, (_, c) => has(c.kama), 'craft', 'kamado'),
    ],
  },
  {
    id: 'ie', name: 'はじめの いえ', tale: 'いよいよ いえじゃ。かわらを やいて、だいくさんを よぼう。きみが つった さかなの うわさを きいて、すみたい ひとも やって くるぞ。', gift: { nuno: 3, kami: 4, maruta: 6 },
    quests: [
      q('kawara', 'かわらを やこう', 'ねんどを かまどで やく', 1, 1, n => did(n, 'make:kawara'), 'craft', 'kawara'),
      ...FIRST_HOME,
    ],
  },
  {
    id: 'doukutsu', name: 'やまの ほらあな', tale: 'やまの ふもとに ほらあなが ある。ちかには たからものが いっぱいじゃ。くらい ところには ようかいも でる。たいまつを わすれずにな。', gift: { taimatsu: 12, onigiri: 4, nuno: 4 },
    quests: [
      q('tsuru2', 'いしの つるはしを つくろう', 'てつを ほるのに いる', 1, 2, n => has(bestTier(n.items, 'tsuru') >= 2), 'craft', 'tsuru2'),
      q('torch', 'たいまつを 6こ おこう', 'くらい ところを あかるく', 6, 2, n => did(n, 'put:taimatsu'), 'craft', 'taimatsu'),
      q('cave', 'ほらあなに はいろう', 'あかい やじるしの ほうへ あるこう', 1, 2, n => did(n, 'zone:doukutsu'), 'doukutsu'),
      q('tetsu', 'てつの つるはしを つくろう', 'てつの つぶを かまどで やく', 1, 3, n => has(bestTier(n.items, 'tsuru') >= 3), 'craft', 'tsuru3'),
    ],
  },
  {
    id: 'machi', name: 'にぎやかな まち', tale: 'しまが にぎやかに なってきた。おみせを ひらいて、あかりを ともそう。だいくの みんなも はりきっておる。', gift: { nuno: 6, kami: 6, tetsu: 4, nendo: 20 },
    quests: [
      q('lamps', 'あかりを 8こ ともそう', 'ちょうちんや あんどんを おく', 8, 2, (_, c) => c.lamps),
      q('mise', 'おみせを たてよう', 'せっけいず → おみせ', 3, 2, (_, c) => c.noren, 'plan', 'mise'),
      q('people5', '5にん すめる しまに しよう', 'いえと たんぼを ふやそう', 5, 3, (_, c) => c.people),
    ],
  },
  {
    id: 'mizuumi', name: 'ちていの みずうみ', tale: 'ほらあなの おくに、だれも しらない みずうみが あるそうじゃ。むかしの たからばこも のこって おるらしい。', gift: { glass: 12, sakana: 6, onigiri: 5 },
    quests: [
      q('lake', 'ちていの みずうみを みつけよう', 'ほらあなを したへ', 1, 3, n => did(n, 'zone:mizuumi'), 'mizuumi'),
      q('chest', 'たからばこを 2つ あけよう', 'しまの あちこちに かくれている', 2, 3, n => did(n, 'chest')),
      q('big1', 'おおものを 1つ たてよう', 'せっけいず → おおもの', 1, 3, n => bigsDone(n), 'plan'),
    ],
  },
  {
    id: 'kinoko', name: 'きのこの もり', tale: 'みずうみの さきには、ひかる きのこの もりが ある。ようかいたちの あそびばじゃ。かたなを もって いくと よいぞ。', gift: { kinokojiru: 4, tetsu: 6, nuno: 6 },
    quests: [
      q('mori', 'きのこの もりへ いこう', 'みずうみの さきへ', 1, 3, n => did(n, 'zone:kinoko'), 'kinoko'),
      q('hikari', 'ひかる きのこを 5こ とろう', 'あおく ひかっているよ', 5, 2, n => did(n, 'get:hikari_kinoko')),
      q('win', 'ようかいを 5ひき おいはらおう', 'ちかづいて たたくと けむりに なる', 5, 3, n => did(n, 'win')),
    ],
  },
  {
    id: 'miyako', name: 'はなの みやこ', tale: 'むらが まちに、まちが みやこに。いしがきを つんで、いけすを つくって、りっぱな みやこに しよう。', gift: { kin: 4, nendo: 30, suna: 30, kami: 10 },
    quests: [
      q('people9', '9にん すめる しまに しよう', 'ながやが べんり', 9, 3, (_, c) => c.people),
      q('ishigaki', 'いしがきを 24こ つもう', 'いしから つくれる', 24, 2, (_, c) => c.ishigaki, 'craft', 'ishigaki'),
      q('ikesu', 'いけすを つくろう', 'ガラスと てつと さかなで つくる', 1, 3, (_, c) => c.ikesu, 'craft', 'ikesu'),
    ],
  },
  {
    id: 'suishou', name: 'すいしょうの ま', tale: 'ちの そこに、ほしぞらのような へやが ある。そこに ねむる ダイヤは、どんな いわも くだくそうじゃ。', gift: { suishou_b: 8, hikari: 4, dango: 4 },
    quests: [
      q('ma', 'すいしょうの まへ いこう', 'きのこの もりの さきへ', 1, 3, n => did(n, 'zone:suishou'), 'suishou'),
      q('dia', 'ダイヤを 3こ ほろう', 'そこに ちかい くろい いわの なか', 3, 3, n => did(n, 'get:kongou')),
      q('tsuru4', 'ダイヤの つるはしを つくろう', 'ダイヤ 3こと いた', 1, 4, n => has(bestTier(n.items, 'tsuru') >= 4), 'craft', 'tsuru4'),
    ],
  },
  {
    id: 'oni', name: 'おにの しろ', tale: 'いちばん そこに おにの しろが ある。おおおにが ちからじまんを しておる。かって なかよく なれば、つのを くれるぞ。', gift: { kin: 8, tsuno: 2, dango: 5 },
    quests: [
      q('shiro', 'おにの しろへ いこう', 'すいしょうの まの さき、いちばん したへ', 1, 3, n => did(n, 'zone:oni'), 'oni'),
      q('oni3', 'おにを 3にん まかそう', 'たたかれる まえに さがると よい', 3, 4, n => did(n, 'win:oni')),
      q('boss', 'おおおにに かとう', 'じめんを たたいた あとは ふらふら', 1, 6, n => did(n, 'win:ooni')),
    ],
  },
  {
    id: 'kuni', name: 'くにびらき', tale: 'さあ、いよいよ くにびらきじゃ。おしろを たてて、たかい ところに はたを かかげよう。', gift: { kin: 16, kongou: 3, hikari: 8 },
    quests: [
      q('oshiro', 'おしろを たてよう', 'せっけいず → おしろ', 1, 4, n => did(n, 'bp:shiro'), 'plan', 'shiro'),
      q('people14', '14にん すめる しまに しよう', 'いえと たんぼと いけす', 14, 4, (_, c) => c.people),
      q('kinB', 'きんの ブロックを 2つ おこう', 'きんは ふかい ところに ある', 2, 3, (_, c) => c.kinB),
    ],
  },
  {
    id: 'yume', name: 'ゆめの しま', tale: 'ここからは きみの ゆめの しまじゃ。おおものを ならべて、うみの むこうの ひとたちを おどろかせよう。', gift: { kin: 30, kongou: 6 },
    quests: [
      q('bigs', 'おおものを 6つ たてよう', 'せっけいず → おおもの', 6, 6, n => bigsDone(n), 'plan'),
      q('people24', '24にん すめる しまに しよう', 'まちを ひろげよう', 24, 6, (_, c) => c.people),
      q('asks', 'むらの おねがいを 10かい かなえよう', 'おはなし → むらの おねがい', 10, 6, n => did(n, 'ask')),
    ],
  },
  {
    id: 'shimajima', name: 'しまじまの くに', tale: 'うみの むこうにも、しまが いくつも あるそうじゃ。はしを かけて、しんかんせんを はしらせて、うみ いちばんの くにに しよう。', gift: { kin: 40, kongou: 8, hikari: 12 },
    quests: [
      q('isles', 'しまを 5つ みつけよう', 'うみの ちず → くもを おす', 5, 6, n => did(n, 'isle'), 'sea'),
      q('links', 'しまと しまを 3かい つなごう', 'うみの ちず → つなぐ', 3, 6, n => did(n, 'link'), 'sea'),
      q('friend', 'よその くにと なかよしに なろう', 'おねがいを 3つ かなえる', 1, 6, n => did(n, 'friend'), 'sea'),
    ],
  },
];
export const LAST_CHAPTER = CHAPTERS.length;

/**
 * v6.2 までの順番（いえ → いしの どうぐ）。その途中だった くに（Nation.old）は、2つめと3つめの章だけ この順のまま続ける。
 * 4つめからは どちらも同じ。
 */
const OLD_CHAPTERS: readonly Chapter[] = CHAPTERS.map((c, i) => (
  i === 1 ? { ...CHAPTERS[2], gift: { nuno: 3, kami: 4, maruta: 6 }, quests: FIRST_HOME }
    : i === 2 ? {
      ...CHAPTERS[1], gift: { nendo: 16, suna: 12, sekitan: 6 },
      quests: [
        ...CHAPTERS[1].quests.filter(v => v.id !== 'tsuru'),
        q('tsuru2', 'いしの つるはしを つくろう', 'つくる → どうぐ', 1, 2, n => has(bestTier(n.items, 'tsuru') >= 2), 'craft', 'tsuru2'),
      ],
    } : c));
export const chaptersOf = (n: Pick<Nation, 'old'>): readonly Chapter[] => (n.old ? OLD_CHAPTERS : CHAPTERS);

/** いまの章（ぜんぶ終わっていれば undefined） */
export const chapterOf = (n: Pick<Nation, 'chapter' | 'old'>): Chapter | undefined => chaptersOf(n)[n.chapter];
/** おねがいを とばすのに要る ひらめき */
export const skipCost = (quest: Quest): number => quest.idea + 2;

export interface Progress { nation: Nation; quests: Quest[]; from: number; to: number }
/** かなった おねがいを調べて、ひらめきと章を進める */
export function advance(n0: Nation, c: Census): Progress {
  let n = n0;
  const quests: Quest[] = [];
  for (;;) {
    const ch = chapterOf(n);
    if (!ch) break;
    const fresh = ch.quests.filter(v => !n.done.includes(v.id) && v.now(n, c) >= v.need);
    if (fresh.length) {
      quests.push(...fresh);
      n = { ...n, done: [...n.done, ...fresh.map(v => v.id)], idea: n.idea + fresh.reduce((s, v) => s + v.idea, 0) };
    }
    if (!ch.quests.every(v => n.done.includes(v.id))) break;
    const items = { ...n.items };
    for (const [k, v] of Object.entries(ch.gift)) items[k] = (items[k] ?? 0) + v;
    n = { ...n, chapter: n.chapter + 1, done: [], items };
  }
  return { nation: n, quests, from: n0.chapter, to: n.chapter };
}

// ===== はつめい（ひらめきで開く） =====

export interface RecipeGroup { id: string; name: string; desc: string; ch: number; cost: number; pic: string }
/** 作り方の組（blocks の Recipe.gate と同じ名前） */
export const RECIPE_GROUPS: readonly RecipeGroup[] = [
  { id: 'iro', name: 'いろいろな いろ', desc: 'しろ・みずいろ など 6しょく', ch: 1, cost: 1, pic: 'iro_mizu' },
  { id: 'kawara', name: 'いろがわら', desc: 'あかと あおの かわら', ch: 3, cost: 2, pic: 'akagawara' },
  { id: 'shougatsu', name: 'おしょうがつ', desc: 'かどまつ・かがみもち・きんの びょうぶ', ch: 4, cost: 2, pic: 'kadomatsu' },
  { id: 'irogarasu', name: 'いろガラス', desc: 'ひかりを とおす 4しょく', ch: 5, cost: 2, pic: 'glass_ao' },
  { id: 'matsuri', name: 'おまつり', desc: 'たいこ・こいのぼり・はなび', ch: 6, cost: 3, pic: 'hanabi' },
  { id: 'houseki', name: 'ほうせきの ブロック', desc: 'るり・ひすい・ダイヤ', ch: 8, cost: 3, pic: 'kongou_b' },
];

export interface Invention { id: string; name: string; desc: string; ch: number; cost: number; bp?: Blueprint; pic?: string }
/** ひらめきで開く物の一覧（章の早い順） */
export const INVENTIONS: readonly Invention[] = [
  ...BLUEPRINTS.filter(b => b.cost > 0).map(b => ({ id: b.id, name: b.name, desc: b.desc, ch: b.ch, cost: b.cost, bp: b })),
  ...RECIPE_GROUPS.map(g => ({ ...g, id: `r:${g.id}` })),
].sort((a, b) => a.ch - b.ch || a.cost - b.cost);

/** この章まで進むと（はじめの いえが すんだら）、じぶんの いえと、まちづくりで おぼえた せっけいずが使える */
export const AFTER_HOME = 3;
/** その せっけいずが使えるか（章で開く・ひらめきで開く・まちづくりで おぼえた） */
export function bpOpen(n: Pick<Nation, 'chapter' | 'known' | 'plans' | 'old'> & Partial<Pick<Nation, 'tsuri' | 'mugen' | 'log'>>, bp: Blueprint): boolean {
  if (bp.relics) return relicCount(n.log ?? {}) >= bp.relics;
  if (bp.deep) return (n.mugen?.deep ?? 0) >= bp.deep;
  if (bp.book) return !!n.tsuri && kindsOf(n.tsuri) >= bp.book;
  if (n.known.includes(bp.id) || learned(n, bp)) return true;
  return bp.cost === 0 && n.chapter >= (n.old && bp.ch < AFTER_HOME ? 0 : bp.ch);
}
/** まちづくりで建てたことがあって、つかえる物か */
export const learned = (n: Pick<Nation, 'chapter' | 'plans'>, bp: Blueprint): boolean => n.chapter >= AFTER_HOME && n.plans.some(k => TOWN_PLANS[k]?.includes(bp.id));
/** じぶんの いえを建てられるか（前から建てている人は、そのまま） */
export const homeOpen = (n: Pick<Nation, 'chapter' | 'old' | 'mugen'>): boolean => n.chapter >= AFTER_HOME || !!n.old || !!n.mugen.home;
/** その作り方が開いているか（置き場所の さぎょうだい・かまど は別に見る） */
export function gateOpen(n: Pick<Nation, 'known'>, r: Recipe): boolean {
  return !r.gate || n.known.includes(`r:${r.gate}`);
}
/** 章が進んで新しく使える・はつめいできる物 */
export function newIn(ch: number): { ready: Blueprint[]; ideas: Invention[] } {
  return { ready: BLUEPRINTS.filter(b => b.ch === ch && b.cost === 0 && !b.book && !b.deep && !b.relics), ideas: INVENTIONS.filter(v => v.ch === ch) };
}

// ===== たからばこ・村の おねがい =====

const LOOT: readonly Items[] = [
  { kin: 3, nuno: 5, onigiri: 3 }, { tetsu: 6, sekitan: 8, taimatsu: 8 }, { ruri: 6, kami: 6, dango: 2 }, { glass: 16, sakana: 5, hikari: 2 },
  { dou: 8, nendo: 20, tamagoyaki: 3 }, { kongou: 1, nuno: 6, taimatsu: 8 }, { hisui: 2, kin: 2, kome: 8 }, { sakura_nae: 4, momiji_nae: 4, hana: 6 },
];
/** たからばこの中身（場所で決まる）。いちばん底の おにの しろ は特別 */
export function chestLoot(x: number, y: number, z: number): { items: Items; idea: number } {
  if (y < 11) return { items: { kin: 12, kongou: 4, tsuno: 1, dango: 5 }, idea: 5 };
  return { items: LOOT[(x * 5 + z * 3 + y) % LOOT.length], idea: 2 };
}

const ASKS: readonly { key: string; n: number; ch: number }[] = [
  { key: 'maruta', n: 8, ch: 0 }, { key: 'hana', n: 4, ch: 0 }, { key: 'suna', n: 10, ch: 0 }, { key: 'nendo', n: 8, ch: 0 }, { key: 'take', n: 6, ch: 0 }, { key: 'tamago', n: 3, ch: 1 },
  { key: 'onigiri', n: 4, ch: 1 }, { key: 'ishi', n: 16, ch: 2 }, { key: 'sekitan', n: 6, ch: 2 }, { key: 'gyunyu', n: 2, ch: 2 }, { key: 'kabocha', n: 2, ch: 2 }, { key: 'yakizakana', n: 3, ch: 3 }, { key: 'kinoko', n: 5, ch: 3 },
  { key: 'dou', n: 4, ch: 3 }, { key: 'nuno', n: 4, ch: 3 }, { key: 'glass', n: 8, ch: 4 }, { key: 'kinokojiru', n: 3, ch: 5 }, { key: 'ruri', n: 4, ch: 5 }, { key: 'dango', n: 3, ch: 6 }, { key: 'kin', n: 2, ch: 7 }, { key: 'suishou', n: 3, ch: 8 },
];
/** 村の人の いまの おねがい（人がいないと無い）。かなえるたびに変わる */
export function askOf(n: Nation, people: number): { key: string; n: number } | null {
  if (people <= 0) return null;
  const pool = ASKS.filter(a => a.ch <= n.chapter);
  const a = pool[(n.seed + did(n, 'ask') * 7) % pool.length];
  return { key: a.key, n: a.n };
}
export const askReady = (n: Nation, a: { key: string; n: number }): boolean => countOf(n.items, a.key) >= a.n;
/** 大物の数（画面の「3/14」に使う） */
export { BIG_COUNT };
