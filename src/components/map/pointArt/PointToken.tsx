// 地図のマス1つの絵: 厚みのある丸い札に、その土地の名物や名所をのせる。中心 (0,0)・半径 r。
// 引いた地図（data-lod="far"）では、絵をかくして色の丸だけにする（index.css の pt-*）。
import type { BoardNode } from '../../../game/types';
import { INK } from '../../city/townArt/palette';
import { MarkShape } from '../../shared/Mark';
import { NODE_STAMP } from '../../fx/nodeStyle';
import { FACE } from './geom';
import { ROUTE_TONE, TONE, pointSpec } from './look';

interface PointTokenProps {
  node: Pick<BoardNode, 'id' | 'type' | 'routeTheme'>;
  r: number;
  /** いま その人がいるマス（ふちを白く） */
  current?: boolean;
  /** 種類の小さな印を出す */
  badge?: boolean;
}

export default function PointToken({ node, r, current = false, badge = true }: PointTokenProps) {
  if (node.type === 'route') return <RouteStone theme={node.routeTheme ?? 'plain'} r={r} />;
  const tone = TONE[node.type];
  const spec = pointSpec(node);
  const k = r / 12;
  const grand = node.type === 'capital' || node.type === 'start' || node.type === 'goal';
  return (
    <g transform={`scale(${k.toFixed(3)})`}>
      {/* 地面の影と、札の厚み */}
      <ellipse cx={0.8} cy={4.6} rx={12.9} ry={11.6} fill="rgba(6,18,31,0.42)" />
      <circle cy={2.5} r={12} fill={tone.side} stroke={INK} strokeWidth={0.9} />
      <circle r={12} fill={current ? '#ffffff' : tone.rim} stroke={INK} strokeWidth={0.9} />
      <path d="M-10.6 -3.6A11.2 11.2 0 0 1 3.6 -10.6" fill="none" stroke="#fff" strokeWidth={0.9} strokeLinecap="round" opacity={0.65} />
      <circle r={FACE} className="pt-art" fill={spec?.sky ?? tone.rim} stroke={grand && !current ? '#b8281c' : 'rgba(28,20,12,0.55)'} strokeWidth={grand && !current ? 0.9 : 0.7} />
      {spec && <g className="pt-art">{spec.art()}</g>}
      {badge && (
        <g className="pt-badge" transform="translate(8.8 8.4)">
          <circle r={5.1} fill={tone.badge} stroke="#fff6df" strokeWidth={1.1} />
          <circle r={5.7} fill="none" stroke={INK} strokeWidth={0.6} />
          <g color="#ffffff" transform="translate(-3.9 -3.9) scale(0.325)"><MarkShape name={NODE_STAMP[node.type].mark} /></g>
        </g>
      )}
    </g>
  );
}

/** 道のマス: 小さな飛び石。山・海・川・町で、色と印がちがう */
function RouteStone({ theme, r }: { theme: keyof typeof ROUTE_TONE; r: number }) {
  const c = ROUTE_TONE[theme];
  return (
    <g transform={`scale(${(r / 4).toFixed(3)})`}>
      <circle cy={1.1} r={4.1} fill="#5a4630" stroke={INK} strokeWidth={0.6} />
      <circle r={4} fill="#f6ebcf" stroke={INK} strokeWidth={0.6} />
      <circle r={3.1} fill="none" stroke={c} strokeWidth={0.7} className="pt-art" />
      <g className="route-glyph" fill="none" stroke={c} strokeWidth={0.9} strokeLinecap="round" strokeLinejoin="round">
        {theme === 'mountain' && <path d="M-2.1 1.2L-0.4 -1.6L0.6 -0.2L1.2 -0.9L2.3 1.2Z" fill={c} stroke="none" />}
        {theme === 'sea' && <path d="M-2.1 -0.5q1.05 -1.2 2.1 0t2.1 0M-1.6 1.1q0.8 -0.9 1.6 0t1.6 0" />}
        {theme === 'river' && <path d="M-0.9 -2Q-2 -0.6 -0.6 0.2T-0.9 2.1M1 -2Q-0.1 -0.6 1.3 0.2T1 2.1" />}
        {theme === 'town' && <path d="M-2.1 -0.1L0 -1.9L2.1 -0.1H1.5V1.6H-1.5V-0.1Z" fill={c} stroke="none" />}
        {theme === 'plain' && <circle r={1.2} fill={c} stroke="none" />}
      </g>
    </g>
  );
}
