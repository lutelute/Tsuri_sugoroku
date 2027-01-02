// くにづくり: ブロックと素材の一覧、作り方（レシピ）。描き方は components/kuni/engine/textures.ts の同じ名前の絵を使う。
// - id は島の保存に入る番号。**一度使った id は変えない・使い回さない**（前の島が別の物に化ける）。
// - 名前は子どもがそのまま読めるように、ひらがな・カタカナだけで書く。

/** 絵（16x16）の名前。この並びのまま、描画側の層へ入る */
export const TILE_NAMES = [
  'grass_top', 'grass_side', 'tsuchi', 'suna', 'ishi', 'log_side', 'log_top', 'happa', 'ita', 'ishigaki',
  'kawara', 'shirakabe', 'shoji', 'glass', 'renga', 'tatami', 'chochin', 'sumi', 'futon_top', 'futon_side',
  'tanbo', 'ine', 'sakura', 'take', 'take_ha', 'shu', 'kin', 'yuki', 'yuki_side', 'hana', 'ikesu', 'ko_sekitan', 'ko_tetsu', 'ko_kin',
  'ishidatami', 'noren', 'nae', 'sakura_nae', 'nendo', 'tetsu', 'todai', 'iwa',
  'iro_aka', 'iro_ao', 'iro_ki', 'iro_midori', 'iro_momo', 'iro_kuro',
  'face_a', 'face_b', 'face_c', 'face_cat', 'flag', 'pal',
  // 地下と自然
  'mizu', 'yogan', 'kuroishi', 'ko_dou', 'ko_ruri', 'ko_hisui', 'ko_kongou', 'ko_hi', 'kokeishi', 'mikage', 'suishou', 'suishou_b',
  'kinoko', 'hikari_kinoko', 'kinoko_kasa', 'kinoko_jiku', 'momiji', 'momiji_nae', 'koori', 'himawari', 'ajisai', 'susuki', 'kusamura', 'kabocha', 'kabocha_top', 'suika', 'suika_top',
  // 建物の絵
  'takeita', 'ishi_renga', 'kuro_renga', 'namako', 'hinoki', 'kuroita', 'mikage_m', 'dou', 'dou_yane', 'akagawara', 'aogawara', 'kayabuki', 'hashira',
  'hashigo', 'tobira', 'mado', 'glass_aka', 'glass_ao', 'glass_ki', 'glass_midori', 'oni_ishi',
  // くらし・かざり
  'dai_top', 'dai_side', 'kamado_top', 'kamado_side', 'hi', 'takara_top', 'takara_side', 'hako', 'andon', 'hikari_b', 'tana', 'taru', 'taru_top', 'tawara', 'taiko', 'taiko_side',
  'furo', 'byobu', 'hanabi', 'mochi', 'matsuba', 'trophy', 'ruri_b', 'hisui_b', 'kongou_b',
  'iro_shiro', 'iro_mizu', 'iro_daidai', 'iro_murasaki', 'iro_cha', 'iro_hai',
  // 生きもの・ようかい
  'face_tori', 'face_ushi', 'face_hitsuji', 'face_shika', 'face_usagi', 'face_kasa', 'face_chochin', 'face_oni', 'face_oni_ao', 'face_ooni', 'face_kame', 'hibi',
  // むげんの あな
  'hoshi_ishi', 'fuin', 'face_hitodama', 'face_kappa', 'face_kabe', 'face_gasha',
  // しまじま
  'kumo', 'saboten', 'saboten_top', 'yashi', 'yashi_mi', 'sango', 'kurimu', 'kurimu_side', 'choko', 'kukki', 'ame', 'konpeito', 'purin_top', 'purin',
  'yuki_happa', 'sagan', 'magma', 'face_pengin', 'face_kani', 'face_tanuki',
  // うみの そこ
  'kaisou', 'sango_b', 'sango_ao', 'kurage', 'shinju_b', 'kai', 'kai_uchi', 'ryu_kawara',
  'sun_stone', 'moon_stone', 'star_stone', 'cracked',
] as const;
/** まぜまぜで作ったブロックの番号の所。番号は島ごとに使い回す（中身は Nation.mugen.mix にある） */
export const MIX_SLOTS = 96;
export const MIX_FIRST = 160;
/** はじめの この数だけは、光るブロックの所 */
export const MIX_GLOW = 24;
export const mixKey = (slot: number): string => `mix${slot}`;
/** 絵の名前。まぜブロックの絵は、島を開いたときに描いて入れる */
export type MixTile = `mix${number}`;
export type TileName = (typeof TILE_NAMES)[number] | MixTile;

/** 1/16 マス単位の箱（x0,y0,z0,x1,y1,z1） */
export type Box = readonly [number, number, number, number, number, number];

export interface BlockPart {
  box: Box;
  top: TileName;
  side: TileName;
}

export type BlockCat = 'shizen' | 'chika' | 'tateru' | 'kurashi' | 'kazari' | 'iro' | 'maze';
/** 道具の種類: つるはし・おの・シャベル・かたな・つりざお・もぐりかぶと */
export type ToolKind = 'tsuru' | 'ono' | 'suki' | 'katana' | 'sao' | 'kabuto';
/** 押すと起きること */
export type UseKind = 'door' | 'sleep' | 'chest' | 'drum' | 'firework' | 'craft' | 'shell' | 'rune';

export interface BlockDef {
  id: number;
  key: string;
  name: string;
  cat: BlockCat;
  /** cube: 1マスまるごと / cross: 花のような十字の板 / parts: 小さな箱の組み合わせ / fence: となりとつながる柵 / liquid: 水とようがん */
  shape: 'cube' | 'cross' | 'parts' | 'fence' | 'liquid';
  top: TileName;
  side: TileName;
  bottom: TileName;
  parts?: BlockPart[];
  /** 箱の上に立てる十字の絵（稲・竹の葉） */
  plant?: { tile: TileName; y: number; h: number };
  /** となりの面を隠すか（光も通さない） */
  opaque: boolean;
  /** 立てる高さ（0 は通り抜けられる） */
  solid: number;
  /** 明るさ 0〜15 */
  light: number;
  /** こわすと手に入る物（省けば自分） */
  drop?: { key: string; n: number };
  /** 下に支えがないと置けない（下をこわすと一緒に取れる） */
  needsGround?: boolean;
  /** 壁の向きに合わせて回す（のれん） */
  autoAxis?: boolean;
  /** こわせない */
  fixed?: boolean;
  /** 壁にも付く（たいまつ・はしご） */
  wall?: boolean;
  /** つかまって上り下りできる */
  climb?: boolean;
  /** 押すと起きること */
  use?: UseKind;
  /** 素手でこわすのにかかる秒数 */
  hard: number;
  /** 合う道具（合えば速い）と、要る道具の段（0 は素手でもよい） */
  by?: ToolKind;
  tier: number;
  /** 持ち物や売り場には出さない（開いたとびら・水など） */
  hidden?: boolean;
}

