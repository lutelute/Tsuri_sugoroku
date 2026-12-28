// くにの旗の絵（12x8 のドット）。タイトル・ゲーム画面でも使う軽い部品。
import { memo } from 'react';
import { FLAG_H, FLAG_W, flagRuns } from '../../game/kuni/basics';

function FlagPic({ flag, className = '' }: { flag: string; className?: string }) {
  return (
    <svg viewBox={`0 0 ${FLAG_W} ${FLAG_H}`} className={`kn-flag ${className}`} shapeRendering="crispEdges" aria-hidden="true">
      {flagRuns(flag).map(r => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.n + 0.02} height={1.02} fill={r.c} />)}
    </svg>
  );
}
export default memo(FlagPic);
