import type { NodeType } from '../../game/types';
import type { MarkName } from '../../game/markName';

export type StampTone = 'shu' | 'kin' | 'ai' | 'sumi';

/** マスの種類ごとの印（地図の丸の中の絵と同じ）と呼び名 */
export const NODE_STAMP: Record<NodeType, { mark: MarkName; tone: StampTone; label: string }> = {
  start: { mark: 'torii', tone: 'shu', label: 'スタート' },
  goal: { mark: 'flag', tone: 'shu', label: 'ゴール' },
  fishing: { mark: 'fish', tone: 'ai', label: '釣り場' },
  fishing_special: { mark: 'starfish', tone: 'kin', label: '特別な釣り場' },
  shop: { mark: 'shop', tone: 'kin', label: '釣具店' },
  event_good: { mark: 'good', tone: 'shu', label: 'ラッキーのマス' },
  event_bad: { mark: 'bad', tone: 'sumi', label: 'ピンチのマス' },
  event_random: { mark: 'question', tone: 'ai', label: 'ハテナのマス' },
  rest: { mark: 'onsen', tone: 'ai', label: '温泉' },
  route: { mark: 'road', tone: 'sumi', label: '道のマス' },
  capital: { mark: 'festival', tone: 'shu', label: 'お祭りの町' },
};

/** 順位の呼び名 */
export function finishLabel(order: number): string {
  return `${order + 1}位`;
}
