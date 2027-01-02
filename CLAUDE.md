# Tsuri Sugoroku (釣りすごろく) - プロジェクト解説

## プロジェクト概要
日本全国を巡るすごろくボードゲーム。各地で釣りをして魚を集め、スコアを競う。
- **リポジトリ**: https://github.com/lutelute/Tsuri_sugoroku
- **GitHub Pages**: https://lutelute.github.io/Tsuri_sugoroku/
- **デプロイ**: mainブランチにpushすると GitHub Actions で自動デプロイ

## 技術スタック
- React 19 + TypeScript 5.9 + Vite 7 + Tailwind CSS v4
- Zustand 5 (状態管理、シングルストア)
- Firebase Auth (Email/Password) + Cloud Firestore
- `verbatimModuleSyntax: true` — 型のみのインポートには `import type` が必須

## ビルド・開発コマンド
```bash
npm run dev          # 開発サーバー起動
npx tsc --noEmit     # TypeScript型チェック
npx vite build       # プロダクションビルド
```

## ファイル構成

### `src/game/` — ゲームロジック（React非依存の純粋関数）
| ファイル | 内容 |
|---------|------|
| `types.ts` | 全型定義（BoardNode, Fish, Player, GameState, Equipment等） |
| `constants.ts` | ゲームバランス定数（釣り・装備・スコア・ペナルティ等） |
| `fishing.ts` | 魚の選択、サイズ生成、大漁判定、バイト遅延計算 |
| `equipment.ts` | 装備管理（レベル、耐久度、修理、ダメージ、インベントリ） |
| `events.ts` | イベントカード効果の適用 |
| `movement.ts` | ボード上の移動・経路計算 |
| `scoring.ts` | 最終スコア計算（魚ポイント+ボーナス） |
| `city.ts` | まちづくりモード（区画・建設/再開発/買収・RCI需要・電力・公害・月末シミュレーション・災害・目的地・まちイベント） |

### `src/data/` — 静的データ
| ファイル | 内容 |
|---------|------|
| `fishDatabase.ts` | 魚300種のデータ（276種にWikipedia URL付き） |
| `boardNodes.ts` | ボードのノード定義（日本全国の釣りスポット） |
| `boardEdges.ts` | ノード間の接続定義 |
| `japanGeo.ts` | 自動生成: 都道府県ポリゴン・海岸線・県境（`scripts/build-japan-geo.mjs`） |
| `realisticData_nodes.ts` | 日本列島盤のマス。座標は `scripts/relayout-nodes.mjs` が実在地の緯度経度から生成 |
| `equipmentData.ts` | 装備データ（竿5段階・リール5段階・ルアー5段階） |
| `eventCards.ts` | イベントカード定義（良・悪・ランダム） |

### `src/store/` — Zustand ストア
| ファイル | 内容 |
|---------|------|
| `useGameStore.ts` | メインゲーム状態。画面遷移、ターン進行、釣り、ショップ、イベント全て管理 |
| `useAuthStore.ts` | Firebase認証状態（user, loading, signIn/signUp/signOut） |

### `src/hooks/` — カスタムフック
| ファイル | 内容 |
|---------|------|
| `useFishing.ts` | 釣りミニゲームの全フェーズ制御（バイト待ち→ストライク→リーリング→結果） |
| `useRoulette.ts` | サイコロ演出 |

### `src/lib/` — 外部サービス連携
| ファイル | 内容 |
|---------|------|
| `firebase.ts` | Firebase App初期化 |
| `seats.ts` | 席ごとのログイン（`dbOf(uid)` でその人として読み書き・`releaseSeats` で外す） |
| `webkit.ts` | Safari 系か。Firestore は必ず `firebase.openStore` で開く（Safari 系は long polling。素の `getFirestore` で開くと、読み込みが止まることがある） |
| `firestore.ts` | Firestore CRUD（プロフィール、図鑑、装備、お金、ユーザー検索） |

### `src/components/` — UIコンポーネント

#### `screens/` — 画面
- `TitleScreen.tsx` — タイトル画面（ログイン状態表示、続きから、図鑑）
- `LoginScreen.tsx` — ユーザー名+パスワードでログイン/新規登録
- `SetupScreen.tsx` — ゲーム設定（人数、名前、ユーザー紐付け、引き継ぎモード、ターン数）
- `GameScreen.tsx` — メインゲーム画面（マップ、HUD、オーバーレイ制御）
- `ResultScreen.tsx` — 結果画面（スコア詳細）

#### `fishing/` — 釣りミニゲーム
- `FishingChoiceOverlay.tsx` — 通常釣り or 船釣り選択（装備チェック含む）
- `FishingOverlay.tsx` — 釣り全体のコンテナ
- `WaitingPhase.tsx` — バイト待ちフェーズ
- `StrikingPhase.tsx` — ストライク判定（タイミングゲーム）
- `ReelingPhase.tsx` — リーリング（タップゲーム、テンション管理、制限時間）
- `FishCaughtModal.tsx` — 釣果表示（大漁ボーナス含む）

#### `encyclopedia/` — 魚図鑑
- `EncyclopediaOverlay.tsx` — 図鑑一覧（レア度別、収集率表示）
- `FishCard.tsx` — 魚カード
- `FishDetail.tsx` — 魚詳細（Wikipedia外部リンク付き）

#### その他
- `shop/ShopOverlay.tsx` — ショップ（装備購入・修理）
- `inventory/InventoryPanel.tsx` — インベントリ管理（装着・解除・修理）
- `event/EventOverlay.tsx` — イベントカード表示
- `rest/RestOverlay.tsx` — 休憩所（修理可能）
- `creel/CreelOverlay.tsx` — 釣果バッグ
- `map/JapanMap.tsx` — 日本地図ボード
- `roulette/RouletteOverlay.tsx` — サイコロ演出
- `hud/` — HUD要素（AllPlayersBar, TurnIndicator）
- `shared/` — 共通部品（Button, ProgressBar, FishIllustration, Modal）

## 主要な機能・仕様

### 画面遷移
```
title → login → title
title → setup → game → result → title
```

### ターン進行
```
idle → roulette → path_selection(分岐あり) or node_action →
  fishing_choice → fishing / shop / event / rest → action_choice → turn_end
```

### 釣りミニゲーム（5フェーズ）
1. **cast** — キャスト演出（1.5秒）
2. **waiting** — バイト待ち（ルアーレベルで短縮。ルアーなしで2.5倍遅延）
3. **strike** — ストライク判定（回転するバーの緑ゾーンにタイミングを合わせる。竿レベルで緑ゾーン拡大）
4. **reeling** — リーリング（タップで巻き上げ。テンション管理+制限時間20秒）
5. **result** — 結果表示（釣果 or 逃走）

### 装備システム
- **3種類**: 竿(rod)、リール(reel)、ルアー/エサ(lure) — 各レベル1~5
- **インベントリ制**: 複数所持可能、1つずつ装着
- **耐久度**: 釣り毎に消耗（Lv高いほど消耗少）、0で壊れて自動解除
- **修理**: ショップ・休憩所で修理可能（耐久度1ptあたり¥15）

### 装備能力（重み付きシステム）
全能力に竿・リール・ルアーが重み付きで寄与する。`getEffectiveLevel()` + `interpolateBonus()` で実数レベルから連続的にボーナスを算出。

