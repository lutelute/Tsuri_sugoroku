import { useEffect, useRef } from 'react';
import { ARTS, FISH_KINDS, GLOWS } from '../../game/kuni/fishArt';
import { FishStage } from '../kuni/engine/fishStage';
import type { StageFish } from '../kuni/engine/fishStage';

/** 開発専用: くにの釣りの魚。mode=kinds で しゅるいの一覧（glow=番号）、mode=glows で かがやきの一覧（fish=名前）。yaw=度 で向き */
export default function KuniFishGallery() {
  const q = new URLSearchParams(window.location.search);
  const box = useRef<HTMLElement>(null);
  const kinds = q.get('mode') !== 'glows';
  const only = q.get('fish')?.split(',');
  const g = Number(q.get('glow') ?? 0);
  const yaw = q.has('yaw') ? (Number(q.get('yaw')) * Math.PI) / 180 : undefined;
  const cols = Number(q.get('cols') ?? (kinds ? 9 : 5));
  const cell = 2;
  const list = kinds ? FISH_KINDS.filter(f => !only || only.includes(f.id)).map(f => ({ k: f.id, g, name: f.name })) : GLOWS.flatMap((w, i) => (only ?? ['tai']).map(k => ({ k, g: i, name: w.name })));
  const rows = Math.ceil(list.length / cols);
  useEffect(() => {
    if (!box.current) return;
    const s = new FishStage(box.current, rows * cell);
    s.show(list.map((f, i): StageFish => {
      const a = ARTS[FISH_KINDS.find(o => o.id === f.k)!.art];
      return { k: f.k, g: f.g, x: ((i % cols) - (cols - 1) / 2) * cell, y: ((rows - 1) / 2 - Math.floor(i / cols)) * cell + 0.1, len: Math.min(1.5, (1.25 * a.w) / a.h) * (kinds ? 1 : 0.8), yaw };
    }));
    return () => s.stop();
  });
  return (
    <main ref={box} style={{ position: 'relative', width: cols * 150, height: rows * 150, background: q.get('bg') ?? '#12344e' }} data-gallery="kunifish">
      {list.map((f, i) => <span key={`${f.k}-${f.g}`} style={{ position: 'absolute', left: (i % cols) * 150, top: Math.floor(i / cols) * 150 + 132, width: 150, textAlign: 'center', font: '11px sans-serif', color: '#fff' }}>{f.name}</span>)}
    </main>
  );
}
