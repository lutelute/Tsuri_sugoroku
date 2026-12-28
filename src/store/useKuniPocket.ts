// くにづくりの「入り口」側の状態: 開いているか・だれの くにか・すごろくで拾って、まだ島に入れていない素材・タイトルに出す札。
// 島そのもの（useKuniStore と描画）は重いので、くにを開いたときに読み込む。ここは軽いまま保つ。
import { create } from 'zustand';
import { addItems, isItemKey } from '../game/kuni/blocks';
import type { Items } from '../game/kuni/blocks';
import { getUid } from '../utils/storage';
import { addKuniPocket } from '../lib/firestore';
import { CREW, IDEA_KEY, PLAN_KEY, isNews } from '../game/kuni/crew';

/** タイトルとゲーム画面に出す、いまのくにの札 */
export interface KuniCard {
  name: string;
  flag: string;
  rank: number;
  people: number;
  /** 島の写真（data URL）。撮れなかったら空 */
  photo: string;
  /** まちづくりで おぼえた せっけいず（crew.TOWN_PLANS の名前） */
  plans?: string[];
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
  /** だれの くにへ とどくか（この端末の人なら空） */
  to: string;
  /** もらった ひらめき・はじめて おぼえた せっけいずが あるか */
  idea: number;
  learnt: boolean;
}

/** この端末で くにを開いたことのある人（パスワードを確かめた人だけ） */
export interface KuniPerson { uid: string; name: string }

const WHO_KEY = 'tsuri_kuni_who';
const PEOPLE_KEY = 'tsuri_kuni_people';

/** いま選んでいる くにの持ち主。だれも選んでいなければ、この端末のログインの人（ゲストなら null） */
export const kuniUid = (): string | null => useKuniPocket.getState().who ?? getUid();

/** 島を持っている人ごとに分けた、この端末の保存の名前 */
export function kuniKey(part: string, uid: string | null = kuniUid()): string {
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

function readPeople(): KuniPerson[] {
  const list = readJson<unknown>(PEOPLE_KEY);
  return Array.isArray(list) ? list.filter((p): p is KuniPerson => typeof p?.uid === 'string' && typeof p?.name === 'string') : [];
}

function readPocket(uid: string | null): Pocket {
  const p = readJson<Partial<Pocket>>(kuniKey('pocket', uid));
  const items: Items = {};
  for (const [k, n] of Object.entries(p?.items ?? {})) if ((isItemKey(k) || isNews(k)) && typeof n === 'number' && n > 0) items[k] = n;
  return { items, ticks: typeof p?.ticks === 'number' ? p.ticks : 0 };
}
function putPocket(uid: string | null, items: Items, ticks: number): void {
  const p = readPocket(uid);
  writeJson(kuniKey('pocket', uid), { items: addItems(p.items, items), ticks: p.ticks + ticks });
}

interface KuniPocketState {
  open: boolean;
  /** 選んでいる くにの持ち主（null はこの端末のログインの人） */
  who: string | null;
  people: KuniPerson[];
  /** いちばん新しく拾った物（画面の端に少しの間出す） */
  note: GatherNote | null;
  /** 札が書きかわった回数（タイトルの表示を新しくする合図） */
  cardSeq: number;
  /** くにを開く。who を渡すと、その人の くに */
  openKuni: (who?: string | null) => void;
  closeKuni: () => void;
  setWho: (uid: string | null) => void;
  /** この端末の「だれの くに？」に足す・外す */
  addPerson: (p: KuniPerson) => void;
  dropPerson: (uid: string) => void;
  /** すごろくで拾う。tick は「マスに止まった」分（釣った魚では時がたたない）。to は、アカウントにつないだ席の人 */
  receive: (items: Items, label: string, helped: number, tick: boolean, to?: KuniPerson) => void;
  clearNote: (seq: number) => void;
  /** 拾った物を島へ移す（取り出したら空になる） */
  takePocket: () => Pocket;
  /** uid は、その くにの持ち主（人を切りかえている途中でも、前の人の札に書く） */
  saveCard: (card: KuniCard, uid?: string | null) => void;
}

let noteSeq = 0;

export const useKuniPocket = create<KuniPocketState>((set, get) => ({
  open: false,
  who: readJson<string>(WHO_KEY),
  people: readPeople(),
  note: null,
  cardSeq: 0,
  openKuni: who => { if (who !== undefined) get().setWho(who); set({ open: true, note: null }); },
  closeKuni: () => set({ open: false }),
  setWho: uid => {
    // この端末のログインの本人なら、選んでいないのと同じ
    const who = uid && uid !== getUid() ? uid : null;
    writeJson(WHO_KEY, who);
    set({ who, cardSeq: get().cardSeq + 1 });
  },
  addPerson: p => {
    const people = [...get().people.filter(q => q.uid !== p.uid), { uid: p.uid, name: p.name }];
    writeJson(PEOPLE_KEY, people);
    set({ people });
  },
  dropPerson: uid => {
    const people = get().people.filter(q => q.uid !== uid);
    writeJson(PEOPLE_KEY, people);
    set({ people });
    if (get().who === uid) get().setWho(null);
  },
  receive: (items, label, helped, tick, to) => {
    const other = to && to.uid !== getUid() ? to : null;
    const owner = other?.uid ?? getUid();
    const known = [...(readKuniCard(owner)?.plans ?? []).map(k => PLAN_KEY + k), ...Object.keys(readPocket(owner).items)];
    const learnt = Object.keys(items).some(k => k.startsWith(PLAN_KEY) && !known.includes(k));
    if (other) {
      // ほかの人のアカウントの袋へ。ログインが切れていたら、この端末のその人の袋へ
      addKuniPocket(other.uid, items, tick ? 1 : 0).catch(() => putPocket(other.uid, items, tick ? 1 : 0));
    } else putPocket(getUid(), items, tick ? 1 : 0);
    noteSeq++;
    const seen = Object.fromEntries(Object.entries(items).filter(([k]) => !isNews(k)));
    set({ note: { seq: noteSeq, items: tick ? { daiku: CREW.stop, ...seen } : seen, label, helped, to: other?.name ?? '', idea: items[IDEA_KEY] ?? 0, learnt } });
  },
  clearNote: seq => { if (get().note?.seq === seq) set({ note: null }); },
  takePocket: () => {
    const uid = kuniUid();
    const p = readPocket(uid);
    try { localStorage.removeItem(kuniKey('pocket', uid)); } catch { /* 使えない環境では、もともと空 */ }
    return p;
  },
  saveCard: (card, uid = kuniUid()) => {
    // 写真で容量があふれたら、写真なしで残す
    if (!writeJson(kuniKey('card', uid), card)) writeJson(kuniKey('card', uid), { ...card, photo: '' });
    set({ cardSeq: get().cardSeq + 1 });
  },
}));

export function readKuniCard(uid: string | null = kuniUid()): KuniCard | null {
  const c = readJson<Partial<KuniCard>>(kuniKey('card', uid));
  if (!c || typeof c.name !== 'string') return null;
  return {
    name: c.name,
    flag: typeof c.flag === 'string' ? c.flag : '',
    rank: typeof c.rank === 'number' ? c.rank : 0,
    people: typeof c.people === 'number' ? c.people : 0,
    photo: typeof c.photo === 'string' && c.photo.startsWith('data:image/') ? c.photo : '',
    plans: Array.isArray(c.plans) ? c.plans.filter(k => typeof k === 'string') : [],
  };
}
