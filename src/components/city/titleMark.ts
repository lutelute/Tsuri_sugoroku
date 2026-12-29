import type { CityTitle } from '../../game/cityAwards';
import type { MarkName } from '../../game/markName';

/** 年の終わりの賞の印（1年のまとめ・結果発表で同じものを使う） */
export const TITLE_MARK: Record<CityTitle['id'], MarkName> = {
  choja: 'coin', jinko: 'people', denryoku: 'bolt', kanko: 'camera', dokusen: 'crown', kogai: 'smoke', kaoyaku: 'gift',
};
