# 釣りすごろく - 日本列島 釣り旅

日本列島を舞台にしたすごろく型釣りボードゲーム。北海道から九州まで各地を巡り、魚を釣って高スコアを目指そう。

**[>>> プレイする (GitHub Pages) <<<](https://lutelute.github.io/Tsuri_sugoroku/)**

![demo](docs/demo.gif)

## 特徴

- **くにづくりの冒険**　自分の島や仲良くなった国で、国旗の下の「ぼうけん」（Jキー）から地下遺跡へ。門の絵を手がかりに3つの印を押して、宝箱や隠し部屋を探そう。戦わずに進める設定と道案内もある。宝を1・3・7・13種類集めるたびに新しい設計図が開く。手帳でホタルの行き先を選べば、いつもの島の洞窟も探検できる。
- **島ごとの洞窟**　自分の島に4か所、ほかの島に各3か所の冒険スポットがある。シードで変わる枝道をたどって、雪の島では迷子のペンギンを助け、空の島では虹の橋を架けよう。刀で動物を狩ると、食べて回復できる骨付き肉が手に入る。刀をしまえば動物をなでられる。住民に刀が当たっても、びっくりするだけでいなくならない。
- **くにづくり**: すごろくで拾った素材と自分で掘った素材で、ブロックの島を国に育てる。地下の世界・道具づくり・全13章のおはなし・おおもの。島は対局が終わっても残る。家は、島の素材・釣り（住む人）・まちづくり（せっけいず）・おてつだい（だいくさん）の4つがそろうと建つ。アカウントごとに自分の島・家・道具を持ち、「ほしの かけら」で上限なしに強くできる（きょうか・じぶんの いえ・むげんの あな・まぜまぜ）。海図から12種類の島を見つけ、ひろげ、橋としんかんせんでつなぐ。どの島もアカウントに残り、別の端末でも続きができる。島では釣りもでき、光る魚・オーラの魚・虹色の魚など80種類を集めて、水族館で泳がせられる。もぐりかぶとで海の底へ潜って泳ぎ、船でとなりの島まで行ける
- **2つの遊び方**: 魚を集めてゴールを目指す「釣り旅」（みんなで会場を競う「釣り大会」や、Lv2道具で手早く遊べる30ターンの「みじかい旅」対応）と、町を建てて育てる SimCity 風の「まちづくり」（桃鉄のような目的地・物件・独占 + 需要・電力・公害・自然成長・災害）
- 実際の海岸線・県境で描いた日本地図（地球地図日本・国土地理院のデータを加工）。8地方を巡るマップ。80の町に、その土地の名所や名物の絵が立つ
- パソコンではキーボードとマウスだけでも遊べる（Enter で進む、数字で選ぶ、矢印で地図を動かす）
- 多彩な魚種 (common〜mythical の5段階レアリティ)
- タイミングベースの釣りミニゲーム (アタリ合わせ → リーリング)
- 装備のアップグレード (竿・リール・ルアー各Lv1〜5)
- イベントマス・ショップ・休憩所など多様なノード
- 1〜4人対戦
- 図鑑コンプリート要素
- 分かれ道の「ほかの行き先も見る」の「釣り場くらべ」で、図鑑にない魚やレア以上の魚がかかりやすい順に行き先を選択。地図の釣り場をタップすると魚の影絵が見え、到着後は仕掛けごとに割合を比べられます。予報は今の装備・漁場で最初にかかる1匹についての目安です。
- **ユーザー登録 & クラウド保存** — 別端末からログインしても続きが遊べる

## スクリーンショット

| タイトル | セットアップ | ゲーム画面 |
|:---:|:---:|:---:|
| ![title](docs/demo-title.png) | ![setup](docs/demo-setup.png) | ![game](docs/demo-game.png) |

## 地図データの出典

地図の海岸線・県境は [地球地図日本](https://www.gsi.go.jp/kankyochiri/gm_jpn.html)（国土地理院）を [dataofjapan/land](https://github.com/dataofjapan/land) 経由で取得し、`scripts/build-japan-geo.mjs` でゲーム座標へ投影・簡略化して `src/data/japanGeo.ts` に埋め込んでいます。

## 技術スタック

- React 19 + TypeScript 5.9 + Vite 7
- Tailwind CSS v4
- Zustand 5 (状態管理)
- Firebase Authentication + Firestore (ユーザー認証・データ同期)
- Playwright (E2Eテスト)
- GitHub Actions → GitHub Pages 自動デプロイ

## Firebase 設定

### プロジェクト情報

| 項目 | 値 |
|------|-----|
| プロジェクトID | `tsuri-sugoroku` |
| Auth ドメイン | `tsuri-sugoroku.firebaseapp.com` |
| Firestore | 有効 |
| 認証方式 | メール/パスワード |

### 認証の仕組み

ユーザーは **ユーザー名 + パスワード** で登録・ログインします。内部的にはFirebase Authのメール/パスワード認証を使用し、ユーザー名を `{username}@tsuri.local` の形式で擬似メールアドレスとして登録しています。ユーザーにメールアドレスの入力は不要です。

### Firestore データ構造

```
users/{uid}/data/
  ├── profile        # { displayName, lastLoginAt }
  ├── encyclopedia   # { [fishId]: true }  — 魚図鑑
  └── saveData       # { state: GameState }  — ゲームセーブ
```

### データ同期の挙動

- **ログイン中**: localStorage と Firestore の両方に保存 (Firestoreは非同期 fire-and-forget)
- **未ログイン (ゲスト)**: localStorage のみに保存
- **ログイン時**: クラウドとローカルの図鑑データをマージ (両方のtrue値を保持)
- **セーブデータ読込**: Firestore → localStorage の順でフォールバック

### Firebase Console での設定手順

1. [Firebase Console](https://console.firebase.google.com/) でプロジェクトを開く
2. **Authentication** → Sign-in method → **メール/パスワード** を有効化
3. **Firestore Database** → データベース作成 (テストモード)
4. `src/lib/firebase.ts` の `firebaseConfig` にプロジェクトの設定値を記入

### Firestore セキュリティルール

`firestore.rules` を使います。読み書きできるのは本人のデータだけで、名簿（`usernames`・`profiles`）と番付（`rankings`）はだれでも読めます。

- 確かめる: `npm run test:rules`（手元のエミュレータ。Java 21 以上が必要）
- 反映する: Firebase Console の Firestore Database → ルール に貼り付けて「公開」、または `npx firebase-tools deploy --only firestore:rules --project tsuri-sugoroku`

## ファイル構成

```
src/
├── App.tsx                          # ルーティング + Firebase Auth 初期化
├── main.tsx                         # エントリーポイント
├── lib/
│   ├── firebase.ts                  # Firebase App / Auth / Firestore 初期化
│   └── firestore.ts                 # Firestore CRUD 関数
├── store/
│   ├── useGameStore.ts              # ゲーム状態管理 (Zustand)
│   └── useAuthStore.ts              # 認証状態管理 (Zustand)
├── game/                            # 純粋なゲームロジック (React非依存)
│   ├── types.ts                     # 型定義
│   ├── constants.ts                 # ゲーム定数
│   ├── equipment.ts                 # 装備ロジック (耐久度・修理)
│   ├── fishing.ts                   # 魚選択ロジック
│   ├── events.ts                    # イベント適用
│   ├── movement.ts                  # 経路探索
│   └── scoring.ts                   # スコア計算
├── components/
│   ├── screens/
│   │   ├── TitleScreen.tsx          # タイトル画面 (ログイン状態表示)
│   │   ├── LoginScreen.tsx          # ログイン / 新規登録画面
│   │   ├── SetupScreen.tsx          # ゲーム設定画面
│   │   ├── GameScreen.tsx           # メインゲーム画面
│   │   └── ResultScreen.tsx         # 結果発表画面
│   ├── map/                         # マップ描画
│   ├── fishing/                     # 釣りミニゲームUI
│   ├── shop/                        # 装備ショップ
│   ├── encyclopedia/                # 魚図鑑
│   ├── hud/                         # HUD表示
│   └── shared/                      # 共通コンポーネント
├── hooks/                           # カスタムフック
├── utils/
│   └── storage.ts                   # localStorage + Firestore 保存切替
└── data/                            # ゲームデータ (ノード, 魚, 装備, イベント)
```

## ローカル開発

```bash
git clone https://github.com/lutelute/Tsuri_sugoroku.git
cd Tsuri_sugoroku
npm install
npm run dev        # 開発サーバー起動
npm run build      # プロダクションビルド (tsc + vite)
npm run lint       # ESLint
```

## デプロイ

`main` ブランチにプッシュすると GitHub Actions が自動で GitHub Pages にデプロイします。

ワークフロー: `.github/workflows/deploy.yml`

### 図鑑から釣り場を探す

釣った魚や影絵を選んで「この魚に会える釣り場」を開きます。対局中は図鑑で選んだ人の現在地から、近い順・かかりやすい順に探せます。道順は中継マスの表示を省き、線路は歩数0で計算します。確率は今の装備・漁場で最初にかかる1匹についての値です。数ねらい・ふつう・大物ねらい・船釣りの札で、各釣り方の最大値と釣り場ごとの確率を比べられます。手番の残り回数や所持金による制限は旅先の予測には含みません。タイトルでは分布のみを表示します。
