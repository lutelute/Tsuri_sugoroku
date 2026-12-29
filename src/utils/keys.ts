/**
 * 押されたキーの名前。場所（code）で読むので、日本語入力が入っていても、大文字のままでも 同じ名前になる。
 * 文字は小文字（'w'）、数字は '1'、ほかは 'arrowup'・'shift'・'space'・'enter'・'escape' など。
 */
export function keyOf(e: Pick<KeyboardEvent, 'code' | 'key'>): string {
  const c = e.code ?? '';
  if (/^Key[A-Z]$/.test(c)) return c[3].toLowerCase();
  const n = /^(?:Digit|Numpad)([0-9])$/.exec(c);
  if (n) return n[1];
  if (c === 'NumpadEnter') return 'enter';
  if (c.startsWith('Shift')) return 'shift';
  if (c === 'Space' || e.key === ' ') return 'space';
  return (c && /^(Arrow|Enter|Escape|Tab|Backspace|Slash|Minus|Equal|Home|End|Page)/.test(c) ? c : e.key ?? '').toLowerCase();
}

/** 文字を書いている所か（キーの割り当てを 効かせない） */
export const isTyping = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return !!el?.closest?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]),textarea,select,[contenteditable=true]');
};
/** Ctrl・Command・Alt と いっしょに押している（ブラウザの操作なので じゃましない） */
export const isChord = (e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>): boolean => e.ctrlKey || e.metaKey || e.altKey;
/** マウスのある機械か（iPad・スマホでは false） */
export const hasMouse = (): boolean => typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

// ミニゲームで最後にキーをたたいた時刻（すぐあとに出る札を、連打の続きで閉じてしまわないため）
let tappedAt = -Infinity;
export const noteTap = () => { tappedAt = performance.now(); };
export const justTapped = (ms: number): boolean => performance.now() - tappedAt < ms;
