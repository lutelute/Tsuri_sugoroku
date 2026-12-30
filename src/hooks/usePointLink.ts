// いま開いている くにが、おてつだいアプリの ポイント帳に つながっているか。
// つないでいない人の画面には「おてつだい」を出さない（ポイントが無い人も いっしょに遊ぶ）。
import { useSyncExternalStore } from 'react';
import { hasLink, watchLink } from '../lib/otetsudai';
import { useKuniPocket } from '../store/useKuniPocket';

export function usePointLink(): boolean {
  useKuniPocket(s => s.who); // くにの持ち主が変わったら見直す
  return useSyncExternalStore(watchLink, hasLink);
}
