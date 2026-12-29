// 開発ビルドだけ: 地図のマスの絵の一覧（?gallery=points）。大きい絵と、地図での大きさを並べて見る。
import { BOARD_NODES } from '../../data/boardNodes';
import PointToken from '../map/pointArt/PointToken';
import { pointSpec } from '../map/pointArt/look';

export default function PointGallery() {
  const towns = BOARD_NODES.filter(n => n.type !== 'route');
  return (
    <div className="w-full h-full overflow-auto p-2" style={{ background: '#c8d3a8' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 4 }}>
        {towns.map(n => (
          <div key={n.id} style={{ textAlign: 'center', color: '#1c140c', fontSize: 11, lineHeight: 1.2 }}>
            <svg viewBox="-16 -23 32 40" style={{ width: '100%', height: 104 }}><PointToken node={n} r={12} /></svg>
            {n.name}・{pointSpec(n)?.what}
          </div>
        ))}
      </div>
    </div>
  );
}
