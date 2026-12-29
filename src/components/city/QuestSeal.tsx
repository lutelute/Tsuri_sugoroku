import Mark from '../shared/Mark';
import type { MarkName } from '../../game/markName';

interface QuestSealProps {
  /** 絵の記号（cityQuests.ts の QuestDef.mark） */
  mark: MarkName;
  /** 達成した（朱で塗る） */
  done?: boolean;
  /** 一辺(px) */
  size?: number;
  /** 和紙の面の上に置く（一覧のシート・大決算）。省くと藍の帯の上の色 */
  onWashi?: boolean;
}

/** お題の印（動かない小さな判子）。達成すると朱で塗られる。飾りなので読み上げない。 */
export default function QuestSeal({ mark, done = false, size = 18, onWashi = false }: QuestSealProps) {
  return (
    <span
      aria-hidden="true"
      className={`qs-seal${done ? ' is-done' : ''}${onWashi ? ' on-washi' : ''}`}
      style={{ width: size, height: size }}
    >
      <Mark name={mark} size={Math.round(size * 0.74)} cut="rgba(20,14,8,0.6)" />
    </span>
  );
}
