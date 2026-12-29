// まちづくり: 貧乏神がとりついた・移ったときの短いお知らせ（数秒で自動で消える。押しても消える）。
import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/useGameStore';
import { cpuLine, cpuQuote } from '../../data/cpuPersonas';
import Ruby from '../shared/Ruby';
import Stamp from '../fx/Stamp';
import { playBad, playCardFlip } from '../../utils/sound';
import BinboFigure from './BinboFigure';

export interface BinboAttachToastProps {
  /** とりつかれた人 */
  playerName: string;
  playerColor: string;
  great: boolean;
  /** destination: 目的地の一番乗りでとりついた / pass: すれ違いで移った */
  reason: 'destination' | 'pass';
  /** 移る前にとりつかれていた人（pass のとき） */
  fromName?: string;
  /** 同じ内容が続いたときに演出をやり直すための番号 */
  seq?: number;
  /** 自動で消えるまで(ms) */
  durationMs?: number;
  onDone: () => void;
}

export default function BinboAttachToast({ playerName, playerColor, great, reason, fromName, seq = 0, durationMs = 2800, onDone }: BinboAttachToastProps) {
  // 親が毎回新しい関数を渡しても、タイマーを張り直さない
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (reason === 'destination') playBad();
    else playCardFlip();
    const t = window.setTimeout(() => doneRef.current(), durationMs);
    return () => clearTimeout(t);
  }, [reason, durationMs, seq]);

  // CPU の人物のひとこと（損得係）: お知らせは増やさず、本文の頭に足す。
  // 押し付けたのが CPU なら「権蔵「がっはっは、そっちへ行け。」」、とりつかれたのが CPU なら「うわっ、ついてくるなって。」
  const { victim, passer } = useGameStore(
    useShallow(s => {
      const t = s.cityBinboToast;
      return { victim: t ? s.players[t.playerIndex] : undefined, passer: t && t.fromIndex !== undefined ? s.players[t.fromIndex] : undefined };
    }),
  );
  const passQuote = reason === 'pass' ? cpuQuote(passer, 'binbo_pass', seq) : '';
  const comeLine = passQuote ? null : cpuLine(victim, 'binbo_come', seq);

  const who = great ? '大貧乏神' : '貧乏神';
  const title = reason === 'destination' ? `${who}がとりついた！` : `${who}が移った！`;
  const plain = reason === 'destination'
    ? '目的地からいちばん遠かったので、ねらわれてしまった'
    : passQuote ? 'すれ違って、相手に移した' : fromName ? `${fromName}とすれ違って、移されてしまった` : 'すれ違って、移ってきた';
  const body = `${passQuote}${comeLine ? `「${comeLine}」` : ''}${plain}`;

  return (
    <button
      type="button"
      onClick={() => doneRef.current()}
      role="status"
      className="fixed top-28 left-1/2 z-50 w-[92%] max-w-sm washi-card rounded-xl pl-2 pr-4 py-2 text-left shadow-2xl animate-slide-in-down cursor-pointer flex items-center gap-2"
      style={{ borderTop: `4px solid ${great ? '#5a2d82' : '#5a4a36'}` }}
    >
      <span
        className="shrink-0 rounded-lg"
        style={{ background: great ? 'radial-gradient(circle at 50% 70%, #3b2a52, #20162e)' : 'radial-gradient(circle at 50% 70%, #e9dcc0, #d8c6a0)' }}
      >
        <BinboFigure size={64} great={great} animated />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[11px] text-[#4a3a28]">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: playerColor }} />
          <span className="font-bold truncate">{playerName}</span>
        </span>
        <span className="block font-mincho font-bold leading-snug" style={{ color: great ? '#5a2d82' : '#a92e1d' }}><Ruby>{title}</Ruby></span>
        <span className="block text-xs text-[#4a3a28] mt-0.5 leading-relaxed"><Ruby>{body}</Ruby></span>
      </span>
      <Stamp tone={reason === 'destination' ? 'sumi' : 'ai'} size={40} delay={260} tilt={-9} mark={reason === 'destination' ? 'bad' : 'arrows'} />
    </button>
  );
}
