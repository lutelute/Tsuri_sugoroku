import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { takeUrlFromHash } from './lib/otetsudai'

// おうちの人が送ったリンク（#otetsudai=…）なら、ポイント帳のアドレスを覚えて番地から消す
takeUrlFromHash();

// 開発ビルドだけ: 撮影スクリプト（scripts/shots.mjs）と手元の確かめ用に、ストアを window.__tsuri に出す
if (import.meta.env.DEV) {
  void import('./store/useGameStore').then(m => {
    (window as unknown as { __tsuri?: unknown }).__tsuri = m.useGameStore;
  });
  void import('./store/useKuniPocket').then(m => {
    (window as unknown as { __kuniPocket?: unknown }).__kuniPocket = m.useKuniPocket;
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