type Opt = Partial<Omit<BlockDef, 'id' | 'key' | 'name'>>;
const EASY = { hard: 0.7, tier: 0 } as const;

function cube(id: number, key: string, name: string, cat: BlockCat, tile: TileName | [TileName, TileName, TileName], o: Opt = {}): BlockDef {
  const [top, side, bottom] = Array.isArray(tile) ? tile : [tile, tile, tile];
  return { id, key, name, cat, shape: 'cube', top, side, bottom, opaque: true, solid: 1, light: 0, ...EASY, ...o };
}
function cross(id: number, key: string, name: string, tile: TileName, o: Opt = {}): BlockDef {
  return { id, key, name, cat: 'shizen', shape: 'cross', top: tile, side: tile, bottom: tile, opaque: false, solid: 0, light: 0, needsGround: true, hard: 0.15, tier: 0, ...o };
}
function parts(id: number, key: string, name: string, cat: BlockCat, list: BlockPart[], o: Opt = {}): BlockDef {
  const first = list[0];
  return { id, key, name, cat, shape: 'parts', top: first.top, side: first.side, bottom: first.side, parts: list, opaque: false, solid: 1, light: 0, ...EASY, ...o };
}
const rock = (hard: number, tier: number, o: Opt = {}): Opt => ({ hard, tier, by: 'tsuru', ...o });
const wood = (hard: number, o: Opt = {}): Opt => ({ hard, by: 'ono', ...o });
const soil = (hard: number, o: Opt = {}): Opt => ({ hard, by: 'suki', ...o });
const leaf: Opt = { hard: 0.2 };
const slab = (tile: TileName): BlockPart[] => [{ box: [0, 0, 0, 16, 8, 16], top: tile, side: tile }];

export const AIR = 0;

