// 地図のマスの絵の小道具。座標はどれも「丸の半径 = 12、中心 = (0,0)」。上へは −18 くらいまで はみ出してよい。
import type { ReactNode } from 'react';
import { INK } from '../../city/townArt/palette';
import { FACE, seg } from './geom';


/** 墨の輪郭のある面 */
export function P({ d, f = 'none', w = 0.8, s = INK, o }: { d: string; f?: string; w?: number; s?: string; o?: number }) {
  return <path d={d} fill={f} stroke={w ? s : undefined} strokeWidth={w || undefined} strokeLinejoin="round" strokeLinecap="round" opacity={o} />;
}
export function C({ x, y, r, ry, f, w = 0.8, s = INK }: { x: number; y: number; r: number; ry?: number; f: string; w?: number; s?: string }) {
  return ry === undefined
    ? <circle cx={x} cy={y} r={r} fill={f} stroke={w ? s : undefined} strokeWidth={w || undefined} />
    : <ellipse cx={x} cy={y} rx={r} ry={ry} fill={f} stroke={w ? s : undefined} strokeWidth={w || undefined} />;
}
/** 線だけ */
export function L({ d, s = INK, w = 0.8 }: { d: string; s?: string; w?: number }) {
  return <path d={d} fill="none" stroke={s} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" />;
}
export function At({ x = 0, y = 0, k = 1, r = 0, flip = false, children }: { x?: number; y?: number; k?: number; r?: number; flip?: boolean; children: ReactNode }) {
  return <g transform={`translate(${x} ${y})${r ? ` rotate(${r})` : ''} scale(${flip ? -k : k} ${k})`}>{children}</g>;
}

/** 波がしらのある海（高さ y から下） */
export function Sea({ y = 3, f = '#2f77ad', s = '#e9f6ff' }: { y?: number; f?: string; s?: string }) {
  const x = Math.sqrt(FACE * FACE - y * y) - 0.4;
  const n = 4;
  const step = (x * 2) / n;
  let d = `M${-x.toFixed(2)} ${y}`;
  for (let i = 0; i < n; i++) d += `q${(step / 2).toFixed(2)} -2 ${step.toFixed(2)} 0`;
  return (
    <>
      <path d={seg(y)} fill={f} />
      <path d={d} fill={f} stroke={s} strokeWidth={0.9} strokeLinecap="round" />
    </>
  );
}
export function Ground({ y = 4, f = '#8fb46a' }: { y?: number; f?: string }) {
  return <path d={seg(y)} fill={f} />;
}
/** 朝日の光条（めでたい町の後ろ） */
export function Rays({ f = 'rgba(255,255,255,0.35)' }: { f?: string }) {
  let d = '';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - 0.2;
    const b = a + 0.38;
    d += `M0 1L${(Math.cos(a) * FACE).toFixed(1)} ${(Math.sin(a) * FACE).toFixed(1)}A${FACE} ${FACE} 0 0 1 ${(Math.cos(b) * FACE).toFixed(1)} ${(Math.sin(b) * FACE).toFixed(1)}Z`;
  }
  return <path d={d} fill={f} />;
}
export function Steam({ x = 0, y = -4, s = '#fff' }: { x?: number; y?: number; s?: string }) {
  return <L d={[-4, 0, 4].map(k => `M${x + k} ${y}q-2 -2.2 0 -4.4t0 -4.4`).join('')} s={s} w={1.5} />;
}

