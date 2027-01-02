// 島の地形とは別に、一度だけ施工する地下の枝道。座標は島の種だけから再現する。
// 地上の建物、既に掘った所、未開封の古い宝には手を付けない。
import { mulberry32 } from '../../utils/random';
import { AIR, BLOCK_BY_ID, bid } from './blocks';
import type { Change } from './blueprints';
import type { AnimalKind, YokaiKind } from './creatures';
import type { Land } from './sea';
import { H, idx } from './world';
import type { World } from './world';

type Pos = [number, number, number];
type Event = 'bridge' | 'rescue' | 'bloom' | 'mine' | 'guard';
type Region = {
  tile: string; ore: string; animal: AnimalKind; foes: [YokaiKind, YokaiKind, YokaiKind];
  sites: [string, Event][];
};
function region(tile: string, ore: string, animal: AnimalKind, foes: Region['foes'], ...sites: Region['sites']): Region {
  return { tile, ore, animal, foes, sites };
}
export const REGIONS: Record<Land['kind'], Region> = {
  home: region('ruri_b', 'ko_ruri', 'usagi', ['kasa','chochin','oni'],
    ['みずうみの さんばし','bridge'], ['ほたるの はなばたけ','bloom'], ['こおった うさぎ','rescue'], ['おにの ぶきこ','guard']),
  minami: region('sango_b', 'ko_dou', 'kani', ['kappa','chochin','kasa'],
    ['かにの おり','rescue'], ['しずんだ ふね','bridge'], ['かいぞくの きんこ','mine']),
  okashi: region('ame', 'choko', 'usagi', ['chochin','hitodama','kasa'],
    ['こんぺいとうの にわ','bloom'], ['チョコの かべ','mine'], ['プリンの ばんにん','guard']),
  yuki: region('koori', 'ko_ruri', 'pengin', ['oni_ao','kasa','hitodama'],
    ['まいごの ペンギン','rescue'], ['つららの たに','bridge'], ['こおりの かいぶつ','guard']),
  sabaku: region('sagan', 'ko_kin', 'usagi', ['nurikabe','oni','kasa'],
    ['おうの ひほう','mine'], ['ちかの オアシス','bloom'], ['すなあらしの もん','guard']),
  kinoko: region('kinoko_kasa', 'ko_hisui', 'tanuki', ['hitodama','kappa','chochin'],
    ['きのこの たね','bloom'], ['たぬきの かくれが','rescue'], ['きのこの はし','bridge']),
  momiji: region('akagawara', 'ko_dou', 'shika', ['chochin','oni','nurikabe'],
    ['しかの たすけごえ','rescue'], ['あきの ちかていえん','bloom'], ['やしきの おくざしき','mine']),
  suishou: region('suishou_b', 'ko_kongou', 'usagi', ['hitodama','oni_ao','nurikabe'],
    ['ほうせきの ほらあな','mine'], ['ひかる けっしょう','bloom'], ['かがみの たに','bridge']),
  kazan: region('magma', 'ko_hi', 'kani', ['oni','hitodama','nurikabe'],
    ['ようがんの たに','bridge'], ['ひの たまの す','guard'], ['ほのおの こうせき','mine']),
  sora: region('kumo', 'ko_ruri', 'tori', ['kasa','hitodama','oni_ao'],
    ['くもの とりかご','rescue'], ['なないろの はし','bridge'], ['あまのがわ','bloom']),
  sakura: region('sakura', 'ko_hisui', 'usagi', ['oni','kasa','kappa'],
    ['よざくらの つぼみ','bloom'], ['はなの まもりびと','guard'], ['うさぎの はなみ','rescue']),
  iseki: region('hisui_b', 'ko_kin', 'tanuki', ['nurikabe','hitodama','oni_ao'],
    ['とまった すいろ','bridge'], ['こだいの いしぶみ','mine'], ['ときの ばんにん','guard']),
  mori: region('kokeishi', 'ko_hisui', 'shika', ['kappa','nurikabe','chochin'],
    ['しかの ぬけみち','rescue'], ['せかいじゅの め','bloom'], ['ねっこの とりで','guard']),
};

