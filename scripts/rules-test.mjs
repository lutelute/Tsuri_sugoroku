// firestore.rules を、手元のエミュレータで確かめる（本番の Firebase には出ない。プロジェクト名 demo- はエミュレータ専用）
//   npm run test:rules   （Java 21 以上が要る。初回は firebase-tools とエミュレータを取ってくる）
// 見るもの: ほかの人のデータは読めも書けもしない／本人は今までどおり／同じデータベースを使う
// 音符のゲーム（onpu_beat_flash）とおてつだいアプリ（otetsudai-adventure）の使い方が通る
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth';
import { addDoc, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, runTransaction, setDoc, setLogLevel, updateDoc } from 'firebase/firestore';

setLogLevel('silent'); // 断られるのを確かめるので、断られた記録は出さない
const PROJECT = 'demo-tsuri';
const DOCS = `http://127.0.0.1:8085/v1/projects/${PROJECT}/databases/(default)/documents`;
await fetch(`http://127.0.0.1:9199/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
await fetch(`http://127.0.0.1:8085/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });

async function device(name) {
  const app = initializeApp({ apiKey: 'demo', projectId: PROJECT }, name ?? 'nobody');
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9199', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
  if (!name) return { db, uid: null };
  const { user } = await createUserWithEmailAndPassword(auth, `${name}@tsuri.local`, 'pass-1234');
  return { db, uid: user.uid, token: await user.getIdToken() };
}

let failed = 0;
async function check(label, expected, run) {
  let got = 'ok';
  try { await run(); } catch (e) { got = e.code === 'permission-denied' ? 'denied' : `error: ${e.message}`; }
  if (got !== expected) failed++;
  console.log(`${got === expected ? '○' : '×'} ${label}（${got}）`);
}
const rest = async (path, token) => {
  const r = await fetch(`${DOCS}/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (r.status === 403) throw Object.assign(new Error('403'), { code: 'permission-denied' });
  if (!r.ok) throw new Error(String(r.status));
};

const taro = await device('taro');
const evil = await device('evil');
const guest = await device('guest');
const nobody = await device(null);
const mine = (d, uid, key) => doc(d.db, 'users', uid, 'data', key);
const score = (uid, extra = {}) => ({ uid, displayName: 'taro', score: 1200, fishCount: 3, encyclopediaRate: 5, date: 'x', ...extra });

console.log('— 本人は今までどおり');
for (const [key, value] of [['encyclopedia', { aji: true }], ['money', { money: 5000 }], ['equipment', { equipment: {} }], ['saveData', { state: null }], ['profile', { displayName: 'taro' }]]) {
  await check(`自分の ${key} を書く`, 'ok', () => setDoc(mine(taro, taro.uid, key), value, { merge: true }));
  await check(`自分の ${key} を読む`, 'ok', () => getDoc(mine(taro, taro.uid, key)));
}
await check('自分の名前を登録する', 'ok', () => setDoc(doc(taro.db, 'usernames', 'taro'), { uid: taro.uid, displayName: 'Taro' }));
await check('もう一度登録する', 'ok', () => setDoc(doc(taro.db, 'usernames', 'taro'), { uid: taro.uid, displayName: 'Taro' }));
await check('自分の名簿を書く', 'ok', () => setDoc(doc(taro.db, 'profiles', taro.uid), { uid: taro.uid, displayName: 'Taro', displayNameLower: 'taro', lastLoginAt: 'x' }, { merge: true }));
await check('自分のスコアを載せる', 'ok', () => addDoc(collection(taro.db, 'rankings'), score(taro.uid)));

console.log('— ほかの人のデータ');
for (const [who, d] of [['ログインした他人', evil], ['共有のゲスト', guest], ['ログインしていない人', nobody]]) {
  for (const key of ['encyclopedia', 'money', 'saveData', 'onpuBeatFlash']) {
    await check(`${who}が ${key} を読む`, 'denied', () => getDoc(mine(d, taro.uid, key)));
    await check(`${who}が ${key} を書く`, 'denied', () => setDoc(mine(d, taro.uid, key), { money: 0 }));
  }
  await check(`${who}が お金を消す`, 'denied', () => deleteDoc(mine(d, taro.uid, 'money')));
  await check(`${who}が 名前を横取りする`, 'denied', () => setDoc(doc(d.db, 'usernames', 'taro'), { uid: d.uid ?? 'x', displayName: 'taro' }));
  await check(`${who}が 人の uid で名前を書く`, 'denied', () => setDoc(doc(d.db, 'usernames', 'jiro'), { uid: taro.uid, displayName: 'jiro' }));
  await check(`${who}が 名簿を書きかえる`, 'denied', () => updateDoc(doc(d.db, 'profiles', taro.uid), { displayName: 'x' }));
  await check(`${who}が 人の名前でスコアを載せる`, 'denied', () => addDoc(collection(d.db, 'rankings'), score(taro.uid)));
}
await check('まだ無い人の名前を先に取る', 'denied', () => setDoc(doc(evil.db, 'usernames', 'hanako'), { uid: evil.uid, displayName: 'hanako' }));
await check('名簿に人の uid を書く', 'denied', () => setDoc(doc(evil.db, 'profiles', evil.uid), { uid: taro.uid, displayName: 'evil' }));
await check('大きすぎるスコア', 'denied', () => addDoc(collection(evil.db, 'rankings'), score(evil.uid, { score: 9999999 })));
const [entry] = (await getDocs(collection(taro.db, 'rankings'))).docs;
await check('載せたスコアを書きかえる', 'denied', () => updateDoc(doc(taro.db, 'rankings', entry.id), { score: 1 }));
await check('知らない場所に書く', 'denied', () => setDoc(doc(evil.db, 'other', 'x'), { a: 1 }));

console.log('— だれでも読めるもの');
for (const name of ['usernames', 'profiles', 'rankings']) await check(`ログインせずに ${name} を読む`, 'ok', () => getDocs(collection(nobody.db, name)));

console.log('— 同じデータベースを使うアプリ');
await check('音符のゲーム: 自分の記録を合わせる', 'ok', () => runTransaction(taro.db, async tx => {
  const ref = mine(taro, taro.uid, 'onpuBeatFlash');
  await tx.get(ref);
  tx.set(ref, { v: 1, json: '{}' });
}));
await check('おてつだい: ログインせずに名簿を見る', 'ok', () => rest('profiles?pageSize=100'));
await check('おてつだい: 本人のログインで図鑑を見る', 'ok', () => rest(`users/${taro.uid}/data/encyclopedia`, taro.token));
await check('おてつだい: 本人のログインでお金を見る', 'ok', () => rest(`users/${taro.uid}/data/money`, taro.token));
await check('おてつだい: 他人のログインでお金を見る', 'denied', () => rest(`users/${taro.uid}/data/money`, evil.token));

console.log(failed ? `\n${failed} 件が思ったとおりではない` : '\nすべて思ったとおり');
process.exit(failed ? 1 : 0);
