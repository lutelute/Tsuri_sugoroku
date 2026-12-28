// くにづくりの「ほぞん」: いまの くにが どこに残っているかと、困ったときに できること。保存そのものは store/kuniVault.ts。
import { useEffect, useState } from 'react';
import { useKuniStore } from '../../store/useKuniStore';
import type { SaveInfo } from '../../store/kuniVault';
import { kuniUid, useKuniPocket } from '../../store/useKuniPocket';
import { useAuthStore } from '../../store/useAuthStore';
import { playCardFlip, playGood } from '../../utils/sound';
import Icon from '../shared/Icon';
import KuniGlyph from './KuniGlyph';
import { KUNI_TEXT as T, kuniText } from './kuniText';

/** 気をつけることが あるか */
const saveTrouble = (s: SaveInfo): boolean => s.state === 'blocked' || s.state === 'signedout' || s.state === 'full' || s.state === 'offline';

function wordsOf(s: SaveInfo): { text: string; sub?: string } {
  switch (s.state) {
    case 'blocked': return { text: T.saveBlocked, sub: T.saveBlockedSub };
    case 'signedout': return { text: T.saveOut };
    case 'full': return { text: T.saveFull };
    case 'offline': return { text: T.saveOffline };
    case 'waiting': return { text: T.saveWait };
    case 'sending': return { text: T.saveSending };
    default: return s.cloud ? { text: T.saveCloud, sub: T.saveCloudSub } : { text: T.saveLocal, sub: T.saveLocalSub };
  }
}

/** いま開いている くにの持ち主の名前（ログインしていなければ null） */
function useOwnerName(): string | null {
  const who = useKuniPocket(s => s.who);
  const people = useKuniPocket(s => s.people);
  const user = useAuthStore(s => (s.isGuest ? null : s.user?.displayName ?? null));
  return who ? people.find(p => p.uid === who)?.name ?? '' : kuniUid() ? user : null;
}

/** くにの札の右上の、小さな印 */
export function SaveMark() {
  const save = useKuniStore(s => s.save);
  const bad = saveTrouble(save);
  return <i className={`sv-mark ${bad ? 'is-bad' : save.state === 'saved' ? (save.cloud ? 'is-ok' : 'is-local') : 'is-busy'}`} role="img" aria-label={wordsOf(save).text}>{bad ? <KuniGlyph name="alert" size={15} /> : <KuniGlyph name="cloud" size={15} />}</i>;
}

/** くにの ようすの中の欄。onWho は「だれの くに？」を開く */
export function SavePanel({ onWho }: { onWho: () => void }) {
  const save = useKuniStore(s => s.save);
  const name = useOwnerName();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  const w = wordsOf(save);
  const bad = saveTrouble(save);
  const go = async () => { setBusy(true); playCardFlip(); await useKuniStore.getState().saveNow(); setBusy(false); setNow(Date.now()); if (useKuniStore.getState().save.state === 'saved') playGood(); };
  return (
    <section className={`sv-panel ${bad ? 'is-bad' : save.cloud ? 'is-ok' : 'is-local'}`} aria-label={T.save}>
      <p className="sv-line" role="status"><KuniGlyph name={bad ? 'alert' : 'cloud'} size={22} /><b>{w.text}</b></p>
      {w.sub && <p className="sv-sub">{w.sub}</p>}
      <p className="sv-who">{name && <span><KuniGlyph name="who" size={16} />{name}</span>}{save.at > 0 && <span><Icon name="check" size={14} />{kuniText.savedAt(now - save.at)}</span>}</p>
      <div className="mg-act">
        {save.state === 'blocked' && <button type="button" className="kn-btn is-kin" onClick={() => void useKuniStore.getState().load()}>{T.saveReload}</button>}
        {save.state === 'signedout' && <button type="button" className="kn-btn is-kin" onClick={onWho}>{T.saveOutGo}</button>}
        {!save.cloud && <button type="button" className="kn-btn is-kin" data-kuni="save-link" onClick={onWho}><KuniGlyph name="who" size={20} />{T.saveLink}</button>}
        {save.state !== 'blocked' && <button type="button" className="kn-btn" disabled={busy || save.state === 'sending'} onClick={() => void go()}>{busy ? T.saveSending : T.saveNow}</button>}
      </div>
    </section>
  );
}
