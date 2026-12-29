import { chanceText } from '../../game/catchForecast';
import type { CatchForecast } from '../../game/catchForecast';
import Ruby from '../shared/Ruby';

export default function CatchChances({ forecast }: { forecast: CatchForecast | null }) {
  if (!forecast) return null;
  return (
    <span className="mt-1.5 grid grid-cols-2 gap-x-3 tabular-nums text-[11px] leading-snug">
      {(['unseen', 'rare'] as const).map(key => (
        <span key={key} className={key === 'rare' ? 'text-kin-300' : 'text-emerald-300'}>
          <span className="flex justify-between gap-0.5 flex-wrap">
            <span><Ruby>{key === 'rare' ? 'レア以上' : '図鑑にない魚'}</Ruby></span>
            <b>{chanceText(forecast[key])}</b>
          </span>
          <span aria-hidden="true" className="block mt-1 h-1 overflow-hidden rounded-full bg-ai-950/70">
            <span className="block h-full rounded-full bg-current" style={{ width: forecast[key] * 100 + '%' }} />
          </span>
        </span>
      ))}
    </span>
  );
}
