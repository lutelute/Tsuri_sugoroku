/** 絵の記号の名前（形は components/shared/Mark.tsx）。ルールの側は名前だけを持つ。 */
export type MarkName =
  // マス
  | 'fish' | 'starfish' | 'shop' | 'good' | 'bad' | 'question' | 'onsen' | 'festival' | 'road' | 'flag' | 'torii' | 'town'
  // カード
  | 'dice2' | 'dice3' | 'warp' | 'snail' | 'tag' | 'hammer' | 'shield' | 'gift'
  // 目標・賞
  | 'map' | 'star' | 'crown' | 'ribbon' | 'train' | 'smile' | 'coin' | 'people' | 'bolt' | 'camera' | 'smoke' | 'trophy'
  // 町の特色
  | 'ship' | 'castle' | 'snow'
  // 地図のボタン・お知らせ
  | 'palette' | 'layers' | 'whole' | 'bell' | 'arrows';
