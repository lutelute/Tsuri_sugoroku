import { create } from 'zustand';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { saveUserProfile, registerUsername } from '../lib/firestore';
import { releaseSeats } from '../lib/seats';

const SESSION_KEY = 'tsuri_session_at';
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24時間
const GUEST_EMAIL = 'guest@tsuri.local';

function toEmail(username: string): string {
  return `${username.toLowerCase()}@tsuri.local`;
}

function markSession(): void {
  localStorage.setItem(SESSION_KEY, Date.now().toString());
}

function isSessionExpired(): boolean {
  const ts = localStorage.getItem(SESSION_KEY);
  if (!ts) return true;
  return Date.now() - Number(ts) > SESSION_DURATION_MS;
}

function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
  initialized: boolean;
  isGuest: boolean; // 共有ゲストアカウントでログイン中か（データはローカル専用に隔離）
  signUp: (username: string, password: string) => Promise<boolean>;
  signIn: (username: string, password: string) => Promise<boolean>;
  signInGuest: () => Promise<boolean>;
  signOut: () => Promise<void>;
  clearError: () => void;
  init: () => () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: false,
  error: null,
  initialized: false,
  isGuest: false,

  signUp: async (username, password) => {
    set({ loading: true, error: null });
    try {
      markSession(); // onAuthStateChangedより先にセッション記録
      const cred = await createUserWithEmailAndPassword(auth, toEmail(username), password);
      await updateProfile(cred.user, { displayName: username });
      saveUserProfile(cred.user.uid, username).catch(() => {});
      registerUsername(cred.user.uid, username).catch(() => {});
      set({ user: cred.user, loading: false, isGuest: false });
      return true;
    } catch (e: unknown) {
      clearSession(); // 認証失敗時はセッション取り消し
      const msg = e instanceof Error ? e.message : '登録できませんでした。もう一度ためしてね';
      let displayMsg = msg;
      if (msg.includes('email-already-in-use')) displayMsg = 'このなまえは、もう使われています。\n自分のアカウントなら「ログインに戻る」からログインしてね。';
      else if (msg.includes('weak-password')) displayMsg = 'パスワードは6文字以上にしてね。';
      else if (msg.includes('network')) displayMsg = 'インターネットにつながっていません。\nつながったら、もう一度ためしてね。';
      set({ loading: false, error: displayMsg });
      return false;
    }
  },

  signIn: async (username, password) => {
    set({ loading: true, error: null });
    try {
      markSession(); // onAuthStateChangedより先にセッション記録
      const cred = await signInWithEmailAndPassword(auth, toEmail(username), password);
      saveUserProfile(cred.user.uid, username).catch(() => {});
      registerUsername(cred.user.uid, username).catch(() => {});
      set({ user: cred.user, loading: false, isGuest: false });
      return true;
    } catch (e: unknown) {
      clearSession(); // 認証失敗時はセッション取り消し
      const msg = e instanceof Error ? e.message : 'ログインできませんでした。もう一度ためしてね';
      let displayMsg = msg;
      if (msg.includes('user-not-found') || msg.includes('invalid-credential')) displayMsg = 'なまえかパスワードがちがいます。\nはじめての人は「アカウントを作成する」から登録してね。';
      else if (msg.includes('wrong-password')) displayMsg = 'パスワードがちがいます。\nもう一度確かめて入れてね。';
      else if (msg.includes('too-many-requests')) displayMsg = '何度もまちがえたので、いまはログインできません。\nしばらく待ってから、もう一度ためしてね。';
      else if (msg.includes('network')) displayMsg = 'インターネットにつながっていません。\nつながったら、もう一度ためしてね。';
      set({ loading: false, error: displayMsg });
      return false;
    }
  },

  signInGuest: async () => {
    set({ loading: true, error: null });
    const guestPassword = 'guest123456';
    const guestName = 'ゲスト';
    try {
      markSession(); // onAuthStateChangedより先にセッション記録
      // まずログインを試みる
      // ゲストは全員が共有する固定アカウント。Firestore のプロフィール/ユーザー名には
      // 登録せず、データはローカル専用に隔離する（storage.ts が isGuest を見て分離）。
      const cred = await signInWithEmailAndPassword(auth, GUEST_EMAIL, guestPassword);
      set({ user: cred.user, loading: false, isGuest: true });
      return true;
    } catch {
      // ログイン失敗 → アカウント未作成なので新規作成
      try {
        markSession();
        const cred = await createUserWithEmailAndPassword(auth, GUEST_EMAIL, guestPassword);
        await updateProfile(cred.user, { displayName: guestName });
        set({ user: cred.user, loading: false, isGuest: true });
        return true;
      } catch (e2: unknown) {
        const msg = e2 instanceof Error ? e2.message : 'ゲストで始められませんでした。もう一度ためしてね';
        let displayMsg = msg;
        if (msg.includes('network')) displayMsg = 'インターネットにつながっていません。\nつながったら、もう一度ためしてね。';
        set({ loading: false, error: displayMsg });
        return false;
      }
    }
  },

  signOut: async () => {
    clearSession();
    // いっしょに遊んでいた人のログインも、この端末から外す
    releaseSeats({ all: true }).catch(() => {});
    await firebaseSignOut(auth);
    set({ user: null, isGuest: false });
  },

  clearError: () => set({ error: null }),

  init: () => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      // セッション期限チェック: 24時間超過なら自動ログアウト
      if (user && isSessionExpired()) {
        clearSession();
        firebaseSignOut(auth).catch(() => {});
        set({ user: null, initialized: true, isGuest: false });
        return;
      }
      const guest = user?.email === GUEST_EMAIL;
      // 有効なセッションを継続中ならウィンドウをスライド（アクティブなユーザーが
      // 24時間操作後に突然ログアウトされるのを防ぐ）
      if (user) markSession();
      set({ user, initialized: true, isGuest: guest });
      // 登録ユーザーのみ usernames に自動登録（ゲストは検索対象に載せない）
      if (user?.displayName && !guest) {
        registerUsername(user.uid, user.displayName).catch(() => {});
      }
    });
    return unsubscribe;
  },
}));