export const BLOCKS: readonly BlockDef[] = [
  // しぜん
  cube(1, 'kusa', 'くさち', 'shizen', ['grass_top', 'grass_side', 'tsuchi'], soil(0.55, { drop: { key: 'tsuchi', n: 1 } })),
  cube(2, 'tsuchi', 'つち', 'shizen', 'tsuchi', soil(0.5)),
  cube(3, 'suna', 'すな', 'shizen', 'suna', soil(0.45)),
  cube(4, 'ishi', 'いし', 'shizen', 'ishi', rock(2.2, 1)),
  cube(5, 'maruta', 'まるた', 'shizen', ['log_top', 'log_side', 'log_top'], wood(1.5)),
  cube(6, 'happa', 'はっぱ', 'shizen', 'happa', leaf),
  cube(23, 'yuki', 'ゆき', 'shizen', ['yuki', 'yuki_side', 'tsuchi'], soil(0.4)),
  cross(24, 'hana', 'はな', 'hana'),
  parts(20, 'take', 'たけ', 'shizen', [{ box: [6, 0, 6, 10, 16, 10], top: 'take', side: 'take' }], { plant: { tile: 'take_ha', y: 0, h: 16 }, needsGround: true }),
  cube(19, 'sakura', 'さくら', 'shizen', 'sakura', leaf),
  cross(34, 'nae', 'なえ', 'nae'),
  cross(35, 'sakura_nae', 'さくらの なえ', 'sakura_nae'),
  cube(27, 'ko_sekitan', 'せきたんの いし', 'shizen', 'ko_sekitan', rock(2.4, 1, { drop: { key: 'sekitan', n: 2 } })),
  cube(28, 'ko_tetsu', 'てつの いし', 'shizen', 'ko_tetsu', rock(2.8, 2, { drop: { key: 'aratetsu', n: 2 } })),
  cube(29, 'ko_kin', 'きんの いし', 'shizen', 'ko_kin', rock(3, 3, { drop: { key: 'arakin', n: 2 } })),
  cube(36, 'ko_nendo', 'ねんどの つち', 'shizen', 'nendo', soil(0.6, { drop: { key: 'nendo', n: 2 } })),
  cube(44, 'iwa', 'かたい いわ', 'shizen', 'iwa', { fixed: true }),
  // ちかの せかい
  { ...cube(47, 'mizu', 'みず', 'shizen', 'mizu', { opaque: false, solid: 0, hard: 0.1 }), shape: 'liquid' },
  { ...cube(48, 'yogan', 'ようがん', 'chika', 'yogan', { opaque: false, solid: 0, light: 15, fixed: true, hidden: true }), shape: 'liquid' },
  cube(49, 'kuroishi', 'くろい いし', 'chika', 'kuroishi', rock(3, 2)),
  cube(50, 'ko_dou', 'どうの いし', 'chika', 'ko_dou', rock(2.6, 1, { drop: { key: 'aradou', n: 2 } })),
  cube(51, 'ko_ruri', 'るりの いし', 'chika', 'ko_ruri', rock(2.8, 2, { drop: { key: 'ruri', n: 3 } })),
  cube(52, 'ko_hisui', 'ひすいの いし', 'chika', 'ko_hisui', rock(3.2, 3, { drop: { key: 'hisui', n: 1 } })),
  cube(53, 'ko_kongou', 'ダイヤの いし', 'chika', 'ko_kongou', rock(3.6, 3, { drop: { key: 'kongou', n: 1 } })),
  cube(54, 'ko_hi', 'ひかりの いし', 'chika', 'ko_hi', rock(3, 3, { drop: { key: 'hikari', n: 3 }, light: 5 })),
  cube(55, 'kokeishi', 'こけの いし', 'chika', 'kokeishi', rock(2.2, 1)),
  cube(56, 'mikage', 'みかげいし', 'chika', 'mikage', rock(2.4, 1)),
  cross(57, 'suishou', 'すいしょう', 'suishou', { cat: 'chika', light: 8, hard: 0.5, needsGround: false }),
  cube(58, 'suishou_b', 'すいしょうの ブロック', 'chika', 'suishou_b', rock(1.8, 2, { light: 6 })),
  cross(59, 'kinoko', 'きのこ', 'kinoko', { cat: 'chika' }),
  cross(60, 'hikari_kinoko', 'ひかる きのこ', 'hikari_kinoko', { cat: 'chika', light: 9 }),
  cube(61, 'kinoko_kasa', 'きのこの かさ', 'chika', 'kinoko_kasa', wood(0.6, { light: 5 })),
  cube(62, 'kinoko_jiku', 'きのこの じく', 'chika', 'kinoko_jiku', wood(0.6)),
  cube(123, 'oni_ishi', 'おにの いし', 'chika', 'oni_ishi', rock(4, 3)),
  // きせつの しぜん
  cube(63, 'momiji', 'もみじ', 'shizen', 'momiji', leaf),
  cross(71, 'momiji_nae', 'もみじの なえ', 'momiji_nae'),
  cube(64, 'koori', 'こおり', 'shizen', 'koori', rock(0.8, 0)),
  cross(65, 'himawari', 'ひまわり', 'himawari'),
  cross(66, 'ajisai', 'あじさい', 'ajisai'),
  cross(67, 'susuki', 'すすき', 'susuki'),
  cross(68, 'kusamura', 'くさ', 'kusamura', { drop: { key: 'happa', n: 1 } }),
  cube(69, 'kabocha', 'かぼちゃ', 'shizen', ['kabocha_top', 'kabocha', 'kabocha_top'], wood(0.6)),
  cube(70, 'suika', 'すいか', 'shizen', ['suika_top', 'suika', 'suika_top'], wood(0.6)),
  // たてる
  cube(7, 'ita', 'いた', 'tateru', 'ita'),
  parts(33, 'ita_han', 'いた（はんぶん）', 'tateru', slab('ita'), { solid: 0.5 }),
  cube(8, 'ishigaki', 'いしがき', 'tateru', 'ishigaki'),
  cube(30, 'ishidatami', 'いしだたみ', 'tateru', ['ishidatami', 'ishi', 'ishi']),
  cube(9, 'kawara', 'かわら', 'tateru', 'kawara'),
  parts(10, 'kawara_han', 'かわら（はんぶん）', 'tateru', slab('kawara'), { solid: 0.5 }),
  cube(11, 'shirakabe', 'しろかべ', 'tateru', 'shirakabe'),
  cube(12, 'shoji', 'しょうじ', 'tateru', ['ita', 'shoji', 'ita']),
  cube(13, 'glass', 'ガラス', 'tateru', 'glass', { opaque: false }),
  cube(14, 'renga', 'れんが', 'tateru', 'renga'),
  cube(21, 'shuiro', 'あかい はしら', 'tateru', 'shu'),
  cube(37, 'tetsu_b', 'てつの ブロック', 'tateru', 'tetsu'),
  cube(22, 'kin_b', 'きんの ブロック', 'tateru', 'kin'),
  { ...parts(25, 'saku', 'さく', 'tateru', [{ box: [6, 0, 6, 10, 16, 10], top: 'ita', side: 'ita' }], { solid: 1.5 }), shape: 'fence' },
  { ...parts(46, 'saku_aka', 'あかい さく', 'tateru', [{ box: [6, 0, 6, 10, 16, 10], top: 'shu', side: 'shu' }], { solid: 1.5 }), shape: 'fence' },
  cube(74, 'takeita', 'たけの かべ', 'tateru', 'takeita'),
  cube(75, 'ishi_renga', 'いしの れんが', 'tateru', 'ishi_renga'),
  cube(76, 'kuro_renga', 'くろい れんが', 'tateru', 'kuro_renga'),
  cube(77, 'namako', 'なまこかべ', 'tateru', 'namako'),
  cube(78, 'hinoki', 'ひのきの いた', 'tateru', 'hinoki'),
  cube(79, 'kuroita', 'くろい いた', 'tateru', 'kuroita'),
  cube(80, 'mikage_m', 'みがいた みかげ', 'tateru', 'mikage_m'),
  cube(81, 'dou_b', 'どうの ブロック', 'tateru', 'dou'),
  cube(82, 'dou_yane', 'みどりの やね', 'tateru', 'dou_yane'),
  cube(83, 'akagawara', 'あかい かわら', 'tateru', 'akagawara'),
  cube(84, 'aogawara', 'あおい かわら', 'tateru', 'aogawara'),
  parts(72, 'akagawara_han', 'あかい かわら（はんぶん）', 'tateru', slab('akagawara'), { solid: 0.5 }),
  parts(73, 'aogawara_han', 'あおい かわら（はんぶん）', 'tateru', slab('aogawara'), { solid: 0.5 }),
  parts(86, 'dou_han', 'みどりの やね（はんぶん）', 'tateru', slab('dou_yane'), { solid: 0.5 }),
  cube(85, 'kayabuki', 'かやぶき', 'tateru', 'kayabuki'),
  cube(87, 'hashira', 'しろい はしら', 'tateru', 'hashira'),
  parts(88, 'hashigo', 'はしご', 'tateru', [{ box: [1, 0, 14, 15, 16, 16], top: 'ita', side: 'hashigo' }], { solid: 0, wall: true, climb: true, hard: 0.3 }),
  parts(89, 'tobira', 'とびら', 'tateru', [{ box: [0, 0, 6, 16, 16, 9], top: 'ita', side: 'tobira' }], { autoAxis: true, use: 'door' }),
  parts(90, 'tobira_ake', 'とびら', 'tateru', [{ box: [0, 0, 0, 3, 16, 16], top: 'ita', side: 'tobira' }], { autoAxis: true, use: 'door', solid: 0, hidden: true, drop: { key: 'tobira', n: 1 } }),
  cube(91, 'mado', 'まど', 'tateru', 'mado', { opaque: false }),
  cube(92, 'glass_aka', 'あかい ガラス', 'tateru', 'glass_aka', { opaque: false }),
  cube(93, 'glass_ao', 'あおい ガラス', 'tateru', 'glass_ao', { opaque: false }),
  cube(94, 'glass_ki', 'きいろい ガラス', 'tateru', 'glass_ki', { opaque: false }),
  cube(95, 'glass_midori', 'みどりの ガラス', 'tateru', 'glass_midori', { opaque: false }),
  // くらし
  parts(17, 'futon', 'ふとん', 'kurashi', [{ box: [1, 0, 0, 15, 4, 16], top: 'futon_top', side: 'futon_side' }], { solid: 0.25, use: 'sleep' }),
  parts(16, 'chochin', 'ちょうちん', 'kurashi', [
    { box: [4, 3, 4, 12, 13, 12], top: 'sumi', side: 'chochin' },
    { box: [5, 13, 5, 11, 15, 11], top: 'sumi', side: 'sumi' },
    { box: [5, 1, 5, 11, 3, 11], top: 'sumi', side: 'sumi' },
    { box: [7, 15, 7, 9, 16, 9], top: 'sumi', side: 'sumi' },
  ], { solid: 0, light: 14 }),
  parts(18, 'tanbo', 'たんぼ', 'kurashi', [{ box: [0, 0, 0, 16, 14, 16], top: 'tanbo', side: 'tsuchi' }], { plant: { tile: 'ine', y: 14, h: 13 }, solid: 0.875 }),
  cube(26, 'ikesu', 'いけす', 'kurashi', ['ikesu', 'ikesu', 'tetsu'], { light: 4 }),
  parts(32, 'noren', 'おみせの のれん', 'kurashi', [
    { box: [0, 13, 6, 16, 16, 10], top: 'ita', side: 'ita' },
    { box: [0, 4, 7, 16, 13, 9], top: 'noren', side: 'noren' },
  ], { solid: 0, autoAxis: true }),
  parts(31, 'hata', 'くにの はた', 'kurashi', [{ box: [7, 0, 7, 9, 32, 9], top: 'kin', side: 'log_side' }], { solid: 0, needsGround: true }),
  cube(15, 'tatami', 'たたみ', 'kurashi', ['tatami', 'tatami', 'ita']),
  cube(38, 'todai', 'とうだいの あかり', 'kurashi', 'todai', { light: 15 }),
  cube(96, 'sagyoudai', 'さぎょうだい', 'kurashi', ['dai_top', 'dai_side', 'ita'], { use: 'craft' }),
  cube(97, 'kamado', 'かまど', 'kurashi', ['kamado_top', 'kamado_side', 'ishi'], { light: 9, use: 'craft' }),
  parts(144, 'nebukuro', 'ねぶくろ', 'kurashi', [{ box: [2, 0, 1, 14, 3, 15], top: 'iro_midori', side: 'iro_midori' }, { box: [3, 3, 2, 13, 5, 6], top: 'iro_shiro', side: 'iro_shiro' }], { solid: 0.2, use: 'sleep' }),
  parts(98, 'taimatsu', 'たいまつ', 'kurashi', [{ box: [7, 0, 7, 9, 9, 9], top: 'ita', side: 'log_side' }, { box: [6, 9, 6, 10, 13, 10], top: 'hi', side: 'hi' }], { solid: 0, light: 14, wall: true, hard: 0.1 }),
  cube(99, 'takara', 'たからばこ', 'chika', ['takara_top', 'takara_side', 'takara_top'], { use: 'chest', light: 6, hidden: true, drop: { key: 'hako', n: 1 } }),
  parts(101, 'andon', 'あんどん', 'kurashi', [{ box: [3, 0, 3, 13, 2, 13], top: 'sumi', side: 'sumi' }, { box: [4, 2, 4, 12, 14, 12], top: 'andon', side: 'andon' }, { box: [3, 14, 3, 13, 15, 13], top: 'sumi', side: 'sumi' }], { solid: 1, light: 13 }),
  parts(113, 'toro', 'いしどうろう', 'kurashi', [
    { box: [3, 0, 3, 13, 3, 13], top: 'mikage', side: 'mikage' }, { box: [6, 3, 6, 10, 7, 10], top: 'mikage', side: 'mikage' },
    { box: [4, 7, 4, 12, 12, 12], top: 'mikage', side: 'andon' }, { box: [2, 12, 2, 14, 14, 14], top: 'mikage', side: 'mikage' }, { box: [6, 14, 6, 10, 16, 10], top: 'mikage', side: 'mikage' },
  ], { solid: 1, light: 12 }),
  cube(102, 'hikari_b', 'ひかりの ブロック', 'kurashi', 'hikari_b', { light: 15 }),
  cube(107, 'furo', 'おふろ', 'kurashi', ['furo', 'hinoki', 'hinoki']),
  cube(103, 'tana', 'ほんだな', 'kurashi', ['ita', 'tana', 'ita']),
  cube(100, 'hako', 'きの はこ', 'kurashi', 'hako'),
  cube(104, 'taru', 'たる', 'kurashi', ['taru_top', 'taru', 'taru_top']),
  cube(105, 'tawara', 'こめだわら', 'kurashi', 'tawara'),
  // かざり
  parts(106, 'taiko', 'たいこ', 'kazari', [{ box: [1, 2, 1, 15, 14, 15], top: 'taiko', side: 'taiko_side' }, { box: [2, 0, 2, 14, 2, 14], top: 'ita', side: 'ita' }], { use: 'drum' }),
  parts(108, 'byobu', 'きんの びょうぶ', 'kazari', [{ box: [0, 0, 7, 16, 16, 9], top: 'kin', side: 'byobu' }], { autoAxis: true, solid: 1 }),
  parts(109, 'koinobori', 'こいのぼり', 'kazari', [{ box: [7, 0, 7, 9, 48, 9], top: 'kin', side: 'log_side' }], { solid: 0, needsGround: true }),
  parts(111, 'kadomatsu', 'かどまつ', 'kazari', [
    { box: [3, 0, 3, 13, 6, 13], top: 'tawara', side: 'tawara' }, { box: [4, 6, 5, 7, 14, 8], top: 'suika_top', side: 'take' },
    { box: [7, 6, 5, 10, 16, 8], top: 'suika_top', side: 'take' }, { box: [9, 6, 8, 12, 12, 11], top: 'suika_top', side: 'take' },
  ], { solid: 1, plant: { tile: 'matsuba', y: 3, h: 9 } }),
  parts(112, 'mochi', 'かがみもち', 'kazari', [
    { box: [2, 0, 2, 14, 3, 14], top: 'ita', side: 'ita' }, { box: [3, 3, 3, 13, 7, 13], top: 'mochi', side: 'mochi' }, { box: [5, 7, 5, 11, 10, 11], top: 'mochi', side: 'mochi' }, { box: [6, 10, 6, 10, 13, 10], top: 'iro_daidai', side: 'iro_daidai' },
  ], { solid: 0.5 }),
  cube(115, 'hanabi', 'はなび', 'kazari', ['hanabi', 'hanabi', 'hako'], { use: 'firework' }),
  cube(114, 'trophy', 'おおおにの しるし', 'kazari', ['kin', 'trophy', 'kin'], { light: 8 }),
  cube(124, 'ruri_b', 'るりの ブロック', 'kazari', 'ruri_b'),
  cube(125, 'hisui_b', 'ひすいの ブロック', 'kazari', 'hisui_b'),
  cube(126, 'kongou_b', 'ダイヤの ブロック', 'kazari', 'kongou_b'),
  // いろ
  cube(39, 'iro_aka', 'あか', 'iro', 'iro_aka'),
  cube(40, 'iro_ao', 'あお', 'iro', 'iro_ao'),
  cube(41, 'iro_ki', 'きいろ', 'iro', 'iro_ki'),
  cube(42, 'iro_midori', 'みどり', 'iro', 'iro_midori'),
  cube(43, 'iro_momo', 'ももいろ', 'iro', 'iro_momo'),
  cube(45, 'iro_kuro', 'くろ', 'iro', 'iro_kuro'),
  cube(117, 'iro_shiro', 'しろ', 'iro', 'iro_shiro'),
  cube(118, 'iro_mizu', 'みずいろ', 'iro', 'iro_mizu'),
  cube(119, 'iro_daidai', 'だいだい', 'iro', 'iro_daidai'),
  cube(120, 'iro_murasaki', 'むらさき', 'iro', 'iro_murasaki'),
  cube(121, 'iro_cha', 'ちゃいろ', 'iro', 'iro_cha'),
  cube(122, 'iro_hai', 'はいいろ', 'iro', 'iro_hai'),
  // しまじま（海の むこうの島で とれる物）
  cube(129, 'kumo', 'くも', 'shizen', 'kumo', { hard: 0.2 }),
  parts(130, 'saboten', 'さぼてん', 'shizen', [{ box: [2, 0, 2, 14, 16, 14], top: 'saboten_top', side: 'saboten' }], { hard: 0.4 }),
  cube(131, 'yashi', 'ヤシの は', 'shizen', 'yashi', leaf),
  parts(132, 'yashi_mi', 'ヤシの み', 'shizen', [{ box: [4, 6, 4, 12, 14, 12], top: 'yashi_mi', side: 'yashi_mi' }], { solid: 0, hard: 0.2 }),
  cross(133, 'sango', 'さんご', 'sango'),
  cube(134, 'kurimu', 'クリーム', 'shizen', ['kurimu', 'kurimu_side', 'choko'], soil(0.4)),
  cube(135, 'choko', 'チョコ', 'shizen', 'choko', rock(0.8, 0)),
  cube(136, 'kukki', 'クッキー', 'shizen', 'kukki', rock(0.8, 0)),
  cube(137, 'ame', 'しましまの アメ', 'shizen', 'ame', wood(0.6)),
  cross(138, 'konpeito', 'こんぺいとう', 'konpeito', { light: 7 }),
  cube(139, 'purin', 'プリン', 'shizen', ['purin_top', 'purin', 'purin'], soil(0.4)),
  parts(140, 'senro', 'せんろ', 'tateru', [
    ...[1, 5, 9, 13].map(x => ({ box: [x, 0, 1, x + 2, 1, 15] as Box, top: 'log_side' as TileName, side: 'log_side' as TileName })),
    { box: [0, 1, 3, 16, 3, 4], top: 'tetsu', side: 'tetsu' }, { box: [0, 1, 12, 16, 3, 13], top: 'tetsu', side: 'tetsu' },
  ], { solid: 0, needsGround: true, autoAxis: true, hard: 0.5, by: 'tsuru' }),
  cube(141, 'yuki_happa', 'ゆきの はっぱ', 'shizen', 'yuki_happa', leaf),
  cube(142, 'sagan', 'さばくの いし', 'shizen', 'sagan', rock(1.8, 1)),
  cube(143, 'magma', 'もえる いし', 'shizen', 'magma', rock(2.6, 2, { light: 8 })),
  // うみの そこ（もぐって とる物と、しんじゅで つくる物）
  cross(145, 'kaisou', 'かいそう', 'kaisou'),
  cube(146, 'sango_b', 'さんごの いし', 'shizen', 'sango_b', rock(1.6, 1)),
  cross(147, 'sango_ao', 'あおい さんご', 'sango_ao'),
  parts(148, 'kurage', 'くらげの あかり', 'kurashi', [
    { box: [3, 7, 3, 13, 13, 13], top: 'kurage', side: 'kurage' }, { box: [5, 13, 5, 11, 15, 11], top: 'kurage', side: 'kurage' },
    { box: [4, 2, 4, 6, 7, 6], top: 'kurage', side: 'kurage' }, { box: [10, 3, 4, 12, 7, 6], top: 'kurage', side: 'kurage' }, { box: [4, 4, 10, 6, 7, 12], top: 'kurage', side: 'kurage' }, { box: [10, 1, 10, 12, 7, 12], top: 'kurage', side: 'kurage' },
  ], { solid: 0, light: 14 }),
  cube(149, 'shinju_b', 'しんじゅの ブロック', 'kazari', 'shinju_b', { light: 7 }),
  cube(151, 'ryu_kawara', 'りゅうぐうの かわら', 'tateru', 'ryu_kawara'),
  // 海の底にだけある貝（押すと ひらく）。島には置けない
  parts(150, 'kai', 'しんじゅがい', 'shizen', [
    { box: [1, 0, 1, 15, 4, 15], top: 'kai_uchi', side: 'kai' }, { box: [1, 4, 0, 15, 13, 3], top: 'kai', side: 'kai' },
    { box: [6, 4, 7, 10, 8, 11], top: 'shinju_b', side: 'shinju_b' },
  ], { light: 12, use: 'shell', fixed: true, hidden: true }),
  // むげんの あな にだけある物（島には置けない）
  cross(127, 'hoshi_ishi', 'ほしいし', 'hoshi_ishi', { cat: 'chika', light: 11, hard: 2.6, hidden: true, drop: { key: 'kakera', n: 1 } }),
  cube(128, 'fuin', 'ふういん', 'chika', 'fuin', { light: 7, fixed: true, hidden: true }),
  // いせきの仕掛け。持ち帰った石は自分の島の明かりにもなる
  cube(152, 'sun_stone', 'たいようの いし', 'kazari', 'sun_stone', { light: 13, use: 'rune' }),
  cube(153, 'moon_stone', 'つきの いし', 'kazari', 'moon_stone', { light: 13, use: 'rune' }),
  cube(154, 'star_stone', 'ほしの いし', 'kazari', 'star_stone', { light: 13, use: 'rune' }),
  cube(155, 'cracked', 'ひびわれた いわ', 'chika', 'cracked', { hidden: true, hard: 0.4, drop: { key: 'ishi', n: 1 } }),
  // まぜまぜ
  ...Array.from({ length: MIX_SLOTS }, (_, k) => cube(MIX_FIRST + k, mixKey(k), 'まぜブロック', 'maze', mixKey(k) as MixTile, { light: k < MIX_GLOW ? 13 : 0, hard: 0.6 })),
];
/** いまの島の まぜブロックの名前（番号の所ごと。空きは ''）。mix.ts が入れる */
export const MIX_NAMES: string[] = Array<string>(MIX_SLOTS).fill('');

