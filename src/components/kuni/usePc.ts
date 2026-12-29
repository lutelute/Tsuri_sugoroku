import { useEffect, useState } from 'react';
import { hasMouse } from '../../utils/keys';

/** パソコンで遊んでいるか: マウスがあるか、キーが 1回でも押されたら */
export function usePc(): boolean {
  const [pc, setPc] = useState(hasMouse);
  useEffect(() => {
    if (pc) return;
    const on = (e: KeyboardEvent) => { if (/^(Key|Digit|Arrow|Space)/.test(e.code)) setPc(true); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [pc]);
  return pc;
}
