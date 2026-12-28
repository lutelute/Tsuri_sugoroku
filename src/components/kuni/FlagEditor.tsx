// 旗のお絵かき（12x8 のドット）。なぞって塗れる。見本から選ぶこともできる。
import { useRef, useState } from 'react';
import { FLAG_COLORS, FLAG_H, FLAG_SAMPLES, FLAG_W } from '../../game/kuni/basics';
import FlagPic from './FlagPic';

const COLOR_NAMES = ['しろ', 'あか', 'あお', 'きん', 'みどり', 'もも', 'くろ', 'みずいろ'];

export default function FlagEditor({ flag, onChange }: { flag: string; onChange: (flag: string) => void }) {
  const [color, setColor] = useState(1);
  const painting = useRef(false);
  const latest = useRef(flag);

  const paint = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) / b.width) * FLAG_W);
    const y = Math.floor(((e.clientY - b.top) / b.height) * FLAG_H);
    if (x < 0 || y < 0 || x >= FLAG_W || y >= FLAG_H) return;
    const i = y * FLAG_W + x;
    const cur = latest.current;
    if (cur[i] === String(color)) return;
    const next = cur.slice(0, i) + color + cur.slice(i + 1);
    latest.current = next;
    onChange(next);
  };

  return (
    <div className="kn-flagedit">
      <div
        className="kn-flagedit-board"
        role="img"
        aria-label="はたの おえかき"
        onPointerDown={e => {
          painting.current = true;
          latest.current = flag;
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 取れなくても、押した所は塗れる */ }
          paint(e);
        }}
        onPointerMove={e => { if (painting.current) paint(e); }}
        onPointerUp={() => { painting.current = false; }}
        onPointerCancel={() => { painting.current = false; }}
      >
        <FlagPic flag={flag} />
      </div>
      <div className="kn-flagedit-colors" role="radiogroup" aria-label="いろ">
        {FLAG_COLORS.map((c, i) => (
          <button key={c} type="button" role="radio" aria-checked={i === color} aria-label={COLOR_NAMES[i]} onClick={() => setColor(i)} className={i === color ? 'is-on' : ''} style={{ backgroundColor: c }} />
        ))}
      </div>
      <div className="kn-flagedit-samples">
        {FLAG_SAMPLES.map((s, i) => (
          <button key={s} type="button" onClick={() => { latest.current = s; onChange(s); }} aria-label={`みほん ${i + 1}`} className={s === flag ? 'is-on' : ''}><FlagPic flag={s} /></button>
        ))}
      </div>
    </div>
  );
}
