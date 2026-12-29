// 地図のマスの絵の寸法。

/** 絵をのせる面の半径（丸の縁の内側） */
export const FACE = 10.4;

/** 丸の中の、高さ y から下の面（クリップを使わずに弧で描く） */
export function seg(y: number, r = FACE): string {
  const x = Math.sqrt(Math.max(0, r * r - y * y));
  return `M${-x.toFixed(2)} ${y}A${r} ${r} 0 ${y < 0 ? 1 : 0} 0 ${x.toFixed(2)} ${y}Z`;
}
