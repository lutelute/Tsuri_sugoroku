// くにづくりの「入り口」側の状態: 開いているか・すごろくで拾って、まだ島に入れていない素材・タイトルに出す札。
// 島そのもの（useKuniStore と描画）は重いので、くにを開いたときに読み込む。ここは軽いまま保つ。
import { create } from 'zustand';
import { addItems, isItemKey } from '../game/kuni/blocks';
import type { Items } from '../game/kuni/blocks';
import { getUid } from '../utils/storage';

/** タイトルとゲーム画面に出す、いまのくにの札 */
export interface KuniCard {
  name: string;
  flag: string;
  rank: number;
  people: number;
  /** 島の写真（data URL）。撮れなかったら空 */
  photo: string;
}

/** すごろくの間に拾った物（島を開いたときにまとめて入れる） */
interface Pocket {
  items: Items;
  /** 止まった回数（その分だけ、島の木や草が育つ） */
  ticks: number;
}

export interface GatherNote {
  seq: number;
  items: Items;
  label: string;
  helped: number;
}

/** 島を持っている人ごとに分けた、この端末の保存の名前 */
export function kuniKey(part: string): string {
  const uid = getUid();
  return `tsuri_kuni_${part}${uid ? `_${uid}` : ''}`;
}

export function readJson<T>(key: string): T | null {
  try {
    const t = localStorage.getItem(key);
    return t ? (JSON.parse(t) as T) : null;
  } catch {
    return null;
  }
}
/** 書けたら true（容量いっぱい・使えない環境では false） */
export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function readPocket(): Pocket {
  const p = readJson<Partial<Pocket>>(kuniKey('pocket'));
  const items: Items = {};
  for (const [k, n] of Object.entries(p?.items ?? {})) if (isItemKey(k) && typeof n === 'number' && n > 0) items[k] = n;
  return { items, ticks: typeof p?.ticks === 'number' ? p.ticks : 0 };
}

interface KuniPocketState {
  open: boolean;
  /** いちばん新しく拾った物（画面の端に少しの間出す） */
  note: GatherNote | null;
  /** 札が書きかわった回数（タイトルの表示を新しくする合図） */
  cardSeq: number;
  openKuni: () => void;
  closeKuni: () => void;
  /** すごろくで拾う。tick は「マスに止まった」分（釣った魚では時がたたない） */
  receive: (items: Items, label: string, helped: number, tick: boolean) => void;
  clearNote: (seq: number) => void;
  /** 拾った物を島へ移す（取り出したら空になる） */
  takePocket: () => Pocket;
  saveCard: (card: KuniCard) => void;
}

let noteSeq = 0;

export const useKuniPocket = create<KuniPocketState>((set, get) => ({
  open: false,
  note: null,
  cardSeq: 0,
  openKuni: () => set({ open: true, note: null }),
  closeKuni: () => set({ open: false }),
  receive: (items, label, helped, tick) => {
    const p = readPocket();
    writeJson(kuniKey('pocket'), { items: addItems(p.items, items), ticks: p.ticks + (tick ? 1 : 0) });
    noteSeq++;
    set({ note: { seq: noteSeq, items, label, helped } });
  },
  clearNote: seq => { if (get().note?.seq === seq) set({ note: null }); },
  takePocket: () => {
    const p = readPocket();
    try { localStorage.removeItem(kuniKey('pocket')); } catch { /* 使えない環境では、もともと空 */ }
    return p;
  },
  saveCard: card => {
    // 写真で容量があふれたら、写真なしで残す
    if (!writeJson(kuniKey('card'), card)) writeJson(kuniKey('card'), { ...card, photo: '' });
    set({ cardSeq: get().cardSeq + 1 });
  },
}));

export function readKuniCard(): KuniCard | null {
  const c = readJson<Partial<KuniCard>>(kuniKey('card'));
  if (!c || typeof c.name !== 'string') return null;
  return {
    name: c.name,
    flag: typeof c.flag === 'string' ? c.flag : '',
    rank: typeof c.rank === 'number' ? c.rank : 0,
    people: typeof c.people === 'number' ? c.people : 0,
    photo: typeof c.photo === 'string' && c.photo.startsWith('data:image/') ? c.photo : '',
  };
}
