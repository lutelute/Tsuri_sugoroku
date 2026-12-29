// 絵の記号。マスの種類・カード・目標などを、漢字一文字の代わりに絵で見せる。
// 24×24 の塗りつぶしの形。色は currentColor、切り抜き（目・線）は cut。小さくしても形が分かることを優先する。
import type { ReactNode } from 'react';
import type { MarkName } from '../../game/markName';

interface ShapeProps {
  name: MarkName;
  /** 切り抜きの色（下の面の色を渡すと、穴が空いたように見える） */
  cut?: string;
}

const line = (d: string, w = 2.2) => <path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const cutLine = (d: string, cut: string, w = 1.5) => <path d={d} fill="none" stroke={cut} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const STAR = 'm12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9Z';
const FISH = 'M2.6 12.2C5.6 7 12.2 5.8 16.4 10l5-3.6c-.9 3.7-.9 7.9 0 11.6l-5-3.6c-4.2 4.2-10.8 3-13.8-2.2Z';
const die = (x: number, y: number, s: number, pips: [number, number][], cut: string) => (
  <g>
    <rect x={x} y={y} width={s} height={s} rx={s * 0.22} />
    {pips.map(([a, b]) => <circle key={`${a}${b}`} cx={x + s * a} cy={y + s * b} r={s * 0.11} fill={cut} />)}
  </g>
);

