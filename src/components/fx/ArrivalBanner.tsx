import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { playArrive } from '../../utils/sound';
import Stamp from './Stamp';
import type { StampTone } from './nodeStyle';
import type { MarkName } from '../../game/markName';
import Ruby from '../shared/Ruby';
import type { BoardNode } from '../../game/types';
import PointPicture from '../map/pointArt/PointPicture';

interface ArrivalBannerProps {
  /** 着いたマス（道のマスには絵を出さない） */
  node: BoardNode;
  name: string;
  mark: MarkName;
  tone: StampTone;
  label: string;
  /** 駒が着くまでの待ち(ms)。その瞬間に巻物がひらき、判子が押される */
  delayMs: number;
  /** CPU の手番: 上部の「思案中」の札と重ならないよう、一段下に出す */
  lowered?: boolean;
}

/** 到着したマスを巻物＋判子で見せる。 */
export default function ArrivalBanner({ node, name, mark, tone, label, delayMs, lowered = false }: ArrivalBannerProps) {
  // 駒が着いた瞬間に柝「カ、カン」（続けて判子の「ポン」が鳴る）
  useEffect(() => {
    const t = window.setTimeout(playArrive, delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);
  return (
    <div className={`absolute ${lowered ? 'top-[4.75rem]' : 'top-2'} left-1/2 -translate-x-1/2 z-20 pointer-events-none`} role="status">
      <div
        className="fx-scroll-open washi-card rounded-md pl-3 pr-4 py-2 flex items-center gap-3 shadow-2xl"
        style={{
          animationDelay: `${delayMs}ms`,
          borderLeft: '6px solid #9a6f24',
          borderRight: '6px solid #9a6f24',
        } as CSSProperties}
      >
        <Stamp tone={tone} size={40} delay={delayMs + 260} tilt={-10} mark={mark} />
        <div className="leading-tight">
          <p className="text-[10px] tracking-[0.3em] text-[#7a5a2a] font-mincho"><Ruby>{label}</Ruby></p>
          <p className="font-brush text-2xl text-[#2a2118] whitespace-nowrap">
            <Ruby>{name}</Ruby>
            <span className="font-mincho text-sm text-[#a92e1d] ml-1.5"><Ruby>に到着！</Ruby></span>
          </p>
        </div>
        {node.type !== 'route' && <PointPicture node={node} size={48} className="shrink-0 -my-1" />}
      </div>
    </div>
  );
}
