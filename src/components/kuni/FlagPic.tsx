// くにの旗の絵（12x8 のドット）。タイトル・ゲーム画面でも使う軽い部品。
import { memo } from 'react';
import { FLAG_COLORS, FLAG_H, FLAG_W, cleanFlag } from '../../game/kuni/basics';

function FlagPic({ flag, className = '' }: { flag: string; className?: string }) {
  const f = cleanFlag(flag);
  // 同じ色が横に続く所は1本の帯にまとめる
  const runs: { x: number; y: number; n: number; c: string }[] = [];
  for (let y = 0; y < FLAG_H; y++) for (let x = 0; x < FLAG_W;) {
    const c = f[y * FLAG_W + x];
    let n = 1;
    while (x + n < FLAG_W && f[y * FLAG_W + x + n] === c) n++;
    runs.push({ x, y, n, c: FLAG_COLORS[Number(c)] });
    x += n;
  }
  return (
    <svg viewBox={`0 0 ${FLAG_W} ${FLAG_H}`} className={`kn-flag ${className}`} shapeRendering="crispEdges" aria-hidden="true">
      {runs.map(r => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.n + 0.02} height={1.02} fill={r.c} />)}
    </svg>
  );
}
export default memo(FlagPic);
