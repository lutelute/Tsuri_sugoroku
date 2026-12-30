// テストを動かす Node には navigator が無いことがある（配信の計算機は Node 20）
const myUA = (): string => (typeof navigator === 'undefined' ? '' : navigator.userAgent);

/** Safari と、中身が Safari のブラウザ（iPhone・iPad のすべてのブラウザ）か */
export function isWebKit(ua: string = myUA()): boolean {
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg\/|Android/.test(ua);
}
