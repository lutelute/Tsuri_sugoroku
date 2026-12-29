import { useEffect } from 'react';
import { hasMouse, isChord, isTyping, justTapped, keyOf } from '../utils/keys';

/*
 * すごろく・まちづくりを、キーで進める。
 *
 * ボタンに `data-cap="Enter"` のように書いておくと、そのキーで押せて、PC では キーの印も出る。
 *   Enter … いまの主なボタン（スペースでも押せる）
 *   1〜9  … 選ぶもの
 *   Esc   … やめる・閉じる（書いていなければ「閉じる」のボタン。それも無ければ、左上の「やめる」）
 *   E F B H L … 道具箱・釣った魚・図鑑・遊び方・一覧
 * ほかの画面の下に かくれているボタンは押さない（いちばん手前の画面だけが反応する）。
 */

/** そのキーで押すボタンの印（`data-cap`）。盤のキーでなければ null */
export function capOf(key: string): string | null {
  if (key === 'enter' || key === 'space') return 'Enter';
  if (key === 'escape') return 'Esc';
  return /^[1-9efbhl]$/.test(key) ? key.toUpperCase() : null;
}

/** いま、画面のいちばん手前にあって押せるか */
function pressable(el: HTMLElement): boolean {
  if ((el as HTMLButtonElement).disabled) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!hit && (el === hit || el.contains(hit));
}

function findButton(selector: string): HTMLElement | null {
  const all = [...document.querySelectorAll<HTMLElement>(selector)];
  const now = all.find(pressable);
  if (now) return now;
  // 長い画面の下のほうにあるボタンは、見える所まで送ってから
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.height < 1 || (r.top >= 0 && r.bottom <= innerHeight)) continue;
    el.scrollIntoView({ block: 'nearest' });
    if (pressable(el)) return el;
  }
  return null;
}

export function useBoardKeys(active: boolean) {
  useEffect(() => {
    if (hasMouse()) document.documentElement.dataset.pc = '1';
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || isChord(e) || isTyping(e.target)) return;
      const cap = capOf(keyOf(e));
      if (!cap) return;
      document.documentElement.dataset.pc = '1';
      const on = document.activeElement as HTMLElement | null;
      if (cap === 'Enter') {
        // 釣りのミニゲームで連打した続きで、結果の札を閉じてしまわない
        if (justTapped(700)) { e.preventDefault(); return; }
        // Tab で選んだボタンがあれば、ブラウザに まかせて それを押す
        if (on && on !== document.body && on.matches('button,a,[role=button],input,summary') && on.matches(':focus-visible') && pressable(on)) return;
      }
      const el = findButton(`[data-cap="${cap}"]`)
        ?? (cap === 'Esc' ? findButton('button[aria-label="閉じる"]') ?? findButton('[data-esc]') : null);
      if (!el) {
        // マウスで押したあと残っている選択を、スペースで もう一度 押さない
        if (cap === 'Enter' && on?.matches('button') && !on.matches(':focus-visible')) e.preventDefault();
        return;
      }
      e.preventDefault();
      el.click();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}
