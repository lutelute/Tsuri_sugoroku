/** Safari と、中身が Safari のブラウザ（iPhone・iPad のすべてのブラウザ）か */
export function isWebKit(ua: string = navigator.userAgent): boolean {
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg\/|Android/.test(ua);
}
