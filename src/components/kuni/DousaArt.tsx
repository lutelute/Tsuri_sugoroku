// くにづくり「どうさの れんしゅう」の動く絵（200x112 の SVG）。左が 手もと（キー・マウス・ゆび）、右が 島で おこること。
// 動きは index.css の do-（transform と opacity だけ）。左を押すのと、右で おこるのが そろうように、どれも同じ長さで回る。
import type { ReactNode } from 'react';
import { itemIcon, toolIcon } from './engine/icons';
import type { DousaId } from './dousa';

const INK = '#2a2118';
const PAPER = '#fffaf0';
const RED = '#c8402a';
const KIN = '#f1d893';
const SANS = '"Zen Kaku Gothic New", "Noto Sans JP", sans-serif';

/** キー。押すと しずんで 赤くなる。n は 押す順（1〜4。0 は いつも） */
function Key({ x, y, w = 24, children, n = 0 }: { x: number; y: number; w?: number; children: ReactNode; n?: number }) {
  const cls = n ? `do-n${n}` : '';
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect y={4} width={w} height={24} rx={6} fill={INK} />
      <g className={`do-press ${cls}`}>
        <rect width={w} height={24} rx={6} fill={PAPER} stroke={INK} strokeWidth="1.800" />
        <rect className={`do-red ${cls}`} width={w} height={24} rx={6} fill={RED} stroke={INK} strokeWidth="1.800" />
        <text x={w / 2} y={16.500} fontSize={w > 40 ? 9.500 : 13} textAnchor="middle" fontFamily={SANS} fontWeight={700} fill={INK}>{children}</text>
      </g>
    </g>
  );
}
function Mouse({ part, x = 26, y = 26 }: { part: 'left' | 'right' | 'move'; x?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={part === 'move' ? 'do-sway' : ''}>
        <rect x="2" y="2" width="36" height="54" rx="18" fill={PAPER} stroke={INK} strokeWidth="2.200" />
        {part === 'left' && <path className="do-red" d="M20 2A18 18 0 0 0 2 20v4H20Z" fill={RED} />}
        {part === 'right' && <path className="do-red" d="M20 2A18 18 0 0 1 38 20v4H20Z" fill={RED} />}
        <path d="M2 24h36M20 2v22" stroke={INK} strokeWidth="1.800" />
        <rect x="17" y="8" width="6" height="11" rx="3" fill="#e8d6b0" stroke={INK} strokeWidth="1.500" />
      </g>
    </g>
  );
}
function Finger({ x, y, move = 'do-tap' }: { x: number; y: number; move?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={move}>
        <path d="M0 0c0-4 6-4 6 0v12l9.500 2.400c2.700.7 3.600 2.300 3.300 4.800l-.9 7.500c-.5 3.500-2.400 5-5.700 5H6c-2.400 0-4-1-5.300-3.200L-5.300 19.300c-1.300-2.500 1.300-4.400 3.500-2.700L0 18.200Z" fill={PAPER} stroke={INK} strokeWidth="1.800" strokeLinejoin="round" />
      </g>
    </g>
  );
}
/** 丸い ボタン（タッチ） */
function Round({ x, y, r = 20, children }: { x: number; y: number; r?: number; children?: ReactNode }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#24496e" stroke={KIN} strokeWidth="1.800" />
      <circle className="do-red" cx={x} cy={y} r={r} fill={RED} stroke={KIN} strokeWidth="1.800" />
      <text x={x} y={y + 3} fontSize={8} textAnchor="middle" fontFamily={SANS} fontWeight={700} fill={PAPER}>{children}</text>
    </g>
  );
}
const Block = ({ k, x, y, s = 30, className }: { k: string; x: number; y: number; s?: number; className?: string }) => <image href={itemIcon(k)} x={x} y={y} width={s} height={s} className={className} />;
/** 地面: 草のブロックを ならべる */
const Ground = ({ y = 78, from = 0, n = 4 }: { y?: number; from?: number; n?: number }) => <>{Array.from({ length: n }, (_, i) => <Block key={i} k="kusa" x={96 + (from + i) * 24} y={y} />)}</>;
function Person({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="1.200">
      <rect x={-8} y={-18} width={16} height={18} fill={RED} />
      <rect x={-8} y={-33} width={16} height={15} fill="#e8b98f" />
      <rect x={-8} y={-36} width={16} height={7} fill="#1a1510" />
      <rect x={1} y={-27} width={2.500} height={4} fill="#1a1510" stroke="none" />
      <rect x={5} y={-27} width={2.500} height={4} fill="#1a1510" stroke="none" />
    </g>
  );
}

