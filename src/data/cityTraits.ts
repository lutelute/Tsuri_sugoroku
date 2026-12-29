// まちづくり: 町の特色（企画書⑪）。町ごとに 1〜2 個の特色を付け、町の格を上書きできる。
//
// - 特色の効果（建てられる建物・需要・収入・公害・季節）はここの TOWN_TRAITS にまとめる。
//   数値は難易度調整係が balance.city.sim.test.ts で測って調整する（CITY_ECONOMY とは別に置く）。
// - 町の割り当ては CITY_TRAITS。実在の地理と歴史に沿う（古都・門前町、開港の港、工業地帯、城下町、豪雪地、温泉地）。
// - cls は町の格の上書き。マスの種類から決まる格が実態と合わない町だけ直す（例: 神戸は温泉町 → 都市）。
// - 効果の計算は src/game/cityTraits.ts、町の情報・需要・収入への組み込みは src/game/city.ts。
import type { BuildingKind, TownClass } from '../game/city';
import type { MarkName } from '../game/markName';

export type TownTraitId = 'koto' | 'kowan' | 'kogyo' | 'joka' | 'yukiguni' | 'yunomachi';

/** 季節の補正（months の月に kind の収入を mul 倍） */
export interface TraitSeasonRule {
  months: number[];
  kind: BuildingKind;
  mul: number;
}

export interface TownTraitDef {
  id: TownTraitId;
  /** 札に出す名前 */
  name: string;
  /** 絵の記号（飾り） */
  mark: MarkName;
  /** 札の色 */
  color: string;
  /** ひとことの由来（効果の説明は数値から自動で作る） */
  flavor: string;
  /** 町の格に関係なく建てられるようになる建物 */
  allowAdd?: BuildingKind[];
  /** 需要の上乗せ（r=住宅 c=商業 i=工業） */
  demand?: { r?: number; c?: number; i?: number };
  /** 建物の種類ごとの収入の倍率（正の収入だけに掛ける） */
  incomeMul?: Partial<Record<BuildingKind, number>>;
  /** この町の工業が出す公害の倍率（近くの町へ流れる分にも効く） */
  pollutionMul?: number;
  /** 季節の補正。季節の暦（city.ts の SEASONS）が同じ月・同じ建物を同じ向きに動かすときは重ねない */
  season?: TraitSeasonRule[];
}

export const TOWN_TRAITS: Record<TownTraitId, TownTraitDef> = {
  koto: {
    id: 'koto', name: '歴史の町', mark: 'torii', color: '#b0417a',
    flavor: '昔の都や、有名なお寺・神社のある町。観光客でにぎわう',
    allowAdd: ['tourism'],
    incomeMul: { tourism: 1.4 },
  },
  kowan: {
    id: 'kowan', name: '貿易の町', mark: 'ship', color: '#2f7fb0',
    flavor: '外国との貿易で大きくなった港の町。船とお店が集まる',
    allowAdd: ['port', 'tourism'],
    incomeMul: { com: 1.2 },
  },
  kogyo: {
    id: 'kogyo', name: '工場の町', mark: 'smoke', color: '#a07424',
    flavor: '工場がたくさん集まる町。公害をへらす工夫も進んでいる',
    demand: { i: 0.8 },
    pollutionMul: 0.7,
  },
  joka: {
    id: 'joka', name: 'お城の町', mark: 'castle', color: '#7a5a2a',
    flavor: 'お城のまわりに広がった町。お城は観光名所になる',
    allowAdd: ['tourism'],
    demand: { c: 0.3 },
    incomeMul: { tourism: 1.2 },
  },
  yukiguni: {
    id: 'yukiguni', name: '雪国', mark: 'snow', color: '#5f86a8',
    flavor: '冬は雪がたくさん積もる。くらしは大変だけど、雪まつりにお客さんが集まる',
    season: [
      { months: [12, 1, 2], kind: 'res', mul: 0.9 },
      { months: [2], kind: 'tourism', mul: 2 },
    ],
  },
  yunomachi: {
    id: 'yunomachi', name: '温泉の町', mark: 'onsen', color: '#c0583a',
    flavor: '有名な温泉のある町。寒い季節ほどお客さんが増える',
    season: [{ months: [12, 1, 2], kind: 'tourism', mul: 1.5 }],
  },
};

