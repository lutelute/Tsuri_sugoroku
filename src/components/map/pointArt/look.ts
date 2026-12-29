// マスの種類ごとの色。ふちの色と小さな印で、何のマスかが分かるようにする。
import type { BoardNode, NodeType, RouteTheme } from '../../../game/types';
import { TOWN_POINTS } from './towns';
import { PLACE_POINTS } from './places';
import type { PointSpec } from './towns';

/** ふち・横の厚み・印の色 */
export interface Tone { rim: string; side: string; badge: string }

export const TONE: Record<Exclude<NodeType, 'route'>, Tone> = {
  start: { rim: '#2f9e6e', side: '#1a5f42', badge: '#1f7d55' },
  goal: { rim: '#e34a33', side: '#8a2316', badge: '#c63a26' },
  capital: { rim: '#f0bd4a', side: '#94641a', badge: '#d0392a' },
  fishing: { rim: '#3b80bd', side: '#1c446c', badge: '#1f5f98' },
  fishing_special: { rim: '#8c63d2', side: '#4a2f80', badge: '#6a43b4' },
  shop: { rim: '#ee9f2e', side: '#8f5712', badge: '#b8700f' },
  rest: { rim: '#1fb0a6', side: '#0d625d', badge: '#0e857d' },
  event_good: { rim: '#56b356', side: '#2c6a30', badge: '#2f8a3c' },
  event_bad: { rim: '#d8483a', side: '#74201a', badge: '#a82a20' },
  event_random: { rim: '#c26bc4', side: '#6c3270', badge: '#93429a' },
};

export const ROUTE_TONE: Record<RouteTheme | 'plain', string> = {
  mountain: '#6b4b2a', sea: '#2f6ba6', river: '#2b86a8', town: '#b04a30', plain: '#8a7a64',
};

const BY_TYPE: Partial<Record<NodeType, string>> = { fishing: 'uwajima', fishing_special: 'choshi', rest: 'beppu', shop: 'okayama', event_good: 'nara', event_bad: 'kirishima', event_random: 'nagano', capital: 'tokyo' };

/** そのマスの絵。道のマスには無い */
export function pointSpec(node: Pick<BoardNode, 'id' | 'type'>): PointSpec | null {
  if (node.type === 'route') return null;
  const own = TOWN_POINTS[node.id] ?? PLACE_POINTS[node.id];
  if (own) return own;
  const alt = BY_TYPE[node.type];
  return alt ? TOWN_POINTS[alt] ?? PLACE_POINTS[alt] : null;
}
