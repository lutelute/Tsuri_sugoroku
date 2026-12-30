// 席ごとのログイン。Firestore のルールは「本人のデータは本人だけ」なので、ひとつの端末で何人かが遊ぶときは、
// 席につないだアカウントごとに Firebase のアプリ（seat-{uid}）を分けてログインを残し、その人のデータはその人として読み書きする。
// この端末のログイン（auth）は変えない。対局が終わったら releaseSeats で外す。
import { getApps, initializeApp } from 'firebase/app';
import type { FirebaseApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, waitForPendingWrites } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { auth, db, firebaseConfig, connectEmulatorIfAsked, openStore } from './firebase';

const PREFIX = 'seat-';
const SEATS_KEY = 'tsuri_seats';
/** くにづくりの「だれの くに？」で、この端末におぼえておくと決めた人（対局が終わっても外さない） */
const KEEP_KEY = 'tsuri_seats_keep';

/** その席のログインが切れている（パスワードを入れて、つなぎなおしてもらう） */
export class SeatSignedOutError extends Error {
  constructor() {
    super('seat signed out');
    this.name = 'SeatSignedOutError';
  }
}

// ログインを残している席。開き直しても使えて、あとで外せるように、この端末にも覚えておく（uid だけ）
const seats = new Set<string>(loadSeats(SEATS_KEY));
const kept = new Set<string>(loadSeats(KEEP_KEY));
/** 席にログインした回数。外している途中で同じ人がまたつないだら、外すのをやめるため */
const signIns = new Map<string, number>();

function loadSeats(key: string): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveSeats(): void {
  try {
    localStorage.setItem(SEATS_KEY, JSON.stringify([...seats]));
    localStorage.setItem(KEEP_KEY, JSON.stringify([...kept]));
  } catch {
    // 覚えられなくても、この画面を開いている間は使える
  }
}

function seatApp(uid: string): FirebaseApp {
  const name = PREFIX + uid;
  const found = getApps().find(a => a.name === name);
  if (found) return found;
  const app = initializeApp(firebaseConfig, name);
  connectEmulatorIfAsked(getAuth(app), openStore(app));
  return app;
}

/** その人として読み書きする Firestore。この端末のログインの本人ならそのまま、ほかの人なら席のログインを使う */
export async function dbOf(uid: string): Promise<Firestore> {
  if (auth.currentUser?.uid === uid) return db;
  if (!seats.has(uid)) throw new SeatSignedOutError();
  const app = seatApp(uid);
  const seat = getAuth(app);
  await seat.authStateReady();
  if (seat.currentUser?.uid !== uid) throw new SeatSignedOutError();
  return getFirestore(app);
}

/** パスワードを確かめて、その席のログインを残す。uid がその人のものでなければ残さずに false */
export async function signInSeat(uid: string, email: string, password: string): Promise<boolean> {
  const seat = getAuth(seatApp(uid));
  const cred = await signInWithEmailAndPassword(seat, email, password);
  if (cred.user.uid !== uid) {
    await signOut(seat);
    return false;
  }
  signIns.set(uid, (signIns.get(uid) ?? 0) + 1);
  seats.add(uid);
  saveSeats();
  return true;
}

/** つないである人のうち、ログインが切れている人 */
export async function signedOutSeats(uids: string[]): Promise<string[]> {
  const out = await Promise.all(uids.map(uid => dbOf(uid).then(() => null, () => uid)));
  return out.filter((uid): uid is string => uid !== null);
}

/** くにづくりで、この人のログインを この端末に残す・残さない */
export function keepSeat(uid: string, keep: boolean): void {
  if (keep) kept.add(uid); else kept.delete(uid);
  saveSeats();
}

/**
 * 席のログインを外す。書きかけの保存が届いてから外すので、通信がないときは次に開いたときまで残る。
 * くにづくりで おぼえておく人は残す。all（この端末のログアウト）なら、その人たちも外す。only なら、その人だけ
 */
export async function releaseSeats(opts: { all?: boolean; only?: string } = {}): Promise<void> {
  if (opts.all) { kept.clear(); saveSeats(); }
  await Promise.all([...seats].filter(uid => (opts.only ? uid === opts.only : !kept.has(uid))).map(async uid => {
    const count = signIns.get(uid);
    const app = seatApp(uid);
    const seat = getAuth(app);
    await seat.authStateReady();
    if (seat.currentUser) await waitForPendingWrites(getFirestore(app));
    if (signIns.get(uid) !== count) return;
    seats.delete(uid);
    saveSeats();
    await signOut(seat);
  }));
}