/** 番号 → ブロック（空気と欠番は undefined） */
export const BLOCK_BY_ID: readonly (BlockDef | undefined)[] = (() => {
  const a: (BlockDef | undefined)[] = [];
  for (const b of BLOCKS) a[b.id] = b;
  return a;
})();
export const BLOCK_BY_KEY: ReadonlyMap<string, BlockDef> = new Map(BLOCKS.map(b => [b.key, b]));

/** 名前からブロックの番号（無い名前は投げる。設計図と地形の書き間違いを早く見つけるため） */
export function bid(key: string): number {
  if (key === 'air') return AIR;
  const b = BLOCK_BY_KEY.get(key);
  if (!b) throw new Error(`知らないブロック: ${key}`);
  return b.id;
}

/** 置けない素材（ブロックを作る元） */
export const MATERIALS = [
  { key: 'kakera', name: 'ほしの かけら' },
  { key: 'daiku', name: 'だいくさん' },
  { key: 'nendo', name: 'ねんど' },
  { key: 'sekitan', name: 'せきたん' },
  { key: 'aradou', name: 'どうの つぶ' },
  { key: 'aratetsu', name: 'てつの つぶ' },
  { key: 'arakin', name: 'きんの つぶ' },
  { key: 'dou', name: 'どう' },
  { key: 'tetsu', name: 'てつ' },
  { key: 'kin', name: 'きん' },
  { key: 'ruri', name: 'るり' },
  { key: 'hisui', name: 'ひすい' },
  { key: 'kongou', name: 'ダイヤ' },
  { key: 'hikari', name: 'ひかりの こな' },
  { key: 'nuno', name: 'ぬの' },
  { key: 'kami', name: 'かみ' },
  { key: 'tsuno', name: 'おにの つの' },
  { key: 'sakana', name: 'さかな' },
  { key: 'kome', name: 'おこめ' },
  { key: 'tamago', name: 'たまご' },
  { key: 'gyunyu', name: 'ぎゅうにゅう' },
  { key: 'esa_hikari', name: 'ひかる えさ' },
  { key: 'esa_niji', name: 'にじの えさ' },
  { key: 'shinju', name: 'しんじゅ' },
  { key: 'fune', name: 'ふね' },
] as const;
export type MaterialKey = (typeof MATERIALS)[number]['key'];