| 能力 | 主力装備 | 効果 |
|------|---------|------|
| strike | 竿(0.6) | ストライク緑ゾーン拡大 |
| reeling | リール(0.6) | タップ効果UP |
| rareChance | ルアー(0.7) | レア魚出現率UP |
| biteSpeed | ルアー(0.7) | バイト待ち短縮 |
| sizeBonus | 竿(0.7) | 大物サイズ出現 |
| rarityBoost | 竿(0.6) | レア度全体底上げ |
| tensionTolerance | リール(0.7) | テンション上限UP |
| tairyouChance | ルアー(0.7) | 大漁（複数匹ヒット） |

### 装備なしペナルティ
- **竿なし**: 釣り不可（FishingChoiceOverlayでブロック）
- **リールなし**: タップ効果30%、テンション上昇1.8倍
- **ルアーなし**: コモンのみ、バイト待ち2.5倍

### 船釣り
- ¥10,000で船釣り可能（レア以上の魚のみ出現）
- FishingChoiceOverlayで通常/船釣りを選択

### レア度別難易度
`RARITY_DIFFICULTY` テーブル（useFishing.ts内）で、レア魚ほどテンション上昇+魚の抵抗が増し、タップ効果が減少。mythicalでも20秒あれば釣り上げ可能なバランス。

### 大漁システム
ルアーレベル依存で確率発動。1~3匹の追加魚を自動取得。

### 魚図鑑
- 300種（common 100 / uncommon 60 / rare 60 / legendary 56 / mythical 24）
- 276種にWikipedia日本語版へのリンク付き
- FishDetail画面で「詳しく見る（Wikipedia）」リンク表示

### イベントカード
- 良いイベント: お金獲得、装備アップグレード、魚ボーナス、追加ターン
- 悪いイベント: お金損失、ターンスキップ、装備ダメージ（竿折れ/リール浸水/ルアー損傷等）
- ランダムイベント: 混合効果（猿の悪戯、熊出没等の装備破壊含む）

### Firebase認証 + データ永続化
- ユーザー名+パスワードでログイン（内部的に `{username}@tsuri.local` のEmail/Password認証）
- Firestore構造:
  ```
  users/{uid}/profile     — displayName, createdAt
  users/{uid}/encyclopedia — 図鑑データ
  users/{uid}/equipment   — 装備データ（ゲーム間引き継ぎ）
  users/{uid}/money       — 所持金（ゲーム間引き継ぎ）
  usernames/{username}    — uid逆引き
  profiles/{uid}          — displayNameLower検索用
  ```
- ゲスト（未ログイン）はlocalStorageにフォールバック

### 引き継ぎモード
- SetupScreenで「引き継ぐ」/「引き継がない」を選択可能
- 引き継がない場合は全員初期装備(Lv1)+初期所持金(¥3,000)で公平スタート
- 紐付けユーザーがいる場合のみ表示

### ゴール賞金
- ゴール到達順に ¥10,000 / ¥6,000 / ¥3,000 / ¥1,000 を獲得
- 次回引き継ぎ時に反映

### スコア計算（ResultScreen）
- 魚ポイント合計
- レア度ボーナス
- 地域コンプリートボーナス
- 図鑑コンプリート率ボーナス
- 巨大魚ボーナス(サイズ1.5倍以上で+200pt)
- ゴール順位ボーナス
- 残金ボーナス(×0.5)

## 注意事項・実装パターン

- **型インポート**: `verbatimModuleSyntax: true` のため `import type { ... }` を使用
- **Firestore書き込み**: fire-and-forget パターン（`.catch(() => {})`）
- **装備レベル**: `getEffectiveLevel(equipment, ability)` で加重平均実効レベルを算出
- **ボーナス補間**: `interpolateBonus(values[], level)` でレベル別配列から連続値を補間
- **ノードアクション制限**: 釣りは1ターン最大3回まで (`MAX_FISHING_PER_TURN = 3`)
- **ゲーム保存**: ターン終了時にlocalStorageへ自動保存、ゲーム終了時にFirestoreへ装備・お金を保存

## v2.0.0 リニューアル記録（2026-05-30）

「Opus 4.8 ならどう作るか」を起点にした和モダン全面刷新＋機能改修。詳細は `CHANGELOG.md` 参照。

### デザイン（和モダン・浮世絵）
- テーマ: 藍×朱×金×和紙トークン（`index.css @theme`）、青海波背景、和フォント（毛筆/明朝/ゴシック、`index.html` で読込）
- 魚イラスト(`FishIllustration.tsx`)を有機的な造形に再設計（背びれ/二又尾びれ/胸びれ/陰影グラデ/うろこ/レア度オーラ）
- 地図(`JapanMap`/`MapNode`/`MapEdge`/`PlayerToken` + 新規 `map/landmass.ts`): 日本列島の陸地シルエット・金の海路・方位・地方名・漢字記号のマス・地図ピン型の駒
- 統一SVGアイコン集（新規 `shared/Icon.tsx`）で絵文字を置換。共通UI＋全オーバーレイを統一

