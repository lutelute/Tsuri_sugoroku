// ぼうけんの てちょう。いまいる島の遺跡とホタル、島をまたいで集める宝。
import { useState } from 'react';
import { clears, foundSecret, nextRune, relicCount, RUNE_NAME, RUINS, seals } from '../../game/kuni/adventure';
import type { Firefly } from '../../game/kuni/adventure';
import { ISLES, ISLE_KINDS } from '../../game/kuni/isles';
import { landName } from '../../game/kuni/sea';
import type { Land } from '../../game/kuni/sea';
import { RUIN_WORKS } from '../../game/kuni/ruinWorks';
import { EVENTS, REGIONS } from '../../game/kuni/caverns';
import { idx } from '../../game/kuni/world';
import { isBoss, YOKAI } from '../../game/kuni/creatures';
import type { Nation } from '../../game/kuni/save';
import type { PitRun } from '../../store/useKuniStore';
import BottomSheet from '../fx/BottomSheet';
import Icon from '../shared/Icon';
import KuniGlyph from './KuniGlyph';
import { SheetHead, ItemPic } from './KuniSheets';
import { blueprintPicture, tilePicture } from './engine/icons';
import { KUNI_TEXT as T } from './kuniText';

type Kind = Land['kind'];
const kinds: Kind[] = ['home', ...ISLE_KINDS];
const colors: Record<Kind, string> = {
  home: '#70e4ed', minami: '#9be4f9', okashi: '#ff91b8', yuki: '#b7f6ff', sabaku: '#ffc446',
  kinoko: '#f99463', momiji: '#ff784c', suishou: '#c3a1ff', kazan: '#ff6439', sora: '#7ce4c8',
  sakura: '#ff94b2', iseki: '#72e4b3', mori: '#a6df54',
};
// 宝の形と、中に刻む模様
const relics: Record<Kind, [string, string]> = {
  home: ['M14 3h4v4h-4zM16 6a11 11 0 1 0 .1 0', 'm21 10-3 9-7 5 3-9z'],
  minami: ['M13 5h6v5h-1v3h6v3h-6v8l6-4-2-2 6-1-1 7-2-2-9 6-9-6-2 2-1-7 6 1-2 2 6 4v-8H8v-3h6v-3h-1Z', 'M16 6.5a1 1 0 1 0 .1 0'],
  okashi: ['M4 9l7 6 5-10 5 10 7-6-3 16H7Z', 'M7 20h18v2H7zM16 12l2 3-2 3-2-3Z'],
  yuki: ['M3 10l6 8 1-10 3 6 3-11 3 11 3-6 1 10 6-8-4 13-9 3-9-3Z', 'M16 13l3 5-3 5-3-5Z'],
  sabaku: ['M5 6h22l-2 16-9 6-9-6Z', 'M8 11l6 2-1 3-4-1ZM24 11l-6 2 1 3 4-1ZM13 21h6v1h-6Z'],
  kinoko: ['M12 26l2-10H4Q6 5 16 5t12 11H18l2 10Z', 'M8 12h4v3H8zM14 7h4v4h-4zM20 11h3v3h-3z'],
  momiji: ['M3 13Q16-3 29 13L16 27Z', 'M9 10l7 15 7-15-7 10Z'],
  suishou: ['M4 26l6-6-3-3 3-3 3 2L24 4l4-1-1 5-11 11 2 3-3 3-3-3-6 6Z', 'M14 17L26 6 16 19Z'],
  kazan: ['M6 19Q6 10 16 3q10 7 10 16a10 10 0 0 1-20 0Z', 'M12 22l5-10 1 6 3-2-1 7-4 2Z'],
  sora: ['M5 27Q8 10 27 4l-1 8-5 3h4l-4 5-7 2h3l-5 3H8Z', 'M6 26L21 11 10 25Z'],
  sakura: ['M13 5h6v4q6 1 6 10l3 4H4l3-4q0-9 6-10ZM13 23h6v4h-6Z', 'M8 18h16v2H8ZM11 15l3-4h1l-2 4Z'],
  iseki: ['M6 4h20v4h-2q0 6-6 8 6 2 6 8h2v4H6v-4h2q0-6 6-8-6-2-6-8H6Z', 'M11 10h10l-5 6ZM10 24l6-5 6 5Z'],
  mori: ['M15 15Q2 15 4 5q10-1 12 8 4-10 12-8 1 9-10 10v3q6 0 4 6-4 6-10 3-6-5 3-10Z', 'M12 23l3-3h2l-3 4Z'],
};