/** 食べると、げんき（ハート）がもどる物 */
export const FOODS: readonly { key: string; name: string; heal: number }[] = [
  { key: 'onigiri', name: 'おにぎり', heal: 3 },
  { key: 'niku', name: 'ほねつきにく', heal: 4 },
  { key: 'yakizakana', name: 'やきざかな', heal: 4 },
  { key: 'kinokojiru', name: 'きのこじる', heal: 5 },
  { key: 'tamagoyaki', name: 'たまごやき', heal: 4 },
  { key: 'dango', name: 'おだんご', heal: 10 },
];
export const FOOD_BY_KEY: ReadonlyMap<string, { key: string; name: string; heal: number }> = new Map(FOODS.map(f => [f.key, f]));

/** 道具。段が上がるほど速く、かたい物もこわせる。いちばん良い物が勝手に使われる（減らない） */
export const TIERS = ['', 'きの', 'いしの', 'てつの', 'ダイヤの'] as const;
export const TOOL_NAMES: Record<ToolKind, string> = { tsuru: 'つるはし', ono: 'おの', suki: 'シャベル', katana: 'かたな', sao: 'つりざお', kabuto: 'もぐりかぶと' };
export const TOP_TIER = TIERS.length - 1;
export const TOOL_KINDS = Object.keys(TOOL_NAMES) as ToolKind[];
export const toolKey = (k: ToolKind, tier: number): string => `${k}${tier}`;
const TOOLS = TOOL_KINDS.flatMap(k => [1, 2, 3, 4].map(t => ({ key: toolKey(k, t), name: `${TIERS[t]} ${TOOL_NAMES[k]}` })));
export const TOOL_KEYS: ReadonlySet<string> = new Set(TOOLS.map(t => t.key));