### 重要な運用上の前提
- **Firestore セキュリティルールは `firestore.rules` をデプロイ済み前提**（usernames/profiles/rankings は公開読み取り・書き込みは本人の分だけ、users/* は本人だけ）。未デプロイ/ロックだと検索・番付・引き継ぎ・図鑑同期が permission-denied で全滅する。`firebase.json` 同梱。
- **ゲストは認証セッション専用＋ローカル保存**（`storage.getUid()` が isGuest 時 null）。新規ゲストは usernames/profiles に載せない。
- **未ログインでも紐付けプレイ可**: 席につないだ人のデータは、その席のログインで読み書きする（この端末のログインは要らない）。
- **マルチプレイ引き継ぎ**: 席につないだアカウントごとに Firebase のアプリ（`seat-{uid}`）を分けてログインを残す（`src/lib/seats.ts`）。uid を受け取る Firestore の関数は `dbOf(uid)` を使い、`db` で人のデータを書かない（ルールで断られる）。
- **同じデータベースを使うほかのアプリ**: 音符のゲーム（`onpu_beat_flash`）とおてつだいアプリ（`otetsudai-adventure`）。ルールを変えるときは `npm run test:rules` で 3 つとも確かめる。

### テスト
- Vitest + `src/**/*.test.ts`（純粋ロジックのみ、tsconfig.app から除外）。`npm test` / `npm run typecheck`。
- 乱数は `utils/random.ts` の `setRandomSource`/`mulberry32` で決定論化可能。
- CI(`.github/workflows/deploy.yml`)は check(typecheck/lint/test)→build→deploy。lint は既存 react-hooks 警告のため当面 `continue-on-error`。

### ロールバック
旧本番は commit `d718428`（タグ `pre-wamodern-renovation`）。`git reset --hard d718428 && git push --force-with-lease origin main`。


## v4.0.0 地図刷新 + まちづくりモード（2026-09-27）

詳細は `CHANGELOG.md`。

### 地図（`src/components/map/`）
- 座標系: `x = 84 + (lon - 127.7) * 67.6`, `y = 1445 - (lat - 26.2) * 79.4`（`mapTheme.projectLatLon`）。地形・マス・スクリプトすべてこの式で一致させる。
- 地形は `MapTerrain.tsx`（静的・memo）。データは `src/data/japanGeo.ts`（生成物・直接編集しない）。再生成: `node scripts/build-japan-geo.mjs [japan.topojson]`。出典表記（地球地図日本・国土地理院）を地図下に表示している。
- マス座標の再計算: `node scripts/relayout-nodes.mjs`（LATLON 表 → 投影 → 陸地に留める → 最小間隔31の反発 → 中継マスは中点）。マスを足したら LATLON に緯度経度を追加する。
- カメラ `useMapCamera.ts`: 操作中は viewBox 属性を直接更新（React 再描画なし）。ズーム段階は svg の `data-lod`（far/mid/near）→ `index.css` の `.lbl-*` / `.lod-*` で出し分け。
- 地名ラベル `labelLayout.ts`: 重なり回避で LOD ごとのずらし量を事前計算し、CSS 変数（--nx/--mx/--fx…）+ transform で適用。**`LABEL_FONT` と index.css のフォントサイズは一致させること。**
- 盤は日本列島盤だけ（v4.5.0 でジグザグ盤・島ホップ盤と `LegacyTerrain`・`landmass.ts` を削除）。

### まちづくりモード
- `settings.mode === 'city'`。状態は `GameState.city`（`CityState`）。1巡=1か月、`nextPlayer` でラウンドが進むと `simulateRound` → `turnPhase: 'city_report'`。
- 町マス到着は `executeCityNodeAction`（ストア末尾）。町パネル `turnPhase: 'city'`（`components/city/CityOverlay.tsx`）。祭り・釣り・店・湯治は町パネルから寄り道し、終われば行動選択/町パネルへ戻る。
- 1訪問の工事は `CITY_ACTIONS_PER_VISIT`(2) 回。引き継ぎ（Firestore の装備・お金保存）はまちづくりでは行わない。ランキング登録もしない。
- 経済バランスは `city.test.ts` と、一時的な試算テスト（`simulateRound` を36回回す）で確認して調整した。

### 開発時の注意
- リポジトリが iCloud 同期下（~/Documents）にあり、`node_modules` が退避（dataless）されると cat/grep/vite が固まる。`npm ci` で復旧する。
- 同じ理由でファイル変更イベントが遅れて届き、Vite 開発サーバーが遅れて再起動・再読み込みすることがある。ブラウザ確認が不安定なときは `NODE_ENV=development npx vite build --mode development --outDir <tmp>` を静的配信すると安定する（DevPanel も使える）。


## v4.1.0 係（エージェント）分担での作り込み（2026-09-27）

ユーザーの「まだまだしょぼい」「難易度調整係やミニゲーム係がいないと全体把握できない」を受け、役割別のサブエージェント（難易度調整係・ミニゲーム係・演出係・まちづくり企画係）で監査→実装し、リーダーが統合した。詳細は `CHANGELOG.md`。

### 追加された主なモジュール
- `src/game/cpuAI.ts` + `components/cpu/CpuDriver.tsx`: CPU 対戦相手（堅実/独占/目的地）。CpuDriver は App に取り付け、手番の段階ごとに1手ずつ実行。CPU の釣りは `cpuFish`（確率判定）で、ミニゲームは遊ばない。CPU の図鑑はローカル保存しない。
- `src/game/cityAwards.ts` + `components/city/CityYearEndOverlay.tsx`: 3月の年度末大決算と称号（賞金/罰金）。年度は4月始まり（12巡目=1年度3月）。
- `city.ts` の空き家（`vacant`/`lowMonths`・`renovate`）、視察（`recordInspection`・`inspections`）、発展度（`TownState.tier/land/base`・`effectiveLandValue`）。独占は「もとの区画数（base）以上を1人で所有」。独占中の町は発展しても区画が増えない（囲い込み）。
- 経済の数値はすべて `CITY_ECONOMY`（難易度調整係が `balance.city.sim.test.ts` で計測・調整）。釣り旅は `balance.fishing.sim.test.ts`。数値を変えたらこの2つのシミュレーションテストを必ず通す。
- 釣りミニゲーム: `components/fishing/reelSim.ts`（やり取りの純粋シミュレーション・RARITY_DIFFICULTY）、`strike.ts`（合わせ判定）、`reelBots.ts`（公平性テスト用ボット）。
- 演出: `components/fx/*`（3Dサイコロ・判子・紙吹雪・数え上げ等）。CSS は index.css 末尾の係ごとのブロック（演出係 `fx-`、ミニゲーム係 `fg-`）。

### ルールの変更点
- まちづくり: ゴール賞金は1人1回の着順制（ストアの `cityGoalClaims`）。移動カードでゴールしても上がらない。村マスは必ずまちの出来事、中継マスは道中イベント。平凡な月の決算は全画面を出さず上部のお知らせ。
- 釣り旅: 県庁の祭りの後に釣具店へ寄れる（shopTier があれば）。最初のゴールから `GOAL_CLOSE_ROUNDS`(10) 巡で締め切り（`firstFinishTurn`）。

### ふりがな
- 単漢字の金・来・回・光・先は誤読の元なので登録しない（熟語で登録）。新しい語を出すときは `furigana.ts` に熟語で足す。

## v4.2.0 まちづくり第2弾：桃鉄の遊び（2026-09-27）

カード係・名産係・貧乏神係・難易度調整係が桃鉄の核を足し、リーダーがストアと画面に統合した。詳細は `CHANGELOG.md`。

### 追加された主なモジュール
- `src/game/cityCards.ts`: カード（急行/特急/ぶっとび/牛歩/地上げ/工事券/保険/誘致）。使うのは `playCard`（`use〜` という名前は react-hooks の lint に引っかかるので付けない）。手札は `MAX_HAND`(4)、売り場は `CARD_SHOP_CLASSES`（大都市・商都）。UI は `components/city/CardHand/CardPlayBar/CardShop.tsx`。
- `src/data/citySpecialties.ts` + `src/game/citySpecialties.ts`: 22県庁の名産（物件）。経済は `SPECIALTY_ECONOMY`。地方独占で収入2倍・称号「○○の顔役」（`cityAwards.ts` の kaoyaku）。UI は `SpecialtyCard/SpecialtyIcon.tsx`、地図は `CityLayer.tsx` の `SpecialtyMarks`。
- `src/game/binbo.ts`: 貧乏神（`CityState.binbo`）。目的地の一番乗りで一番遠い人に `attachOnDestination`、移動時に `transferOnMove`（ストアの `binboAfterMove(path)` を全ての移動経路で呼ぶこと）、月末に `tickMonth`→`binboMischief`。数値は `BINBO`。UI は `BinboFigure/BinboOverlay/BinboAttachToast.tsx`。
- `city.ts`: 季節（`SEASONS`/`seasonOf`）、町の利用料（`visitorFees`）、目的地の特需（`startBoom`・`CityState.booms`）、年度で上がる目的地賞金（`destinationYearMul`）。
- `pathfinding.getReachableNodes(start, steps, stopNodes)`: 目的地は途中で止まれる（通り抜けも可）。

### 実装上の注意
- GameScreen の直下に並ぶお知らせは key に接頭辞を付ける（`toast-${seq}` と `binbo-${seq}`）。同じ seq で key が衝突すると React が DOM を複製する。
- 貧乏神のお知らせは瓦版が消えてから出す（重なり防止）。
- 数値を変えたら `balance.city.sim.test.ts` を必ず通す（名産・利用料・目的地・貧乏神も含めて計測している）。
- DevPanel: カード配布 / 貧乏神（あと1か月で大貧乏神）/ 貧乏神の悪さ（その場で月末の悪さ）/ 目的地へワープ。

## v4.3.0 遊び方・モーションガイド・テンポ（2026-09-27）

案内役・テンポ係・演出係の分担。詳細は `CHANGELOG.md`。ユーザーは「文章より動いて教える」案内を望んでいる。

### 案内（`src/components/guide/`）
- `guideRules.ts`: どの場面で何を指すか（`GUIDES`・`pickGuide`・`stillValid`）。案内の対象は各画面の `data-guide="..."` 属性。**属性を消すと `guideRules.test.ts` が落ちる**（案内先が画面にあることを確かめている）。
- `GuideLayer.tsx`（GameScreen に取り付け）: 指差し・輪・吹き出し。押すか場面が進むと見たものとして `useGuideStore.markSeen`（localStorage `tsuri_guide_seen`）。対象が下の固定帯の裏やスクロール外なら `guideDom.revealGuideTarget` で寄せる。閉じる判定は pointerdown なので、スクリプトの `click()` では閉じない。
- `GuideMapLayer.tsx`（JapanMap に取り付け）: 地図の座標で道の光・駒の輪・目的地への矢印。viewBox の直書きに追従し、再描画しない。
- `HowToPlayOverlay.tsx` + `howToPages.ts` + `HowToDiagrams.tsx`: 遊び方の画面。数値は定数から読む。文字の漢字がすべてふりがなで読めることをテストしている（新しい文を足したら `furigana.ts` に熟語で読みを足す）。
- 新しい機能を足すときは、初めての場面の案内と遊び方のページも一緒に用意する。

### テンポ（`src/game/tempo.ts`）
- 時間の数字（`MOVE_STEP_MS` など）と、お知らせの順番待ち・月末の出し分け・行動選択の自動終了の判定は `tempo.ts` の純粋関数。CPU の速さは `useSettingsStore.cpuSpeed` と `useTempoScale(isCpuTurn)`（人の手番は常に等倍）。
- CPU の1手は `components/cpu/cpuStep.ts`（CpuDriver は呼ぶだけ）。貧乏神の悪さの画面が出ている間は CPU を止めて覆いを外す。
- お知らせはストアの順番待ちに積む（`cityToast` を直接上書きしない）。見出しは「名前：〜」の形。
- `src/store/tempo.flow.test.ts` が本物のストアと CPU で1局を最後まで進め、固まらないこと・月末の全画面が月1回未満・人の1手番の操作が6回未満であることを確かめる。流れを変えたら必ず通す。

### 演出
- 下から出る画面は `fx/BottomSheet.tsx`。地図の SVG に後から差し込む SMIL は文書の時計で始まるので動かないことがある。地図の動きは CSS アニメで作る。
- 貧乏神の人形は `map/useDisplayedBinbo.ts` で表示だけ遅らせる（ストアはすぐ移る）。

## v4.4.0 地方独占を珍しく・釣り旅の終盤（2026-09-28）

名産係・難易度調整係の分担。詳細は `CHANGELOG.md`。

- **名産は26**: 県庁22か所と、名物で知られる町4か所（函館・松本・和歌山・岡山）。どの地方も3つ以上。名産のあるマスは `CITY_SPECIALTIES` にある町マス（県庁に限らない）。`citySpecialties.test.ts` が「すべて isTown」「どの地方も3つ以上」を確かめる。地方独占は36か月・4人で約45%の局に起きる（`balance.city.sim.test.ts` の目標30〜60%）。
- **釣り旅の締め切り**: `src/game/deadline.ts` の `fishingLastTurn(firstFinishTurn, maxTurns)` が唯一の計算（ストアの終了判定・上部の「締切まで」・CPU の道選び・シミュレーションが共通で使う）。最初のゴールから `GOAL_CLOSE_ROUNDS`(7) 巡、ただし `MIN_CLOSE_TURN`(40) 巡目より前には終わらない（ゴール直行の抜け道を塞ぐ）。

## v4.5.0 iPad の声への対応（2026-09-29）

詳細は `CHANGELOG.md`。

- 盤は日本列島盤だけ。`BOARD_NODES` / `BOARD_EDGES` は `realisticData_*` をそのまま指す。
- 3D サイコロは出目の面を上にして止まる。向きは `fx/diceFaces.ts` の `diceTransform`（関数の並びを振る前後で同じにして CSS の遷移で転がす）。**ヘッドレスの WebKit（Playwright）は preserve-3d を平たく描く**ので、サイコロの見た目は Chromium か実機で確かめる。
- 釣果の記録: `CaughtFish.via`（大漁/イベント/お祭り＝県庁の祭りの特別な釣り）。魚籠（`CreelOverlay`）の「みんな」は全員の `caughtFish` を巡ごとに新しい順で並べる。イベントの魚は `applyEventCard(fishId)` で画面の魚をそのまま渡す。
- iPad の見え方は Playwright の WebKit + `devices['iPad Pro 11']` でおおむね再現できる。盤や地図がおかしいときは、まず端末の localStorage を疑う。


## v5.0.0 見た目とゲーム性の全面的な作り込み（2026-11-11）

撮影係（全画面の撮影と美術監査）と企画係の報告をもとに、係（損得・釣り・お題・難易度調整・海の絵・町の絵・晴れ舞台・札の絵・案内役）が分担し、リーダーが統合した。詳細は `CHANGELOG.md`。係の報告の写しは `.claude/handover/v6-wip/`（git には入らない）。

### ストア（`src/store/game/*`）
- `useGameStore.ts` は組み立てるだけ。部品: `sessionSlice`（新しい対局・再開）・`turnSlice`（サイコロ・移動・次の人・月末の呼び出し）・`moveHooks`（移動の直後: 運賃・貧乏神）・`cityArrival`（まちづくりの到着）・`monthEnd`（月末: 収入 → 保険 → 復興 → 貧乏神 → お題 → 釣り大会 → 年度末。純粋関数）・`citySlice`（町での操作・条例・線路）・`fishingSlice`（釣果は `landCatch` に集める）・`eventSlice`・`questHooks`・`notices`・`devSlice`。
- 状態やアクションを足したら `gameStore.shape.test.ts` の一覧にも足す。保存の互換も同じテストで見ている。
- 開発ビルドでは `window.__tsuri` にストアが出る（`src/main.tsx`）。

### まちづくりの新しい仕組み（どれも `src/game/` の純粋関数）
- 鉄道 `railways.ts`（`RAIL_ECONOMY`）: 線路のマスは `getReachableNodes(…, passThrough)` で歩数0・止まれない。歩数の表示は `countedSteps(path, rails)`（`path.length - 1` を使わない）。経路探索には手数の上限 `SEARCH_BUDGET` がある。
- 町長と条例 `mayor.ts`・`mayorAI.ts`: 条例は **工事の回数を使わない**・1か月に1回（`TownState.lastEnact`）。CPU は町に入ったら工事の前に `chooseOrdinance`。
- 復興 `recovery.ts`、町の特色 `cityTraits.ts`・`data/cityTraits.ts`、お題 `cityQuests.ts`（`CityState.quests`）、魚市場 `fishMarket.ts`（`FISH_MARKET`）、見込み札 `cityAdvice.ts`、行き先のおすすめ `pathAdvice.ts`、CPU の人物 `data/cpuPersonas.ts`。
- 物価 `priceScale(turn)`（`CITY_ECONOMY.yearScale`）: 賞金・罰・カードの値段・買い物代・魚の売値に掛ける。建設費と建物の収入には掛けない。
- 観光名所の育ちは `tourismGrowthDemand(幸福度)` が唯一の式（上限 `tourismGrowthDemandMax`。city・cityAdvice・mayorAI が共通で使う）。
- 数値を変えたら `balance.city.sim.test.ts`（26項目）と `balance.fishing.sim.test.ts` を必ず通す。機能ごとに切る掃引は `BALANCE_SWEEP='[{"off":["ordinances"]}]'`。

### 見た目
- 町の絵 `components/city/TownScene.tsx`・`townArt/`（確かめ用の一覧は開発ビルドで `?gallery=town`）。地図の町の姿は `map/townMarks.tsx`・置き場所 `townPlacement.ts`。
- 釣りの舞台 `components/fishing/scene/`（釣り場の景色は `sceneSpec.ts` がマスから選ぶ）。
- 魚の絵 `components/shared/fishArt/`: 体形の型 `forms.ts`（約60）× 魚ごとの指定 `src/data/fishForms.ts`（型・模様・色）を、描き方 `render.ts` で塗る。描き方は設定 `useSettingsStore.fishArt`（木版＝既定・描き分け・魚拓・もとの絵）で、タイトルと図鑑の上で切り替える。イカ・タコ・カニ・貝・サメ・エイ・ウナギなどは型を作らず、もとの絵（`FishIllustration.tsx` の `ClassicFish`）で描く。確かめ用の一覧は開発ビルドで `?gallery=fish&style=hanga&from=0&to=100`。魚を足したら `fishForms.ts` にも足す（`fishArt.test.ts` が見ている）。
- 図鑑の魚を足すときは `src/data/fishExtra/` に群ごとのファイル（`PACK = { fish, forms }`）を作り `index.ts` に並べる（1000 種図鑑。`fishData.test.ts` が決まりを見る）。図鑑ボーナスは1種15点（`ENCYCLOPEDIA_BONUS_PER_SPECIES`）。
- タイトル `components/title/`、結果発表 `components/result/`、札・祭り・店・温泉の絵 `event/EventArt*`・`capital/FestivalArt`・`shop/GearArt`・`rest/OnsenScene`（一覧は `?gallery=art`）。
- CSS は `index.css` の末尾に係ごとのブロック（接頭辞 `ad-` 損得・`tk-` 釣り・`qs-` お題・`um-` 海の絵・`tw-` 町の絵・`hr-` 晴れ舞台・`fd-` 札の絵）。色のトークンは `@theme` に定義したものだけを使う（未定義のクラスは黙って効かない）。
- **大文字小文字だけが違うファイル名を作らない**（macOS では同じファイルになり、CI の Linux で壊れる）。

### 確かめ方
- **見た目を作る・直すときは、まずスキル `tsuri-art`（`.claude/skills/tsuri-art/SKILL.md`）を読む**。描き直さずに使う部品・浮世絵の描き方の型・少ない撮影で確かめる手順・よくある崩れがある。
- 撮影: `NODE_ENV=development npx vite build --mode development --outDir <tmp>/dist` → `NODE_ENV=development npx vite preview --outDir <tmp>/dist --port 5340 --strictPort`（**preview にも NODE_ENV が要る**）→ `node scripts/shots.mjs --url http://localhost:5340 --out <tmp>/shots --size phone,ipad,ipad-land [--browser webkit] [--only 場面]`。ユーザーは iPad の Safari で遊ぶので、見た目を変えたら WebKit の iPad でも撮る。


## v5.5.0 途中でやめる・途中から仲間を増やす（2026-11-23）

詳細は `CHANGELOG.md`。ユーザーの指示: 子どもが遊ぶので途中でセーブかその場で精算して終われるように。プレイヤーは途中から追加できる（入れ替えはなし）。途中で登録した人は、それまでの釣果も図鑑に入れる。竿は引き継がない、お金は増えた分を足す。

- 純粋関数は `src/game/midGame.ts`: `isCalmPhase`（そのまま保存して再開できる段階）・`withLatePlayer`・`withLinkedAccount`・`lateLinkMoney`・`carryRosterIntoSave`（保存できない段階でやめたとき、番のはじめの保存に増えた仲間とつないだアカウントだけ足す）。
- ストアは `sessionSlice` の `saveAndQuit` / `addLatePlayer` / `linkPlayerAccount`。`startGame` も最初に保存する。`endGame` は `Player.lateLink` の人だけ「図鑑＋お金の増えた分（`startMoney` から）」を保存し、道具は保存しない。
- `Player` に `startMoney`・`joinedTurn`・`lateLink` を足した（古いセーブには無い。無ければはじめのお金から数える）。
- 画面は `components/session/`（`QuitSheet`・`MembersSheet`・文は `sessionText.ts`。漢字はふりがなで読めることをテスト）。アカウントの確かめ・作成は `lib/accountLink.ts`（副インスタンスで行い、この端末のログインは変えない。ゲーム設定の画面も同じものを使う）。
- `syncFromCloud` は図鑑を上書きせずに合わせる（途中の登録でゲストのログインが始まっても、対局中の魚が消えない）。
- 撮影の場面: `session-quit`・`session-members`。


## v6.0.0 くにづくり（2026-12-28）

詳細は `CHANGELOG.md`。ユーザーの指示は「街、国づくりの要素をマイクラ風に」「完全マイクラにして」「地下世界もあり」「大量に要素追加」「ストーリーを進めていろんなのが作れるように」「お手伝いポイントをそれに変えていく」。対局のルール・点数・保存には触らない（読むだけ）。

- 純粋関数 `src/game/kuni/`: `blocks`（ブロックと作り方。**番号は保存に使うので変えない・使い回さない**。`kuni.test.ts` に全番号の写し）・`world`（96×96×80、海面 `SEA`=40、地下の場所 `ZONES`、道しるべ `wayTo`）・`light`（空と明かり）・`plan`（足りない物を中間の物まで含めて数える `planCraft`）・`blueprints` と `bigWorks`（せっけいず・おおもの。置き場所は `findSpot`）・`nation`（段・住人・木の育ち）・`story`（章・おねがい・はつめい・村の頼み）・`creatures`（動物とようかいの数値）・`gather`（マスと魚 → 素材）・`save`・`basics`（軽い部品）。
- **地形の作り方を変えるときは `GEN` を増やし、前の番号の作り方も残す**。保存は「種（seed）から作った島との差」なので、そのまま変えると今までの島が壊れる。
- 地下の道は、全部掘り終えてから足場（`treads`）を置く。掘りながら置くと前の段を削って戻れなくなる。`story.test.ts` が、体の動きをそのまま使って行きと帰りを歩いて確かめる。
- ストア: `useKuniPocket`（軽い。対局中に拾った素材と「開いているか」。いつも読み込む）と `useKuniStore`（島。くにを開いたときだけ読み込む）。素材は GameScreen の `useKuniGather` がゲームのストアを見て足す。ゲームの乱数は使わない。
- 保存: この端末の `tsuri_kuni_*` と Firestore `users/{uid}/data/kuni`（番号 `rev` が進んでいたら上書きしない。負けたほうは `backup` に残す）。
- おてつだいポイント `src/lib/otetsudai.ts`: おてつだいアプリ（`otetsudai-adventure`）の GAS の API（`users`・`bank`・`withdraw`）。引き出す前に合い言葉（token）を端末に書き、返事が無ければ同じ token で送り直す（相手は同じ token を二重に引かない）。**開発中に本物のポイント帳へ `withdraw` を送らない**（手元の偽のサーバーで確かめる）。ポイント帳の番地と家族の名前は、このリポジトリ（公開）に書かない。
- 描画 `src/components/kuni/engine/`: 素の WebGL2（依存を足さない）。`engine`（毎コマ・操作）・`gl`・`mesher`（光る面は `GLOW`）・`textures`（16×16 で描く）・`body`（歩く体の当たり）・`mobs`（動物とようかい）・`actors`（住人と粒）・`works`（足場で建てる）・`icons`。
- 木は幹を先に書いてから葉（空いた所にだけ置くので先に書いたほうが残る）。葉を押しても幹を押しても木1本まるごと取れる（`wholeTree`）。
- 画面の文はひらがな・カタカナだけ（`kuniText.ts`・`story.ts`。テストが見る）。CSS は `index.css` の `kn-`。くにを開いている間は CPU の手番と案内が止まる。
- 島どうしを `toEqual` で比べると非常に遅い。`Buffer.compare` を使う。
- 確かめ方: 開発ビルドの島の左上「DEV」（押すと素材 +200、右クリックで町を一気に建てる）。`window.__kuni` に描画・ストア・地下の場所が出る（`devChapter` で章を進める）。撮影の場面: `kuni-start`・`kuni-build`・`kuni-story`・`kuni-cave`・`kuni-town`・`kuni-game`・`kuni-howto`。**Chromium のヘッドレスは `--use-angle=metal` などの指定がないと WebGL2 が出ない**（`shots.mjs` は指定済み）。


## v6.1.0 くにづくりの強化（アカウントごとの くに・上限のない強化）（2026-12-28）

詳細は `CHANGELOG.md`。ユーザーの指示: 「アカウント紐付けで，家が作れたり，道具が作れたり。無限を作るゲームみたいな感じで，どんどん強化していきたい」。

- 数の決まりは `src/game/kuni/mugen.ts` に集める。つよさ・ようかいの げんき・かかる かけらを **同じ割合**（20かいで10倍・+40で10倍、島は16島で10倍）で増やすので、どこまで行っても「すこし強くすれば次へ行ける」。片方だけ変えない（`mugen.test.ts` が進み方を見る）。数は `bigNum` で読む（まん・おく…・むげん）。
- `home.ts`（いえ。同じ場所で建て直す。自分で置いた物は残す）・`pit.ts`（あな。保存しない別の世界なので、作り方は自由に変えてよい）・`mix.ts`（まぜまぜ。4文字の印 = 色2つ・もよう・ちから）。
- **まぜブロックの番号は 160〜255**（`mix0`〜`mix95`）。どの番号がどの見た目かは島ごとの `nation.mugen.mix` が持つ。空きが無くなったら、島にも持ち物にも無い番号を使い回す（`slotFor`）。`HUES`・`PATTERNS`・`POWERS` は並びを変えない（印は保存に入る）。
- 人の切り替え: `useKuniPocket.who`（null = この端末のログイン）と `kuniUid()`。保存の名前は `kuniKey(part, uid)`。席のログインは `keepSeat(uid, true)` の人だけ対局が終わっても残す。ほかの人が拾った物は `users/{uid}/data/kuniPocket` に **合計を足していき**、受け取った分は島の `nation.got` に書く（二重に入らない）。
- あなの中は `KuniEngine.enterPit / leavePit`（`swap` で世界を入れ替える）。時計は止まり、写真は撮らない。ようかいは `seatBody` で体の入る所に置く。**大きい体を狭い所に置くと天井を抜けて倒せなくなる**ので、`mobs.test.ts` が60かい分を動かして確かめる。
- ブロックの絵は面ごとに違う。1枚ほしいときは `facePicture(key, 'top' | 'side')`（`tilePicture` にブロックの名前を渡すと落ちる）。
- 下から出る紙（`BottomSheet`）は body に描かれる。紙の上に出す物は `createPortal` で body に出す（指 `.kn-hand` がその例）。
- 確かめ方: DEV を Alt を押しながら押すと かけら ×1000。撮影の場面は `kuni-mugen`・`kuni-pit`・`kuni-who`。


## v6.2.0 しまじまの くに（島を増やす・ひろげる・つなぐ・アカウントに残す）（2026-12-28）

詳細は `CHANGELOG.md`。ユーザーの指示: 「島も追加していって，国が接続したり領土拡大したり。」「ちゃんとアカウント連携やデータ保持できるようにしたい」。

- 決まりは `src/game/kuni/sea.ts`（海図のマス `gx,gz`・値段・つながり・よその国・収入・呼び名。純粋関数）、地形は `isles.ts`（12種類・ひろげる `growLand`・町の順 `townPlan`・家の作りかえ `skinned`）。**`ISLE_GEN`=1 は公開済みなので変えない**（保存は地形との差。`sea.test.ts` に地形の写しがある）。変えるときは番号を増やし、前の作り方も残す。`sea.ts` の `LINE`・`DECK`・`linkKey` も保存とつながっている。
- 島は1つずつ別の 96×96×80 の箱。いまいる島だけが `nation.world` で、ほかは `kuniVault.ts` の `worldOf(id)`（6つまで持ち、足りなければ保存から戻す）。`nation.lands[].sum` は、ほかの島の調べの控え（`settled` が島を出るときに書く。いまいる島の分は古いことがある）。
- **保存は `src/store/kuniVault.ts` だけがする**（ストアからは `saveSoon` / `saveNow`）。クラウドは `users/{uid}/data/kuni`（本体。番号 `rev`）と `data/kuniIsle-{id}`（島ごと。印 `tag` が変わった島だけ送る）。本体と島は同じ取引で書き、番号が進んでいたら何も書かない（`blocked`）。状態は `SaveInfo`、画面は `KuniSave.tsx`。
- 家族の くには `Land.uid` がある島。中身は `fetchFamily` で読むだけで、保存に入れない・書きかえない。
- 描画 `engine/seas.ts`（遠くの島は半分の細かさ `far.ts`、すぐとなりの1つだけ本物の形 `near`）。**島を移るときは `e.move(…, lands)` の直後に必ず `setSea`**（`KuniPlay` の `sendSea`）。`lands` を渡し忘れると座標のずれが0になり、別の島へ着く。となりの島を書きかえたら `e.stale(id)`。
- 歩いて箱の端を越えると、そのコマの終わりに `onCross(id)` → `travel`。断られたら手前で止まる。
- 見わたしているとき（`isFar()`）は掘れない。島の名札（`.se-tag`）は `onFrame` で毎コマ動かす。
- エミュレーターで確かめるビルドは `VITE_FIREBASE_EMULATOR=1`（開発ビルドだけ効く）。2台の端末は Playwright の context を2つ作る。確かめること: 端末だけの くに → アカウントを作って持っていく → 2台めで続き → 両方で進めて止まる → 通信なし → もうひとりの くに → 家族の くに。
- 確かめ方: DEV を Alt を押しながら右クリックすると、島6つとつながりが一気にできる（`devSea`）。撮影の場面は `kuni-sea`。


## v6.3.0 4つの あそびで いえが できる（2026-12-28）

詳細は `CHANGELOG.md`。ユーザーの指示: 「家作れるようになるのが早すぎでは？あと釣りとの関係，町づくりとの関係，お手伝いポイントとの関係」「ゲームバランスも見ながら」。

- つながりの数は `src/game/kuni/crew.ts` に集める: 島＝もの、釣り＝ひと（`speciesFor` / `wishOf`。図鑑の種類の数から）、まちづくり＝かたち（`TOWN_PLANS`）、おてつだい＝て（`CREW`）。だいくさんは持ち物の `daiku` で、`blueprintCost` に入るので `planBuild` / `planCraft` がほかの素材と同じに数える。
- 住む人 = いえ・たべもの・すみたい ひと（`wishers(n)` = `max(0, base) + wishOf(fish)`）の一番小さい数。`nation.fish` は図鑑の種類、`nation.base` は v6.2 までに住んでいた人（−1 は、まだ数えていない古い保存）。
- 保存は `SAVE_V`=4。古い保存は `old`（はじめの章の順が前のまま。`chaptersOf(n)` で読む）と `base` で守る。**今までの くにの家・人・章を減らさない**。`useKuniStore.test.ts` に v3 の保存から開くテストがある。
- かまどが要る物（瓦・ガラス・レンガ）は、置いてあるかを `hasPlace` / `canMake` で見る。
- まちづくりの知らせは袋の中を `plan_<種類>`・`idea` の名前で通る（`isNews`。素材ではないので持ち物に入れない）。見つけるのは `useKuniGather` の `worksBetween`（人が新しく建てた物・線路だけ。買い取り・CPU の分・罰金の称号は数えない）。
- 数を変えたら `balance.kuni.sim.test.ts` を必ず通す（遊び方ごとに、何回止まるといえ・人が増えるか。表は `BALANCE_REPORT_DIR=…` で書き出す）。釣りの割合やポイントの数は仮の値。
- `shallows` / `shoalOf`（`engine/actors.ts`）が島のまわりを泳ぐ魚。駒の旗は `PlayerToken` の `useKuniFlag`（見た目だけ。対局の強さに関わる物を くにから渡さない）。
- 確かめ方: 撮影の場面 `kuni-first`（テント → かまど待ち → 人が来る → 海の魚）と `kuni-game`（駒の旗）。前の版の保存を新しい版で開く確かめは、前の commit を worktree でビルドし、localStorage を移して行う。


## v6.4.0 しまで つりと すいぞくかん（2026-12-29）

詳細は `CHANGELOG.md`。ユーザーの指示: 「国づくりの中でも釣りして，アイテムで，釣り竿で珍しい魚釣りたい。光り輝く，オーラ，虹，色々釣りたい。」「その上で，水族館とか建てたい。」

- 決まりは `src/game/kuni/` の `fishArt`（65種のドット絵・場所・13のかがやき `GLOWS`）・`tsuri`（抽選・やり取り `fightStep`・ずかん `landFish`・ごほうび `BOOK_STEPS`）・`tanks`（ガラスにふれた水を水そうとみなす）・`aquaWorks`（6つの建物。`Blueprint.book` = 要る種類の数）。
- **魚の id・`GLOWS` の並びは変えない**（`Nation.tsuri.book` に「数・いちばん大きいcm・かがやきのビット」で保存）。足すのは末尾。保存は `SAVE_V`=5。
- くにの魚は `nation.fish`（すごろくの図鑑の種類）と別。人の数や対局に関わらせない。
- 描画 `src/components/kuni/engine/`: `fishMesh`（絵を立体にする・光 `drawGlow`。水そうの中は `calm` で弱める。重なると白く飛ぶ）・`angler`（投げる→待つ→かかる→巻く→はねる→見せる）・`aquarium`（泳ぐ魚・水草。48ぴきまで）・`fishStage`（ずかんの小さな舞台）。画面は `KuniFish.tsx`、CSS は `index.css` 末尾の `fi-`。
- **足し算の光を透けた canvas に描かない**（Safari では消える）。`fishStage` は背景も WebGL で塗る。
- `.kn-dock` の直下は押せる物になる。紙吹雪のような飾りを置くときは `pointer-events: none` を付ける（つれた札のボタンが押せなくなった）。
- ガラスは `mesher.ts` の `glassFace` が、となりもガラスなら わくを描かない。
- 確かめ方: DEV を Command（Meta）を押しながら押すと ずかんがうまる（`devFish(種類の数)`）。`?gallery=kunifish&mode=kinds|glows&glow=N` で魚の一覧。撮影の場面は `kuni-fish`。「いまだ！」はゆれているので、Playwright の `click()` では間に合わない（`mouse.click` か `engine.hook()`）。


## v6.5.0 うみの そこと ふね（2026-12-29）

詳細は `CHANGELOG.md`。ユーザーの指示: 「どんどん追加」。

- 決まりは `src/game/kuni/umi.ts`（7つの海 `SEAS`・深さ・息 `airOf`・貝・ぬし・地形 `createDive`・泳げる所 `swimField`・ながれもの `DRIFTS`）と `umiWorks.ts`（建物。`Blueprint.deep` = 要る深さ）。海の底は「あな」と同じ仕組みで動く保存しない別の世界（`Pit.sea`）なので、作り方は自由に変えてよい。保存に入るのは `mugen.deep`（いちばん深い所。無くてもよい欄）と `log` だけで、`SAVE_V` は5のまま。
- 描画と動き `src/components/kuni/engine/`: `reef.ts`（海の生き物・群れ・うずまき・ぬし・うずしお・手の道具）・`boat.ts`（ふね。`Boat.update` は島の中身だけで決まるので `boat.test.ts` から動かせる）。`engine.ts` は、海の中では `swim`、船では `row`、ほかは `walk`。泳ぐ体は `surface()` で歩く体に戻す。
- **魚の色は `colorAt()` の番号に `FISH_PAL` を足して `stick` / `lit` に渡す**（足し忘れると茶色や黒になる）。`Glows` の関数は中で足している。
- 船は保存しない（島を開くと、しまった状態）。`unboat()` は降りるとき・見わたすとき・あなから戻されたときに呼ぶ。歩いて島の外へ出る決まり（橋が要る）と違い、船は `seas.beside(side)` があれば渡れる。島の箱の角には小島があるので、そこに当たると自動で上陸する。
- 画面は `KuniUmi.tsx`（海の中の札・息・あみ・ぬし）と `KuniPlay.tsx`（`onSea`・`onBoat`）、CSS は `index.css` 末尾の `um-`。
- 空いているブロックの番号は 152〜159。
- 確かめ方: 撮影の場面 `kuni-umi`・`kuni-fune`。深い所へは `window.__kuni.store.getState().enterSea(深さ)`（かぶとが要る）。遊び方の撮影は `kuni-howto`・`kuni-howto2` に分けた。


## v6.6.0 地図の絵・ことばの見直し・パソコンの操作（2026-12-29）

詳細は `CHANGELOG.md`。ユーザーの指示: 「文字とか日本語で普通使わないのが多い。全体見直してほしい」「剣が上手く使えなかった，道具がうまく持てなかった」「PCで利用も考えて」「すごろくのマスのカードの言葉が日本語でみたことない」「ポイント(地理)の見た目，十分いいのに改善できる」。

- **ことば**: 画面の文は、小学生がふだん聞く言葉だけにする。コードの名前（`ordinance`・`quest`・`specialty`・`acquire` など）や古いコメントの「条例・お題・名産・買収・再開発・視察・需要・番付・発展度」は、画面では「町の決まり・目標・名物・買い取り・レベルアップ・見回り・必要度・ランキング・町レベル」。カードの文は `eventCards.test.ts` が、効き目と合っているか・読めるか・古い言い方が戻っていないかを見る。**言葉を一括で置きかえない**（活用が壊れる。「産みて」「見つかりる」が公開版に出た）。やむを得ず置きかえたら、変わった文を全部読む。常用漢字に無い字は、ふりがなを付けるか言いかえる（魚の図鑑は `fishWords.test.ts` が見る）。
- **地図のマス** `src/components/map/pointArt/`: `towns`・`places`（町ごとの絵。中心 (0,0)・丸の半径 12、上は −20 くらいまではみ出してよい）・`kit`（部品）・`geom`・`look`（種類の色と選び方）・`PointToken`（地図の札）・`PointPicture`（地図の外に出すとき）。町マスを足したら絵も足す（`pointArt.test.ts`）。一覧は開発ビルドの `?gallery=points`。
- 上へはみ出す高さは `mapTheme.nodePop`。地名・家並みの置き場所はこれをよける。引いた地図では `.pt-art`・`.pt-badge` を隠し、色の丸だけにする。家並みの倍率は `townPlacement.TOWN_SCALE` と index.css の `.tw-town` をそろえる。
- **分かれ道の札**: `pathAdvice.topPaths` が、ねらい（釣り・お祭り・ゴールへ…）のちがう3つを選ぶ。CPU の道選びは `rankPaths` の先頭のまま（点は変えていない）。
- **おすすめの工事**: `cityAdvice.townMoves`（今のお金でできて、終わりまでに元が取れる物だけ）→ `TownMoves.tsx`。設定の「おすすめ」を切ると、分かれ道の札と一緒に消える。
- **キー**: ボタンに `data-cap="Enter" | "1".."9" | "Esc" | 文字`（`Button` は `cap`）を付けると `useBoardKeys` が押す。いちばん手前の押せる物だけが効く。釣りの連打は `useTapKey`、地図は `useMapKeys`、くには `KuniPlay` と `kuniText.KEY_ROWS`。`[data-cap]` の `position` は `@layer base` に置く（外に書くと Tailwind に勝って崩れる）。
- **水そうの魚**は島の番号と一緒に持つ（`engine/aquarium.ts`。島を移ったら入れ替える）。**浮くようかい**は、床から手の届く高さより上がらない（`mobs.ts`）。
- **カードめくり**（`.fx-flip-*`）は、`backface-visibility` だけに頼らず `visibility` でも裏と表を入れ替える。ヘッドレスの WebKit は `backface-visibility` を効かせず、後ろに書いた面を上に描く（実機の Safari で同じかは未確認）。
- 撮影 `scripts/shots.mjs` は画面の文言（`clickText`・`clickLabel`）で押す。文言を変えたら一緒に直す（「飛ばした場面」が出たらまずこれを疑う）。
- **置く所**は `src/game/kuni/put.ts` の `putSpot`（足もとなら前へずらす・宙なら下へ）だけが決める。ストアの `place`・画面の `onPlace`・描画の わく（`EngineEvents.spot`）が同じ答えを使う。クリックは「手に持った物を使う」（`engine.tap` に `this.tool` を渡す）、右クリックはいつでも置く。ブロックを持ったまま左を `HOLD_MS` より長く押すと掘る。
- **うごきの れんしゅう**（接頭辞 `do-`）: 手順と文は `components/kuni/dousa.ts`、動く絵は `DousaArt.tsx`、紙と札は `KuniDousa.tsx`。できたかは `KuniPlay` の `tick(id, 量)` が数える（みまわす・あるく・はしる・ジャンプは `engine.pose()`、ほかは押した知らせ）。控えは localStorage の `tsuri_kuni_dousa` だけで、島の保存には入れない。動きを足したら `DOUSA`・絵の `Hand`/`Result`・数える所の3つを足す。撮影の場面は `kuni-dousa`（ほかの場面は `kuniStart` が さそいを閉じる）。
- **おてつだいポイントは、つないだ くにだけに見せる**（v6.6.1）: ポイントが無い人も遊ぶので、画面の文に「おてつだい」を書くときは `hooks/usePointLink` で出し分ける（遊び方のページは `lines` と `helped`。`howToPages.test.ts` が見る）。つなぐ画面と引きかえは `KuniPoints.tsx`。選べる名前は `otetsudai.namesFor` だけが決める。持ち主は `kuniUid()`（この端末のログインの人ではない）。ポイントが無いと進めない物を作らない。


## v6.7.0 すごろくのゲーム性作り込み（釣り大会・みじかい旅・手早く進む）（2026-12-31）

詳細は `CHANGELOG.md`。

- **釣り大会** `src/game/tournament.ts`（`TOURNAMENT`）: 5巡目から10巡ごとに6巡間、全員からの最大距離が小さい釣り場（6〜14歩を優先）を会場に選ぶ。会場は `rollDice` の `stops` に入るので通過中でも止まれる。数えるのは会場で自分で釣った魚（`!caught.via`）の `points * size` の最高1匹。締め切りで賞金と `Player.tournamentPoints`（`ScoreBreakdown.tournamentBonus`）を配り、`endGame` でも未精算の釣果があれば精算する。CPU と `pathAdvice.ts` も会場を評価する。
- **みじかい旅（30巡）**: `SHORT_TRIP_TURNS`(30)・`SHORT_TRIP_INITIAL_MONEY`(6000)・`SHORT_TRIP_EQUIP_LEVEL`(2)、判定は `deadline.isShortTrip`。全員 Lv2 道具・¥6,000 で公平に始め、道具・お金はクラウドに持ち出さない（図鑑は保存）。ランキング（`RankingEntry`）には `ruleVersion: FISHING_RULE_VERSION`(2) と `shortTrip: true` の印を残す。
- **得点表示の整理**: `scoring.summarizeFishingScore` が「魚の得点・レアと巨大魚・地方と図鑑・（あれば）釣り大会・ゴールとお金」の4〜5行にまとめる（合計は `total` と一致）。`ResultScreen` と `RankingOverlay` で共通。
- **手早く進む**: `useSettingsStore.fastPlay`（`tsuri_fast_play`）と `tempo.tempoScale(isCpuTurn, speed, skipping, fastPlay)`。人の番の移動・到着・サイコロ・カードめくり・釣り演出の待ち時間も短縮する。
- **カードの魚とお祭り**: `eventCards.ts` の `multi_fish` は2〜4匹まで、幻の魚はカードから出さず名所の倍率（`SPECIAL_SPOT_MYTHICAL_MULT`=22）へ集約。県庁のお祭りの `special_fishing` は人間プレイヤーではミニゲーム勝負（`CapitalEventOverlay.tsx` → `applyCapitalChoice(id, won)`、CPU は確率のまま）。
