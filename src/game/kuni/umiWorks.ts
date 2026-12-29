// くにづくり: うみの なかま。うみの そこへ 深くもぐるほど ひらく（Blueprint.deep = 着いたことのある ふかさ）。
// りゅうぐうじょうは、海の底（umi.ts の りゅうぐう）にも同じ形で建っている。
import { Plan } from './plan';
import type { Cell } from './plan';
import type { Blueprint } from './blueprints';

/** さんごの にわ: いわの門と、くらげの あかり */
function sangoen(): Cell[] {
  const p = new Plan();
  p.fill(-4, 4, 0, 0, -3, 3, 'suna');
  p.ring(-4, 4, 0, 0, -3, 3, 'sango_b');
  for (const [x, z] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) { p.set(x, 1, z, 'sango_b'); p.set(x, 2, z, 'kurage'); }
  // いわの門
  for (const [x, y] of [[-2, 1], [-2, 2], [-3, 1], [2, 1], [2, 2], [3, 1], [-2, 3], [2, 3], [-1, 4], [0, 4], [1, 4]]) p.set(x, y, -1, 'sango_b');
  p.set(0, 5, -1, 'shinju_b');
  p.set(0, 3, -1, 'kurage');
  for (const [x, z, h, k] of [[-3, 1, 2, 'iro_momo'], [3, 1, 3, 'iro_daidai'], [3, -2, 2, 'iro_murasaki']] as const) {
    p.fill(x, x, 1, h, z, z, k);
    p.set(x, h + 1, z, 'sango_ao');
  }
  p.set(-2, 1, 1, 'sango');
  p.set(2, 1, 2, 'sango');
  p.set(-3, 1, -2, 'kaisou');
  p.set(-1, 1, -2, 'kaisou');
  p.set(1, 1, -2, 'sango_ao');
  p.set(-1, 1, 2, 'sango_ao');
  return p.done();
}

/** きいろい せんすいかん: 海に半分うかぶ（y の 0 が海面） */
function sensuikan(): Cell[] {
  const p = new Plan();
  const body = (x: number, y: number, z: number): boolean => (x / 9.4) ** 2 + ((y + 0.4) / 3.3) ** 2 + (z / 3.3) ** 2 <= 1;
  p.shape(-9, 9, -4, 3, -3, 3, (x, y, z) => (body(x, y, z) ? (y < -1 ? 'iro_daidai' : 'iro_ki') : null));
  // まるい まど
  for (const x of [-5, -2, 1, 4]) for (const s of [-1, 1]) {
    const z = [3, 2].find(q => body(x, 0, q)) ?? 2;
    p.set(x, 0, z * s, 'glass_ao');
  }
  // しれいとう と せんぼうきょう
  p.ring(-1, 2, 3, 4, -1, 1, 'iro_ki');
  p.fill(0, 1, 3, 3, 0, 0, 'air');
  p.fill(-1, 2, 5, 5, -1, 1, 'iro_daidai');
  p.set(2, 4, 0, 'glass_ao');
  p.fill(0, 0, 6, 8, 0, 0, 'tetsu_b');
  p.set(1, 8, 0, 'glass_ao');
  // スクリューと かじ
  for (const [y, z] of [[1, 0], [-2, 0], [-1, 1], [0, -1]]) p.set(-10, y, z, 'dou_b');
  p.set(-10, 0, 0, 'kin_b');
  p.fill(-9, -8, 2, 3, 0, 0, 'iro_daidai');
  // あかり
  p.set(9, 0, 0, 'todai');
  return p.done();
}

