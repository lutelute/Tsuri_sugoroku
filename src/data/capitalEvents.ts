// 県メインイベント（capitalノードに紐づく固有大イベント）。
// 各 capital ノードの capitalEventId からここを参照する。
// 各県の風土・名物・釣りの特色を反映した選択肢を用意。
// v4.1 調整: 祭りの賞金（宴 ¥1,800〜2,500・名物釣り ¥2,000〜6,000）が釣り旅の収入の約半分を占め、
// お金が使い道なく積み上がっていたため、宴は ¥800〜1,200、名物釣りの報酬は約半分に。
// 特産品の装備は店の価格（equipmentData.ts）の約25%引き。

import type { CapitalEvent } from '../game/types';

export const CAPITAL_EVENTS: Record<string, CapitalEvent> = {
  // ───── 北海道 ─────
  sapporo_event: {
    id: 'sapporo_event',
    title: '札幌の市場まつり',
    flavor: '北海道のおいしいものが大集合。カニを食べようか、ルアーを買おうか。',
    region: 'hokkaido',
    choices: [
      { id: 'kani', label: 'カニを食べる', description: '毛ガニ・ズワイガニ・タラバガニ。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'lure', label: '職人さんのルアーを買う', description: '職人さんが作ったルアーLv4を¥5,900で買う。', effect: { kind: 'specialty_shop', equipmentType: 'lure', level: 4, price: 5900, durabilityBonus: 50 } },
      { id: 'ainu', label: 'アイヌの海のお話を聞く', description: '海の神さまのお話。次のターンは2回動ける。', effect: { kind: 'extra_turn' } },
    ],
  },

  // ───── 東北・青森 ─────
  aomori_event: {
    id: 'aomori_event',
    title: '青森ねぶた祭',
    flavor: '大きなねぶたが町を進む夜。笛と太鼓の音がひびく。',
    region: 'tohoku',
    choices: [
      { id: 'feast', label: 'りんごと海鮮丼を食べる', description: '青森の名物でおなかいっぱい。道具が全部直って＋¥1,200。', effect: { kind: 'feast', moneyBonus: 1200, repairAll: true } },
      { id: 'oma', label: '大間でマグロに挑戦', description: 'クロマグロをねらう（むずかしさ4）。釣れたら¥2,500。', effect: { kind: 'special_fishing', fishId: 'kuromaguro', difficulty: 4, reward: 2500 } },
    ],
  },

  // ───── 宮城・仙台 ─────
  sendai_event: {
    id: 'sendai_event',
    title: '仙台の七夕まつり',
    flavor: '七夕のかざりがゆれる町に、牛タンのいいにおい。',
    region: 'tohoku',
    choices: [
      { id: 'gyutan', label: '牛タンを食べる', description: '炭火で焼いた牛タン。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'rod', label: '職人さんの釣りざおを買う', description: '職人さんが作った釣りざおLv4を¥7,900で買う。', effect: { kind: 'specialty_shop', equipmentType: 'rod', level: 4, price: 7900, durabilityBonus: 30 } },
    ],
  },

  // ───── 関東・東京 ─────
  edo_event: {
    id: 'edo_event',
    title: '東京の夜まつり',
    flavor: '昔からあるおすし屋さんと、にぎやかな市場をまわる夜。',
    region: 'kanto',
    choices: [
      { id: 'sushi', label: 'おすしを食べる', description: 'とれたての魚のおすし。道具が全部直って＋¥1,200。', effect: { kind: 'feast', moneyBonus: 1200, repairAll: true } },
      { id: 'tsukiji', label: '築地で最高のルアーを買う', description: 'プロも使うルアーLv5を¥11,700で買う。', effect: { kind: 'specialty_shop', equipmentType: 'lure', level: 5, price: 11700 } },
      { id: 'haze', label: '隅田川でハゼ釣り大会', description: 'ハゼをねらう（むずかしさ2）。釣れたら¥1,000。', effect: { kind: 'special_fishing', fishId: 'haze', difficulty: 2, reward: 1000 } },
    ],
  },

  // ───── 中部・名古屋 ─────
  nagoya_event: {
    id: 'nagoya_event',
    title: '名古屋の川まつり',
    flavor: '大きな木曽川のそばで、名物のうなぎとみそ煮こみうどん。',
    region: 'chubu',
    choices: [
      { id: 'hitsumabushi', label: 'ひつまぶしを食べる', description: 'うなぎで元気いっぱい。道具が全部直って＋¥1,000。', effect: { kind: 'feast', moneyBonus: 1000, repairAll: true } },
      { id: 'unagi', label: '木曽川でウナギに挑戦', description: '夜の川でウナギをねらう（むずかしさ3）。釣れたら¥1,800。', effect: { kind: 'special_fishing', fishId: 'unagi', difficulty: 3, reward: 1800 } },
    ],
  },

  // ───── 近畿・大阪 ─────
  osaka_event: {
    id: 'osaka_event',
    title: '食いだおれの大阪',
    flavor: 'おいしいものとお買い得品でいっぱいの町。',
    region: 'kinki',
    choices: [
      { id: 'kuidaore', label: '大阪の名物を食べる', description: 'お好み焼き・たこ焼き・串カツ。道具が全部直って＋¥1,000。', effect: { kind: 'feast', moneyBonus: 1000, repairAll: true } },
      { id: 'reel', label: 'お買い得のリールを買う', description: 'とても良いリールLv4を¥7,400で買う。', effect: { kind: 'specialty_shop', equipmentType: 'reel', level: 4, price: 7400, durabilityBonus: 30 } },
      { id: 'tako', label: '明石でタコに挑戦', description: '岩かげのマダコをねらう（むずかしさ3）。釣れたら¥1,800。', effect: { kind: 'special_fishing', fishId: 'madako', difficulty: 3, reward: 1800 } },
    ],
  },

  // ───── 九州・福岡 ─────
  fukuoka_event: {
    id: 'fukuoka_event',
    title: '博多の屋台の夜',
    flavor: '海のそばに屋台がずらり。ラーメンのいいにおい。',
    region: 'kyushu',
    choices: [
      { id: 'yatai', label: '屋台でラーメンを食べる', description: 'となりの人と釣りの話。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'gomasaba', label: 'ゴマサバに挑戦', description: '大きなゴマサバをねらう（むずかしさ2）。釣れたら¥1,200。', effect: { kind: 'special_fishing', fishId: 'saba', difficulty: 2, reward: 1200 } },
    ],
  },

  // ───── 沖縄・那覇 ─────
  okinawa_event: {
    id: 'okinawa_event',
    title: '沖縄の海まつり',
    flavor: 'サンゴ礁に、色あざやかな魚が泳ぐ南の海。',
    region: 'kyushu',
    choices: [
      { id: 'awamori', label: '沖縄料理と海ぶどうを食べる', description: '沖縄のごちそう。道具が全部直って＋¥1,200。', effect: { kind: 'feast', moneyBonus: 1200, repairAll: true } },
      { id: 'gt', label: 'ロウニンアジに挑戦', description: '南の海の大物をねらう（むずかしさ4）。釣れたら¥3,000。', effect: { kind: 'special_fishing', fishId: 'suginami', difficulty: 4, reward: 3000 } },
    ],
  },

  // ───── 北海道・釧路 ─────
  kushiro_event: {
    id: 'kushiro_event',
    title: '釧路の秋まつり',
    flavor: 'タンチョウが飛ぶ湿原の町。サケが川をのぼる季節。',
    region: 'hokkaido',
    choices: [
      { id: 'ramen', label: '釧路ラーメンを食べる', description: '魚のだしのラーメン。道具が全部直って＋¥800。', effect: { kind: 'feast', moneyBonus: 800, repairAll: true } },
      { id: 'sake', label: 'サケに挑戦', description: '川をのぼるサケをねらう（むずかしさ2）。釣れたら¥1,500。', effect: { kind: 'special_fishing', fishId: 'sake', difficulty: 2, reward: 1500 } },
    ],
  },

  // ───── 東北・釜石 ─────
  kamaishi_event: {
    id: 'kamaishi_event',
    title: '三陸の海まつり',
    flavor: 'ぎざぎざの海岸に、魚がたくさん集まる海。',
    region: 'tohoku',
    choices: [
      { id: 'hoya', label: 'ホヤと海の幸を食べる', description: '三陸の海の味。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'mebaru', label: '夜の海でメバルに挑戦', description: '岩場のメバルをねらう（むずかしさ2）。釣れたら¥1,200。', effect: { kind: 'special_fishing', fishId: 'mebaru', difficulty: 2, reward: 1200 } },
    ],
  },

  // ───── 関東・新潟 ─────
  niigata_event: {
    id: 'niigata_event',
    title: '新潟の港まつり',
    flavor: '佐渡島が見える港町。おそばとエビ、深い海の魚。',
    region: 'kanto',
    choices: [
      { id: 'hegisoba', label: 'おそばとエビを食べる', description: '新潟のへぎそばと甘いエビ。道具が全部直って＋¥800。', effect: { kind: 'feast', moneyBonus: 800, repairAll: true } },
      { id: 'nodoguro', label: '日本海でノドグロに挑戦', description: '深い海の高級魚をねらう（むずかしさ3）。釣れたら¥2,200。', effect: { kind: 'special_fishing', fishId: 'nodoguro', difficulty: 3, reward: 2200 } },
    ],
  },

  // ───── 関東・横浜 ─────
  yokohama_event: {
    id: 'yokohama_event',
    title: '横浜の港まつり',
    flavor: '外国の船が来る港町。中華街はお祭りさわぎ。',
    region: 'kanto',
    choices: [
      { id: 'chuka', label: '中華街で食べ歩き', description: '肉まんとシューマイ。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'lure', label: '港のお店でルアーを買う', description: '職人さんが作ったルアーLv3を¥2,500で買う。', effect: { kind: 'specialty_shop', equipmentType: 'lure', level: 3, price: 2500, durabilityBonus: 20 } },
    ],
  },

  // ───── 中部・金沢 ─────
  kanazawa_event: {
    id: 'kanazawa_event',
    title: '金沢の百万石まつり',
    flavor: 'お城の町のお祭り。金沢おでんのいいにおい。',
    region: 'chubu',
    choices: [
      { id: 'kaga', label: '金沢おでんを食べる', description: 'カニの入ったおでん。道具が全部直って＋¥1,000。', effect: { kind: 'feast', moneyBonus: 1000, repairAll: true } },
      { id: 'nodoguro', label: '能登でノドグロに挑戦', description: '日本海の高級魚をねらう（むずかしさ3）。釣れたら¥2,200。', effect: { kind: 'special_fishing', fishId: 'nodoguro', difficulty: 3, reward: 2200 } },
    ],
  },

  // ───── 近畿・京都 ─────
  kyoto_event: {
    id: 'kyoto_event',
    title: '京都の祇園祭',
    flavor: '大きな山ぼこが町を進む夏。川のそばの席がすずしい。',
    region: 'kinki',
    choices: [
      { id: 'kawayuka', label: '川のそばでごはんを食べる', description: 'きれいな京都の料理。道具が全部直って＋¥1,000。', effect: { kind: 'feast', moneyBonus: 1000, repairAll: true } },
      { id: 'ayu', label: '鴨川でアユに挑戦', description: 'きれいな川のアユをねらう（むずかしさ2）。釣れたら¥1,400。', effect: { kind: 'special_fishing', fishId: 'ayu', difficulty: 2, reward: 1400 } },
    ],
  },

  // ───── 中国・広島 ─────
  hiroshima_event: {
    id: 'hiroshima_event',
    title: '広島の海まつり',
    flavor: '波の静かな瀬戸内海の町。お好み焼きとカキのいいにおい。',
    region: 'chugoku',
    choices: [
      { id: 'okonomi', label: 'お好み焼きとカキを食べる', description: '焼きたてをどうぞ。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'isaki', label: '瀬戸内海でイサキに挑戦', description: '静かな海でイサキをねらう（むずかしさ2）。釣れたら¥1,200。', effect: { kind: 'special_fishing', fishId: 'isaki', difficulty: 2, reward: 1200 } },
    ],
  },

  // ───── 中国・下関 ─────
  shimonoseki_event: {
    id: 'shimonoseki_event',
    title: '下関のふぐまつり',
    flavor: 'ふぐで有名な下関。日本じゅうからお客さんが来る。',
    region: 'chugoku',
    choices: [
      { id: 'fugu_course', label: 'ふぐの刺身を食べる', description: 'うすく切ったふぐの刺身。道具が全部直って＋¥1,200。', effect: { kind: 'feast', moneyBonus: 1200, repairAll: true } },
      { id: 'torafugu', label: '彦島でトラフグに挑戦', description: 'トラフグをねらう（むずかしさ4）。釣れたら¥2,800。', effect: { kind: 'special_fishing', fishId: 'torafugu', difficulty: 4, reward: 2800 } },
    ],
  },

  // ───── 四国・高松 ─────
  takamatsu_event: {
    id: 'takamatsu_event',
    title: '香川のうどんまつり',
    flavor: 'うどんで有名な香川。朝早くからお店に行列ができる。',
    region: 'shikoku',
    choices: [
      { id: 'udon', label: 'うどんのお店をまわる', description: 'おなかいっぱい食べ歩き。道具が全部直って＋¥800。', effect: { kind: 'feast', moneyBonus: 800, repairAll: true } },
      { id: 'madai', label: '鳴門海峡でタイに挑戦', description: 'うず潮で育ったマダイをねらう（むずかしさ2）。釣れたら¥1,500。', effect: { kind: 'special_fishing', fishId: 'madai', difficulty: 2, reward: 1500 } },
    ],
  },

  // ───── 四国・高知 ─────
  kochi_event: {
    id: 'kochi_event',
    title: '高知のよさこい祭り',
    flavor: 'おどりでにぎわう町。わらで焼いたカツオのいいにおい。',
    region: 'shikoku',
    choices: [
      { id: 'tosa', label: 'カツオのたたきを食べる', description: 'わらの火で焼いた高知の名物。道具が全部直って＋¥1,000。', effect: { kind: 'feast', moneyBonus: 1000, repairAll: true } },
      { id: 'katsuo', label: 'カツオに挑戦', description: '高知の海でカツオをねらう（むずかしさ3）。釣れたら¥2,000。', effect: { kind: 'special_fishing', fishId: 'katsuo', difficulty: 3, reward: 2000 } },
    ],
  },

  // ───── 四国・松山 ─────
  matsuyama_event: {
    id: 'matsuyama_event',
    title: '松山の道後温泉まつり',
    flavor: 'とても古い温泉の町。おふろあがりはタイめし。',
    region: 'shikoku',
    choices: [
      { id: 'dougo', label: '道後温泉に入る', description: '気持ちのいいお湯とタイめし。道具が全部直って＋¥800。', effect: { kind: 'feast', moneyBonus: 800, repairAll: true } },
      { id: 'rod', label: '職人さんの釣りざおを買う', description: '職人さんが作った釣りざおLv3を¥3,900で買う。', effect: { kind: 'specialty_shop', equipmentType: 'rod', level: 3, price: 3900, durabilityBonus: 20 } },
    ],
  },

  // ───── 九州・長崎 ─────
  nagasaki_event: {
    id: 'nagasaki_event',
    title: '長崎くんち',
    flavor: '昔から外国の船が来た港町。竜のおどりが町をまわる。',
    region: 'kyushu',
    choices: [
      { id: 'shippoku', label: '長崎のごちそうを食べる', description: '日本と外国の味がまざった料理。道具が全部直って＋¥1,200。', effect: { kind: 'feast', moneyBonus: 1200, repairAll: true } },
      { id: 'buri', label: '五島でブリに挑戦', description: '冬の大きなブリをねらう（むずかしさ3）。釣れたら¥2,200。', effect: { kind: 'special_fishing', fishId: 'buri', difficulty: 3, reward: 2200 } },
    ],
  },

  // ───── 九州・熊本 ─────
  kumamoto_event: {
    id: 'kumamoto_event',
    title: '熊本の火の国まつり',
    flavor: '大きな阿蘇山のある熊本。お城の町がにぎわう。',
    region: 'kyushu',
    choices: [
      { id: 'basashi', label: '熊本の名物を食べる', description: '馬刺しとからしれんこん。道具が全部直って＋¥900。', effect: { kind: 'feast', moneyBonus: 900, repairAll: true } },
      { id: 'tachiuo', label: '天草でタチウオに挑戦', description: '銀色に光るタチウオをねらう（むずかしさ2）。釣れたら¥1,400。', effect: { kind: 'special_fishing', fishId: 'tachiuo', difficulty: 2, reward: 1400 } },
    ],
  },

  // ───── 九州・鹿児島 ─────
  kagoshima_event: {
    id: 'kagoshima_event',
    title: '鹿児島の桜島まつり',
    flavor: 'けむりを上げる桜島が見える町。',
    region: 'kyushu',
    choices: [
      { id: 'kurobuta', label: '黒豚しゃぶしゃぶを食べる', description: '有名な黒豚。道具が全部直って＋¥1,000。', effect: { kind: 'feast', moneyBonus: 1000, repairAll: true } },
      { id: 'katsuo', label: '桜島の海でカツオに挑戦', description: 'あたたかい海のカツオをねらう（むずかしさ2）。釣れたら¥1,500。', effect: { kind: 'special_fishing', fishId: 'katsuo', difficulty: 2, reward: 1500 } },
    ],
  },
};

export function getCapitalEvent(id: string): CapitalEvent | undefined {
  return CAPITAL_EVENTS[id];
}
