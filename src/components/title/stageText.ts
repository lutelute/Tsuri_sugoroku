// 晴れ舞台係（タイトル・設定・結果発表・最終決算）の画面に出す文。
// 漢字はふりがな辞書（data/furigana.ts）で読める語だけを使う。stageText.test.ts が確かめる。
import type { CpuStyle } from '../../game/cpuAI';
import type { Region } from '../../game/types';

/** 設定画面: CPU の人物の一言（性格の説明） */
export const CPU_TRAIT: Record<CpuStyle, string> = {
  steady: 'こつこつ建てる',
  monopoly: '町を独占する',
  racer: '一番乗りをねらう',
};

/** 設定画面の文 */
export const SETUP_TEXT = {
  fishingDesc: '日本をめぐって魚を集め、得点を競う',
  cityDesc: (money: string) => `町に建物を建てて育て、総資産を競う（はじめのお金¥${money}）`,
  accountHelp: '登録した名前とパスワードを入れると、図鑑と道具を使えるよ',
};

/** 地方の名前（結果発表の名場面） */
export const REGION_NAME: Record<Region, string> = {
  hokkaido: '北海道', tohoku: '東北', kanto: '関東', chubu: '中部', kinki: '近畿', chugoku: '中国', shikoku: '四国', kyushu: '九州・沖縄',
};

/** 結果発表の文 */
export const RESULT_TEXT = {
  fishingTitle: '結果発表',
  cityTitle: '結果発表',
  thanks: 'お疲れ様でした',
  tapToSkip: '押すと早送り',
  winnerFishing: '優勝',
  winnerCity: '1位',
  hidden: 'まもなく発表',
  highlights: '今回の名場面',
  breakdown: 'くわしく見る',
  backToTitle: 'タイトルに戻る',
  // 釣り旅の内訳（画面では4〜5行にまとめて見せる）
  fishPoints: '魚の得点',
  rareAndGiant: 'レアと巨大魚',
  regionAndBook: '地方と図鑑',
  tournament: '釣り大会',
  goalAndMoney: 'ゴールとお金',
  shortTrip: 'みじかい旅',
  rarity: 'レアな魚',
  region: '地方の魚あつめ',
  encyclopedia: '図鑑',
  giant: '巨大魚',
  finish: 'ゴール順位',
  money: '残ったお金',
  // まちづくりの内訳
  cash: '所持金',
  property: '建物の価値',
  population: '人口',
  buildings: '建物',
  monopolies: '独占した町',
  caught: '釣った魚',
  // 名場面
  bigCatch: 'いちばんの大物',
  newSpecies: '図鑑に新しく入った魚',
  conquered: '魚を集めきった地方',
  noConquest: 'いちばん釣った地方',
  bestMonth: 'いちばん資産が増えた月',
  biggestTown: 'いちばん大きな町',
  titles: 'もらった賞',
  titlesByYear: '年ごとの賞',
  assetChart: '総資産の変化',
};

/** すべての文（読みの確かめ用） */
export function allStageTexts(): string[] {
  return [
    ...Object.values(CPU_TRAIT),
    SETUP_TEXT.fishingDesc,
    SETUP_TEXT.cityDesc('12,000'),
    SETUP_TEXT.accountHelp,
    ...Object.values(REGION_NAME),
    ...Object.values(RESULT_TEXT),
  ];
}