export const EVENTS = {
  bridge: ['はしを かけよう', 'はしが かかった！'],
  rescue: ['おりを あけよう', 'たすけだした！'],
  bloom: ['ねむる にわを おこそう', 'にわが めざめた！'],
  mine: ['ひびを ほって すすもう', 'ひほうを はっけん！'],
  guard: ['ばんにんの ねぐらへ', 'ひみつの すを はっけん！'],
} as const;

export interface Cavern {
  name: string; event: Event; at: Pos; from: Pos; dir: [number, number]; bend: number; radius: number;
}
export const caveKey = (l: Land) => `caverns:${l.id}`;
export function caverns(l: Land): Cavern[] {
  const region = REGIONS[l.kind];
  const rnd = mulberry32(l.seed ^ 0x5c1a79);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const out: Cavern[] = [];
  const room = (k: number, from: Pos, at: Pos, dx: number, dz: number) => {
    const [name, event] = region.sites[k];
    out.push({ name, event, at, from, dir: [dx,dz], bend: int(-4, 4), radius: int(6, 7) });
  };
  if (l.kind === 'home') {
    room(0, [28,27,30], [int(9,12),22,int(25,33)], -1,0);
    room(1, [26,19,62], [int(9,11),15,int(56,67)], -1,0);
    room(2, [64,13,72], [int(83,86),10,int(65,74)], 1,0);
    room(3, [51,6,37], [int(46,56),5,int(12,16)], 0,-1);
  } else {
    const hub: Pos = [38,22,55];
    const west: Pos = [int(13,18),int(16,19),int(49,60)];
    const north: Pos = [int(33,43),int(12,16),int(23,30)];
    const east: Pos = [int(64,74),int(7,11),int(30,46)];
    const order = [0,1,2];
    for (let k = 2; k > 0; k--) {
      const j = int(0, k);
      [order[j], order[k]] = [order[k], order[j]];
    }
    room(order[0], hub, west, -1,0);
    room(order[1], rnd() < 0.5 ? west : hub, north, 0,-1);
    room(order[2], rnd() < 0.5 ? north : hub, east, 1,0);
  }
  return out;
}

/** 部屋の奥を正面として、左右と高さと奥行きで置く */
export function local(c: Cavern, side: number, up: number, forward: number): Pos {
  const [x,y,z] = c.at;
  const [dx,dz] = c.dir;
  return [x + forward * dx - side * dz, y + up, z + forward * dz + side * dx];
}

