// くにづくりの入り口（全画面）。開いたときに島を読み込み、なければ「あたらしい くに」を作ってもらう。
// 島や描画は重いので、この部品ごと遅れて読み込む（App.tsx の lazy）。
import { useEffect, useState } from 'react';
import { DEFAULT_FLAG } from '../../game/kuni/basics';
import { DEFAULT_NAME } from '../../game/kuni/save';
import { useKuniStore } from '../../store/useKuniStore';
import { useKuniPocket } from '../../store/useKuniPocket';
import WhoSheet, { WhoList } from './KuniWho';
import { useAuthStore } from '../../store/useAuthStore';
import { playGood } from '../../utils/sound';
import FlagEditor from './FlagEditor';
import FlagPic from './FlagPic';
import { NameField } from './KuniSheets';
import KuniPlay from './KuniPlay';
import KuniArt from './KuniArt';
import KuniGlyph from './KuniGlyph';
import HowToPlayOverlay from '../guide/HowToPlayOverlay';
import { useGameStore } from '../../store/useGameStore';
import { KuniEngine } from './engine/engine';
import { KUNI_TEXT as T } from './kuniText';

export default function KuniApp() {
  const status = useKuniStore(s => s.status);
  const load = useKuniStore(s => s.load);
  const lockedBy = useKuniStore(s => s.lockedBy);
  const close = useKuniPocket(s => s.closeKuni);
  const uid = useAuthStore(s => s.user?.uid ?? null);
  const who = useKuniPocket(s => s.who);
  // タイトルとゲーム画面は、自分で遊び方の画面を持っている
  const ownHowTo = useGameStore(s => s.screen !== 'title' && s.screen !== 'game');
  const [gl] = useState(() => KuniEngine.supported());

  // 開いたとき・ログインが変わったとき・別の人を選んだときに読み直す
  useEffect(() => { if (gl) void load(); }, [load, uid, who, gl]);

  // 画面を閉じる・裏へ回るときに、残りを保存する
  useEffect(() => {
    const flush = () => useKuniStore.getState().flush();
    // 表に出たら、別の端末で進んでいないかを見る。つながったら、のこりを送る
    const onHide = () => { if (document.hidden) flush(); else void useKuniStore.getState().wake(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', flush);
      flush();
    };
  }, []);

  return (
    <div className="kn-root" role="dialog" aria-modal="true" aria-label={T.title}>
      {!gl ? (
        <div className="kn-wait"><p>{T.noGl}</p><button type="button" className="kn-btn is-kin" onClick={close}>{T.back}</button></div>
      ) : status === 'ready' ? (
        <KuniPlay onClose={close} />
      ) : status === 'none' ? (
        <Found onClose={close} />
      ) : status === 'locked' ? (
        <div className="kn-found"><div className="kn-found-card washi-card mg-locked">
          <h2 className="font-brush">{T.who}</h2>
          <WhoList key={lockedBy?.uid ?? ''} locked={lockedBy} onDone={() => { if (useKuniPocket.getState().who === who) void load(); }} />
          <div className="kn-pair"><button type="button" className="kn-btn" onClick={close}>{T.back}</button><button type="button" className="kn-btn" onClick={() => useKuniStore.getState().useGuest()}>{T.whoHereGo}</button></div>
        </div></div>
      ) : status === 'newer' ? (
        <div className="kn-wait"><p>{T.newer}</p><button type="button" className="kn-btn is-kin" onClick={() => window.location.reload()}>{T.newerGo}</button><button type="button" className="kn-btn" onClick={close}>{T.back}</button></div>
      ) : (
        <div className="kn-wait"><p>{T.loading}</p></div>
      )}
      {ownHowTo && <HowToPlayOverlay />}
    </div>
  );
}

/** あたらしい くに: 名前と旗を決める */
function Found({ onClose }: { onClose: () => void }) {
  const found = useKuniStore(s => s.found);
  const guest = useKuniStore(s => s.guestNation);
  const offline = useKuniStore(s => s.notice === 'offline');
  const [whoOpen, setWhoOpen] = useState(false);
  const [name, setName] = useState<string>(DEFAULT_NAME);
  const [flag, setFlag] = useState<string>(DEFAULT_FLAG);
  return (
    <div className="kn-found">
      <div className="kn-found-art"><KuniArt /></div>
      <div className="kn-found-card washi-card">
        <h2 className="font-brush">{T.foundTitle}</h2>
        <p>{T.foundLead}</p>
        {offline && (
          <div className="kn-offline"><p>{T.offlineNone}</p><button type="button" className="kn-btn" onClick={() => void useKuniStore.getState().load()}>{T.retry}</button></div>
        )}
        {guest && (
          <button type="button" className="kn-guest" onClick={() => { playGood(); found('', '', true); }}>
            <FlagPic flag={guest.flag} />
            <span><small>{T.guestTitle}</small><b>{guest.name}</b></span>
            <em>{T.guestGo}</em>
          </button>
        )}
        <button type="button" className="mg-whobtn" onClick={() => setWhoOpen(true)}><KuniGlyph name="who" size={20} />{T.who}</button>
        {whoOpen && <WhoSheet onClose={() => setWhoOpen(false)} />}
        <NameField value={name} onChange={setName} />
        <p className="kn-label">{T.flagLabel}</p>
        <FlagEditor flag={flag} onChange={setFlag} />
        <div className="kn-pair">
          <button type="button" className="kn-btn" onClick={onClose}>{T.back}</button>
          <button type="button" className="kn-btn is-kin" onClick={() => { playGood(); found(name, flag, false); }}>{T.foundGo}</button>
        </div>
      </div>
    </div>
  );
}