/** りゅうぐうじょう: 赤い はしら・みどりの かわら・しんじゅ */
export function ryuguju(): Cell[] {
  const p = new Plan();
  const [X, Z] = [9, 7];
  p.fill(-X, X, 1, 18, -Z, Z, 'air');
  p.fill(-X, X, 0, 0, -Z, Z, 'mikage_m');
  p.ring(-X, X, 0, 0, -Z, Z, 'shinju_b');
  p.fill(-1, 1, 0, 0, 3, Z, 'iro_aka');
  // 1かい: まわりを はしらで かこみ、うしろと よこは かべ
  const [A, B0, B1] = [6, -5, 2];
  p.fill(-A, A, 1, 1, B0, B1, 'hinoki');
  p.ring(-A, A, 2, 5, B0, B1, 'shirakabe');
  p.fill(-A + 1, A - 1, 2, 5, B0 + 1, B1 - 1, 'air');
  p.ring(-A, A, 5, 5, B0, B1, 'shuiro');
  for (const x of [-A, -3, 3, A]) for (const z of [B0, B1]) p.fill(x, x, 1, 5, z, z, 'shuiro');
  for (const z of [-2]) for (const x of [-A, A]) p.fill(x, x, 1, 5, z, z, 'shuiro');
  for (const x of [-5, -4, 4, 5]) for (const y of [3, 4]) { p.set(x, y, B1, 'glass_ao'); p.set(x, y, B0, 'glass_ao'); }
  for (const z of [-4, -3, -1, 0]) for (const x of [-A, A]) for (const y of [3, 4]) p.set(x, y, z, 'glass_midori');
  p.fill(-2, 2, 2, 4, B1, B1, 'air');
  p.fill(-1, 1, 1, 1, B1 + 1, B1 + 1, 'ita_han');
  // おとひめさまの せき
  p.fill(-2, 2, 2, 2, B0 + 1, B0 + 1, 'kin_b');
  p.set(0, 2, B0 + 1, 'shuiro');
  for (const x of [-1, 0, 1]) p.set(x, 3, B0 + 1, 'byobu');
  p.set(0, 2, B0 + 2, 'iro_momo');
  for (const x of [-4, 4]) { p.set(x, 5, -1, 'kurage'); p.set(x, 2, B0 + 1, 'sango_b'); p.set(x, 3, B0 + 1, 'sango'); }
  // 1かいの やね（はしが そりあがる）
  p.ring(-A - 2, A + 2, 6, 6, B0 - 2, B1 + 2, 'ryu_kawara');
  p.ring(-A - 1, A + 1, 6, 6, B0 - 1, B1 + 1, 'ryu_kawara');
  p.fill(-A, A, 6, 6, B0, B1, 'shuiro');
  p.ring(-A, A, 7, 7, B0, B1, 'ryu_kawara');
  p.ring(-A + 1, A - 1, 7, 7, B0 + 1, B1 - 1, 'ryu_kawara');
  p.corners(-A - 2, A + 2, 7, 7, B0 - 2, B1 + 2, 'ryu_kawara');
  p.corners(-A - 2, A + 2, 8, 8, B0 - 2, B1 + 2, 'kin_b');
  p.corners(-A - 2, A + 2, 5, 5, B0 - 2, B1 + 2, 'kurage');
  // 2かい
  p.ring(-4, 4, 7, 10, -4, 1, 'shirakabe');
  p.corners(-4, 4, 7, 10, -4, 1, 'shuiro');
  for (const x of [-1, 1]) for (const z of [-4, 1]) p.fill(x, x, 8, 10, z, z, 'shuiro');
  for (const x of [-3, -2, 0, 2, 3]) for (const z of [-4, 1]) p.set(x, 9, z, 'glass_ao');
  for (const z of [-3, -2, -1, 0]) for (const x of [-4, 4]) p.set(x, 9, z, 'glass_midori');
  p.fill(-3, 3, 8, 8, -3, 0, 'hinoki');
  p.set(0, 10, -1, 'kurage');
  // 2かいの やね
  p.ring(-6, 6, 11, 11, -6, 3, 'ryu_kawara');
  p.ring(-5, 5, 11, 11, -5, 2, 'ryu_kawara');
  p.corners(-6, 6, 12, 12, -6, 3, 'kin_b');
  p.ring(-4, 4, 12, 12, -4, 1, 'ryu_kawara');
  p.ring(-3, 3, 13, 13, -3, 0, 'ryu_kawara');
  p.fill(-3, 3, 14, 14, -2, -1, 'ryu_kawara');
  p.fill(-4, 4, 15, 15, -2, -1, 'iro_aka');
  for (const x of [-4, 4]) p.fill(x, x, 16, 17, -2, -1, 'kin_b');
  p.fill(0, 0, 16, 16, -2, -1, 'shinju_b');
  // まえの にわ: とうろうと さんご
  for (const s of [-1, 1]) {
    p.fill(s * 3, s * 3, 1, 3, 6, 6, 'shuiro');
    p.set(s * 3, 4, 6, 'kurage');
    p.set(s * 8, 1, 6, 'sango_b'); p.set(s * 8, 2, 6, 'sango_ao');
    p.set(s * 6, 1, 6, 'sango'); p.set(s * 8, 1, 4, 'kaisou'); p.set(s * 7, 1, -6, 'kaisou'); p.set(s * 5, 1, 5, 'sango_ao');
    p.fill(s * 8, s * 8, 1, 2, -6, -6, 'iro_momo'); p.set(s * 8, 3, -6, 'sango');
  }
  p.fill(-3, 3, 5, 5, 6, 6, 'shuiro');
  p.fill(-4, 4, 6, 6, 6, 6, 'ryu_kawara');
  p.set(0, 7, 6, 'shinju_b');
  return p.done();
}

const works = (deep: number, id: string, name: string, desc: string, cells: Cell[], o: Partial<Blueprint> = {}): Blueprint => ({ id, name, desc, ch: 0, cost: 0, big: true, cells, deep, ...o });
/** その建物が ひらく ふかさ（遊び方の文に使う） */
export const deepFor = (id: string): number => UMI_WORKS.find(b => b.id === id)!.deep!;
export const UMI_WORKS: readonly Blueprint[] = [
  works(2, 'sangoen', 'さんごの にわ', 'くらげの あかりが ともる', sangoen()),
  works(7, 'sensuikan', 'せんすいかん', 'うみに うかぶ きいろい ふね', sensuikan(), { sea: true }),
  works(13, 'ryuguju', 'りゅうぐうじょう', 'うみの そこの おしろ', ryuguju()),
];
