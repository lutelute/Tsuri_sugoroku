import { memo } from 'react';
import type { BoardNode } from '../../game/types';
import { computeDistanceToGoal } from '../../utils/pathfinding';
import { nodeRadius } from './mapTheme';
import PointToken from './pointArt/PointToken';

const distanceToGoal = computeDistanceToGoal();

interface MapNodeProps {
  node: BoardNode;
  isReachable: boolean;
  isCurrentPlayer: boolean;
  steps?: number;
  /** 分かれ道で選べないマス（少し暗くして、選べるマスを目立たせる） */
  dimmed?: boolean;
}

function MapNodeImpl({ node, isReachable, isCurrentPlayer, steps, dimmed = false }: MapNodeProps) {
  const isRoute = node.type === 'route';
  const R = nodeRadius(node);
  const dist = distanceToGoal.get(node.id);
  const cx = node.x;
  const cy = node.y;

  return (
    <g className={isRoute ? 'cursor-pointer node-route' : 'cursor-pointer'} data-node-id={node.id}>
      <title>
        {node.name}{dist !== undefined && dist > 0 ? ` - ゴールまで${dist}マス` : dist === 0 ? ' - ゴール' : ''}
      </title>

      {/* 透明な大きいタップ判定（v3: ×3スケール。常時クリック可能） */}
      <circle
        cx={cx}
        cy={cy}
        r={isReachable ? 24 : isRoute ? 8 : R + 3}
        fill="transparent"
        className="cursor-pointer"
      />

      {/* 到達可能ハイライト: 金の後光と輪。波紋は出たときの数回だけ（CSS の tw-reach-pulse。常時ループにしない） */}
      {isReachable && (
        <>
          <circle cx={cx} cy={cy} r={R + 8.6} fill="rgba(255,226,140,0.26)" className="pointer-events-none" />
          <circle cx={cx} cy={cy} r={R + 5.2} fill="none" stroke="#1a130c" strokeWidth="3.6" opacity="0.5" className="pointer-events-none" />
          <circle cx={cx} cy={cy} r={R + 5.2} fill="none" stroke="#ffe08a" strokeWidth="2.4" className="pointer-events-none" />
          <circle cx={cx} cy={cy} r={R + 5.2} fill="none" stroke="#fff3c4" strokeWidth="2" className="pointer-events-none tw-reach-pulse" />
        </>
      )}

      <g transform={`translate(${cx} ${cy})`} className={`pointer-events-none${dimmed ? ' pt-dim' : ''}`}>
        <PointToken node={node} r={R} current={isCurrentPlayer} />
      </g>

      {/* 歩数バッジ */}
      {isReachable && steps !== undefined && (
        <>
          <circle cx={cx + R + 3} cy={cy - R - 3} r="6" fill="#f1d893" stroke="#6b4e16" strokeWidth="0.9" className="pointer-events-none" />
          <text x={cx + R + 3} y={cy - R - 1.2} textAnchor="middle" fontSize="6.6" fill="#3a2a0e" fontWeight="bold" className="pointer-events-none select-none">
            {steps}
          </text>
        </>
      )}

      {/* 地名ラベルは JapanMap 側の専用レイヤーで最前面に描画する（隣接ノードの円に隠れないように） */}
    </g>
  );
}

const MapNode = memo(MapNodeImpl);
export default MapNode;
