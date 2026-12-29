// くにづくり「どうさの れんしゅう」の画面: えらぶ札（いつでも ひらける紙の中）と、やっている間の 上の札。
import type { Ref } from 'react';
import DousaArt from './DousaArt';
import { ALL_DOUSA, DOUSA, dousaOf } from './dousa';
import type { DousaId, DousaWay } from './dousa';
import { Cap, KeyList } from './KuniKeys';
import KuniGlyph from './KuniGlyph';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import { KUNI_TEXT as T } from './kuniText';

interface SheetProps { way: DousaWay; done: readonly DousaId[]; /** いま ここで やってみられるか（じぶんの しまの うえ） */ can: boolean; sea: boolean; onStart: (ids: readonly DousaId[]) => void; onClose: () => void }
/** いつでも ひらける紙: 動く絵で 見なおす・おすと じぶんで やってみる。パソコンでは キーの一覧も */
export function DousaSheet({ way, done, can, sea, onStart, onClose }: SheetProps) {
  return (
    <BottomSheet wide label={T.dousaTitle} onClose={onClose}>
      <div className="kn-head">
        <div className="min-w-0 flex-1"><h3 className="font-brush">{T.dousaTitle}</h3><p>{can ? T.dousaLead : T.dousaLand}</p></div>
        <button type="button" className="kn-round is-close" onClick={onClose} aria-label={T.close}><Icon name="close" size={20} /></button>
      </div>
      {can && <button type="button" className="kn-btn is-kin is-wide do-all" onClick={() => onStart(ALL_DOUSA)}><KuniGlyph name="dousa" size={24} />{T.dousaAll}</button>}
      <ul className="do-grid">
        {DOUSA.map(d => (
          <li key={d.id}>
            <button type="button" className="do-card" disabled={!can} onClick={() => onStart([d.id])}>
              <DousaArt id={d.id} pc={way === 'pc'} />
              <span className="do-name"><b>{d.name}</b>{done.includes(d.id) && <em><Icon name="check" size={13} />{T.dousaDid}</em>}</span>
              <small>{d[way]}</small>
              {can && <span className="do-try">{T.dousaTry}</span>}
            </button>
          </li>
        ))}
      </ul>
      {way === 'pc' && <><h3 className="do-sub font-brush">{T.keysTitle}</h3><KeyList sea={sea} /></>}
    </BottomSheet>
  );
}

/** やっている間の札。bar の --p に、どこまで できたかを入れる */
export function DousaPanel({ ids, at, ok, way, lent, bar, onSkip, onQuit }: { ids: readonly DousaId[]; at: number; ok: boolean; way: DousaWay; /** かたなを 貸しているか */ lent: boolean; bar: Ref<HTMLElement>; onSkip: () => void; onQuit: () => void }) {
  const d = dousaOf(ids[at]);
  return (
    <div className={`do-panel ${ok ? 'is-ok' : ''}`} role="status">
      <DousaArt key={d.id} id={d.id} pc={way === 'pc'} />
      <div className="do-say">
        {ids.length > 1 && <span className="do-dots" aria-label={`${at + 1}/${ids.length}`}>{ids.map((k, i) => <i key={k} className={i < at || (i === at && ok) ? 'is-done' : i === at ? 'is-now' : ''} />)}</span>}
        <h3 className="font-brush">{d.name}</h3>
        <p>{d[way]}{lent && <small>{T.dousaLent}</small>}</p>
        <span className="do-bar"><i ref={bar} /></span>
      </div>
      <div className="do-act">
        <button type="button" onClick={onSkip} disabled={ok}>{T.dousaSkip}<Cap k="Enter" /></button>
        <button type="button" onClick={onQuit}>{T.dousaQuit}<Cap k="H" /></button>
      </div>
      {ok && <b className="do-ok font-brush">{T.dousaOk}</b>}
    </div>
  );
}

/** はじめての人・前から遊んでいる人への さそい */
export function DousaOffer({ onStart, onLater }: { onStart: () => void; onLater: () => void }) {
  return (
    <div className="kn-lesson do-offer" role="status">
      <span className="kn-lesson-t">{T.dousaOffer}<small>{T.dousaOfferHow}</small></span>
      <button type="button" className="kn-btn is-kin" data-kuni="dousa" onClick={onStart}>{T.dousaTry}<Cap k="Enter" /></button>
      <button type="button" onClick={onLater}>{T.dousaLater}</button>
    </div>
  );
}