/** 手もと（左） */
function Hand({ id, pc }: { id: DousaId; pc: boolean }) {
  if (pc) switch (id) {
    case 'look': return <Mouse part="move" />;
    case 'walk': return <><Key x={33} y={24} n={1}>W</Key><Key x={5} y={56} n={2}>A</Key><Key x={33} y={56} n={3}>S</Key><Key x={61} y={56} n={4}>D</Key></>;
    case 'run': return <><Key x={5} y={42} w={46}>Shift</Key><Key x={59} y={42} w={27}>W</Key></>;
    case 'jump': return <Key x={8} y={42} w={74}>スペース</Key>;
    case 'dig': return <Mouse part="left" />;
    case 'hold': return <><Key x={5} y={42} n={1}>1</Key><Key x={33} y={42} n={2}>2</Key><Key x={61} y={42} n={3}>3</Key></>;
    case 'place': return <><Block k="ita" x={4} y={42} s={34} /><Mouse part="left" x={46} /></>;
    case 'sword': return <><Key x={5} y={42}>Q</Key><Mouse part="left" x={42} /></>;
    case 'bag': return <Key x={30} y={38} w={30}>E</Key>;
  }
  switch (id) {
    case 'look': return <><rect x={14} y={22} width={62} height={66} rx={7} fill="#24496e" stroke={KIN} strokeWidth="1.800" /><Finger x={42} y={46} move="do-sway" /></>;
    case 'walk': return <><circle cx={44} cy={54} r={30} fill="#24496e" stroke={KIN} strokeWidth="1.800" /><g className="do-sway"><circle cx={44} cy={54} r={13} fill={KIN} stroke={INK} strokeWidth="1.500" /></g><Finger x={41} y={56} move="do-sway" /></>;
    case 'run': return <><circle cx={44} cy={60} r={30} fill="#24496e" stroke={KIN} strokeWidth="4" /><g className="do-edge"><circle cx={44} cy={60} r={13} fill={KIN} stroke={INK} strokeWidth="1.500" /></g><Finger x={41} y={62} move="do-edge" /></>;
    case 'jump': return <><Round x={44} y={48} r={25}>ジャンプ</Round><Finger x={46} y={54} /></>;
    case 'sword': return <><Round x={44} y={48} r={25}>たたく</Round><Finger x={46} y={54} /></>;
    case 'hold': return <>{[0, 1, 2].map(i => <rect key={i} x={5 + i * 27} y={38} width={24} height={24} rx={5} fill="#24496e" stroke={KIN} strokeWidth="1.500" />)}<Block k="tsuchi" x={34} y={40} s={20} /><Finger x={43} y={52} /></>;
    case 'bag': return <><Round x={44} y={48} r={25}>もちもの</Round><Finger x={46} y={54} /></>;
    default: return <><rect x={14} y={22} width={62} height={66} rx={7} fill="#24496e" stroke={KIN} strokeWidth="1.800" /><Finger x={42} y={46} move={id === 'dig' ? 'do-hold' : 'do-tap'} /></>;
  }
}

