// 名簿（usernames・profiles）と番付（rankings）はだれでも読める。書くのと、users/{uid} の読み書きは本人だけ（firestore.rules）。
// 本人として書くために、uid を受け取る関数は dbOf(uid) を使う。
import { doc, setDoc, getDoc, collection, query, where, getDocs, orderBy, limit as firestoreLimit, addDoc, runTransaction, increment } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { db } from './firebase';
import { dbOf } from './seats';
import type { RankingEntry, UserInfo } from '../game/types';

// ===== ユーザー名ルックアップ =====

export async function registerUsername(uid: string, username: string): Promise<void> {
  const own = await dbOf(uid);
  await setDoc(doc(own, 'usernames', username.toLowerCase()), { uid, displayName: username });
  // 検索用プロフィールコレクションにも書き込み
  await setDoc(doc(own, 'profiles', uid), {
    uid,
    displayName: username,
    displayNameLower: username.toLowerCase(),
  }, { merge: true });
}

export async function lookupUserByUsername(username: string): Promise<{ uid: string; displayName: string } | null> {
  const key = username.toLowerCase();

  // 1. usernamesコレクションから検索（高速・完全一致）。
  //    ここが読めれば profiles に依存せず検索が成立する。
  try {
    const snap = await getDoc(doc(db, 'usernames', key));
    if (snap.exists()) return snap.data() as { uid: string; displayName: string };
  } catch (e) {
    // usernames が読めない場合は profiles フォールバックに委ねる
    console.warn('[lookupUserByUsername] usernames 読み取り失敗:', e);
  }

  // 2. profilesコレクションからフォールバック検索（旧データ・表記ゆれ対策）
  try {
    const q = query(
      collection(db, 'profiles'),
      where('displayNameLower', '==', key),
    );
    const querySnap = await getDocs(q);
    if (!querySnap.empty) {
      const data = querySnap.docs[0].data() as { uid: string; displayName: string };
      return { uid: data.uid, displayName: data.displayName };
    }
    return null; // 本当に見つからない
  } catch (e) {
    // 両方とも読めない = Firestoreの権限/ネットワーク異常。
    // （Firestoreルールで usernames / profiles を公開読み取りにする必要がある）
    console.error('[lookupUserByUsername] profiles 読み取り失敗（Firestoreルールを確認）:', e);
    throw e;
  }
}

// ===== 図鑑 =====

/** 図鑑に足す。読み込めなかった図鑑から始めた対局でも、前に釣った魚を消さないように、上書きせずに合わせる */
export async function saveUserEncyclopedia(uid: string, encyclopedia: Record<string, boolean>): Promise<void> {
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'encyclopedia'), encyclopedia, { merge: true });
}

export async function loadUserEncyclopedia(uid: string): Promise<Record<string, boolean>> {
  const snap = await getDoc(doc(await dbOf(uid), 'users', uid, 'data', 'encyclopedia'));
  return snap.exists() ? (snap.data() as Record<string, boolean>) : {};
}

// ===== ゲームセーブ =====

export async function saveUserGameState(uid: string, state: unknown): Promise<void> {
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'saveData'), { state });
}

export async function loadUserGameState(uid: string): Promise<unknown | null> {
  const snap = await getDoc(doc(await dbOf(uid), 'users', uid, 'data', 'saveData'));
  if (!snap.exists()) return null;
  return (snap.data() as { state: unknown }).state;
}

export async function clearUserGameState(uid: string): Promise<void> {
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'saveData'), { state: null });
}

// ===== 装備 =====

export async function saveUserEquipment(uid: string, equipment: unknown): Promise<void> {
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'equipment'), { equipment });
}

export async function loadUserEquipment(uid: string): Promise<unknown | null> {
  const snap = await getDoc(doc(await dbOf(uid), 'users', uid, 'data', 'equipment'));
  if (!snap.exists()) return null;
  return (snap.data() as { equipment: unknown }).equipment;
}

// ===== 所持金 =====

export async function saveUserMoney(uid: string, money: number): Promise<void> {
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'money'), { money });
}

export async function loadUserMoney(uid: string): Promise<number | null> {
  const snap = await getDoc(doc(await dbOf(uid), 'users', uid, 'data', 'money'));
  if (!snap.exists()) return null;
  return (snap.data() as { money: number }).money;
}

// ===== くにづくりの島 =====

/** 島の保存。rev は書くたびに1つ増える番号で、別の端末が先に書いていないかを確かめるのに使う */
export interface KuniDoc {
  rev: number;
  data: string;
}

export async function loadUserKuni(uid: string): Promise<KuniDoc | null> {
  const snap = await getDoc(doc(await dbOf(uid), 'users', uid, 'data', 'kuni'));
  if (!snap.exists()) return null;
  const d = snap.data() as Partial<KuniDoc>;
  return typeof d.rev === 'number' && typeof d.data === 'string' ? { rev: d.rev, data: d.data } : null;
}