export function Relic({ kind, size = 42 }: { kind: Kind; size?: number }) {
  const [outline, detail] = relics[kind];
  return <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="av-relic">
    <path d={outline} fill={colors[kind]} stroke="#ffe19d" strokeWidth="1.4" strokeLinejoin="round" />
    <path d={detail} fill="#302948" />
    <path d="m6 2 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="#fffbd9" />
  </svg>;
}

function FireflyPic() {
  return <svg viewBox="0 0 24 22" width="26" height="24" aria-hidden="true">
    <path d="M9 10 1 5v6l6 3m8-4 8-5v6l-6 3" fill="#7adde2" stroke="#346681" />
    <path d="M8 8h8v10H8z" fill="#ffdc49" stroke="#864918" />
    <path d="M7 4h10v7H7z" fill="#282545" /><path d="M9 6v2m6-2v2m-5 5v2" stroke="white" strokeWidth="2" />
  </svg>;
}

export function AdventureSheet({ n, land, bugs, onClose, onEnter, onHunt, onMap }: {
  n: Nation; land: Land; bugs: Firefly[];
  onClose: () => void; onEnter: (fight: boolean) => void; onHunt: (id: string) => void; onMap: (l?: Land) => void;
}) {
  const [fight, setFight] = useState(n.yokai);
  const [selected, setSelected] = useState(land.kind);
  const theme = RUINS[land.kind];
  const lit = seals(n.log, land);
  const count = relicCount(n.log);
  const here = landName(land, n.lands, n.name);
  const destination = n.lands.find(l => !l.uid && l.kind === selected);
  const item = RUINS[selected];
  const collected = !!n.log[`treasure:${selected}`];
  const island = selected === 'home' ? n.name : ISLES[selected].name;
  return <BottomSheet wide label="ぼうけんの てちょう" onClose={onClose}>
    <SheetHead title="ぼうけんの てちょう" lead={here} onClose={onClose} />
    <div className="av-book">
      <section className="av-journey">
        <div className="av-cover">
          <div className="av-medal"><Relic kind={land.kind} size={64} /></div>
          <div><small>{clears(n.log, land) ? 'たからを みつけた！' : 'ちかの いせき'}</small>
            <h4 className="font-brush">{theme.name}</h4></div>
          <p>{theme.tale}</p>
        </div>
        <p className="av-how">もんの うえの えを みて、3つの へやの いしを じゅんに おそう。きんいろの ひびは ほれるよ。</p>
        <div className="av-switch">
          {n.yokai ? <button type="button" role="switch" aria-checked={fight} onClick={() => setFight(v => !v)}>
            <i />{fight ? `ばんにんは ${YOKAI[theme.guardian].name}` : 'たたかわずに すすむ'}
          </button> : <span>たたかわずに すすむ</span>}
          <span>{foundSecret(n.log, land) ? 'かくしべや ✓' : 'しるし ' + lit + '/3'}</span>
        </div>
        <button type="button" className="kn-btn is-kin is-wide" onClick={() => onEnter(fight)}>
          <KuniGlyph name="walk" />{lit ? `つづきから（${lit}/3）` : clears(n.log, land) ? 'もういちど いせきへ' : 'いせきへ しゅっぱつ'}
        </button>
        <h4 className="av-title"><FireflyPic />ちかの ぼうけん <b>{bugs.filter(b => n.log[b.id]).length}/{bugs.length}</b></h4>
        <p>いきさきを えらんで、ホタルに ちかづこう。きんいろの ひびは ほれるよ。</p>
        <div className="av-trail">{bugs.filter(b => b.cave).map(b => <button type="button" key={b.id} disabled={!!n.log[b.id]} onClick={() => onHunt(b.id)}>
          {n.log[b.id] ? <Icon name="check" size={17} /> : <KuniGlyph name="arrow" size={16} />}
          <span>{b.name}<small>{EVENTS[b.cave!.event][n.log[b.id] ? 1 : 0]}</small></span>
        </button>)}</div>
        {n.yokai && <p className="av-foes">ちかの ようかい {REGIONS[land.kind].foes.map(k => YOKAI[k].name).join('・')}</p>}
        <p className="av-foes">かたなで どうぶつを かると おにくが もらえるよ。かたなを しまうと なでられるよ。</p>
        <h4 className="av-title">ほしの ホタル</h4>
        <div className="av-trail">{bugs.filter(b => !b.cave).map(b => <button type="button" key={b.id} disabled={!!n.log[b.id]} onClick={() => onHunt(b.id)}>
          {n.log[b.id] ? <Icon name="check" size={17} /> : <KuniGlyph name="arrow" size={16} />}{b.name}
        </button>)}</div>
      </section>
      <section className="av-collection">
        <h4 className="av-title"><ItemPic k="takara" size={32} />いせきの たから <b>{count}/{kinds.length}</b></h4>
        <div className="av-grid">{kinds.map(k => (
          <button type="button" key={k} aria-pressed={selected === k} aria-label={RUINS[k].relic} className={n.log[`treasure:${k}`] ? 'is-found' : ''} onClick={() => setSelected(k)}>
            <Relic kind={k} />
          </button>
        ))}</div>
        <div className="av-choice">
          <div><b>{item.relic}</b><small>{island} ・ {collected ? 'みつけた！' : destination ? 'さがしに いこう' : 'まだ みぬ しま'}</small></div>
          {selected !== land.kind && <button type="button" onClick={() => onMap(destination)}><KuniGlyph name="sea" size={18} />ちずへ</button>}
        </div>
        <h4 className="av-title"><KuniGlyph name="plan" />たからで ひらく せっけいず</h4>
        {RUIN_WORKS.map(bp => <div className="av-plan" key={bp.id}>
          <img width="48" height="42" src={blueprintPicture(bp)} alt="" />
          <span>{bp.name}</span>{count >= bp.relics ? <Icon name="check" size={18} /> : <small>{bp.relics}しゅるい</small>}
        </div>)}
      </section>
    </div>
  </BottomSheet>;
}