/** 島で おこること（右） */
function Result({ id }: { id: DousaId }) {
  switch (id) {
    case 'look': return (
      <g clipPath="url(#do-win)">
        <rect x={98} y={18} width={94} height={76} fill="#9cc7e4" />
        <g className="do-pan">
          <path d="M60 94V70l26-22 22 20 22-32 34 36 20-14 36 26v10Z" fill="#6fa06a" stroke={INK} strokeWidth="1.500" strokeLinejoin="round" />
          <path d="M130 36l-9 13h19Z" fill={PAPER} />
          <circle cx={180} cy={34} r={8} fill={RED} stroke={INK} strokeWidth="1.300" />
        </g>
        <path d="M145 50v12M139 56h12" stroke={PAPER} strokeWidth="2.200" />
      </g>
    );
    case 'walk': return <><Ground /><g className="do-go"><Person x={112} y={84} /></g></>;
    case 'run': return <><Ground /><g className="do-dash"><path d="M90 58h16M84 68h20M90 78h14" stroke={PAPER} strokeWidth="2.500" strokeLinecap="round" /><g transform="translate(122 84) skewX(-10) translate(-122 -84)"><Person x={122} y={84} /></g></g></>;
    case 'jump': return <><Ground /><Block k="ita" x={138} y={57} /><g className="do-leap"><Person x={112} y={84} /></g></>;
    case 'dig': return <><Ground n={2} /><Ground from={3} n={1} /><Block k="kusa" x={144} y={78} className="do-break" /><Block k="tsuchi" x={150} y={44} s={18} className="do-gain" /><image href={toolIcon('tsuru', 1, 0)} x={128} y={34} width={38} height={38} className="do-chop" /></>;
    case 'hold': return (
      <>
        <g transform="translate(145 50)">{(['tsuchi', 'ita', 'ishi'] as const).map((k, i) => <Block key={k} k={k} x={-22} y={-26} s={44} className={`do-show${i + 1}`} />)}</g>
        {[0, 1, 2].map(i => <rect key={i} x={106 + i * 27} y={82} width={24} height={22} rx={5} fill="#24496e" stroke="rgba(241,216,147,0.6)" strokeWidth="1.300" />)}
        {(['tsuchi', 'ita', 'ishi'] as const).map((k, i) => <Block key={k} k={k} x={109 + i * 27} y={84} s={18} />)}
        {[0, 1, 2].map(i => <rect key={i} className={`do-show${i + 1}`} x={106 + i * 27} y={82} width={24} height={22} rx={5} fill="none" stroke={PAPER} strokeWidth="3" />)}
      </>
    );
    case 'place': return <><Ground /><Block k="ita" x={144} y={57} className="do-put" /></>;
    case 'sword': return <><Ground /><path className="do-slash" d="M186 24C150 28 120 44 104 82 128 58 158 42 186 24Z" fill={PAPER} stroke="#8fe3f2" strokeWidth="2" /><image href={toolIcon('katana', 1, 0)} x={132} y={22} width={50} height={50} className="do-swing" /></>;
    case 'bag': return (
      <g className="do-open">
        <rect x={104} y={22} width={84} height={70} rx={8} fill={PAPER} stroke={INK} strokeWidth="1.800" />
        {(['maruta', 'ishi', 'ita', 'tsuchi', 'suna', 'happa'] as const).map((k, i) => <g key={k}><rect x={110 + (i % 3) * 25} y={30 + Math.floor(i / 3) * 29} width={22} height={25} rx={4} fill="#efe2c4" /><Block k={k} x={112 + (i % 3) * 25} y={33 + Math.floor(i / 3) * 29} s={18} /></g>)}
      </g>
    );
  }
}

/** 遊び方の図の中に、小さく 入れるとき */
export function DousaMini({ id, pc, x, y, s }: { id: DousaId; pc: boolean; x: number; y: number; s: number }) {
  return (
    <g className="do-art" transform={`translate(${x} ${y}) scale(${s})`}>
      <rect width={200} height={112} rx={10} fill="#173a63" stroke={KIN} strokeWidth="1.500" />
      <Hand id={id} pc={pc} />
      <Result id={id} />
    </g>
  );
}

export default function DousaArt({ id, pc, className }: { id: DousaId; pc: boolean; className?: string }) {
  return (
    <svg className={`do-art ${className ?? ''}`} viewBox="0 0 200 112" aria-hidden="true">
      <defs><clipPath id="do-win"><rect x={98} y={18} width={94} height={76} rx={8} /></clipPath></defs>
      <Hand id={id} pc={pc} />
      <Result id={id} />
      {id === 'look' && <rect x={98} y={18} width={94} height={76} rx={8} fill="none" stroke={KIN} strokeWidth="2" />}
    </svg>
  );
}
