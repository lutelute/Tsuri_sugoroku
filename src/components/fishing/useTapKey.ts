import { useEffect, useRef } from 'react';
import { isChord, keyOf, noteTap } from '../../utils/keys';

/** ミニゲームのタップを、スペースか Enter でもできるようにする（押しっぱなしは1回と数える） */
export function useTapKey(onTap: (e: KeyboardEvent) => void) {
  const ref = useRef(onTap);
  useEffect(() => { ref.current = onTap; });
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = keyOf(e);
      if ((k !== 'space' && k !== 'enter') || isChord(e)) return;
      e.preventDefault();
      noteTap();
      if (!e.repeat) ref.current(e);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
}
