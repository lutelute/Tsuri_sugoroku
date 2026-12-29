// くにづくり「どうさの れんしゅう」: なにを、どこまで やったら できたことに するか（画面に よらない決まり）と、できた物の控え。
// 見た目は KuniDousa.tsx・DousaArt.tsx、数えるのは KuniPlay。文は ひらがなだけ（kuniText.test.ts が見る）。
import { readJson, writeJson } from '../../store/useKuniPocket';

export type DousaId = 'look' | 'walk' | 'run' | 'jump' | 'dig' | 'hold' | 'place' | 'sword' | 'bag';
/** pc = キーと マウス、touch = ゆび。おぼえる ことが ちがうので、控えも わける */
export type DousaWay = 'pc' | 'touch';
export interface Dousa {
  id: DousaId;
  name: string;
  pc: string;
  touch: string;
  /** できたことに なる量（look は まわした角度、walk・run は すすんだブロック、ほかは 回数） */
  need: number;
}

export const DOUSA: readonly Dousa[] = [
  { id: 'look', name: 'みまわす', pc: 'がめんを クリックしてから、マウスを うごかそう', touch: 'がめんを ゆびで なぞろう', need: 2.4 },
  { id: 'walk', name: 'あるく', pc: 'W・A・S・D の キーを おしつづけよう', touch: 'ひだりしたの まるを、いきたい ほうへ うごかそう', need: 6 },
  { id: 'run', name: 'はしる', pc: 'Shift を おしながら W を おそう。W を 2かい おしても はしれるよ', touch: 'ひだりしたの まるを、うえの はしまで たおそう', need: 12 },
  { id: 'jump', name: 'ジャンプ', pc: 'スペースキーを おそう', touch: '「ジャンプ」を おそう', need: 2 },
  { id: 'dig', name: 'ほる', pc: 'じめんを みて、マウスの ひだりを おしつづけよう', touch: 'じめんを ゆびで おしつづけよう', need: 2 },
  { id: 'hold', name: 'もちかえる', pc: 'ホイールを まわすか、1〜9 の キーで ブロックを もとう', touch: 'したの わくを おして、ブロックを もとう', need: 1 },
  { id: 'place', name: 'おく', pc: 'ブロックを もったまま、じめんを みて クリックしよう', touch: 'じめんを ポンと おそう', need: 2 },
  { id: 'sword', name: 'かたな', pc: 'Q で かたなを もって、マウスの ひだりで ふろう', touch: '「かたな」を もって、「たたく」を おそう', need: 3 },
  { id: 'bag', name: 'もちもの', pc: 'E の キーで ひらいて、もういちど E で とじよう', touch: 'したの「もちもの」を ひらいて、とじよう', need: 1 },
];
export const ALL_DOUSA: readonly DousaId[] = DOUSA.map(d => d.id);
export const dousaOf = (id: DousaId): Dousa => DOUSA.find(d => d.id === id)!;

/** やる順。手もとに 置ける物が無いと「もちかえる」「おく」が できないので、先に ほる */
export function planDousa(ids: readonly DousaId[], hasBlock: boolean): DousaId[] {
  const need = !hasBlock && ids.some(k => k === 'hold' || k === 'place') && !ids.includes('dig');
  return need ? ['dig', ...ids] : [...ids];
}

/** 向きの変わった大きさ（-π と π の つなぎ目を またいでも 小さく出る） */
export const turned = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

const KEY = 'tsuri_kuni_dousa';
type Book = Partial<Record<DousaWay, { seen: boolean; done: DousaId[] }>>;
const book = (): Book => { const b = readJson<Book>(KEY); return b && typeof b === 'object' ? b : {}; };
/** できた物。さそいを もう見たか（seen） */
export function readDousa(way: DousaWay): { seen: boolean; done: DousaId[] } {
  const v = book()[way];
  return { seen: v?.seen === true, done: Array.isArray(v?.done) ? ALL_DOUSA.filter(k => v.done.includes(k)) : [] };
}
export function saveDousa(way: DousaWay, done: readonly DousaId[]): void {
  const now = readDousa(way).done;
  writeJson(KEY, { ...book(), [way]: { seen: true, done: ALL_DOUSA.filter(k => now.includes(k) || done.includes(k)) } });
}
