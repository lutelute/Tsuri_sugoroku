// くにづくりの一枚絵（ブロックの小さな島）。タイトルの札と「あたらしい くに」の画面で使う。
// 島の描画（WebGL）を読み込まなくても出せるように、立方体を SVG の面で組む。
import { memo } from 'react';

const S = 10.6;
const CX = 160;
const CY = 93;
type Cube = [x: number, y: number, z: number, color: string, h?: number];

const G = '#7aab52';
const SAND = '#e6d3a0';
const LOG = '#7a5230';
const LEAF = '#3f7d3a';
const SAKURA = '#f0a9bd';
const WALL = '#efe6d2';
const ROOF = '#46505e';
const SHU = '#cf3f28';

function cubes(): Cube[] {
  const list: Cube[] = [];
  // 島: まんなかは草、ふちは砂
  for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) {
    const r = Math.hypot(x / 5.6, z / 4.7);
    if (r > 1) continue;
    list.push([x, 0, z, r > 0.8 ? SAND : G]);
    // 地下: 土の下に石と鉱石
    const k = Math.abs(x * 7 + z * 13) % 9;
    list.push([x, -1, z, '#8a6238'], [x, -2, z, k === 0 ? '#5fc6d8' : k === 4 ? '#e0b53c' : k === 7 ? '#3a3d45' : '#80868f']);
  }
  // 小山
  for (const [x, z] of [[-4, -1], [-3, -1], [-3, -2], [-4, 0], [-3, 0]]) list.push([x, 1, z, G]);
  list.push([-3, 2, -1, G], [-4, 2, -1, '#8d929a']);
  // 桜と松
  list.push([-3, 3, -1, LOG], [-3, 4, -1, LOG]);
  for (const [x, z] of [[-4, -1], [-2, -1], [-3, 0], [-3, -2], [-3, -1]]) list.push([x, 5, z, SAKURA]);
  list.push([-3, 6, -1, SAKURA]);
  list.push([4, 1, -1, LOG], [4, 2, -1, LOG]);
  for (const [x, z] of [[3, -1], [5, -1], [4, 0], [4, -2], [4, -1]]) list.push([x, 3, z, LEAF]);
  list.push([4, 4, -1, LEAF]);
  // 家
  for (const x of [0, 1, 2]) for (const z of [-2, -1, 0]) {
    list.push([x, 1, z, z === 0 && x === 1 ? '#8a6238' : WALL], [x, 2, z, z === 0 && x !== 1 ? '#fbe9b4' : WALL]);
  }
  for (let x = -1; x <= 3; x++) { list.push([x, 3, 1, ROOF, 0.5], [x, 3, 0, ROOF], [x, 4, -1, ROOF, 0.7], [x, 3, -2, ROOF], [x, 3, -1, ROOF]); }
  // 鳥居
  for (const y of [1, 2, 3]) list.push([-3, y, 3, SHU], [-1, y, 3, SHU]);
  for (const x of [-4, -3, -2, -1, 0]) list.push([x, 4, 3, SHU, 0.55]);
  // 田んぼ
  for (const x of [2, 3]) for (const z of [2, 3]) if (Math.hypot(x / 5.6, z / 4.7) <= 0.95) list.push([x, 1, z, '#9fbf4c', 0.35]);
  return list;
}

const shade = (hex: string, k: number): string => `rgb(${[1, 3, 5].map(i => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).join(' ')})`;

function buildFaces(): { d: string; f: string }[] {
  const all = cubes();
  const full = new Set(all.filter(c => (c[4] ?? 1) === 1).map(c => `${c[0]},${c[1]},${c[2]}`));
  const out: { d: string; f: string }[] = [];
  const X = (x: number, z: number) => (CX + (x - z) * S * 0.866).toFixed(1);
  const Y = (x: number, y: number, z: number) => (CY + (x + z) * S * 0.5 - y * S).toFixed(1);
  const quad = (p: [number, number, number][]) => `M${p.map(([x, y, z]) => `${X(x, z)} ${Y(x, y, z)}`).join('L')}Z`;
  for (const [x, y, z, c, h = 1] of all.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]) || a[1] - b[1])) {
    if (h < 1 || !full.has(`${x},${y + 1},${z}`)) out.push({ d: quad([[x, y + h, z], [x + 1, y + h, z], [x + 1, y + h, z + 1], [x, y + h, z + 1]]), f: shade(c, 1.05) });
    if (!full.has(`${x},${y},${z + 1}`)) out.push({ d: quad([[x, y + h, z + 1], [x + 1, y + h, z + 1], [x + 1, y, z + 1], [x, y, z + 1]]), f: shade(c, 0.82) });
    if (!full.has(`${x + 1},${y},${z}`)) out.push({ d: quad([[x + 1, y + h, z + 1], [x + 1, y + h, z], [x + 1, y, z], [x + 1, y, z + 1]]), f: shade(c, 0.64) });
  }
  return out;
}
let faces: { d: string; f: string }[] | null = null;

function KuniArt() {
  faces ??= buildFaces();
  return (
    <svg viewBox="0 0 320 172" className="kn-art" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="kn-art-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4b88b5" />
          <stop offset="0.62" stopColor="#cfe3e6" />
        </linearGradient>
      </defs>
      <rect x="-900" y="-900" width="2120" height="901" fill="#4b88b5" />
      <rect x="-900" width="2120" height="172" fill="url(#kn-art-sky)" />
      <rect x="246" y="16" width="30" height="30" fill="#e34a33" />
      <g fill="#fffaf0" className="kn-art-cloud">
        <path d="M24 34h40v-8h20v8h16v10H24Z" />
        <path d="M188 24h28v-7h14v7h14v8h-56Z" opacity="0.85" />
      </g>
      <path d="M-30 100l20-6h70l14-10 10-10 10-8h14l10 8 10 10 14 10h120l24 6Z" fill="#7fa3bd" />
      <path d="M84 74l10-8h14l10 8h-8l-6 5-6-5Z" fill="#fbf6e8" />
      <rect x="-900" y="100" width="2120" height="1400" fill="#2c6c8f" />
      <g fill="#8fc3d4" className="kn-art-sea">
        <path d="M14 116h34v2.5H14zM270 112h30v2.5h-30zM36 146h40v2.5H36zM246 150h44v2.5h-44zM8 164h26v2.5H8zM288 134h24v2.5h-24z" />
      </g>
      <g stroke="#2a2118" strokeWidth="0.7" strokeLinejoin="round">{faces.map((f, i) => <path key={i} d={f.d} fill={f.f} />)}</g>
    </svg>
  );
}
export default memo(KuniArt);