const SHAPES: Record<MarkName, (cut: string) => ReactNode> = {
  fish: cut => (
    <>
      <path d={FISH} />
      <circle cx="7" cy="11" r="1.3" fill={cut} />
      {cutLine('M10.6 9.2c1.3 1.9 1.3 4.1 0 6', cut, 1.2)}
    </>
  ),
  starfish: cut => (
    <>
      <g transform="translate(-0.6 5.2) scale(0.92)">
        <path d={FISH} />
        <circle cx="7" cy="11" r="1.3" fill={cut} />
      </g>
      <path d={STAR} transform="translate(9.2 -0.6) scale(0.5)" />
    </>
  ),
  shop: cut => (
    <>
      <path d="M4.6 8.4h14.8l1.1 12.1h-17Z" />
      {line('M8.4 8V6.9a3.6 3.6 0 0 1 7.2 0V8', 2)}
      {cutLine('M8.6 11.6a3.5 3.5 0 0 0 6.8 0', cut, 1.7)}
    </>
  ),
  good: cut => (
    <>
      <path d="M12 11.3C8.2 11.6 4.8 10 4.8 7.2c0-2 2-3.3 3.8-2.5C8.6 2.9 10 1.8 12 1.8s3.4 1.1 3.4 2.9c1.8-.8 3.8.5 3.8 2.5 0 2.8-3.4 4.4-7.2 4.1Z" transform="rotate(-45 12 11.3)" />
      <path d="M12 11.3C8.2 11.6 4.8 10 4.8 7.2c0-2 2-3.3 3.8-2.5C8.6 2.9 10 1.8 12 1.8s3.4 1.1 3.4 2.9c1.8-.8 3.8.5 3.8 2.5 0 2.8-3.4 4.4-7.2 4.1Z" transform="rotate(135 12 11.3)" />
      {line('M12.3 12.2c.6 3.6 2 6.4 4.5 8.8', 2.2)}
      <circle cx="12" cy="11.3" r="1.2" fill={cut} />
    </>
  ),
  bad: () => (
    <>
      <path d="M6.6 13.6a4.2 4.2 0 0 1-.5-8.3 5.8 5.8 0 0 1 10.9-.6 4.5 4.5 0 0 1 .6 8.9Z" />
      <path d="m12.9 11.5-5 6.3h3.6l-1.3 5 5.7-6.9h-3.7l2.3-4.4Z" />
    </>
  ),
  question: () => (
    <>
      {line('M7.6 8.3a4.5 4.5 0 1 1 6.7 3.9c-1.5.9-2.2 1.6-2.2 3.3', 3.2)}
      <circle cx="12.1" cy="20" r="1.9" />
    </>
  ),
  onsen: () => (
    <>
      {line('M8 3.3c-1.5 2 1.5 3.6 0 5.9M12 2.3c-1.7 2.3 1.7 4.3 0 6.9M16 3.3c-1.5 2 1.5 3.6 0 5.9', 1.9)}
      <path d="M2.8 11.8c0 5.6 4 9.2 9.2 9.2s9.2-3.6 9.2-9.2c0-.9-1.3-1-1.7-.2-1.1 2.3-3.7 3.6-7.5 3.6s-6.4-1.3-7.5-3.6c-.4-.8-1.7-.7-1.7.2Z" />
    </>
  ),
  festival: cut => (
    <>
      <path d="M8.3 2.8h7.4v2.6H8.3ZM8.3 18.6h7.4v2.6H8.3Z" />
      <ellipse cx="12" cy="12" rx="8.3" ry="7.2" />
      {cutLine('M4.6 9.2h14.8M3.9 12h16.2M4.6 14.8h14.8', cut, 1.1)}
    </>
  ),
  road: () => (
    <>
      {line('M12 2.5v19', 2.3)}
      <path d="M5 4.5h11.5l3.2 2.7-3.2 2.7H5ZM19 11.3H7.5l-3.2 2.7 3.2 2.7H19Z" />
    </>
  ),
  flag: () => (
    <>
      {line('M6.2 2.8v18.6', 2.4)}
      <path d="M7 3.6 20.5 8 7 12.6Z" />
    </>
  ),
  torii: () => (
    <>
      <path d="M2.2 3.8C8 5.4 16 5.4 21.8 3.8v3.1C16 8.2 8 8.2 2.2 6.9Z" />
      <path d="M4.4 10.2h15.2v2.2H4.4Z" />
      <path d="M6.3 7.5h2.5v13.7H6.3ZM15.2 7.5h2.5v13.7h-2.5Z" />
    </>
  ),
  town: cut => (
    <>
      <path d="M13 3.2h7.4v17.6H13Z" />
      <path d="M1.8 12.4 7.7 7l5.9 5.4h-1.5v8.4H3.3v-8.4Z" />
      <path d="M6.4 15.2H9v5.6H6.4ZM15.3 6h1.3v1.7h-1.3ZM17.7 6H19v1.7h-1.3ZM15.3 9.6h1.3v1.7h-1.3ZM17.7 9.6H19v1.7h-1.3ZM15.3 13.2h1.3v1.7h-1.3ZM17.7 13.2H19v1.7h-1.3Z" fill={cut} />
    </>
  ),
  dice2: cut => (
    <>
      {die(1.8, 7.6, 11.4, [[0.27, 0.27], [0.73, 0.73], [0.73, 0.27], [0.27, 0.73]], cut)}
      {die(14.4, 3, 8, [[0.5, 0.5]], cut)}
    </>
  ),
  dice3: cut => (
    <>
      {die(7.2, 1.8, 9.6, [[0.5, 0.5]], cut)}
      {die(1.5, 12.6, 9.6, [[0.28, 0.28], [0.72, 0.72]], cut)}
      {die(12.9, 12.6, 9.6, [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]], cut)}
    </>
  ),
  warp: () => (
    <path d="M21.8 2.3c-2.2-1-4.2.3-5.7 1.9l-2.9 3L4.6 4.9 2.7 6.8l7.2 3.7-3.5 3.9-2.9-.4-1.5 1.5 3.8 2 2 3.8 1.5-1.5-.4-2.9 3.9-3.5 3.7 7.2 1.9-1.9-2.3-8.6 3-2.9c1.6-1.5 3.5-3.2 2.7-4.9Z" />
  ),
  snail: cut => (
    <>
      <path d="M1.8 20.6c-.4-2 1-3.2 2.9-3.2h12.5c1.4 0 1.7-1 1.7-2.3V9.6c0-1.7 3.3-1.7 3.3 0v5.9c0 3.2-1.8 5.1-5 5.1Z" />
      <circle cx="10.6" cy="11.2" r="7.3" />
      {cutLine('M10.6 11.6c.9-.2 1-1.7-.3-1.9-1.9-.3-3.1 1.5-2.5 3.2.8 2.2 3.9 2.6 5.5.9 1.9-2.1 1.2-5.5-1.5-6.5', cut, 1.5)}
      {line('M19.4 8.7 17.9 5M21.4 8.7l1-3.9', 1.3)}
    </>
  ),
  tag: cut => (
    <>
      <path d="M11.4 2.8h8.4a1.5 1.5 0 0 1 1.5 1.5v8.4L12 21.9a1.5 1.5 0 0 1-2.1 0L2.2 14.2a1.5 1.5 0 0 1 0-2.1Z" />
      <circle cx="17.2" cy="6.9" r="1.6" fill={cut} />
      {cutLine('m8 14.6 6-3.4', cut, 1.5)}
      <circle cx="9.6" cy="11.2" r="1.2" fill={cut} />
      <circle cx="12.6" cy="14.7" r="1.2" fill={cut} />
    </>
  ),
  hammer: () => (
    <>
      <path d="M9.6 2.4 20.9 9l-2.3 4L15 11l-1.4 2.3-4-2.3L11 8.7 7.3 6.5Z" />
      <path d="m9.3 11.5 3.4 2-4.7 8.1a2 2 0 0 1-3.4-2Z" />
    </>
  ),
  shield: cut => (
    <>
      <path d="M12 1.9c3 2.2 5.9 3 9 3 .2 8.2-2.6 14-9 17.2C5.6 18.9 2.8 13.1 3 4.9c3.1 0 6-.8 9-3Z" />
      {cutLine('m7.9 11.9 3 3.2 5.4-6.2', cut, 2.3)}
    </>
  ),
  gift: cut => (
    <>
      <path d="M2.5 7.3h19v4.6h-19ZM4 13h16v8.2H4Z" />
      <path d="M12 7.2C7.9 7.5 5.3 6 6.3 3.7c1.2-2.5 4.9-.7 5.7 3.5.8-4.2 4.5-6 5.7-3.5 1 2.3-1.6 3.8-5.7 3.5Z" />
      <path d="M10.7 7.3h2.6v13.9h-2.6Z" fill={cut} />
    </>
  ),
  map: cut => (
    <>
      <path d="m2.5 5.8 6.3-2.4 6.4 2.4 6.3-2.4v14.8l-6.3 2.4-6.4-2.4-6.3 2.4Z" />
      {cutLine('M8.8 3.8v14M15.2 6.2v14', cut, 1.4)}
    </>
  ),
  star: () => <path d={STAR} />,
  crown: cut => (
    <>
      <path d="M2.3 6.6 7.4 11 12 3.6 16.6 11l5.1-4.4-2 13H4.3Z" />
      {cutLine('M6 16.5h12', cut, 1.6)}
    </>
  ),
  ribbon: cut => (
    <>
      <path d="m7 12.5-2.2 9 4-1.9 2.7 2.4 1.2-7ZM17 12.5l2.2 9-4-1.9-2.7 2.4-1.2-7Z" />
      <circle cx="12" cy="8.7" r="7" />
      <path d={STAR} transform="translate(6.9 3.7) scale(0.425)" fill={cut} />
    </>
  ),
  train: cut => (
    <>
      <path d="M7.5 2.3h9A3.5 3.5 0 0 1 20 5.8v9.4a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5.8a3.5 3.5 0 0 1 3.5-3.5Z" />
      <path d="M6.4 6.3h11.2v5.2H6.4Z" fill={cut} />
      <circle cx="8" cy="14.8" r="1.3" fill={cut} />
      <circle cx="16" cy="14.8" r="1.3" fill={cut} />
      {line('m7.3 19.2-1.6 2.5M16.7 19.2l1.6 2.5', 2)}
    </>
  ),
  smile: cut => (
    <>
      <circle cx="12" cy="12" r="9.8" />
      <circle cx="8.5" cy="9.8" r="1.5" fill={cut} />
      <circle cx="15.5" cy="9.8" r="1.5" fill={cut} />
      {cutLine('M7 13.9c1.6 3.6 8.4 3.6 10 0', cut, 2)}
    </>
  ),
  coin: cut => (
    <>
      <circle cx="12" cy="12" r="9.8" />
      {cutLine('m8.2 6.8 3.8 5.4 3.8-5.4M12 12.2v5.4M8.6 12.7h6.8M8.6 15.3h6.8', cut, 1.8)}
    </>
  ),
  people: () => (
    <>
      <circle cx="8.5" cy="7.5" r="4.1" />
      <path d="M1.3 20.8c0-5 3-7.8 7.2-7.8s7.2 2.8 7.2 7.8Z" />
      <path d="M15.5 3.6a4.1 4.1 0 0 1 .6 7.8 6.8 6.8 0 0 0 0-7.8ZM16.8 13c3.6.3 5.9 3 5.9 7.8h-5c0-3.4-.9-6-2.7-7.6Z" />
    </>
  ),
  bolt: () => <path d="M14.5 1.7 4 13.6h6.3L8.2 22.3 20 9.4h-6.9Z" />,
  camera: cut => (
    <>
      <path d="M8.3 4h7.4l1.5 2.7h3.3a1.5 1.5 0 0 1 1.5 1.5v10.6a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.8V8.2a1.5 1.5 0 0 1 1.5-1.5h3.3Z" />
      <circle cx="12" cy="13.2" r="4.7" fill={cut} />
      <circle cx="12" cy="13.2" r="2.6" />
    </>
  ),
  smoke: () => (
    <>
      <path d="M2.5 21.5V12l5 3v-3l5 3V9.3h3.8l.8 12.2Z" />
      <path d="M13 6.9c-.3-2 1.2-2.9 2.4-2.6.3-2.1 3.7-2.9 5-1 2.3-.1 2.8 3.2.7 3.9Z" />
      <path d="M17.9 21.5h3.6v-5h-3.9Z" />
    </>
  ),
  trophy: cut => (
    <>
      <path d="M6.3 2.5h11.4v6.7a5.7 5.7 0 0 1-11.4 0Z" />
      {line('M6 4.5H2.7c0 3.6 1.3 5.6 4 6M18 4.5h3.3c0 3.6-1.3 5.6-4 6', 1.9)}
      <path d="M10.7 14.3h2.6v3.5h-2.6ZM7 17.7h10v3.8H7Z" />
      {cutLine('m9.7 7.5 1.7 1.8 3-3.5', cut, 1.5)}
    </>
  ),
  ship: () => (
    <>
      <path d="M2 14.2h20l-2.6 6.3a2 2 0 0 1-1.8 1.2H6.4a2 2 0 0 1-1.8-1.2Z" />
      <path d="M6 7.8h12v5H6ZM9 3h3v3.9H9Z" />
    </>
  ),
  castle: cut => (
    <>
      <path d="M12 1.5 17.5 6h-1.3v2.2h.9l3.7 3.6h-2.2v2.4h.6l3 3.3h-1.5v4.5H3.3v-4.5H1.8l3-3.3h.6v-2.4H3.2l3.7-3.6h.9V6H6.5Z" />
      <path d="M10.4 17.7h3.2V22h-3.2ZM10.7 10h2.6v2.1h-2.6Z" fill={cut} />
    </>
  ),
  snow: () => line('M12 2.2v19.6M3.5 7.1l17 9.8M20.5 7.1l-17 9.8M9.4 3.9 12 6.5l2.6-2.6M9.4 20.1 12 17.5l2.6 2.6M3.3 10.7l3.6-.9-1-3.6M20.7 13.3l-3.6.9 1 3.6M20.7 10.7l-3.6-.9 1-3.6M3.3 13.3l3.6.9-1 3.6', 2),
  palette: cut => (
    <>
      <path d="M12 2.3c-5.7 0-9.9 4.1-9.9 9.5s4.3 9.9 9.5 9.9c2 0 2.6-1.3 2.1-2.7-.6-1.6.2-2.8 1.9-2.8h2.2c2.5 0 4.1-1.7 4.1-4.4 0-5.4-4.2-9.5-9.9-9.5Z" />
      <circle cx="7.2" cy="9.3" r="1.6" fill={cut} />
      <circle cx="12" cy="6.5" r="1.6" fill={cut} />
      <circle cx="16.9" cy="9.3" r="1.6" fill={cut} />
      <circle cx="6.6" cy="14.3" r="1.6" fill={cut} />
    </>
  ),
  layers: () => (
    <>
      <path d="M12 2 22 7.3 12 12.6 2 7.3Z" />
      {line('m3.3 12 8.7 4.6 8.7-4.6M3.3 16.3l8.7 4.6 8.7-4.6', 2)}
    </>
  ),
  whole: () => line('M3.5 8.8V3.5h5.3M15.2 3.5h5.3v5.3M20.5 15.2v5.3h-5.3M8.8 20.5H3.5v-5.3', 2.5),
  bell: () => (
    <>
      <path d="M12 2a1.7 1.7 0 0 1 1.7 1.7c3 .8 4.7 3.2 4.7 6.6 0 4 .9 5.7 2.4 7.2H3.2c1.5-1.5 2.4-3.2 2.4-7.2 0-3.4 1.7-5.8 4.7-6.6A1.7 1.7 0 0 1 12 2Z" />
      <path d="M9.3 19h5.4a2.7 2.7 0 0 1-5.4 0Z" />
    </>
  ),
  arrows: () => (
    <>
      <path d="M2.5 8.3 8.3 3v3.5h10.2v3.6H8.3v3.5ZM21.5 15.7 15.7 21v-3.5H5.5v-3.6h10.2v-3.5Z" />
    </>
  ),
};

/** 記号の形だけ（SVG の中に置く。24×24 の座標） */
export function MarkShape({ name, cut = 'rgba(20,14,8,0.78)' }: ShapeProps) {
  return <g fill="currentColor">{SHAPES[name](cut)}</g>;
}

interface MarkProps extends ShapeProps {
  size?: number | string;
  className?: string;
}

/** 記号（文の横や判子の中に置く）。飾りなので読み上げない。 */
export default function Mark({ name, cut, size = 20, className = '' }: MarkProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true" focusable="false">
      <MarkShape name={name} cut={cut} />
    </svg>
  );
}
