// くにづくり: タイトルでも使う、軽い決めごと（旗の大きさと色・段の名前）。島や描画には依存しない。

/** 旗の絵の大きさ（ドット） */
export const FLAG_W = 12;
export const FLAG_H = 8;
/** 旗の色。番号で保存するので、並びを変えない（足すのは後ろへ） */
export const FLAG_COLORS = ['#f4ecd8', '#e34a33', '#24496e', '#d4a843', '#2f9e6e', '#f2a7b8', '#1a1510', '#7fa9cd'] as const;

/** はじめの旗: 白地に赤い丸 */
export const DEFAULT_FLAG = [
  '000000000000',
  '000001100000',
  '000011110000',
  '000111111000',
  '000111111000',
  '000011110000',
  '000001100000',
  '000000000000',
].join('');

/** 旗の見本 */
export const FLAG_SAMPLES: readonly string[] = [
  DEFAULT_FLAG,
  ['222222222222', '222222222222', '202200002222', '200000060022', '200000000022', '202200002222', '222222222222', '222222222222'].join(''),
  ['777777777777', '777707777777', '777000777777', '770020077707', '722222227000', '222222222222', '222222222222', '222222222222'].join(''),
  ['555555555555', '555505505555', '555000000555', '550003300055', '555000000555', '555505505555', '555555555555', '555555555555'].join(''),
  ['333333333333', '333666666333', '333633336333', '333666666333', '333633336333', '333666666333', '333333333333', '333333333333'].join(''),
];

/** 段の名前（nation.RANKS と同じ並び） */
export const RANK_NAMES = ['むじんとう', 'むら', 'まち', 'みやこ', 'くに'] as const;

/** 旗の絵を、横に続く同じ色の帯にまとめる（SVG で描く用） */
export function flagRuns(flag: string): { x: number; y: number; n: number; c: string }[] {
  const f = cleanFlag(flag);
  const runs: { x: number; y: number; n: number; c: string }[] = [];
  for (let y = 0; y < FLAG_H; y++) for (let x = 0; x < FLAG_W;) {
    const c = f[y * FLAG_W + x];
    let n = 1;
    while (x + n < FLAG_W && f[y * FLAG_W + x + n] === c) n++;
    runs.push({ x, y, n, c: FLAG_COLORS[Number(c)] });
    x += n;
  }
  return runs;
}

export function cleanFlag(flag: unknown): string {
  return typeof flag === 'string' && new RegExp(`^[0-${FLAG_COLORS.length - 1}]{${FLAG_W * FLAG_H}}$`).test(flag) ? flag : DEFAULT_FLAG;
}