export function carveCaverns(l: Land, w: World, base: World): void {
  const rooms = caverns(l);
  const { tile, ore } = REGIONS[l.kind];
  const lava = bid('yogan'), chest = bid('takara');
  const untouched = (i: number) => w[i] === base[i] && (w[i] === lava || !BLOCK_BY_ID[w[i]]?.fixed) && w[i] !== chest;
  const put = (x: number, y: number, z: number, b: number) => {
    const i = idx(x,y,z);
    if (untouched(i)) work[i] = b;
  };
  const work = w.slice();
  const floor = bid(l.kind === 'kazan' ? 'kuroishi' : l.kind === 'yuki' ? 'yuki' : l.kind === 'okashi' ? 'kukki' : 'mikage');
  const glow = bid('hikari_b');
  const trim = bid(tile);
  const treads = new Map<number, number>();
  for (const c of rooms) {
    const [x,y,z] = c.from;
    const [a,b,d] = c.at;
    const length = Math.hypot(a-x,d-z);
    const n = Math.ceil(length * 3);
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const bend = c.bend * Math.sin(t * Math.PI);
      const cx = Math.round(x + (a-x)*t - (d-z)*bend/length);
      const cz = Math.round(z + (d-z)*t + (a-x)*bend/length);
      const flat = Math.min(7, length/3);
      const h = Math.round(y + (b-y) * Math.max(0, Math.min(1, (length*t-flat)/(length-2*flat))));
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        for (let u = 0; u < 4; u++) put(cx+dx,h+u,cz+dz,AIR);
        // 重なる坂の足元は低いほうにそろえる
        const col = idx(cx+dx,0,cz+dz);
        treads.set(col, Math.min(h, treads.get(col) ?? h));
      }
    }
  }
  for (const [col,h] of treads) {
    const i = col+h-1;
    if (untouched(i))
      work[i] = (Math.floor(col/H) % 7 === 0) ? glow : floor;
  }
  for (const c of rooms) {
    const set = (a: number, h: number, f: number, id: number) => put(...local(c,a,h,f),id);
    const r = c.radius;
    for (let a = -r; a <= r; a++) for (let f = -r; f <= r; f++) {
      const dist = Math.hypot(a,f);
      if (dist > r + 0.3) continue;
      const high = 8 - Math.floor(4 * (dist/r) ** 2);
      set(a,-1,f,dist > r-1 || Math.abs(a) === 2 ? trim : floor);
      for (let h = 0; h < high; h++) set(a,h,f,AIR);
      if ((a*a + f*f) % 13 === 0) set(a,high,f,glow);
      else if ((a*3 + f*5) % 7 === 0) set(a,high,f,bid(ore));
    }
    for (const s of [-1,1]) for (const f of [-3,3]) {
      for (let h = 0; h < 5; h++) set(s*4,h,f,h === 3 ? glow : h === 1 ? bid(ore) : trim);
    }
    if (c.event === 'bridge') {
      for (let a = -4; a <= 4; a++) for (let f = 1; f <= 4; f++) {
        set(a,-1,f,bid(l.kind === 'kazan' ? 'yogan' : 'mizu'));
        set(a,-2,f,floor);
      }
    } else if (c.event === 'rescue') {
      for (let a = -1; a <= 1; a++) for (let f = 2; f <= 4; f++) {
        if (a || f !== 3) for (let h = 0; h < 2; h++) set(a,h,f,bid('glass_ao'));
        set(a,2,f,trim);
      }
    } else if (c.event === 'mine') {
      for (let a = -2; a <= 2; a++) for (let f = -2; f <= 2; f++) {
        if (Math.max(Math.abs(a),Math.abs(f)) === 2) for (let h = 0; h < 3; h++) set(a,h,f,bid(a && f ? ore : 'cracked'));
        set(a,3,f,trim);
      }
    }
    set(0,-1,0,glow);
    set(0,0,5,bid('takara'));
  }
  w.set(work);
}

/** ホタルを見つけたときの仕掛け。後で建てた物を上書きしない */
export function awaken(l: Land, c: Cavern, w: World): Change[] {
  const changes: Change[] = [];
  const set = (a: number, h: number, f: number, from: number, to: string) => {
    const i = idx(...local(c,a,h,f));
    if (w[i] === from) changes.push({ i, from, to: bid(to) });
  };
  const tile = REGIONS[l.kind].tile;
  if (c.event === 'bridge') {
    const fluid = bid(l.kind === 'kazan' ? 'yogan' : 'mizu');
    for (let a = -1; a <= 1; a++) for (let f = 1; f <= 4; f++)
      set(a,-1,f,fluid,l.kind === 'sora' ? ['iro_aka','iro_ki','iro_midori','iro_ao'][f-1] : a ? tile : 'hikari_b');
  } else if (c.event === 'rescue') {
    for (let a = -1; a <= 1; a++) for (let h = 0; h < 2; h++) set(a,h,2,bid('glass_ao'),'air');
  } else if (c.event === 'bloom') {
    const flower = l.kind === 'okashi' ? 'konpeito' : l.kind === 'suishou' ? 'suishou' : l.kind === 'kinoko' ? 'hikari_kinoko' : 'hana';
    for (const s of [-1,1]) {
      for (let h = 0; h < 4; h++) set(s*3,h,0,AIR,l.kind === 'kinoko' ? 'kinoko_jiku' : 'maruta');
      for (let a = -2; a <= 2; a++) for (let f = -2; f <= 2; f++) {
        if (Math.abs(a)+Math.abs(f) <= 3) set(s*3+a,4,f,AIR,l.kind === 'mori' ? 'happa' : l.kind === 'momiji' ? 'momiji' : tile);
      }
      for (let f = -4; f <= 4; f++) set(s*2,0,f,AIR,flower);
    }
  } else if (c.event === 'mine') {
    for (let a = -2; a <= 2; a++) for (let h = 0; h < 3; h++) set(a,h,2,bid('cracked'),'air');
  }
  return changes;
}