/** 左を向いた魚 */
export function Fish({ x = 0, y = 0, k = 1, r = 0, flip = false, body, belly = '#fbf6e8', fin, spots }: {
  x?: number; y?: number; k?: number; r?: number; flip?: boolean; body: string; belly?: string; fin?: string; spots?: string;
}) {
  return (
    <At x={x} y={y} k={k} r={r} flip={flip}>
      <P d="M-1 -4.2Q1.5 -8 4.4 -7.4Q4 -4.8 4.6 -3Z" f={fin ?? body} />
      <P d="M7 0L12 -5Q11 0 12 5Z" f={fin ?? body} />
      <P d="M-10.5 0.4C-7 -5.6 3 -6 8 0C3 5.4 -7 5.6 -10.5 0.4Z" f={body} />
      <path d="M-9.8 1.1C-6 4.6 2.6 4.6 7 0.6C2 2.2 -5 2.4 -9.8 1.1Z" fill={belly} />
      {spots && <path d="M-1 -2.6h1.6M2.4 -2.2h1.4M0.6 -0.6h1.6M4.2 -0.4h1.2" stroke={spots} strokeWidth={1.3} strokeLinecap="round" />}
      <L d="M-5 -3Q-3.6 0 -5 3" w={0.6} />
      <C x={-7.4} y={-0.9} r={1.05} f="#fff" w={0.5} /><circle cx={-7.5} cy={-0.9} r={0.55} fill={INK} />
    </At>
  );
}
/** 天守（屋根の重なりと石垣） */
export function Castle({ wall, roof, gold = false, y = 6 }: { wall: string; roof: string; gold?: boolean; y?: number }) {
  return (
    <At y={y}>
      <P d="M-8 2.4L-6.4 -3H6.4L8 2.4Z" f="#a9a290" />
      <L d="M-5 -0.8h3M0 -0.8h3.4M-6 1h3.4M-0.6 1H4" s="#6f6a5c" w={0.6} />
      <P d="M-5.4 -3V-7.4H5.4V-3Z" f={wall} />
      <P d="M-8.2 -7L-5.6 -10H5.6L8.2 -7Q0 -8.6 -8.2 -7Z" f={roof} />
      <P d="M-4 -10V-13.4H4V-10Z" f={wall} />
      <P d="M-6.6 -13L-4.2 -15.8H4.2L6.6 -13Q0 -14.6 -6.6 -13Z" f={roof} />
      <P d="M-2.6 -15.8V-18.4H2.6V-15.8Z" f={wall} />
      <P d="M-5 -18L-1.6 -21.6H1.6L5 -18Q0 -19.4 -5 -18Z" f={roof} />
      <path d="M-3.4 -5.4h1.6M1.8 -5.4h1.6M-0.8 -11.8h1.6" stroke={INK} strokeWidth={1.3} />
      {gold && <path d="M-1.8 -21.6q-1.6 -0.6 -1.2 -2.6M1.8 -21.6q1.6 -0.6 1.2 -2.6" stroke="#f3c94e" strokeWidth={1.5} strokeLinecap="round" fill="none" />}
    </At>
  );
}
export function Torii({ f = '#d9452e', y = 6, k = 1 }: { f?: string; y?: number; k?: number }) {
  return (
    <At y={y} k={k}>
      <P d="M-6.4 0L-5.6 -13H-3.4L-3.8 0ZM6.4 0L5.6 -13H3.4L3.8 0Z" f={f} />
      <P d="M-7.4 -9.6H7.4V-7.6H-7.4Z" f={f} />
      <P d="M-10.4 -15.6Q0 -13 10.4 -15.6L9.6 -12.2Q0 -10.8 -9.6 -12.2Z" f={f} />
      <L d="M-10.4 -15.8Q0 -13.4 10.4 -15.8" w={1.5} />
    </At>
  );
}
export function Palm({ x = 0, y = 6, k = 1 }: { x?: number; y?: number; k?: number }) {
  return (
    <At x={x} y={y} k={k}>
      <P d="M-0.6 0Q1 -7 -0.8 -12L1 -12.4Q3 -6 1.8 0Z" f="#9a7648" />
      <P d="M0 -12Q-6 -16 -8.4 -10Q-4 -12 0 -12Q6 -17 8.8 -10.6Q4.4 -12.2 0 -12ZM0 -12Q-1 -18 -6 -17.4Q-1.6 -15.4 0 -12Q3 -18.6 7 -16.8Q2.4 -15 0 -12Z" f="#3f9d57" />
    </At>
  );
}
/** 川の面（高さ y から下） */
export function River({ y = 2, f = '#4fa3c4' }: { y?: number; f?: string }) {
  return <>
  <path d={seg(y)} fill={f} />
  <L d={`M-7.6 ${y + 2.6}q2 -1.4 4 0t4 0M-2 ${y + 5.4}q2 -1.4 4 0t3.4 0`} s="#dff2fb" w={0.9} />
</>;
}
