// 地図のマスの絵を、地図の外（到着のお知らせ・マスの札）に1つだけ出す。
import type { BoardNode } from '../../../game/types';
import PointToken from './PointToken';

export default function PointPicture({ node, size, className }: { node: Pick<BoardNode, 'id' | 'type' | 'routeTheme'>; size: number; className?: string }) {
  const route = node.type === 'route';
  return (
    <svg viewBox={route ? '-6 -6 12 13' : '-15 -22 30 40'} width={size} height={size * (route ? 13 / 12 : 4 / 3)} className={className} aria-hidden="true">
      <PointToken node={node} r={route ? 4 : 12} badge={false} />
    </svg>
  );
}
