// くにづくり: 島の動物と、くらがりに出る ようかい（名前・強さ・もらえる物）。動き方は components/kuni/engine/mobs.ts。
import type { Items } from './blocks';

export type AnimalKind = 'tori' | 'ushi' | 'hitsuji' | 'shika' | 'usagi' | 'pengin' | 'kani' | 'tanuki';
export type YokaiKind = 'kasa' | 'chochin' | 'oni' | 'oni_ao' | 'ooni' | 'hitodama' | 'kappa' | 'nurikabe' | 'gasha';
/** むげんの あな に出る ようかい */
export type PitKind = YokaiKind;
export type MobKind = AnimalKind | YokaiKind;

export interface Animal {
  name: string;
  /** はじめに家の島にいる数（ほかの島は isles.ts） */
  n: number;
  /** なでると もらえる物 */
  gift: Items;
  say: string;
}
export const ANIMALS: Record<AnimalKind, Animal> = {
  tori: { name: 'にわとり', n: 4, gift: { tamago: 1 }, say: 'コケッ' },
  ushi: { name: 'うし', n: 3, gift: { gyunyu: 1 }, say: 'モーゥ' },
  hitsuji: { name: 'ひつじ', n: 4, gift: { nuno: 2 }, say: 'メェー' },
  shika: { name: 'しか', n: 3, gift: { kusamura: 1, hana: 1 }, say: 'ピィ' },
  usagi: { name: 'うさぎ', n: 4, gift: { hana: 1 }, say: 'ぴょん' },
  // 海の むこうの島にいる
  pengin: { name: 'ペンギン', n: 0, gift: { sakana: 1 }, say: 'ペタペタ' },
  kani: { name: 'かに', n: 0, gift: { sango: 1 }, say: 'チョキ チョキ' },
  tanuki: { name: 'たぬき', n: 0, gift: { happa: 3, kinoko: 1 }, say: 'ポンポコ' },
};
/** なでてから、つぎに物をくれるまでの秒数 */
export const PET_REST = 45;

export interface Yokai {
  name: string;
  hp: number;
  /** たたかれると へる げんき */
  hit: number;
  speed: number;
  drop: Items;
  /** ストーリーの記録に足す名前（win は どれでも足す） */
  log: string;
}
export const YOKAI: Record<YokaiKind, Yokai> = {
  kasa: { name: 'からかさおばけ', hp: 4, hit: 1, speed: 2.1, drop: { kami: 1, take: 1 }, log: 'win:kasa' },
  chochin: { name: 'ちょうちんおばけ', hp: 5, hit: 1, speed: 1.9, drop: { chochin: 1, sekitan: 1 }, log: 'win:chochin' },
  oni: { name: 'あかおに', hp: 12, hit: 2, speed: 2.5, drop: { tetsu: 2, tsuno: 1 }, log: 'win:oni' },
  oni_ao: { name: 'あおおに', hp: 10, hit: 2, speed: 2.8, drop: { kin: 1, tsuno: 1 }, log: 'win:oni' },
  ooni: { name: 'おおおに', hp: 80, hit: 3, speed: 2.7, drop: { trophy: 1, kin: 10, kongou: 3, tsuno: 3 }, log: 'win:ooni' },
  // むげんの あな だけに出る
  hitodama: { name: 'ひとだま', hp: 3, hit: 1, speed: 3.1, drop: {}, log: 'win:hitodama' },
  kappa: { name: 'かっぱ', hp: 8, hit: 2, speed: 2.9, drop: {}, log: 'win:kappa' },
  nurikabe: { name: 'ぬりかべ', hp: 20, hit: 2, speed: 1.3, drop: {}, log: 'win:nurikabe' },
  gasha: { name: 'がしゃどくろ', hp: 64, hit: 3, speed: 2.3, drop: {}, log: 'win:gasha' },
};
/** 大きくて、たたいただけでは すこししか へらない ぬし（地面をたたいて ふらふらの間に きく） */
export const isBoss = (k: MobKind): boolean => k === 'ooni' || k === 'gasha';
/** ふらふらでない ぬし に きく分 */
export const BOSS_GUARD = 0.15;
export const isYokai = (k: MobKind): k is YokaiKind => k in YOKAI;

/** げんき（ハート）の上限。画面では 2 で1つ */
export const HP_MAX = 10;
/** かたなの段 → 1回たたいたときの強さ */
export const DAMAGE = [1, 2, 3, 4, 6] as const;
/** 地上の夜に ようかいが出はじめる章 */
export const NIGHT_FROM = 3;
