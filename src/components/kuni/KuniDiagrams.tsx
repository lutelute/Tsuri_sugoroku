// 遊び方の「くにづくり」の動く図解（320x160 の SVG。HowToDiagrams の表に入れる）。
// 持ち物の絵は島と同じもの（engine/icons）を使う。動きは index.css の kn-d-。止めたときは、でき上がりの絵になる。
import type { CSSProperties, ReactNode } from 'react';
import { fishIcon, itemIcon, blueprintPicture, bossFace, facePicture, mixIcon, toolIcon } from './engine/icons';
import { BLUEPRINTS } from '../../game/kuni/blueprints';
import { homeBlueprint } from '../../game/kuni/home';
import { codeOf, ingredient, mix } from '../../game/kuni/mix';
import { themeOf } from '../../game/kuni/pit';
import { SEAS } from '../../game/kuni/umi';
import { SEA } from '../../game/kuni/world';
import { glowIndex } from '../../game/kuni/fishArt';
import type { GlowId } from '../../game/kuni/fishArt';
import { hasMouse } from '../../utils/keys';
import { usePointLink } from '../../hooks/usePointLink';
import { DousaMini } from './DousaArt';

const KOYA = BLUEPRINTS.find(b => b.id === 'koya')!;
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

/** うごきの れんしゅう: 島の紙と 同じ、動く絵 */
export function KuniDousaPage() {
  const pc = hasMouse();
  return <>{(['walk', 'jump', 'dig', 'place'] as const).map((id, i) => <DousaMini key={id} id={id} pc={pc} x={14 + (i % 2) * 151} y={1 + Math.floor(i / 2) * 80} s={0.7} />)}</>;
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
      <image href={blueprintPicture(KOYA)} x={222} y={40} width={84} height={78} />
      <Kana x={264} y={136} fill={KIN}>じぶんの しま</Kana>
    </>
  );
}
/** 4つの遊びが、いえの ちがう所を受けもつ */
export function KuniFour() {
  const linked = usePointLink();
  const corner = (x: number, y: number, k: number, pic: ReactNode, from: string, what: string) => (
    <g>
      <rect x={x} y={y} width={96} height={60} rx={9} fill="#24496e" stroke={KIN} strokeWidth="1.5" />
      <g className="kn-d-fly" style={at(0.3 + k * 0.35)}>{pic}</g>
      <Kana x={x + 65} y={y + 27} size={14} fill={KIN}>{what}</Kana>
      <Kana x={x + 48} y={y + 53} size={8.6}>{from}</Kana>
    </g>
  );
  return (
    <>
      {corner(6, 12, 0, <Item k="kawara" x={30} y={32} s={36} />, 'しまで ほる・やく', 'もの')}
      {corner(6, 88, 1, <Item k="daiku" x={30} y={107} s={34} />, linked ? 'すごろく・おてつだい' : 'すごろくで とまる', 'て')}
      {corner(218, 12, 2, <Item k="sakana" x={242} y={32} s={36} />, 'さかなを つる', 'ひと')}
      {corner(218, 88, 3, <image href={blueprintPicture(BLUEPRINTS.find(b => b.id === 'nagaya')!)} x={221} y={91} width={38} height={36} />, 'まちづくりで たてる', 'かたち')}
      <g stroke={KIN} strokeWidth="3" strokeLinecap="round" fill="none"><path d="M104 42q14 4 18 18M104 118q14-4 18-14M216 42q-14 4-18 18M216 118q-14-4-18-14" /></g>
      <image href={blueprintPicture(KOYA)} x={110} y={44} width={100} height={88} className="kn-d-pop" style={at(1.8)} />
      <Person x={146} y={150} color="#c63a26" className="kn-d-walkin" style={at(2.2)} />
      <Person x={174} y={150} color="#24496e" className="kn-d-walkin" style={at(2.4)} />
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
  const pic = blueprintPicture(KOYA);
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
  const linked = usePointLink();
  const bulb = (x: number, y: number, s = 1) => (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#2a2118" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M0-15a12 12 0 0 1 7 21v5h-14v-5a12 12 0 0 1 7-21Z" fill="#f6cf4f" />
      <path d="M-6 13h12v5h-12Z" fill="#b9bec6" />
    </g>
  );
  const big = BLUEPRINTS.find(b => b.id === 'daruma') ?? KOYA;
  return (
    <>
      <rect x={10} y={18} width={104} height={52} rx={8} fill="#fffaf0" stroke={KIN} strokeWidth="2" />
      <Item k="maruta" x={32} y={42} s={28} />
      <rect x={50} y={34} width={54} height={6} rx={3} fill="#d9cdb2" /><rect x={50} y={34} width={54} height={6} rx={3} fill="#2f9e6e" className="kn-d-fill" />
      <Kana x={77} y={57} size={11} fill="#2a2118">できた！</Kana>
      <Kana x={62} y={86}>おねがい</Kana>
      <rect x={10} y={98} width={104} height={34} rx={8} fill="#24496e" stroke={KIN} strokeWidth="2" />
      {linked ? (
        <>
          <path d="M32 110c-6-8-15 0-8 8l8 8 8-8c7-8-2-16-8-8Z" fill="#f2a7b8" />
          <Kana x={76} y={119} size={12}>1ポイント</Kana>
        </>
      ) : <image href={facePicture('takara', 'side')} x={47} y={100} width={30} height={30} style={{ imageRendering: 'pixelated' }} />}
      <Kana x={62} y={148}>{linked ? 'おてつだい' : 'たからばこ'}</Kana>
      <path d="M118 44q24 4 30 24M118 115q24-4 30-22" fill="none" stroke={KIN} strokeWidth="3" strokeLinecap="round" />
      <g className="kn-d-pop" style={at(0.8)}>{bulb(166, 78, 1.25)}</g>
      <Kana x={166} y={120} size={11} fill={KIN}>ひらめき</Kana>
      <Arrow x={190} y={80} />
      <image href={blueprintPicture(big)} x={222} y={26} width={88} height={96} preserveAspectRatio="xMidYMax meet" className="kn-d-pop" style={at(1.8)} />
      <Kana x={266} y={144} size={12} fill={KIN}>はつめい！</Kana>
    </>
  );
}

export function KuniForge() {
  return (
    <>
      {[0, 10, 20, 30, 40].map((n, i) => (
        <g key={n} className={i ? 'kn-d-pop' : undefined} style={i ? at(0.5 + i * 0.6) : undefined}>
          <image href={toolIcon('tsuru', 3, n)} x={8 + i * 57} y={62 - i * 5} width={46 + i * 3} height={46 + i * 3} />
          <Kana x={32 + i * 59} y={130} size={13 + i} fill={i ? KIN : WASHI}>+{n}</Kana>
        </g>
      ))}
      {[0, 1, 2].map(i => <Item key={i} k="kakera" x={26 + i * 26} y={34 - (i % 2) * 8} s={24} className="kn-d-fly" style={at(i * 0.15)} />)}
      <Finger x={34} y={92} delay={0.3} />
      <path d="M294 122c5-7 14-7 14 0s-9 7-14 0-14-7-14 0 9 7 14 0Z" transform="translate(4 24) scale(.98)" fill="none" stroke={KIN} strokeWidth="3" />
      <Kana x={150} y={152}>どこまでも</Kana>
    </>
  );
}
export function KuniRaise() {
  return (
    <>
      {[1, 3, 7, 12].map((lv, i) => (
        <g key={lv} className={i ? 'kn-d-rise' : undefined} style={i ? at(i * 0.45) : undefined}>
          <image href={blueprintPicture(homeBlueprint(lv, SEA))} x={4 + i * 74} y={76 - i * 22} width={74 + i * 6} height={54 + i * 22} preserveAspectRatio="xMidYMax meet" />
        </g>
      ))}
      {[0, 1, 2, 3].map(i => <path key={i} className="kn-d-pop" style={at(0.4 + i * 0.4)} d={`M${24 + i * 21} 24c-5-7-12 0-7 6l7 7 7-7c5-6-2-13-7-6Z`} fill="#e34a33" stroke="#fffaf0" strokeWidth="1.5" />)}
      <Kana x={160} y={150} size={12} fill={KIN}>おおきく おおきく</Kana>
    </>
  );
}
export function KuniPit() {
  return (
    <>
      <rect width={320} height={160} fill="#0f1626" />
      {[1, 6, 31].map((f, i) => (
        <g key={f}>
          <rect x={0} y={i * 53} width={320} height={40} fill={['#23304a', '#17382f', '#3c1412'][i]} />
          {Array.from({ length: 14 }, (_, k) => (k === 5 + i * 3 ? null : <image key={k} href={facePicture(themeOf(f).wall, 'side')} x={k * 24 - 4} y={38 + i * 53} width={24} height={16} preserveAspectRatio="xMidYMid slice" style={{ imageRendering: 'pixelated' }} />))}
          <Kana x={36} y={24 + i * 53} size={12} fill={KIN}>ちか {f}かい</Kana>
        </g>
      ))}
      <image href={bossFace(5)} x={262} y={8} width={30} height={30} />
      <image href={bossFace(10)} x={96} y={61} width={30} height={30} />
      <image href={bossFace(35)} x={150} y={114} width={30} height={30} />
      <g className="kn-d-dive"><Person x={128} y={38} color="#24496e" /></g>
      <Item k="kakera" x={176} y={24} s={22} className="kn-d-glow" />
      <Item k="kakera" x={238} y={76} s={26} />
      <Item k="kakera" x={300} y={128} s={32} />
    </>
  );
}
export function KuniMix() {
  const a = ingredient('iro_ao', []);
  const b = ingredient('suishou', []);
  const c = ingredient('sakura', []);
  if (!a || !b || !c) return null;
  const one = mix(a, b);
  const row = (y: number, left: ReactNode, k: string, out: string, wait: number) => (
    <g>
      {left}
      <Kana x={84} y={y + 6} size={18} fill={KIN}>+</Kana>
      <Item k={k} x={122} y={y} s={46} />
      <Arrow x={156} y={y} w={26} />
      <g className="kn-d-pop" style={at(wait)}>
        <image href={mixIcon(out)} x={204} y={y - 28} width={56} height={56} />
        <Kana x={286} y={y + 6} size={15} fill={KIN}>×4</Kana>
      </g>
    </g>
  );
  return (
    <>
      {row(42, <Item k="iro_ao" x={46} y={42} s={46} />, 'suishou', codeOf(one), 0.7)}
      {row(116, <g className="kn-d-pop" style={at(1.5)}><image href={mixIcon(codeOf(one))} x={23} y={93} width={46} height={46} /></g>, 'sakura', codeOf(mix(one, c)), 2.3)}
    </>
  );
}
export function KuniWho() {
  const all = [[2, '#c63a26'], [5, '#24496e'], [9, '#2f7a4f']] as const;
  return (
    <>
      {all.map(([lv, color], i) => (
        <g key={lv}>
          <ellipse cx={56 + i * 104} cy={122} rx={48} ry={13} fill="#6f9a3c" />
          <image href={blueprintPicture(homeBlueprint(lv, SEA))} x={16 + i * 104} y={20} width={66} height={102} preserveAspectRatio="xMidYMax meet" className="kn-d-rise" style={at(i * 0.4)} />
          <Person x={88 + i * 104} y={124} color={color} />
        </g>
      ))}
      <Kana x={160} y={152} size={12} fill={KIN}>ひとりずつ じぶんの くに</Kana>
    </>
  );
}

/** 海図の 小さな島（図解用。ブロックを上から見た形） */
function Isle({ x, y, fill, edge = '#ead9a4', className, style }: { x: number; y: number; fill: string; edge?: string; className?: string; style?: CSSProperties }) {
  return (
    <g className={className} style={style}>
      <g transform={`translate(${x} ${y})`}>
        <path d="M-20-22h40v6h8v8h6v16h-6v8h-8v6h-40v-6h-8v-8h-6v-16h6v-8h8z" fill="#8fdcd8" opacity="0.75" />
        <path d="M-16-18h32v6h7v8h5v8h-5v8h-7v6h-32v-6h-7v-8h-5v-8h5v-8h7z" fill={edge} />
        <path d="M-12-13h24v5h6v14h-6v6h-24v-5h-6v-14h6z" fill={fill} />
      </g>
    </g>
  );
}
const Fog = ({ x, y, className, style }: { x: number; y: number; className?: string; style?: CSSProperties }) => (
  <g className={className} style={style}><g transform={`translate(${x} ${y})`}><path d="M-22-12h12v-8h20v8h14v10h6v12h-60v-12h8z" fill="#fff" /><path d="M-30 4h60v6h-60z" fill="#cfe0ea" /></g></g>
);
const SEA_BG = <rect x={0} y={0} width={320} height={160} fill="#2f7fa0" />;

export function KuniSea() {
  return (
    <>
      {SEA_BG}
      <Isle x={70} y={72} fill="#7cb85a" />
      <Isle x={170} y={72} fill="#e8f3fb" edge="#c9dcea" className="kn-d-rise" style={at(1.7)} />
      <Fog x={170} y={72} className="se-d-fog" />
      <Fog x={262} y={72} />
      <Finger x={172} y={78} delay={0.7} />
      <Kana x={70} y={126}>はじめの しま</Kana>
      <Kana x={170} y={126} className="kn-d-pop" style={at(2.2)}>ゆきの しま</Kana>
      <Kana x={160} y={151} size={12} fill={KIN}>くもを おすと しまが みつかる</Kana>
    </>
  );
}
export function KuniGrow() {
  return (
    <>
      {SEA_BG}
      <Isle x={84} y={74} fill="#7cb85a" />
      <Arrow x={138} y={74} w={32} />
      <g transform="translate(236 74) scale(1.62)"><Isle x={0} y={0} fill="#7cb85a" className="kn-d-rise" style={at(0.6)} /></g>
      {[[214, 66], [250, 60], [232, 92]].map(([x, y], i) => <image key={i} href={blueprintPicture(KOYA)} x={x - 17} y={y - 22} width={34} height={32} className="kn-d-pop" style={at(1.4 + i * 0.4)} />)}
      <Kana x={160} y={151} size={12} fill={KIN}>ひろげて、まちを そだてよう</Kana>
    </>
  );
}
export function KuniLink() {
  return (
    <>
      {SEA_BG}
      <rect x={76} y={67} width={168} height={12} fill="#b5803e" className="se-d-bridge" />
      <path d="M76 70h168M76 76h168" stroke="#e8e2d4" strokeWidth="1.500" className="se-d-bridge" />
      <Isle x={62} y={72} fill="#7cb85a" />
      <Isle x={258} y={72} fill="#f7b7c4" />
      <g className="se-d-train"><rect x={0} y={65} width={46} height={15} rx={6} fill="#fffaf0" stroke="#2a2118" strokeWidth="1" /><rect x={3} y={72} width={40} height={3} fill="#24496e" /></g>
      <Kana x={62} y={126}>わたしの しま</Kana>
      <Kana x={258} y={126}>うさぎの くに</Kana>
      <Kana x={160} y={151} size={12} fill={KIN}>はしと しんかんせんで つなごう</Kana>
    </>
  );
}
export function KuniSave() {
  const pad = (x: number) => <g transform={`translate(${x} 92)`}><rect x={-34} y={-24} width={68} height={50} rx={6} fill="#2a2118" /><rect x={-29} y={-19} width={58} height={40} rx={2} fill="#2f7fa0" /><g transform="scale(0.62)"><Isle x={0} y={1} fill="#7cb85a" /></g></g>;
  return (
    <>
      {pad(66)}
      {pad(254)}
      <g transform="translate(160 40)"><Fog x={0} y={0} /></g>
      <path d="M100 74C112 56 118 50 128 46M192 46c10 4 16 10 28 28" fill="none" stroke={KIN} strokeWidth="3" strokeDasharray="7 6" className="se-d-flow" />
      <Kana x={160} y={151} size={12} fill={KIN}>アカウントで どの きかいでも つづき</Kana>
    </>
  );
}
const SUIZOKUKAN = BLUEPRINTS.find(b => b.id === 'suizokukan')!;
const Fish = ({ k, g, x, y, s = 40, className, style }: { k: string; g: GlowId; x: number; y: number; s?: number; className?: string; style?: CSSProperties }) => (
  <image href={fishIcon(k, glowIndex(g))} x={x - s / 2} y={y - s / 2} width={s} height={s} className={className} style={{ ...style, imageRendering: 'pixelated' }} />
);
/** なげる → いまだ！ → まく と、いろいろな かがやき */
export function KuniTsuri() {
  return (
    <>
      {SEA_BG}
      <path d="M0 74h58v8h8v10h8v68H0z" fill="#ead9a4" />
      <path d="M0 74h50v7H0z" fill="#7cb85a" />
      <Person x={42} y={74} color="#24496e" />
      <path d="M48 62 84 34" stroke="#8a5a2c" strokeWidth="3.500" strokeLinecap="round" />
      <path d="M84 34C98 44 104 66 106 88" fill="none" stroke="#fffaf0" strokeWidth="1.500" />
      <ellipse cx={106} cy={94} rx={18} ry={5} fill="none" stroke="#bfe6ee" strokeWidth="1.500" className="kn-d-glow" />
      <g className="kn-d-tap" style={at(0.4)}><circle cx={106} cy={90} r={6} fill="#fffaf0" stroke="#2a2118" strokeWidth="1" /><path d="M100 90a6 6 0 0 1 12 0Z" fill="#e34a33" /></g>
      <Kana x={106} y={120} size={12} fill={KIN} className="kn-d-pop" style={at(0.7)}>いまだ！</Kana>
      <Arrow x={138} y={74} w={22} />
      {([['aji', 'futsu', 'ふつう'], ['tai', 'hono', 'ほのお'], ['maguro', 'niji', 'にじいろ']] as const).map(([k, g, name], i) => (
        <g key={k} className="kn-d-pop" style={at(1.2 + i * 0.5)}>
          <rect x={174 + (i % 2) * 70} y={12 + Math.floor(i / 2) * 62} width={i === 2 ? 134 : 64} height={56} rx={9} fill="#14284a" stroke={i === 2 ? KIN : '#4d7ea8'} strokeWidth="1.500" />
          <Fish k={k} g={g} x={i === 2 ? 212 : 206 + i * 70} y={35 + Math.floor(i / 2) * 62} s={i === 2 ? 54 : 42} />
          <Kana x={i === 2 ? 270 : 206 + i * 70} y={i === 2 ? 106 : 63} size={i === 2 ? 12 : 9}>{name}</Kana>
        </g>
      ))}
      <Kana x={196} y={151} size={12} fill={KIN}>おしつづけて まこう</Kana>
    </>
  );
}
/** ずかんが ふえる → すいぞくかんが ひらく → おきゃくさん */
export function KuniAqua() {
  return (
    <>
      <rect x={10} y={18} width={92} height={104} rx={9} fill="#d3ecf5" stroke={KIN} strokeWidth="2" />
      {(['iwashi', 'aji', 'karei', 'tai', 'fugu', 'tako', 'kani', 'ika'] as const).map((k, i) => <Fish key={k} k={k} g={i % 3 === 2 ? 'kin' : 'futsu'} x={30 + (i % 3) * 26} y={38 + Math.floor(i / 3) * 30} s={26} className="kn-d-pop" style={at(0.1 + i * 0.14)} />)}
      <Kana x={56} y={138}>さかなの ずかん</Kana>
      <Arrow x={110} y={74} w={24} />
      <image href={blueprintPicture(SUIZOKUKAN)} x={142} y={14} width={128} height={112} className="kn-d-rise" style={at(1.2)} />
      <Person x={284} y={122} color="#a8322a" className="kn-d-walkin" style={at(2.2)} />
      <Person x={304} y={126} color="#2f9e6e" className="kn-d-walkin" style={at(2.5)} />
      <Item k="kakera" x={294} y={76} s={26} className="kn-d-pop" style={at(3)} />
      <Kana x={210} y={151} size={12} fill={KIN}>つった さかなが およぐよ</Kana>
    </>
  );
}
const RYUGU = BLUEPRINTS.find(b => b.id === 'ryuguju')!;
/** もぐる → しんじゅがい → うずしお。あわで いきが もどり、あみで すくう */
export function KuniDive() {
  return (
    <>
      <rect width={320} height={160} fill="#0f5f86" />
      <rect width={320} height={26} fill="#7fd6e6" />
      <path d="M0 26q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0v10H0Z" fill="#3aa3c0" />
      <path d="M0 160v-22h52v-8h70v10h64v-6h70v10h64v16Z" fill="#ead9a4" />
      <path d="M20 138v-16h6v16M34 138v-24h6v24" fill="none" stroke="#3f9a63" strokeWidth="5" />
      <Item k="kabuto1" x={34} y={52} s={38} className="kn-d-drop" />
      {([['iwashi', 'futsu', 96, 66], ['aji', 'futsu', 124, 80], ['tai', 'kin', 108, 98]] as const).map(([k, g, x, y], i) => <Fish key={k} k={k} g={g} x={x} y={y} s={30} className="kn-d-fly" style={at(0.5 + i * 0.25)} />)}
      <g className="kn-d-pop" style={at(1.2)}>
        <circle cx={110} cy={80} r={34} fill="none" stroke={WASHI} strokeWidth="2.500" strokeDasharray="5 4" />
        <Kana x={142} y={52} size={12} fill={KIN}>あみ</Kana>
      </g>
      <Arrow x={150} y={106} w={20} />
      <g className="kn-d-pop" style={at(1.9)}>
        <path d="M184 124q18-20 36 0q-18 10-36 0Z" fill="#c78bb0" stroke="#2a2118" strokeWidth="1.500" />
        <path d="M184 122q4-28 18-28t18 28q-18-14-36 0Z" fill="#e6b6d0" stroke="#2a2118" strokeWidth="1.500" />
        <Item k="shinju" x={202} y={112} s={20} />
        <Kana x={202} y={86}>しんじゅがい</Kana>
      </g>
      <g className="kn-d-pop" style={at(2.6)}>
        <ellipse cx={278} cy={104} rx={26} ry={10} fill="#123a5c" stroke="#bfe6ee" strokeWidth="2" />
        <path d="M254 102q24-14 46 0-20 12-34 4 10-8 22-2" fill="none" stroke="#e8fbff" strokeWidth="2.500" strokeLinecap="round" />
        <Kana x={278} y={86}>うずしお</Kana>
      </g>
      {[0, 1, 2].map(i => <circle key={i} cx={236 + (i % 2) * 9} cy={118 - i * 20} r={5 - i} fill="#dff8ff" stroke="#7fd6e6" className="kn-d-glow" style={at(i * 0.4)} />)}
      <Kana x={160} y={20} size={12} fill="#0f2c42">あわの なかで いきが もどるよ</Kana>
    </>
  );
}
/** ふねを だす → ながれもの・イルカ → となりの しま */
export function KuniFune() {
  return (
    <>
      {SEA_BG}
      <Isle x={4} y={70} fill="#7cb85a" />
      <Isle x={246} y={26} fill="#e9f3f7" />
      <g className="kn-d-fly" style={at(0.2)}>
        <path d="M86 104l-20 10M86 110l-24 14" stroke="#dff8ff" strokeWidth="3" strokeLinecap="round" />
        <Item k="fune" x={116} y={92} s={62} />
      </g>
      <Item k="kakera" x={168} y={60} s={22} className="kn-d-pop" style={at(1.6)} />
      <g className="kn-d-tap" style={at(1.1)}>
        <rect x={154} y={78} width={28} height={20} rx={5} fill="#c98a3a" stroke="#2a2118" strokeWidth="1.500" />
        <path d="M161 78v20M175 78v20" stroke="#5b3a1c" strokeWidth="2.500" />
      </g>
      <Fish k="iruka" g="futsu" x={176} y={122} s={40} className="kn-d-pop" style={at(1.4)} />
      <path d="M196 82q22-2 40-22m-13 1 13-1-1 13" fill="none" stroke={KIN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="kn-d-pop" style={at(2.2)} />
      <Kana x={168} y={150} size={12} fill={KIN}>ながれものを ひろって となりの しまへ</Kana>
    </>
  );
}
/** ふかく もぐるほど、うみの たてものが ひらく */
export function KuniRyugu() {
  return (
    <>
      <rect width={320} height={160} fill="#0c2f55" />
      {([[0, '#2fa0b8'], [1, '#2f7a52'], [3, '#1b2a58'], [4, '#8a4a7a']] as const).map(([n, c], i) => (
        <g key={n} className="kn-d-pop" style={at(0.2 + i * 0.5)}>
          <rect x={12} y={12 + i * 34} width={126} height={29} rx={7} fill={c} stroke={i === 3 ? KIN : '#dff8ff'} strokeWidth="1.500" />
          <Kana x={75} y={31 + i * 34} size={11}>{SEAS[n].name}</Kana>
        </g>
      ))}
      <Arrow x={148} y={74} w={22} />
      <image href={blueprintPicture(RYUGU)} x={176} y={10} width={136} height={122} className="kn-d-rise" style={at(0.6)} />
      <Kana x={244} y={148} size={12} fill={KIN}>りゅうぐうじょう</Kana>
    </>
  );
}
