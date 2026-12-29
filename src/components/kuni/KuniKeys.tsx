// くにづくり: パソコンの操作。キーの小さな札（Cap）と、キーと マウスの一覧（KeyList）。
import { KEY_ROWS } from './kuniText';
import type { KeyRow } from './kuniText';

/** キーの札。パソコンで遊んでいるときだけ、ボタンのすみに出る（.is-pc） */
export function Cap({ k }: { k: string }) {
  return <kbd className="ky-cap" aria-hidden="true">{k}</kbd>;
}

/** マウスの絵。押す所だけ 赤くする */
function Mouse({ part }: { part: 'left' | 'right' | 'wheel' | 'move' }) {
  return (
    <svg className="ky-mouse" viewBox="0 0 36 48" width="30" height="40" aria-hidden="true">
      <rect x="4" y="3" width="28" height="42" rx="14" fill="#fffaf0" stroke="#2a2118" strokeWidth="2.6" />
      {part === 'left' && <path d="M18 4.300H17A12 12 0 0 0 5.300 17v4H18Z" fill="#c8402a" />}
      {part === 'right' && <path d="M18 4.300h1A12 12 0 0 1 30.700 17v4H18Z" fill="#c8402a" />}
      <path d="M4 21h28M18 3v18" stroke="#2a2118" strokeWidth="2" />
      <rect x="15" y="9" width="6" height="9" rx="3" fill={part === 'wheel' ? '#c8402a' : '#e8d6b0'} stroke="#2a2118" strokeWidth="1.800" />
      {part === 'move' && <path d="M18 27v12M12 33h12m-9-3-3 3 3 3m6-6 3 3-3 3" stroke="#c8402a" strokeWidth="2.200" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const Row = ({ row }: { row: KeyRow }) => (
  <li>
    <span className="ky-keys">{row.mouse ? <Mouse part={row.mouse} /> : null}{row.keys?.map(k => <kbd key={k} className={`ky-key ${k.length > 2 ? 'is-long' : ''}`}>{k}</kbd>)}</span>
    <b>{row.text}</b>
  </li>
);

/** キーと マウスの一覧（「れんしゅう」の紙の下の方に出る） */
export function KeyList({ sea }: { sea: boolean }) {
  return (
    <div className="ky-grid">
      {KEY_ROWS.filter(g => g.on !== (sea ? 'land' : 'sea')).map(g => (
        <section key={g.name}><h4 className="kn-h4">{g.name}</h4><ul className="ky-list">{g.rows.map(r => <Row key={r.text} row={r} />)}</ul></section>
      ))}
    </div>
  );
}