/** 島の中身（家の島のほか）。島1つに1つの文書。tag は、本体の一覧と合わせる印 */
export interface KuniIsleDoc { id: string; tag: string; data: string }
const isleRef = (own: Firestore, uid: string, id: string) => doc(own, 'users', uid, 'data', `kuniIsle-${id}`);
export async function loadUserIsle(uid: string, id: string): Promise<KuniIsleDoc | null> {
  const snap = await getDoc(isleRef(await dbOf(uid), uid, id));
  if (!snap.exists()) return null;
  const d = snap.data() as Partial<KuniIsleDoc>;
  return typeof d.tag === 'string' && typeof d.data === 'string' ? { id, tag: d.tag, data: d.data } : null;
}

/**
 * baseRev から変わっていなければ、本体と、変わった島の中身を **ひとまとめに** 書いて、新しい番号を返す（途中で切れても、片方だけにはならない）。
 * 別の端末が先に書いていたら、どれも書かずに null
 */
export async function saveUserKuni(uid: string, data: string, baseRev: number, isles: readonly KuniIsleDoc[] = []): Promise<number | null> {
  const own = await dbOf(uid);
  const ref = doc(own, 'users', uid, 'data', 'kuni');
  return runTransaction(own, async tx => {
    const snap = await tx.get(ref);
    const rev = snap.exists() ? ((snap.data() as Partial<KuniDoc>).rev ?? 0) : 0;
    if (rev !== baseRev) return null;
    tx.set(ref, { rev: rev + 1, data, at: new Date().toISOString() });
    for (const q of isles) tx.set(isleRef(own, uid, q.id), { tag: q.tag, data: q.data });
    return rev + 1;
  });
}

/**
 * すごろくで拾った物の袋（累計）。ほかの人の端末で遊んだ分も、その人のアカウントへ足していく。
 * 島は「受け取り済みの数」を覚えていて、累計との差だけを受け取る（二重に受け取らず、なくならない）。
 */
export async function addKuniPocket(uid: string, items: Record<string, number>, ticks: number): Promise<void> {
  const add = Object.fromEntries(Object.entries(items).map(([k, n]) => [k, increment(n)]));
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'kuniPocket'), { items: add, ticks: increment(ticks) }, { merge: true });
}

export async function loadKuniPocket(uid: string): Promise<{ items: Record<string, number>; ticks: number } | null> {
  const snap = await getDoc(doc(await dbOf(uid), 'users', uid, 'data', 'kuniPocket'));
  if (!snap.exists()) return null;
  const d = snap.data() as { items?: Record<string, unknown>; ticks?: unknown };
  const items = Object.fromEntries(Object.entries(d.items ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0));
  return { items, ticks: typeof d.ticks === 'number' ? d.ticks : 0 };
}

// ===== プロフィール =====

export async function saveUserProfile(uid: string, displayName: string): Promise<void> {
  const own = await dbOf(uid);
  await setDoc(doc(own, 'users', uid, 'data', 'profile'), {
    displayName,
    lastLoginAt: new Date().toISOString(),
  }, { merge: true });
  // 検索用プロフィールコレクションにも書き込み
  await setDoc(doc(own, 'profiles', uid), {
    uid,
    displayName,
    displayNameLower: displayName.toLowerCase(),
    lastLoginAt: new Date().toISOString(),
  }, { merge: true }).catch(() => {});
}

// ===== ランキング =====

export async function saveUserScore(entry: Omit<RankingEntry, 'id'>): Promise<void> {
  await addDoc(collection(await dbOf(entry.uid), 'rankings'), entry);
}

export async function loadScoreRankings(max: number = 50): Promise<RankingEntry[]> {
  const q = query(
    collection(db, 'rankings'),
    orderBy('score', 'desc'),
    firestoreLimit(max),
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }) as RankingEntry);
}

export async function loadEncyclopediaRankings(max: number = 50): Promise<RankingEntry[]> {
  const q = query(
    collection(db, 'rankings'),
    orderBy('encyclopediaRate', 'desc'),
    firestoreLimit(max),
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }) as RankingEntry);
}

// ===== ユーザー一覧 =====

export async function loadAllUsers(): Promise<UserInfo[]> {
  const snap = await getDocs(collection(db, 'profiles'));
  return snap.docs.map(d => {
    const data = d.data() as { uid: string; displayName: string; lastLoginAt?: string };
    return {
      uid: data.uid,
      displayName: data.displayName,
      lastLoginAt: data.lastLoginAt,
    };
  });
}

// ===== 図鑑リセット =====

export async function resetUserEncyclopedia(uid: string): Promise<void> {
  await setDoc(doc(await dbOf(uid), 'users', uid, 'data', 'encyclopedia'), {});
}

// ===== ユーザーごとの図鑑コンプ率取得 =====

export async function loadUserEncyclopediaRate(uid: string): Promise<number> {
  const enc = await loadUserEncyclopedia(uid);
  const count = Object.keys(enc).filter(k => enc[k]).length;
  return count;
}
