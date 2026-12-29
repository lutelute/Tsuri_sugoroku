import type { Equipment } from '../game/types';

// v4.1 調整: 釣り旅でも県庁所在地の祭りの後に店へ寄れるようになったため、価格を約1.3倍に（平均装備Lv3到達が序盤に寄りすぎないように）。
export const EQUIPMENT_DATA: Equipment[] = [
  // ロッド (rod)
  { type: 'rod', level: 1, name: '竹の釣りざお', cost: 0, description: 'はじめてでも使いやすい', effect: '金色の幅: ふつう' },
  { type: 'rod', level: 2, name: 'よくしなる釣りざお', cost: 2000, description: 'やわらかくて使いやすい', effect: '金色の幅 +5%' },
  { type: 'rod', level: 3, name: 'カーボンの釣りざお', cost: 5200, description: '軽くて、魚の動きがよく分かる', effect: '金色の幅 +10%' },
  { type: 'rod', level: 4, name: '大会用の釣りざお', cost: 10500, description: '大会の選手が使っている', effect: '金色の幅 +15%' },
  { type: 'rod', level: 5, name: '達人の釣りざお', cost: 19500, description: '伝説の職人が作った釣りざお', effect: '金色の幅 +20%' },

  // リール (reel)
  { type: 'reel', level: 1, name: 'はじめのリール', cost: 0, description: 'はじめてでも使いやすい', effect: '巻く速さ: ふつう' },
  { type: 'reel', level: 2, name: 'スピニングリール', cost: 1600, description: 'どんな釣りにも使える', effect: '巻く速さ +2' },
  { type: 'reel', level: 3, name: 'ベイトリール', cost: 4600, description: 'ねらった所に投げられる', effect: '巻く速さ +4' },
  { type: 'reel', level: 4, name: '電動リール', cost: 9800, description: '深い海でも楽に巻ける', effect: '巻く速さ +6' },
  { type: 'reel', level: 5, name: '伝説のリール', cost: 18000, description: '海の神さまが使っていた', effect: '巻く速さ +8' },

  // ルアー (lure)
  { type: 'lure', level: 1, name: 'ミミズ', cost: 0, description: 'どんな魚も食べるえさ', effect: '食いつく早さ: ふつう' },
  { type: 'lure', level: 2, name: 'スプーン（光るルアー）', cost: 1000, description: 'きらきら光って魚をさそう', effect: '食いつく早さ +15%・レア +5%' },
  { type: 'lure', level: 3, name: 'ミノー（小魚の形）', cost: 3300, description: '小魚そっくりに泳ぐ', effect: '食いつく早さ +25%・レア +10%' },
  { type: 'lure', level: 4, name: 'やわらかいルアー', cost: 7800, description: '本物のえさのように動く', effect: '食いつく早さ +35%・レア +20%' },
  { type: 'lure', level: 5, name: '金のルアー', cost: 15600, description: '伝説の魚も食いつく', effect: '食いつく早さ +50%・レア +35%' },
];

export function getEquipment(type: string, level: number): Equipment | undefined {
  return EQUIPMENT_DATA.find(e => e.type === type && e.level === level);
}