export function RuinTop({ run, hint, toggle }: { run: PitRun; hint: boolean; toggle: () => void }) {
  const { pit } = run;
  const r = pit.ruin!;
  const done = !pit.world[idx(...pit.exit)];
  const next = r.keys.indexOf(nextRune(pit) ?? -1);
  const guard = pit.foes[0]?.kind;
  const searching = done && !!pit.world[r.secret];
  return <div className="mg-plate av-hud">
    <div className="av-hud-line"><b>{pit.theme.name}</b>
      {(!done || searching) && <button type="button" aria-pressed={hint} onClick={toggle}><KuniGlyph name="idea" size={18} />ヒント</button>}
    </div>
    <div role="status">
      {next >= 0 ? <>
        <div className="av-code">
          {r.mural.map((key, i) => <span key={key} className={r.reading.order.indexOf(i as 0 | 1 | 2) < next ? 'is-lit' : ''}><img width="26" height="26" src={tilePicture(key)} alt={RUNE_NAME[key]} /></span>)}
          <strong>{next}/3</strong>
        </div>
        {hint ? `${RUNE_NAME[r.mural[r.reading.order[next]]]}の いしを おそう` : `${r.reading.clue} おそう`}
        <small>{hint ? 'きんいろの ひびは ほれるよ' : 'ひだり・みぎ・うしろの へやへ'}</small>
      </> : done ? (searching ? 'ひびの おくに かくしべや！' : 'たからを ぜんぶ みつけた！') :
        run.open ? 'おくの たからばこを あけよう' : guard && <>{YOKAI[guard].name}を おいはらおう{isBoss(guard) && <small>{T.pitBossTip}</small>}</>}
    </div>
  </div>;
}
