// 釣り旅の締め切り: 最初の人がゴールしてから GOAL_CLOSE_ROUNDS 巡で終わる。
// ただしゴールへ直行して早く終わらせる抜け道を防ぐため、MIN_CLOSE_TURN 巡目より前には終わらない。
import type { GameSettings } from './types';
import { GOAL_CLOSE_ROUNDS, SHORT_TRIP_TURNS } from './constants';

/** 締め切りがこれより前の巡には来ない（難易度調整係の計測: 直行の勝率が 42〜56% → 7%） */
export const MIN_CLOSE_TURN = 40;

/** 30ターンの「みじかい旅」か（全員Lv2道具・¥6,000で始め、道具とお金は引き継がない） */
export function isShortTrip(settings: Pick<GameSettings, 'mode' | 'maxTurns' | 'shortTrip'>): boolean {
  return settings.mode !== 'city' && (settings.shortTrip === true || (settings.maxTurns > 0 && settings.maxTurns <= SHORT_TRIP_TURNS));
}

/**
 * 釣り旅で遊べる最後の巡。誰もゴールしていなければ maxTurns（0 以下なら無制限として Infinity）。
 * ゴールした人がいれば max(MIN_CLOSE_TURN, 最初のゴールの巡 + GOAL_CLOSE_ROUNDS) と maxTurns の小さい方。
 */
export function fishingLastTurn(firstFinishTurn: number | null, maxTurns: number): number {
  const cap = maxTurns > 0 ? maxTurns : Infinity;
  if (firstFinishTurn == null) return cap;
  return Math.min(cap, Math.max(MIN_CLOSE_TURN, firstFinishTurn + GOAL_CLOSE_ROUNDS));
}