export interface TownTraitEntry {
  traits: TownTraitId[];
  /** 町の格の上書き（マスの種類から決まる格が実態と合わない町だけ） */
  cls?: TownClass;
  /** なぜこの特色・格なのか（札の説明に出す） */
  note: string;
}

/** 町 → 特色。ここにない町は特色なし（町の格もマスの種類どおり） */
export const CITY_TRAITS: Record<string, TownTraitEntry> = {
  // ===== 北海道 =====
  sapporo: { traits: ['yukiguni'], note: '冬は雪がたくさん積もる、北海道でいちばん大きな町' },
  asahikawa: { traits: ['yukiguni'], cls: 'market', note: '北海道の北のほうで、いちばんお店の多い町' },
  otaru: { traits: ['yukiguni'], note: '運河と雪の明かりで有名な港町' },
  hakodate: { traits: ['kowan'], note: '日本で最初に、外国の船が来るようになった港のひとつ' },
  // ===== 東北 =====
  aomori: { traits: ['yukiguni'], note: '雪がとても多い港町' },
  akita: { traits: ['yukiguni'], note: '雪がとても多い町' },
  yamagata: { traits: ['yukiguni', 'yunomachi'], note: '雪の多い山の中に、有名な温泉がある' },
  sakata: { traits: [], cls: 'market', note: '昔、船で物を運ぶお店が大きくなった港町' },
  kamaishi: { traits: ['kogyo'], note: '日本で初めて、大きな工場で鉄を作った町' },
  // ===== 関東（盤面の地方分けでは新潟も関東） =====
  niigata: { traits: ['yukiguni'], note: '雪国の入り口にある大きな港の町' },
  yokohama: { traits: ['kowan'], note: '外国の船が来るようになって大きくなった港の町' },
  kamakura: { traits: ['koto'], note: '昔、武士が政治をした町。大仏と古いお寺がある' },
  nikko: { traits: ['koto'], note: '日光東照宮のある町' },
  // ===== 中部 =====
  nagano: { traits: ['koto', 'yukiguni'], note: '善光寺のある町。冬は雪が多い' },
  toyama: { traits: ['yukiguni'], note: '雪の多い立山が見える港町' },
  kanazawa: { traits: ['joka', 'yukiguni'], note: '大きなお城のある町。冬は雪が多い' },
  takayama: { traits: ['koto', 'yukiguni'], note: '昔の町並みがのこる山の町。冬は雪が多い' },
  nagoya: { traits: ['kogyo'], note: '自動車などの工場がたくさん集まる町' },
  matsumoto: { traits: ['joka'], note: '黒いお城で有名な町' },
  hamamatsu: { traits: ['kogyo'], note: '楽器とオートバイの工場で有名な町' },
  // ===== 近畿 =====
  kyoto: { traits: ['koto'], note: '千年以上、日本の都だった町' },
  nara: { traits: ['koto'], note: '大仏とシカで有名な、昔の都' },
  ise: { traits: ['koto'], note: '伊勢神宮のある町' },
  kobe: { traits: ['kowan'], cls: 'city', note: '外国の船が来るようになって大きくなった港の町' },
  // ===== 中国 =====
  matsue: { traits: ['joka'], note: '大きな湖のそばの、お城の町' },
  kurashiki: { traits: ['kogyo'], cls: 'market', note: '白いかべの倉庫がならぶ町並みと、海のそばの工場で有名' },
  hagi: { traits: ['joka'], note: '昔、日本を変えようとした人たちが育ったお城の町' },
  // ===== 四国 =====
  matsuyama: { traits: ['yunomachi'], note: '道後温泉のある町' },
  // ===== 九州・沖縄 =====
  fukuoka: { traits: ['kowan'], note: 'アジアの国々に近い、大きな港の町' },
  nagasaki: { traits: ['kowan'], note: '昔から外国の船が来た港の町' },
  kumamoto: { traits: ['joka'], note: '大きな石がきのお城がある町' },
  beppu: { traits: ['yunomachi'], note: '町じゅうから湯気が上がる、日本一の温泉の町' },
  kirishima: { traits: ['yunomachi'], cls: 'onsen', note: '霧島の山に、たくさんの温泉がある' },
  nobeoka: { traits: ['kogyo'], note: '化学工場で大きくなった町' },
};
