// 遊び方の「くにづくり」の動く図解（320x160 の SVG。HowToDiagrams の表に入れる）。
// 持ち物の絵は島と同じもの（engine/icons）を使う。動きは index.css の kn-d-。止めたときは、でき上がりの絵になる。
import type { CSSProperties, ReactNode } from 'react';
import { itemIcon, blueprintPicture } from './engine/icons';
import { BLUEPRINTS } from '../../game/kuni/blueprints';

const SANS = '"Zen Kaku Gothic New", "Noto Sans JP", sans-serif';
const WASHI = '#f4ecd8';
const KIN = '#f1d893';
const at = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

function Kana({ x, y, children, size = 10, fill = WASHI, className, style }: { x: number; y: number; children: ReactNode; size?: number; fill?: string; className?: string; style?: CSSProperties }) {
  return <text x={x} y={y} fontSize={size} fill={fill} textAnchor="middle" fontFamily={SANS} fontWeight={700} className={className} style={style}>{children}</text>;
}
function Item({ k, x, y, s = 34, className, style }: { k: string; x: number; y: number; s?: number; className?: string; style?: CSSProperties }) {
  return <image href={itemIcon(k)} x={x - s / 2} y={y - s / 2} width={s} height={s} className={className} style={style} />;
}
function Arrow({ x, y, w = 22 }: { x: number; y: number; w?: number }) {
  return <path d={`M${x} ${y}h${w}m-7 -6 7 6-7 6`} fill="none" stroke={KIN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />;
}
function Finger({ x, y, delay = 0 }: { x: number; y: number; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="kn-d-tap" style={at(delay)}>
        <path d="M0 0c0-3 4.5-3 4.5 0v9l7 1.8c2 .5 2.7 1.7 2.5 3.6l-.7 5.6c-.4 2.6-1.8 3.8-4.3 3.8H4.5c-1.8 0-3-.8-4-2.4L-4 14.5c-1-1.9 1-3.3 2.6-2L0 13.7Z" fill="#fffaf0" stroke="#2a2118" strokeWidth="1.5" strokeLinejoin="round" />
      </g>
    </g>
  );
}
function Person({ x, y, color, className, style }: { x: number; y: number; color: string; className?: string; style?: CSSProperties }) {
  return (
    <g className={className} style={style}>
      <g transform={`translate(${x} ${y})`} stroke="#2a2118" strokeWidth="1">
        <rect x={-6} y={-13} width={12} height={13} fill={color} />
        <rect x={-6} y={-24} width={12} height={11} fill="#e8b98f" />
        <rect x={-6} y={-26} width={12} height={5} fill="#1a1510" />
        <rect x={-3.5} y={-19} width={2} height={3} fill="#1a1510" stroke="none" />
        <rect x={1.5} y={-19} width={2} height={3} fill="#1a1510" stroke="none" />
      </g>
    </g>
  );
}

export function KuniGather() {
  const squares = [[34, 112], [72, 100], [110, 92]];
  return (
    <>
      <path d="M34 112 72 100 110 92" stroke="rgba(241,216,147,0.6)" strokeWidth="5" strokeLinecap="round" />
      {squares.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={11} fill={i === 2 ? '#2f9e6e' : '#24496e'} stroke={KIN} strokeWidth="2" />)}
      <g className="kn-d-hop"><path d="M110 88c-9-11-10-17-10-21a10 10 0 0 1 20 0c0 4-1 10-10 21Z" fill="#e34a33" stroke="#fffaf0" strokeWidth="1.5" /></g>
      <Kana x={76} y={136}>とまると…</Kana>
      <Item k="maruta" x={150} y={66} className="kn-d-fly" style={at(0.9)} />
      <Item k="ishi" x={168} y={92} className="kn-d-fly" style={at(1.15)} />
      <Item k="sakana" x={150} y={116} className="kn-d-fly" style={at(1.4)} />
      <Arrow x={188} y={92} />
      <image href={blueprintPicture(BLUEPRINTS[0])} x={222} y={40} width={84} height={78} />
      <Kana x={264} y={136} fill={KIN}>じぶんの しま</Kana>
    </>
  );
}
export function KuniDig() {
  return (
    <>
      <Item k="kusa" x={56} y={100} s={52} />
      <Item k="ishi" x={56} y={73} s={52} className="kn-d-break" />
      <Finger x={62} y={62} delay={0.2} />
      <Item k="ishi" x={112} y={84} s={28} className="kn-d-fly" style={at(0.9)} />
      <Kana x={112} y={114} size={13} fill={KIN} className="kn-d-fly" style={at(0.9)}>+1</Kana>
      <Kana x={74} y={146} size={12}>ながおしで ほる</Kana>
      <line x1={160} y1={18} x2={160} y2={146} stroke="rgba(241,216,147,0.5)" strokeDasharray="3 4" />
      <Item k="kusa" x={232} y={110} s={52} />
      <Item k="ita" x={232} y={83} s={52} className="kn-d-drop" style={at(1.6)} />
      <Item k="kawara" x={232} y={56} s={52} className="kn-d-drop" style={at(2.4)} />
      <Finger x={262} y={74} delay={1.4} />
      <Kana x={238} y={146} size={12}>おく</Kana>
    </>
  );
}
export function KuniCraft() {
  const row = (y: number, a: string, b: string, out: string, k: number) => (
    <g>
      <Item k={a} x={36} y={y} s={36} />
      <Kana x={62} y={y + 5} size={15} fill={KIN}>+</Kana>
      <Item k={b} x={88} y={y} s={36} />
      <Arrow x={114} y={y} />
      <g className="kn-d-pop" style={at(0.5 + k * 1.2)}><Item k={out} x={164} y={y} s={44} /></g>
    </g>
  );
  return (
    <>
      {row(38, 'sagyoudai', 'ita', 'tsuru1', 0)}
      {row(82, 'sagyoudai', 'ishi', 'tsuru2', 1)}
      {row(126, 'kamado', 'tetsu', 'tsuru3', 2)}
      {['ishi', 'ko_tetsu', 'ko_kongou'].map((k, i) => (
        <g key={k}>
          <path d={`M194 ${38 + i * 44}h20`} stroke={KIN} strokeWidth="2.5" strokeDasharray="3 4" />
          <Item k={k} x={238} y={38 + i * 44} s={40} />
        </g>
      ))}
      <Kana x={288} y={86} size={12} fill={KIN}>ほれる！</Kana>
    </>
  );
}
export function KuniPlan() {
  const pic = blueprintPicture(BLUEPRINTS[0]);
  return (
    <>
      <image href={pic} x={18} y={20} width={112} height={104} opacity={0.42} />
      <Finger x={78} y={96} delay={0.3} />
      <Kana x={74} y={144} size={12}>ばしょを えらんで</Kana>
      <Arrow x={146} y={78} w={26} />
      <image href={pic} x={190} y={20} width={112} height={104} className="kn-d-rise" />
      <g stroke="#6f9a3c" strokeWidth="3"><path d="M196 26v96M246 18v96M298 26v96" /><path d="M192 92h110M192 60h110" stroke="#c2935a" strokeWidth="4" /></g>
      <Person x={206} y={90} color="#24496e" />
      <Person x={288} y={58} color="#c63a26" />
      <Kana x={246} y={144} size={12} fill={KIN}>だいくさんが たてる</Kana>
    </>
  );
}
export function KuniHome() {
  return (
    <>
      <circle cx={132} cy={78} r={44} fill="#ffd878" opacity={0.28} className="kn-d-glow" />
      {[52, 78, 104, 130, 156].map(x => <Item key={x} k="kawara" x={x} y={40} s={34} />)}
      <path d="M44 122h124" stroke="#c2935a" strokeWidth="6" />
      <path d="M46 54v66M166 54v66" stroke="#efe6d2" strokeWidth="6" />
      <Item k="futon" x={82} y={104} s={44} />
      <Item k="chochin" x={132} y={76} s={34} />
      <Kana x={82} y={144}>ふとん</Kana>
      <Kana x={138} y={144}>ちょうちん</Kana>
      <Item k="tanbo" x={216} y={108} s={44} />
      <Kana x={216} y={144}>たべもの</Kana>
      <Person x={262} y={120} color="#24496e" className="kn-d-walkin" />
      <Person x={288} y={120} color="#c63a26" className="kn-d-walkin" style={at(0.5)} />
      <Kana x={270} y={80} size={12} fill={KIN} className="kn-d-pop" style={at(1.4)}>ひとが くる</Kana>
    </>
  );
}
export function KuniCave() {
  const rock = ['ishi', 'ko_sekitan', 'ishi', 'ko_tetsu', 'ishi', 'kuroishi', 'ko_ruri', 'kuroishi', 'ko_kongou'];
  return (
    <>
      <rect x={0} y={34} width={320} height={126} fill="#1b1f2a" />
      <circle cx={206} cy={92} r={52} fill="#ffb84d" opacity={0.3} className="kn-d-glow" />
      {Array.from({ length: 4 }, (_, i) => <Item key={i} k="kusa" x={18 + i * 30} y={30} s={36} />)}
      {rock.map((k, i) => <Item key={i} k={k} x={18 + i * 36} y={146} s={42} />)}
      {[0, 1, 2, 3, 4].map(i => <Item key={i} k={i > 2 ? 'kuroishi' : 'ishi'} x={164 + i * 36} y={46} s={42} />)}
      <Item k="taimatsu" x={206} y={104} s={40} />
      <g className="kn-d-stroll"><Person x={34} y={126} color="#24496e" /><Item k="taimatsu" x={48} y={108} s={20} /></g>
      <circle cx={286} cy={92} r={14} fill="#c8402a" stroke="#fffaf0" strokeWidth="2.5" />
      <path d="M279 92h13m-5-5 5 5-5 5" fill="none" stroke="#fffaf0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}
export function KuniYokai() {
  return (
    <>
      <rect width={158} height={160} fill="#1b1f2a" />
      {[0, 1, 2, 3].map(i => <Item key={i} k="kokeishi" x={20 + i * 38} y={144} s={44} />)}
      <Person x={36} y={124} color="#24496e" />
      <Item k="katana1" x={56} y={106} s={26} />
      {/* からかさおばけ */}
      <g className="kn-d-bye" stroke="#2a2118" strokeWidth="1">
        <path d="M96 84h12v-8h20v8h12v8H96Z" fill="#8a3b46" />
        <rect x={102} y={92} width={32} height={18} fill="#a34d58" />
        <rect x={112} y={95} width={12} height={11} fill="#fffaf0" />
        <rect x={117} y={98} width={5} height={6} fill="#1a1510" />
        <rect x={115} y={110} width={6} height={14} fill="#d99a5b" />
      </g>
      <Finger x={122} y={92} delay={0.4} />
      <line x1={160} y1={12} x2={160} y2={150} stroke="rgba(241,216,147,0.5)" strokeDasharray="3 4" />
      <Item k="onigiri" x={196} y={42} s={40} />
      <Arrow x={220} y={42} />
      {[0, 1, 2].map(i => <path key={i} className="kn-d-pop" style={at(0.6 + i * 0.3)} d={`M${256 + i * 20} 36c-5-7-12 0-7 6l7 7 7-7c5-6-2-13-7-6Z`} fill="#e34a33" stroke="#fffaf0" strokeWidth="1.5" />)}
      <Item k="futon" x={196} y={106} s={46} />
      <Arrow x={224} y={104} />
      <g className="kn-d-pop" style={at(2)}><circle cx={278} cy={102} r={15} fill="#e34a33" /><Kana x={278} y={138} size={12} fill={KIN}>あさ</Kana></g>
      <Finger x={204} y={106} delay={1.6} />
    </>
  );
}
export function KuniStory() {
  const bulb = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#2a2118" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M0-15a12 12 0 0 1 7 21v5h-14v-5a12 12 0 0 1 7-21Z" fill="#f6cf4f" />
      <path d="M-6 13h12v5h-12Z" fill="#b9bec6" />
    </g>
  );
  const big = BLUEPRINTS.find(b => b.id === 'daruma') ?? BLUEPRINTS[0];
  return (
    <>
      <rect x={10} y={18} width={104} height={52} rx={8} fill="#fffaf0" stroke={KIN} strokeWidth="2" />
      <Item k="maruta" x={32} y={42} s={28} />
      <rect x={50} y={34} width={54} height={6} rx={3} fill="#d9cdb2" /><rect x={50} y={34} width={54} height={6} rx={3} fill="#2f9e6e" className="kn-d-fill" />
      <Kana x={77} y={57} size={11} fill="#2a2118">できた！</Kana>
      <Kana x={62} y={86}>おねがい</Kana>
      <rect x={10} y={98} width={104} height={34} rx={8} fill="#24496e" stroke={KIN} strokeWidth="2" />
      <path d="M32 110c-6-8-15 0-8 8l8 8 8-8c7-8-2-16-8-8Z" fill="#f2a7b8" />
      <Kana x={76} y={119} size={12}>1ポイント</Kana>
      <Kana x={62} y={148}>おてつだい</Kana>
      <path d="M118 44q24 4 30 24M118 115q24-4 30-22" fill="none" stroke={KIN} strokeWidth="3" strokeLinecap="round" />
      <g className="kn-d-pop" style={at(0.8)}>{bulb(166, 78, 1.25)}</g>
      <Kana x={166} y={120} size={11} fill={KIN}>ひらめき</Kana>
      <Arrow x={190} y={80} />
      <image href={blueprintPicture(big)} x={222} y={26} width={88} height={96} preserveAspectRatio="xMidYMax meet" className="kn-d-pop" style={at(1.8)} />
      <Kana x={266} y={144} size={12} fill={KIN}>はつめい！</Kana>
    </>
  );
}
