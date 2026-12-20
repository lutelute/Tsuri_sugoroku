import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';

/** 開発サーバーを VITE_FIREBASE_EMULATOR=1 で動かしたときだけ、手元のエミュレータにつなぐ（本番のビルドには入らない） */
const EMULATED = import.meta.env.DEV && !!import.meta.env.VITE_FIREBASE_EMULATOR;

export const firebaseConfig = {
  apiKey: 'AIzaSyBHYCdC9amtGrH1bM9solO4shqm-XS4NOg',
  authDomain: 'tsuri-sugoroku.firebaseapp.com',
  projectId: EMULATED ? 'demo-tsuri' : 'tsuri-sugoroku',
  storageBucket: 'tsuri-sugoroku.firebasestorage.app',
  messagingSenderId: '1054360294742',
  appId: '1:1054360294742:web:3c1b04c992fd167c8672f7',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export function connectEmulatorIfAsked(a: Auth, f?: Firestore): void {
  if (!EMULATED) return;
  connectAuthEmulator(a, 'http://127.0.0.1:9199', { disableWarnings: true });
  if (f) connectFirestoreEmulator(f, '127.0.0.1', 8085);
}
connectEmulatorIfAsked(auth, db);

// アカウントを新しく作るときだけ使う副インスタンス（メインのログイン状態に影響しない）
const verifyApp = initializeApp(firebaseConfig, 'verify');
export const verifyAuth = getAuth(verifyApp);
connectEmulatorIfAsked(verifyAuth);
