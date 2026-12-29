// くにづくりの釣り: 魚の絵と、色と、しゅるい。横から見たドット絵1枚から、立体（engine/fishMesh）と ずかんの絵（engine/icons）の両方を作る。
// 絵は頭が右。文字の意味: d せなか / b からだ / l はら / f ひれ / s もよう / m くち / e 目 / w 白い光 / h じぶんで光る所。
// - 魚の名前（id）は保存に使うので、変えない・使い回さない（足すのは自由）。
// - 文は ひらがな・カタカナだけ。

/** 魚の色。並びは描画の番号になる（保存には使わない） */
const HEX = {
  kuro: '#1a1510', shiro: '#ffffff', kinari: '#fff7dc', sumi: '#2e3138', hai: '#8d929a', gin: '#c3ccd4', kon: '#14284a', ai: '#24496e', sora: '#4a7faf',
  mizu: '#7fc6e8', usumizu: '#c8ecf6', seiji: '#5fe0e6', midori: '#2f7d5b', kusa: '#58b368', wakaba: '#b8dc6a', ki: '#f6d14a', daidai: '#f09a2e', hi: '#ff6a1e',
  shu: '#ef6a52', aka: '#d0402f', beni: '#8f1f33', momo: '#f2a7b8', usumomo: '#fbdbe4', fuji: '#c0a0e0', murasaki: '#7a4a9c', kuri: '#5c3b20', tsuchi: '#8a6240',
  kitsune: '#c98a45', suna: '#e6d3a0', kogane: '#d4a843', hikari: '#ffe89a', yami: '#241436',
} as const;
type C = keyof typeof HEX;
const NAMES = Object.keys(HEX) as C[];

