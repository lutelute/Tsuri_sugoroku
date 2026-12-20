import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { signedOutSeats } from '../lib/seats';

/** アカウントにつないであるのに、この端末でのログインが切れている人の uid（この人の釣果はアカウントに残らない） */
export function useSignedOutSeats(): { signedOut: string[]; refresh: () => void } {
  const uids = useGameStore(s => s.players.filter(p => p.uid && !p.isCpu).map(p => p.uid).join(' '));
  const [signedOut, setSignedOut] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    void signedOutSeats(uids ? uids.split(' ') : []).then(list => { if (alive) setSignedOut(list); });
    return () => { alive = false; };
  }, [uids, count]);
  return { signedOut, refresh: useCallback(() => setCount(n => n + 1), []) };
}
