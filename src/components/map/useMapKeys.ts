import { useEffect, useRef } from 'react';
import { isChord, isTyping, keyOf } from '../../utils/keys';

const WAYS: Record<string, [number, number]> = {
  arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
};
/** 1秒に動く量（画面の幅に対して） */
const SPEED = 0.75;

interface MapMoves {
  /** 画面の幅を1として動かす */
  panBy: (fx: number, fy: number) => void;
  zoomBy: (factor: number) => void;
  focusCurrent: () => void;
  showAll: () => void;
}

/** 地図をキーで動かす: 矢印（WASD）で移動・＋−で大きさ・C で今いる所・0 で日本全体 */
export function useMapKeys(svgRef: React.RefObject<SVGSVGElement | null>, moves: MapMoves) {
  const ref = useRef(moves);
  useEffect(() => { ref.current = moves; });
  useEffect(() => {
    const held = new Set<string>();
    let raf = 0;
    let last = 0;
    // 地図の上に、ほかの画面が かぶさっていないか（道の一覧などの小さい物は かまわない）
    const open = () => {
      const svg = svgRef.current;
      const r = svg?.getBoundingClientRect();
      if (!svg || !r) return false;
      return [[0.5, 0.35], [0.3, 0.55], [0.7, 0.55]].some(([x, y]) => svg.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)));
    };
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let [x, y] = [0, 0];
      for (const k of held) { x += WAYS[k][0]; y += WAYS[k][1]; }
      if (x || y) {
        const n = SPEED * dt / Math.hypot(x, y);
        ref.current.panBy(x * n, y * n);
      }
      raf = held.size ? requestAnimationFrame(step) : 0;
    };
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isChord(e) || isTyping(e.target)) return;
      const k = keyOf(e);
      if (WAYS[k]) {
        if (held.has(k) || !open()) return;
        e.preventDefault();
        held.add(k);
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
        return;
      }
      if (e.repeat || !open()) return;
      if (e.key === '+' || e.key === ';' || k === 'equal') ref.current.zoomBy(0.7);
      else if (e.key === '-' || k === 'minus') ref.current.zoomBy(1.4);
      else if (k === 'c') ref.current.focusCurrent();
      else if (k === '0') ref.current.showAll();
    };
    const up = (e: KeyboardEvent) => { held.delete(keyOf(e)); };
    const clear = () => held.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [svgRef]);
}