const ITEM_NAME: ReadonlyMap<string, string> = new Map([...MATERIALS, ...FOODS, ...TOOLS].map(m => [m.key, m.name]));

/** 持ち物の名前（ブロック・素材・道具・食べ物） */
export function itemName(key: string): string {
  const b = BLOCK_BY_KEY.get(key);
  if (b?.cat === 'maze') return MIX_NAMES[b.id - MIX_FIRST] || b.name;
  return BLOCK_BY_KEY.get(key)?.name ?? ITEM_NAME.get(key) ?? key;
}
export function isItemKey(key: string): boolean {
  return BLOCK_BY_KEY.has(key) || ITEM_NAME.has(key);
}

/** 持ち物。無い物はキーが無い */
export type Items = Record<string, number>;

/** 作る所: 手・さぎょうだい・かまど（島のどこかに置いてあれば使える） */
export type Station = 'te' | 'dai' | 'kama';

export interface Recipe {
  out: string;
  n: number;
  in: Items;
  at: Station;
  /** ひらめきで開く作り方の組（無ければはじめから） */
  gate?: string;
}

const r = (out: string, n: number, input: Items, at: Station = 'te', gate?: string): Recipe => ({ out, n, in: input, at, gate });
const TOOL_STUFF = ['', 'ita', 'ishi', 'tetsu', 'kongou'] as const;
const TOOL_N: Record<ToolKind, number> = { tsuru: 3, ono: 3, suki: 1, katana: 2, sao: 2, kabuto: 4 };