const hue = (h: number, s: number, l: number): string => {
  const f = (n: number) => { const k = (n + h * 12) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
};
export const HUES = 24;
const GOLD = ['#8a5a1a', '#c8862a', '#f0b83a', '#ffe06a', '#fff6c0'];
const NIGHT = ['#0e0830', '#1c1254', '#34248a', '#6a4ac8', '#b89aff', '#ffffff'];
const HEAVEN = ['#f0c060', '#ffe6a0', '#fff6dc', '#ffffff'];
const AT = { hue: NAMES.length, pale: NAMES.length + HUES, gold: NAMES.length + HUES * 2, night: NAMES.length + HUES * 2 + GOLD.length, heaven: NAMES.length + HUES * 2 + GOLD.length + NIGHT.length };
/** 描画に使う色のぜんぶ（番号は colorAt・pixelColor が返す） */
export const FISH_COLORS: readonly string[] = [
  ...NAMES.map(n => HEX[n]), ...Array.from({ length: HUES }, (_, k) => hue(k / HUES, 0.92, 0.6)), ...Array.from({ length: HUES }, (_, k) => hue(k / HUES, 0.9, 0.8)), ...GOLD, ...NIGHT, ...HEAVEN,
];
export const colorAt = (c: C): number => NAMES.indexOf(c);
/** にじの色（t は 0〜1 をくり返す） */
export const hueAt = (t: number, pale = false): number => (pale ? AT.pale : AT.hue) + (((Math.floor(t * HUES) % HUES) + HUES) % HUES);

// ===== かがやき =====

/** かがやきの段（めずらしさ）。0 ふつう 〜 7 */
export type GlowId = 'futsu' | 'kira' | 'hika' | 'hono' | 'nami' | 'mori' | 'kami' | 'haru' | 'yami' | 'kin' | 'niji' | 'gin' | 'ten';
export interface Glow { id: GlowId; name: string; /** 魚の名前の前に付く ことば */ title: string; level: number; /** まわりの光の色（描画の番号） */ a: number; b: number }
const glow = (id: GlowId, name: string, title: string, level: number, a: number, b = a): Glow => ({ id, name, title, level, a, b });
/** 並びは保存に使う（ずかんの印は、この番号のビット）。足すときは うしろへ */
export const GLOWS: readonly Glow[] = [
  glow('futsu', 'ふつう', '', 0, colorAt('gin')),
  glow('kira', 'きらきら', 'きらきら', 1, colorAt('hikari'), colorAt('shiro')),
  glow('hika', 'ひかり', 'ひかる', 2, colorAt('hikari'), colorAt('usumizu')),
  glow('hono', 'ほのおの オーラ', 'ほのおの', 3, colorAt('hi'), colorAt('ki')),
  glow('nami', 'なみの オーラ', 'なみの', 3, colorAt('sora'), colorAt('seiji')),
  glow('mori', 'もりの オーラ', 'もりの', 3, colorAt('kusa'), colorAt('wakaba')),
  glow('kami', 'いなずまの オーラ', 'いなずまの', 3, colorAt('ki'), colorAt('shiro')),
  glow('haru', 'さくらの オーラ', 'さくらの', 3, colorAt('momo'), colorAt('usumomo')),
  glow('yami', 'やみの オーラ', 'やみの', 3, colorAt('murasaki'), colorAt('fuji')),
  glow('kin', 'おうごん', 'おうごんの', 4, AT.gold + 2, AT.gold + 4),
  glow('niji', 'にじいろ', 'にじいろの', 5, AT.hue, AT.pale),
  glow('gin', 'ぎんが', 'ぎんがの', 6, AT.night + 3, AT.night + 4),
  glow('ten', 'てんの ひかり', 'てんの', 7, AT.heaven, AT.heaven + 3),
];
export const GLOW_COUNT = GLOWS.length;
export const TOP_LEVEL = 7;
export const glowIndex = (id: GlowId): number => GLOWS.findIndex(g => g.id === id);

// ===== 絵 =====

export interface Art {
  rows: string[];
  w: number;
  h: number;
  /** 上から見た絵（エイ・カレイ）。ねかせて泳ぐ */
  flat?: boolean;
  /** 体のうねり: 大きさと、波の数 */
  wave: number;
  bends: number;
  /** ふくらみ（1 がふつう） */
  fat: number;
}
const art = (text: string, o: Partial<Omit<Art, 'rows' | 'w' | 'h'>> = {}): Art => {
  const raw = text.trim().split('\n').map(r => r.trim());
  const w = Math.max(...raw.map(r => r.length));
  return { rows: raw.map(r => r.padEnd(w, '.')), w, h: raw.length, wave: 0.09, bends: 0.75, fat: 1, ...o };
};

export const ARTS = {
  uo: art(`
......fff.......
f....dddddd.....
ff..ddsddsddwd..
fff.bbbbsbbbebb.
.ffbbbsbfbbbbbbb
fff.bbbbffbbbbm.
ff..lllllllllll.
f....lllllll....
.......ff.......`),
  hoso: art(`
............ff......
f....dddddddddddd...
ffdddddddddddddwddd.
.fbbbbbsbbbbsbbebbbm
ffllllllllllllllll..
f.....ff...ff.......`),
  hira: art(`
....ffffffff....
..ffdddddddfff..
f.fdbbsbbbbbdf..
ffdbbbbbbsbwbbd.
ffbbsbbbbbbebbbm
.fbbbbbsbbbbbbb.
ffbbbbbbbbbbwbbm
ffdbbsbbbsbebbd.
f.fdbbbbbbbbdf..
..ffdddddddff...
....ffffffff....`, { flat: true, wave: 0.05 }),
  maru: art(`
.....s..s.....
...s.dddd.s...
....dddddddd..
f..dsddsddddd.
ffdbbbbbbbwbb.
fffbbbbffbebbb
ffdbbbbffbbbbm
f..lllllllllm.
..s.llllllll..
.....lllll.s..
....s..s......`, { fat: 1.7, wave: 0.03 }),
  taka: art(`
......ffff.....
....fffffff....
f...dddddddd...
ff.ddsdddsddd..
fffbbsbbbsbwbb.
.ffbbsbbbsbebbb
.ffbbsbfbsbbbbm
fffbbsbffsbbbb.
ff.llslllslll..
f...lllllsll...
....fffffff....
......ffff.....`, { fat: 0.8 }),
  maguro: art(`
f...........f.......
ff........fff.......
.ff....ddddddddd....
.fff.dddddddddddwd..
..ffddddddddddddedd.
..ffbbbbsbbffbbbbbbm
.fff.llllllfflllll..
.ff....lllllllll....
ff......f..fff......
f...........f.......`, { fat: 1.2, wave: 0.06 }),
  same: art(`
...........f..........
f.........fff.........
ff.......ffff.........
.ff...dddddddddddd....
.fff.ddddddddddddddwd.
..ffdddddddddddddddedd
..fbbbbbbbbbbsbsbsbbbb
.ff.llllllllllllllmmm.
.f....llllfffllllll...
.......f...fff........
............ff........`, { fat: 1.2 }),
  kujira: art(`
.................w.w..
..................w...
f........ddddddddd....
fff....ddddddddddddd..
.ffff.dddddddddddddddd
...ffdddddddddddddwddd
....dddddddddddddedddd
....bbbbbbbbbbbbbbbbbb
.....lslslslslslslsmmm
......lllllflllllllll.
........llffflllll....
...........ff.........`, { fat: 1.7, wave: 0.03 }),
  iruka: art(`
.........ff...........
........fff...........
......dddddddddd......
f...dddddddddddddd....
ff.dddddddddddddwdd...
.ffdddddddddddddeddddd
.ffbbbbbbbbbbbbbbbbbbb
ff..llllllllflllllm...
f.....llllllfflll.....
.............f........`, { fat: 1.2, wave: 0.05 }),
  ei: art(`
..........ff......
.........fddf.....
........dddddf....
.......ddddddd....
......dddddddddf..
.....ddddddddddff.
.....dddddsddddwm.
.....ddddddsddde..
ffffdddddddsddddm.
.....ddddddsddde..
.....dddddsddddwm.
.....ddddddddddff.
......dddddddddf..
.......ddddddd....
........dddddf....
.........fddf.....
..........ff......`, { flat: true, wave: 0.07, fat: 0.7 }),
  tako: art(`
....ddddd....
...dsddddd...
..ddddddsdd..
..dddddddddd.
..bbbbbbwbbb.
..bbbbbbebwb.
...bbbbbbbeb.
..bbbbbbmmbb.
.bbbbbbbbbbbb
bb.bb.bb.bb.b
b..bl.bl.bl.b
.b..bl.b..bb.
..b..b..b....`, { fat: 1.6, wave: 0.02 }),
  ika: art(`
.............ff.....
............ffff....
l.l....dddddddddfff.
.llll.dddddddddddddf
llllbwbbbbsbbbsbbbbb
.lllbebbbbbbsbbbsbbb
llll.lllllllllllllf.
..l....lllllllllfff.
............ffff....`, { fat: 0.9, wave: 0.05 }),
  kurage: art(`
....dddd....
..dddddddd..
.dddwdddddd.
.ddwddddddd.
bbbbbbbbbbbb
bbebbsbbsbeb
ll.ll..ll.ll
.l..l..l..l.
l..l..l..l..
l..l..l..l..
.l..l..l..l.
.l..l..l..l.
l..l..l..l..`, { fat: 1.7, wave: 0 }),
  kani: art(`
ff...........ff
fbf.........fbf
fbbf.w...w.fbbf
.fbf.e...e.fbf.
..bb.b...b.bb..
...bdddddddb...
..ddsdddddsdd..
f.bbbbmmmbbbb.f
.fbbbbbbbbbbbf.
f..lllllllll..f
.f.f.f...f.f.f.`, { fat: 1.3, wave: 0 }),
  ebi: art(`
...............f...f
..............f...f.
....ddddddd..f..f...
..ddsddsddsddf.f....
.dbbsbbsbbsbbwdd....
fbbsbbsbbsbbbebbd...
fbb..ll.ll.lbbbbbm..
ff..f..f..f.f.f.....
ff.f..f..f.f.f......`, { wave: 0.03 }),
  tatsu: art(`
...f.f.....
..fdddd....
..ddddwd...
..dbbbebbb.
...bbbbbbbm
...dbb.....
..fdbbl....
.ffdbsll...
.ffdbbsll..
..fdbsll...
...dbbl....
....dbb....
.....dbb...
..bb..db...
..b.bbdb...
...bbbb....`, { wave: 0.02 }),
  kame: art(`
.......ddddddd......
.....ddsdddsddd.....
....dddsddsdddsd.bb.
...ddsdddsdddsddbbwb.
...dsddddsddddsdbbebb
..bssssssssssssbbbbbm
bbb.llllllllllllbb...
.b.fff.....ffff......
..fff.......ffff.....
.ff...........fff....`, { fat: 1.5, wave: 0.01 }),
  unagi: art(`
....ffffffffffffffff.....
..ddddddddddddddddddddd..
fdddsddddsddddsddddsdwdd.
fbbbbbbbbbbbbbbbbbbbbebbm
.fllllllllllllllllllllll.
...ffffffffffffff..f.....`, { wave: 0.13, bends: 1.5 }),
  ryu: art(`
......................h.h....
.....................h.h.....
...s..s..s..s..s..s.sddds....
..ddddddddddddddddddddddwdd..
f.ddddddddddddddddddddddedddd
ffbbbbbbbbbbbbbbbbbbbsbbbbbbm
.fflllllllllllllllllls.bmmm..
..f..bb.......bb.....ss..b.f.
.....b.......bb......s....f..
....ff......ff...............`, { wave: 0.15, bends: 1.6, fat: 1.1 }),
  chouchin: art(`
...........hh......
..........hhhh.....
..........hhhh.....
...........hh......
.....ff....s.......
...ffdddd.s........
f..ddddddds........
ff.dddddddddwd.....
.ffdddddddddeddd...
.ffbbbbffbbbbbbwwb.
ff.bbbbffbbbbmmmm..
f..bbbbbbbbbbbwwbb.
....llllllllllbbb..
......lllllll......`, { fat: 1.4, wave: 0.05 }),
  taiyaki: art(`
f....bbbbbb......
ff.bbbbbbbbbbb...
fffbbsbsbsbbwbb..
.ffbsbsbsbbbebbb.
.ffbbsbsbsbbbbbbm
.ffbsbsbsbbbbbbb.
fffbbsbsbbbbbbb..
ff..dddddddddd...
f....dddddd......`, { wave: 0.03 }),
  koi: art(`
........fffff.......
f.....sssddddd......
ff..ddssssddddss....
fffdddssssdddsswdd..
.ffbbbbssbbbbbsebbb.
.ffbbbbbbbbffbbbbbbm
fffbbsssbbbffbbbbb.f
ff..lllllllllllll.f.
f.....lllllll.......
.......ff..ff.......`, { fat: 1.1 }),
  ammo: art(`
....ddddd.......
..ddsssssdd.....
.dbsbbbbbsbd....
.dsbbsssbbsd....
dbsbsbbbsbsbd...
dbsbsbssbbsbd...
dbsbbsbbbsbbd...
.dsbbbsssbbbdw..
.dbsbbbbbbbbbell
..ddsssssssbbbll
....dddddd.lll.l
...........l.l..`, { wave: 0 }),
  manbou: art(`
...ff.........
..fff.........
..ffff........
..ffff........
.fddddddd.....
.fddddddddd...
ffbbbbbbbwbb..
fsbbbbbbbebbb.
ffbbbbfbbbbbbm
fsbbbbffbbbbb.
ffbbbbbbbbbb..
.fllllllllll..
.flllllll.....
..ffff........
..ffff........
..fff.........
...ff.........`, { wave: 0.02 }),
  kajiki: art(`
........f..................
f......fsff................
ff.....fsfsff..............
.ff...fsfsfsffdd...........
.fff.dddddddddddddd........
..ffdddddddddddddddwd......
..ffbbbbbbbbbbbbbbbebbsssss
.fff.lllllllllllllllbb.....
.ff.....lllllllll..........
ff.......f...ff............
f...........f..............`, { wave: 0.06 }),
  namazu: art(`
.........ff............
f...ddddddddddddd......
ff.ddddsdddddsddddwd...
.ffdddddddddddddddeddf.
.ffbbbbbbbbbbbbbbbbbbbf
ff.bbbbbbbbbffbbbbbmmf.
f...fllllllffllllllll.f
.....ffffff.......f....
...................f...`, { fat: 1.3 }),
  sanshou: art(`
..ff....................
dddff..ddddddddd........
.dddddddsdddsddddddddd..
..ddddsdddddddsdddddwdd.
...bbbbbbbbbbbbbbbbbbebb
....lllllllllllllllllllm
......bb........bb......
.....bb........bb.......`, { fat: 1.2, wave: 0.08, bends: 1 }),
  kinoko: art(`
......ssssss....
....sswsssswss..
...ssssswsssssw.
...sswssssswsss.
.....llllllll...
f...bbbbbbbbwb..
ff.bbbbbbbbbebb.
fffbbbbfbbbbbbbm
ff.bbbbffbbbbbb.
f...llllllllll..
......llll......`, { fat: 1.3, wave: 0.04 }),
  tobi: art(`
......ffff...........
.......fffff.........
........fffff........
f........fffff.......
ff..dddddddddddd.....
.ffddddddddddddddwd..
.ffbbbbbbbbbbbbbbebbm
ff.lllllllllllllll...
ff...ff...fff........
f.........ff.........`),
  kodai: art(`
......ff...ff........
.....fff..fff........
ff..fddddddddddd.....
fffdddsddsddsdddd....
ffffddddsddsdddddwd..
ffffbbsbbsbbsbbbbebbb
ffffbbbbbsbbsbbbbbbbm
fffbbsbbbbbbbbbbbbb..
ff..lllllllllllll....
.....fff..fff.ff.....
.....ff....ff........`, { fat: 1.1 }),
  mendako: art(`
......dddd......
....dddddddd....
.ff.dsddddsd.ff.
.fffddddddddfff.
..fddddddddddf..
...dbwbbbbwbd...
...bbebbbbebb...
..bbbbbmmbbbbb..
.bbbbbbbbbbbbbb.
bblbblbblbblbblb
bl.bl.bl.bl.bl.b`, { fat: 1.7, wave: 0 }),
  kurione: art(`
......bb..bb....
.....bbbbbbbb...
.....bwbbbbwb...
.....bebbbbeb...
......bbmmbb....
ff....bbbbbb..ff
fffff.bbssbb.fff
..fffffbssbfffff
....fffbssbfff..
......bbssbb....
......lbssbl....
.......lbbl.....
........ll......
........l.......`, { fat: 1, wave: 0 }),
  jinbe: art(`
............f..............
f..........ff..............
ff........fff..............
fff..dddddddddddddddd......
.fffddsddsddsddsddsddddd...
..fddsddsddsddsddsddsddddd.
..fddddsddsddsddsddsddswddd
.ffddsddsddsddsddsdddddeddm
fffbbbbbbbbbbbbbbbbbsbsbbbm
ff..lllllllllffffllllllllm.
f.....lllllll.ffffllll.....
...............fff.........`, { fat: 1.7, wave: 0.05 }),
  nokogiri: art(`
.........f..................
f.......ff..................
ff.....fff..................
.ff..ddddddddddd....s.s.s.s.
.fffdddddddddddddwdssssssss.
..ffddddddddddddddedssssssss
..fbbbbbbbbbbbsbbbbssssssss.
.ff.lllllfffllllll..s.s.s.s.
.f.......ffff...............
..........ff................`, { fat: 1.1 }),
} satisfies Record<string, Art>;
export type ArtId = keyof typeof ARTS;

// ===== しゅるい =====

/** すむ所: 家の島の あさい うみ・ふかい うみ、よる、ちていの みずうみ、ようがん、島ごと（isles の名前）、うみの そこ（もぐって すくう。つりでは来ない） */
export const PLACES = {
  asase: 'あさい うみ', oki: 'ふかい うみ', yoru: 'よるの うみ', mizuumi: 'ちていの みずうみ', yogan: 'ようがん',
  mori: 'もりの しま', yuki: 'ゆきの しま', sabaku: 'さばくの しま', minami: 'みなみの しま', momiji: 'もみじの しま', sakura: 'さくらの しま', kinoko: 'きのこの しま',
  suishou: 'すいしょうの しま', okashi: 'おかしの しま', sora: 'くもの しま', kazan: 'かざんの しま', iseki: 'いせきの しま',
  soko: 'うみの そこ',
} as const;
export type PlaceId = keyof typeof PLACES;

export interface FishKind {
  id: string;
  name: string;
  art: ArtId;
  at: PlaceId;
  /** めずらしさ 1〜5（5 は ぬし） */
  rank: number;
  /** ふつうの大きさ */
  cm: number;
  /** せなか・からだ・はら・ひれ・もよう・くち・光る所 */
  pal: Readonly<Record<'d' | 'b' | 'l' | 'f' | 's' | 'm' | 'h', C>>;
  /** もとから 光っている */
  lit?: boolean;
}
const k = (at: PlaceId, id: string, name: string, art: ArtId, rank: number, cm: number, [d, b, l, f, s = b, m = 'beni', h = 'hikari']: C[], lit = false): FishKind => ({ id, name, art, at, rank, cm, pal: { d, b, l, f, s, m, h }, lit });

export const FISH_KINDS: readonly FishKind[] = [
  k('asase', 'iwashi', 'イワシ', 'hoso', 1, 18, ['ai', 'gin', 'shiro', 'hai', 'ai']),
  k('asase', 'aji', 'アジ', 'uo', 1, 25, ['sora', 'gin', 'shiro', 'ki', 'gin']),
  k('asase', 'karei', 'カレイ', 'hira', 1, 30, ['tsuchi', 'kitsune', 'suna', 'suna', 'kuri']),
  k('asase', 'mebaru', 'メバル', 'uo', 1, 22, ['kuri', 'tsuchi', 'suna', 'kuri', 'kuri']),
  k('asase', 'tai', 'マダイ', 'uo', 2, 50, ['aka', 'shu', 'usumomo', 'shu', 'mizu']),
  k('asase', 'fugu', 'フグ', 'maru', 2, 25, ['tsuchi', 'suna', 'shiro', 'kitsune', 'kuri', 'momo']),
  k('asase', 'tako', 'タコ', 'tako', 2, 60, ['aka', 'shu', 'usumomo', 'shu', 'beni']),
  k('asase', 'kani', 'カニ', 'kani', 2, 15, ['aka', 'shu', 'usumomo', 'aka', 'daidai', 'kuro']),
  k('asase', 'ika', 'イカ', 'ika', 2, 30, ['usumomo', 'shiro', 'usumomo', 'momo', 'shu']),
  k('asase', 'ebi', 'イセエビ', 'ebi', 3, 30, ['beni', 'aka', 'shu', 'shu', 'kuri', 'kuro']),
  k('oki', 'saba', 'サバ', 'uo', 1, 35, ['midori', 'usumizu', 'shiro', 'hai', 'kon']),
  k('oki', 'katsuo', 'カツオ', 'maguro', 2, 60, ['kon', 'sora', 'gin', 'ai', 'kon']),
  k('oki', 'buri', 'ブリ', 'maguro', 2, 80, ['ai', 'ki', 'shiro', 'ki', 'ki']),
  k('oki', 'maguro', 'マグロ', 'maguro', 3, 200, ['kon', 'ai', 'gin', 'ki', 'sora']),
  k('oki', 'manbou', 'マンボウ', 'manbou', 3, 250, ['hai', 'gin', 'shiro', 'hai', 'hai', 'momo']),
  k('oki', 'same', 'サメ', 'same', 3, 300, ['hai', 'gin', 'shiro', 'hai', 'hai']),
  k('oki', 'kajiki', 'カジキ', 'kajiki', 4, 300, ['kon', 'sora', 'gin', 'ai', 'mizu']),
  k('oki', 'iruka', 'イルカ', 'iruka', 4, 250, ['sora', 'mizu', 'shiro', 'sora', 'mizu', 'momo']),
  k('oki', 'kujira', 'クジラ', 'kujira', 5, 1200, ['ai', 'sora', 'shiro', 'ai', 'gin', 'beni']),
  k('yoru', 'hotaru', 'ほたるイカ', 'ika', 1, 7, ['murasaki', 'fuji', 'usumizu', 'fuji', 'seiji'], true),
  k('yoru', 'anago', 'アナゴ', 'unagi', 1, 50, ['kuri', 'tsuchi', 'suna', 'kitsune', 'kinari']),
  k('yoru', 'yokurage', 'よるの くらげ', 'kurage', 2, 40, ['fuji', 'usumizu', 'mizu', 'fuji', 'seiji'], true),
  k('yoru', 'ankou', 'ちょうちんアンコウ', 'chouchin', 3, 40, ['yami', 'murasaki', 'fuji', 'murasaki', 'fuji', 'beni', 'hikari']),
  k('yoru', 'tsuki', 'つきよの うお', 'taka', 4, 45, ['kogane', 'hikari', 'shiro', 'ki', 'shiro', 'daidai'], true),
  k('yoru', 'ryugu', 'リュウグウの つかい', 'unagi', 5, 500, ['gin', 'usumizu', 'shiro', 'aka', 'sora', 'aka']),
  k('mizuumi', 'dokutsu', 'どうくつうお', 'hoso', 1, 10, ['usumomo', 'shiro', 'usumomo', 'momo', 'usumomo', 'momo']),
  k('mizuumi', 'koke', 'ひかりゴケうお', 'uo', 2, 30, ['midori', 'kusa', 'wakaba', 'wakaba', 'hikari'], true),
  k('mizuumi', 'namazu', 'ナマズ', 'namazu', 2, 60, ['sumi', 'hai', 'gin', 'hai', 'kuro', 'momo']),
  k('mizuumi', 'sanshou', 'おおサンショウウオ', 'sanshou', 3, 100, ['kuri', 'tsuchi', 'kitsune', 'tsuchi', 'sumi', 'momo']),
  k('mizuumi', 'chinushi', 'ちていの ぬし', 'namazu', 5, 500, ['yami', 'murasaki', 'seiji', 'seiji', 'seiji', 'aka'], true),
  k('yogan', 'maguma', 'マグマうお', 'uo', 1, 30, ['sumi', 'kuro', 'hi', 'hi', 'daidai', 'ki']),
  k('yogan', 'hinoko', 'ひのこふぐ', 'maru', 2, 30, ['beni', 'aka', 'daidai', 'hi', 'ki', 'kuro'], true),
  k('yogan', 'yougani', 'ようがんガニ', 'kani', 3, 60, ['sumi', 'kuro', 'hi', 'sumi', 'hi', 'ki']),
  k('yogan', 'enryu', 'ほのおの りゅう', 'ryu', 5, 900, ['aka', 'hi', 'ki', 'ki', 'ki', 'beni', 'hikari'], true),
  k('mori', 'ayu', 'アユ', 'hoso', 1, 20, ['midori', 'wakaba', 'kinari', 'ki', 'ki']),
  k('mori', 'iwana', 'イワナ', 'uo', 2, 35, ['midori', 'kitsune', 'hikari', 'daidai', 'kinari']),
  k('mori', 'oogoi', 'もりの ぬしごい', 'koi', 4, 120, ['midori', 'kusa', 'wakaba', 'midori', 'kogane']),
  k('yuki', 'wakasagi', 'ワカサギ', 'hoso', 1, 10, ['mizu', 'usumizu', 'shiro', 'gin', 'shiro']),
  k('yuki', 'sake', 'サケ', 'uo', 2, 70, ['hai', 'momo', 'usumomo', 'hai', 'shu']),
  k('yuki', 'koori', 'こおりうお', 'taka', 3, 40, ['mizu', 'usumizu', 'shiro', 'seiji', 'shiro', 'sora'], true),
  k('sabaku', 'sunaei', 'すなエイ', 'ei', 2, 90, ['kitsune', 'suna', 'kinari', 'suna', 'tsuchi']),
  k('sabaku', 'saboten', 'さぼてんフグ', 'maru', 3, 30, ['midori', 'kusa', 'wakaba', 'momo', 'kinari', 'momo']),
  k('minami', 'kuma', 'クマノミ', 'taka', 1, 9, ['hi', 'daidai', 'daidai', 'daidai', 'shiro', 'kuro']),
  k('minami', 'hagi', 'あおい ハギ', 'taka', 2, 20, ['kon', 'sora', 'mizu', 'ki', 'kon', 'ki']),
  k('minami', 'tatsu', 'タツノオトシゴ', 'tatsu', 2, 12, ['daidai', 'ki', 'kinari', 'hi', 'daidai', 'hi']),
  k('minami', 'umigame', 'ウミガメ', 'kame', 3, 100, ['midori', 'wakaba', 'kinari', 'kusa', 'kuri', 'kuri']),
  k('momiji', 'momijidai', 'もみじダイ', 'taka', 2, 45, ['aka', 'hi', 'ki', 'aka', 'daidai']),
  k('momiji', 'nishiki', 'ニシキゴイ', 'koi', 3, 70, ['shiro', 'kinari', 'shiro', 'usumomo', 'aka', 'shu']),
  k('sakura', 'sakuramasu', 'さくらマス', 'uo', 1, 50, ['hai', 'usumomo', 'shiro', 'momo', 'momo']),
  k('sakura', 'sakuradai', 'さくらダイ', 'taka', 2, 30, ['shu', 'momo', 'usumomo', 'momo', 'shiro']),
  k('kinoko', 'kinokouo', 'きのこうお', 'kinoko', 2, 25, ['kitsune', 'suna', 'kinari', 'kitsune', 'aka']),
  k('kinoko', 'houshi', 'ほうしくらげ', 'kurage', 3, 50, ['seiji', 'usumizu', 'wakaba', 'seiji', 'wakaba'], true),
  k('suishou', 'kesshou', 'すいしょううお', 'taka', 3, 35, ['fuji', 'usumomo', 'shiro', 'fuji', 'shiro', 'murasaki'], true),
  k('suishou', 'suitatsu', 'すいしょうタツ', 'tatsu', 4, 30, ['murasaki', 'fuji', 'usumizu', 'seiji', 'seiji', 'fuji'], true),
  k('okashi', 'amekin', 'アメきんぎょ', 'taka', 1, 12, ['momo', 'shiro', 'usumomo', 'shu', 'aka', 'shu']),
  k('okashi', 'taiyaki', 'たいやき', 'taiyaki', 2, 18, ['tsuchi', 'kitsune', 'suna', 'kitsune', 'tsuchi', 'kuri']),
  k('okashi', 'purin', 'プリンフグ', 'maru', 3, 28, ['kuri', 'ki', 'hikari', 'kitsune', 'kuri', 'shu']),
  k('sora', 'tobiuo', 'トビウオ', 'tobi', 1, 30, ['ai', 'mizu', 'shiro', 'usumizu', 'mizu']),
  k('sora', 'kumokura', 'くもくらげ', 'kurage', 2, 60, ['shiro', 'usumizu', 'shiro', 'shiro', 'mizu']),
  k('sora', 'sorakuji', 'そらの クジラ', 'kujira', 5, 2000, ['mizu', 'usumizu', 'shiro', 'mizu', 'mizu', 'momo'], true),
  k('kazan', 'ishidai', 'イシダイ', 'taka', 1, 45, ['hai', 'gin', 'gin', 'sumi', 'kuro']),
  k('kazan', 'higoi', 'ひのたまゴイ', 'koi', 3, 80, ['aka', 'hi', 'ki', 'ki', 'beni', 'kuro'], true),
  k('iseki', 'ammo', 'アンモナイト', 'ammo', 3, 40, ['kuri', 'suna', 'shu', 'suna', 'kitsune']),
  k('iseki', 'coela', 'シーラカンス', 'kodai', 4, 180, ['kon', 'ai', 'sora', 'kon', 'mizu', 'momo']),
  k('iseki', 'ougon', 'いにしえの りゅう', 'ryu', 5, 1500, ['midori', 'seiji', 'usumizu', 'kogane', 'kogane', 'aka', 'hikari'], true),
  // うみの そこ（umi.ts。もぐって あみで すくう）
  k('soko', 'chocho', 'チョウチョウウオ', 'taka', 1, 18, ['ki', 'hikari', 'shiro', 'daidai', 'kuro', 'kuro']),
  k('soko', 'kamasu', 'カマス', 'hoso', 1, 40, ['midori', 'gin', 'shiro', 'ki', 'sora']),
  k('soko', 'kinme', 'キンメダイ', 'uo', 2, 40, ['aka', 'aka', 'shu', 'shu', 'momo', 'beni']),
  k('soko', 'utsubo', 'ウツボ', 'unagi', 2, 90, ['kuri', 'kitsune', 'suna', 'tsuchi', 'ki', 'aka']),
  k('soko', 'mendako', 'メンダコ', 'mendako', 2, 20, ['shu', 'momo', 'usumomo', 'shu', 'usumomo', 'beni']),
  k('soko', 'kurione', 'クリオネ', 'kurione', 2, 4, ['usumizu', 'usumizu', 'mizu', 'shiro', 'daidai', 'shu'], true),
  k('soko', 'oumu', 'オウムガイ', 'ammo', 3, 25, ['kinari', 'shiro', 'momo', 'kinari', 'aka', 'kuri']),
  k('soko', 'nokogiri', 'ノコギリザメ', 'nokogiri', 3, 150, ['tsuchi', 'kitsune', 'kinari', 'tsuchi', 'gin', 'beni']),
  k('soko', 'manta', 'マンタ', 'ei', 3, 400, ['kon', 'ai', 'shiro', 'kon', 'usumizu', 'kuro']),
  k('soko', 'kaguya', 'かぐやくらげ', 'kurage', 3, 60, ['hikari', 'kinari', 'ki', 'hikari', 'kogane', 'daidai'], true),
  k('soko', 'otohime', 'おとひめうお', 'taka', 4, 50, ['momo', 'usumomo', 'shiro', 'seiji', 'kogane', 'shu'], true),
  k('soko', 'jinbe', 'ジンベエザメ', 'jinbe', 5, 1000, ['ai', 'sora', 'shiro', 'ai', 'usumizu', 'kon']),
  k('soko', 'sennen', 'せんねんガメ', 'kame', 5, 500, ['midori', 'wakaba', 'kinari', 'kogane', 'kogane', 'kuri']),
  k('soko', 'daiou', 'ダイオウイカ', 'ika', 5, 1200, ['beni', 'aka', 'shu', 'beni', 'usumomo', 'kuro']),
  k('soko', 'ryujin', 'りゅうじん', 'ryu', 5, 3000, ['ai', 'seiji', 'usumizu', 'kogane', 'hikari', 'aka', 'hikari'], true),
];
export const KIND_COUNT = FISH_KINDS.length;
export const KIND_BY_ID: ReadonlyMap<string, FishKind> = new Map(FISH_KINDS.map(f => [f.id, f]));

/** 明るさの順（おうごん・ぎんがの色を選ぶ） */
const TONE: Record<string, number> = { d: 1, b: 2, l: 3, f: 3, s: 1, m: 0, w: 4, h: 4 };
const hash = (x: number, y: number): number => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

/** その点の色の番号。t は秒（にじ と ぎんが が動く） */
export function pixelColor(kind: FishKind, glow: GlowId, ch: string, x: number, y: number, t: number): number {
  if (ch === 'e') return colorAt('kuro');
  const tone = TONE[ch] ?? 2;
  switch (glow) {
    case 'kin': return AT.gold + Math.min(4, tone + ((x + y + Math.floor(t * 9)) % 23 === 0 ? 2 : 0));
    case 'niji': return ch === 'm' ? colorAt('beni') : ch === 'w' ? colorAt('shiro') : hueAt((x * 1.2 + y * 0.8) / 26 - t * 0.35, tone >= 3);
    case 'gin': {
      const q = hash(x, y);
      if (q > 0.78 && Math.sin(t * 2.6 + q * 90) > 0.1) return AT.night + 5;
      return AT.night + (ch === 'f' || ch === 'w' || ch === 'h' ? 4 : ch === 'l' ? 3 : Math.min(2, tone));
    }
    case 'ten': return ch === 'f' ? hueAt((x + y) / 20 + t * 0.3, true) : ch === 'm' ? colorAt('shu') : AT.heaven + Math.min(3, tone);
    default: return ch === 'w' ? colorAt('shiro') : colorAt(kind.pal[ch as keyof FishKind['pal']] ?? kind.pal.b);
  }
}