/** つくりかた。上から順に画面へ並ぶ */
export const RECIPES: readonly Recipe[] = [
  // はじめの道具
  r('ita', 4, { maruta: 1 }),
  r('sagyoudai', 1, { ita: 4 }),
  r('taimatsu', 4, { ita: 1, sekitan: 1 }),
  r('kami', 3, { take: 3 }),
  r('kamado', 1, { ishi: 8 }, 'dai'),
  ...[1, 2, 3, 4].flatMap(t => TOOL_KINDS.map(k => r(toolKey(k, t), 1, t === 1 ? { ita: TOOL_N[k] + 1 } : { [TOOL_STUFF[t]]: TOOL_N[k], ita: 1 }, 'dai'))),
  // つりの えさ（ほりだした石で、ひかる魚を よぶ）
  r('esa_hikari', 3, { hikari: 1, kome: 1 }),
  r('esa_niji', 2, { ruri: 1, hisui: 1, kongou: 1 }, 'dai'),
  // うみへ でる物
  r('fune', 1, { ita: 8, nuno: 2 }, 'dai'),
  r('kurage', 2, { shinju: 1, glass: 1 }, 'dai'),
  r('shinju_b', 1, { shinju: 3 }),
  r('ryu_kawara', 6, { nendo: 2, shinju: 1 }, 'kama'),
  // かまど
  r('mizu', 4, { koori: 1 }, 'kama'),
  r('dou', 2, { aradou: 2, sekitan: 1 }, 'kama'),
  r('tetsu', 2, { aratetsu: 2, sekitan: 1 }, 'kama'),
  r('kin', 2, { arakin: 2, sekitan: 1 }, 'kama'),
  // たべもの
  r('onigiri', 2, { kome: 2 }),
  r('yakizakana', 1, { sakana: 1 }, 'kama'),
  r('tamagoyaki', 1, { tamago: 2 }, 'kama'),
  r('kinokojiru', 1, { kinoko: 2 }, 'kama'),
  r('dango', 2, { kome: 3, gyunyu: 1 }, 'dai'),
  // くらし
  r('nebukuro', 1, { nuno: 1, happa: 2 }),
  r('futon', 1, { ita: 1, nuno: 1 }),
  r('chochin', 2, { kami: 1, sekitan: 1 }),
  r('tanbo', 2, { tsuchi: 2, happa: 1 }),
  r('noren', 1, { ita: 1, nuno: 1 }),
  r('ikesu', 1, { glass: 1, tetsu: 1, sakana: 2 }, 'dai'),
  r('andon', 1, { kami: 1, ita: 1, sekitan: 1 }, 'dai'),
  r('toro', 1, { mikage: 2, sekitan: 1 }, 'dai'),
  r('hashigo', 3, { ita: 2 }),
  r('tobira', 2, { ita: 2 }),
  r('mado', 2, { ita: 1, glass: 1 }, 'dai'),
  r('hako', 1, { ita: 3 }, 'dai'),
  r('taru', 1, { ita: 3 }, 'dai'),
  r('tana', 1, { ita: 2, kami: 1 }, 'dai'),
  r('tawara', 1, { kome: 4 }),
  r('furo', 1, { hinoki: 2, mizu: 1 }, 'dai'),
  // たてる
  r('ishigaki', 4, { ishi: 3 }),
  r('ishidatami', 4, { ishi: 2, suna: 1 }),
  r('ishi_renga', 4, { ishi: 4 }, 'dai'),
  r('kawara', 4, { nendo: 2 }, 'kama'),
  r('kawara_han', 2, { kawara: 1 }),
  r('shirakabe', 4, { suna: 2, nendo: 1 }),
  r('namako', 4, { shirakabe: 2, kawara: 1 }, 'dai'),
  r('shoji', 2, { ita: 1, kami: 1 }),
  r('tatami', 4, { happa: 3, nuno: 1 }),
  r('glass', 4, { suna: 3, sekitan: 1 }, 'kama'),
  r('renga', 4, { nendo: 2, sekitan: 1 }, 'kama'),
  r('shuiro', 4, { maruta: 1, nendo: 1 }),
  r('hashira', 4, { maruta: 1, suna: 1 }),
  r('hinoki', 4, { maruta: 1, suna: 1 }, 'dai'),
  r('kuroita', 4, { ita: 3, sekitan: 1 }, 'dai'),
  r('takeita', 4, { take: 2 }),
  r('kayabuki', 4, { happa: 4 }),
  r('saku', 4, { ita: 2 }),
  r('saku_aka', 4, { shuiro: 2 }),
  r('ita_han', 2, { ita: 1 }),
  r('hata', 1, { maruta: 1, nuno: 1 }),
  r('tetsu_b', 1, { tetsu: 2 }),
  r('dou_b', 1, { dou: 2 }),
  r('dou_yane', 4, { dou: 1, nendo: 1 }, 'kama'),
  r('dou_han', 2, { dou_yane: 1 }),
  r('todai', 1, { tetsu: 1, glass: 1, sekitan: 1 }),
  r('kin_b', 1, { kin: 2 }),
  r('mikage_m', 4, { mikage: 4 }, 'dai'),
  r('kuro_renga', 4, { kuroishi: 4 }, 'dai'),
  r('hikari_b', 1, { hikari: 2, glass: 1 }, 'dai'),
  r('senro', 8, { tetsu: 1, ita: 2 }, 'dai'),
  // しぜん
  r('nae', 1, { happa: 3 }),
  r('sakura_nae', 1, { nae: 1, hana: 1 }),
  r('momiji_nae', 1, { nae: 1, susuki: 1 }),
  // いろの かわら
  r('akagawara', 4, { nendo: 2, tetsu: 1 }, 'kama', 'kawara'),
  r('akagawara_han', 2, { akagawara: 1 }, 'te', 'kawara'),
  r('aogawara', 4, { nendo: 2, ruri: 1 }, 'kama', 'kawara'),
  r('aogawara_han', 2, { aogawara: 1 }, 'te', 'kawara'),
  // いろ
  ...['aka', 'ao', 'ki', 'midori', 'momo', 'kuro'].map(c => r(`iro_${c}`, 4, { nuno: 1, nendo: 1 })),
  ...['shiro', 'mizu', 'daidai', 'murasaki', 'cha', 'hai'].map(c => r(`iro_${c}`, 4, { nuno: 1, nendo: 1 }, 'te', 'iro')),
  ...['aka', 'ao', 'ki', 'midori'].map(c => r(`glass_${c}`, 4, { glass: 4, ruri: 1 }, 'dai', 'irogarasu')),
  // かざり
  r('taiko', 1, { ita: 4, nuno: 1 }, 'dai', 'matsuri'),
  r('koinobori', 1, { maruta: 1, nuno: 3 }, 'dai', 'matsuri'),
  r('hanabi', 2, { sekitan: 2, kami: 1, hikari: 1 }, 'dai', 'matsuri'),
  r('kadomatsu', 1, { take: 3, happa: 2 }, 'te', 'shougatsu'),
  r('mochi', 1, { kome: 4, ita: 1 }, 'te', 'shougatsu'),
  r('byobu', 1, { kin: 1, kami: 2 }, 'dai', 'shougatsu'),
  r('ruri_b', 1, { ruri: 4 }, 'te', 'houseki'),
  r('hisui_b', 1, { hisui: 2 }, 'te', 'houseki'),
  r('kongou_b', 1, { kongou: 2 }, 'te', 'houseki'),
];
export const RECIPE_BY_OUT: ReadonlyMap<string, Recipe> = new Map(RECIPES.map(q => [q.out, q]));

/** いま持っている、その種類のいちばん良い道具の段（無ければ 0） */
export function bestTier(items: Items, kind: ToolKind): number {
  for (let t = TOP_TIER; t > 0; t--) if ((items[toolKey(kind, t)] ?? 0) > 0) return t;
  return 0;
}
const SPEED = [1, 2, 3.2, 5, 8] as const;
/** こわすのにかかる秒数（道具の段が足りなければ null） */
export function digTime(def: BlockDef, items: Items, boost: (kind: ToolKind) => number = () => 1): number | null {
  if (def.fixed) return null;
  const t = def.by ? bestTier(items, def.by) : 0;
  if (def.tier > t) return null;
  return Math.max(0.12, def.hard / SPEED[t] / (def.by && t > 0 ? boost(def.by) : 1));
}

export function countOf(items: Items, key: string): number {
  return items[key] ?? 0;
}

/** 足し引き（0 になった物は消す）。元は変えない */
export function addItems(a: Items, b: Items, mul = 1): Items {
  const out: Items = { ...a };
  for (const [k, n] of Object.entries(b)) {
    const v = (out[k] ?? 0) + n * mul;
    if (v > 0) out[k] = v;
    else delete out[k];
  }
  return out;
}

export interface CraftPlan {
  /** 作れるか */
  ok: boolean;
  /** 作って取り出した後の持ち物（ok のときだけ意味がある） */
  items: Items;
  /** 足りない素材（いちばん元の物で数える） */
  missing: Items;
}

/**
 * want をそろえて取り出す。足りないブロックは、持っている素材から途中の物も作りながらそろえる
 * （しょうじ ← いた ← まるた のように。子どもに順番を考えさせない）。
 */
export function planCraft(have: Items, want: Items, can: (r: Recipe) => boolean = () => true): CraftPlan {
  const items: Items = { ...have };
  const missing: Items = {};
  const take = (key: string, n: number, depth: number): void => {
    const own = Math.min(items[key] ?? 0, n);
    if (own > 0) items[key] -= own;
    const lack = n - own;
    if (lack <= 0) return;
    const r = RECIPE_BY_OUT.get(key);
    if (!r || depth > 6 || !can(r)) {
      missing[key] = (missing[key] ?? 0) + lack;
      return;
    }
    const times = Math.ceil(lack / r.n);
    for (const [k, m] of Object.entries(r.in)) take(k, m * times, depth + 1);
    items[key] = (items[key] ?? 0) + times * r.n - lack;
  };
  for (const [k, n] of Object.entries(want)) if (n > 0) take(k, n, 0);
  for (const k of Object.keys(items)) if (items[k] <= 0) delete items[k];
  return { ok: Object.keys(missing).length === 0, items, missing };
}

/** レシピを times 回つくる。途中の物も一緒に作る。できなければ null */
export function craft(have: Items, out: string, times: number, can: (r: Recipe) => boolean = () => true): Items | null {
  const r = RECIPE_BY_OUT.get(out);
  if (!r || times < 1 || !can(r)) return null;
  const want: Items = {};
  for (const [k, n] of Object.entries(r.in)) want[k] = n * times;
  const plan = planCraft(have, want, can);
  return plan.ok ? addItems(plan.items, { [out]: r.n * times }) : null;
}

/** 何回つくれるか（上限つき） */
export function maxCraft(have: Items, out: string, cap = 16, can: (r: Recipe) => boolean = () => true): number {
  let n = 0;
  while (n < cap && craft(have, out, n + 1, can)) n++;
  return n;
}
