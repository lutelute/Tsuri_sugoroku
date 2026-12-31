// 案内役（モーションガイド）: どの状況で、どの案内を出すかの判定。
// React・DOM に依存しない純粋関数だけで書き、guideRules.test.ts で確かめる。
// 画面側（GuideLayer）は data-guide 属性で指し示す要素を探し、見つかったときだけ案内を出す。
import type { GameMode, GameState, NodeType, TurnPhase } from '../../game/types';
import { NODE_MAP } from '../../data/boardNodes';
import { CITY_ACTIONS_PER_VISIT, CITY_ECONOMY, isTown, monopolyOwner, recoveryMonthsLeft, RECOVERY } from '../../game/city';
import { getSpecialty, SPECIALTY_ECONOMY } from '../../game/citySpecialties';
import { GOAL_CLOSE_ROUNDS } from '../../game/constants';
import { MIN_CLOSE_TURN } from '../../game/deadline';
import { mayorOf } from '../../game/mayor';
import { traitIdsOf } from '../../game/cityTraits';
import { FISH_MARKET, isDerbyTurn, isFishingSpot } from '../../game/fishMarket';
import { railOptions } from '../../game/railways';
import { QUEST_GROUPS } from '../../game/cityQuests';
import { townNeeds } from '../../game/cityAdvice';

/** 地図の上に重ねる案内（GuideMapLayer が描く） */
export type GuideMapCue =
  | 'token'        // 手番の駒を輪で囲む
  | 'goal'         // 駒からゴールの方向へ矢印（釣り旅）
  | 'path'         // 分かれ道の各候補の道に光を流す
  | 'destination'  // 駒から目的地の方向へ矢印（まちづくり）
  | 'tournament'   // 駒から釣り大会の会場の方向へ矢印（釣り旅）
  | 'binbo';       // 貧乏神のとりついた駒を輪で囲む

/** 案内の判定に使う、いまの状況のまとめ */
export interface GuideContext {
  onGame: boolean;
  mode: GameMode;
  phase: TurnPhase;
  /** いまの手番の人が人間か */
  humanTurn: boolean;
  /** 人間が1人でもいるか（決算の画面は人が閉じるので CPU の手番でも出す） */
  anyHuman: boolean;
  /** CPU が1人でもいるか */
  anyCpu: boolean;
  /** 手番と段階の区切り。同じ段階では案内を1つまでにする */
  phaseKey: string;
  turn: number;
  playerIndex: number;
  nodeType: NodeType | null;
  inTown: boolean;
  /** 同じ釣りマスでもう一度釣れる（1回以上釣った後） */
  canFishAgain: boolean;
  /** 1ターンに同じ釣りマスで釣れる回数 */
  maxFishing: number;
  caughtCount: number;
  handSize: number;
  hasDestination: boolean;
  binboHolder: number | null;
  binboHolderName: string;
  /** 瓦版のお知らせの見出し */
  toastTitle: string | null;
  /** 貧乏神の月末の悪さの画面を表示中（この間は案内を出さない） */
  binboEventShown: boolean;
  /** 祭りの結果を表示中 */
  capitalResultShown: boolean;
  firstFinishTurn: number | null;
  /** 直近の月末決算がある（2か月目以降） */
  hasMonthReport: boolean;
  /** いる町での自分の建物の数と、独占している人 */
  myPlotsHere: number;
  monopolyHere: number | null;
  hasSpecialtyHere: boolean;
  /** いる町が復興特需（災害の後） */
  recoveringHere?: boolean;
  /** いる町の町長（mayor.ts） */
  mayorHere?: number | null;
  /** いる町に特色がある（古都・港湾都市など。cityTraits.ts） */
  traitsHere?: boolean;
  /** いる町で、いま線路を敷ける（自分の建物があり、隣に空いた中継マスがある。railways.ts） */
  railHere?: boolean;
  /** まちづくりで、いる町が釣り場（魚市場の帯が出る。fishMarket.ts） */
  fishTownHere?: boolean;
  /** まちづくりの釣り大会の月（7月） */
  derbyNow?: boolean;
  /** 釣果の画面に、魚市場の売値の内訳が出ている（まちづくり。釣りの最中は false） */
  fishSaleShown?: boolean;
  /** いる町に「足りないもの」がある（電気・公園・住宅など。cityAdvice.ts の townNeeds） */
  needsHere?: boolean;
  /** お題と今年の舞台がある（cityQuests.ts。古いセーブには無い） */
  hasQuests?: boolean;
  /** 釣り旅で釣り大会が開かれている（tournament.ts） */
  hasTournament?: boolean;
  /** 出ている大決算が最終決算（対局の最後の月） */
  finalYearEnd?: boolean;
}

export interface GuideText {
  title: string;
  body: string;
}

export interface GuideDef {
  id: string;
  mode: GameMode | 'both';
  /** 指し示す要素（data-guide の値）。状況で変わるものは関数 */
  target: string | ((ctx: GuideContext) => string);
  /** 同じ data-guide の要素が複数あるとき、すべてを囲む（既定は最初に見えている1つ） */
  union?: boolean;
  /** 出す条件 */
  when: (ctx: GuideContext) => boolean;
  /** 出している間ずっと満たすべき条件（省略時は when と同じ） */
  keep?: (ctx: GuideContext) => boolean;
  text: (ctx: GuideContext) => GuideText;
  /** 条件を満たしてから出すまでの間（ms）。画面が現れる演出を待つ */
  delayMs: number;
  /** 地図の上の案内 */
  map?: GuideMapCue[];
  /** 操作の結果として現れる案内。同じ段階で前の案内の直後でも出してよい */
  chain?: boolean;
  /** CPU の手番でも出す（人が閉じる画面の案内） */
  anyTurn?: boolean;
  /** これらを見ていたら出さない（同じことを別の場面で説明済み） */
  skipIfSeen?: string[];
}

const FISHING_NODES = new Set<NodeType>(['fishing', 'fishing_special']);

/** 手番の頭の案内は「〇〇の番」の帯が横切ってから出す */
const IDLE_DELAY = 1900;

/**
 * 案内の一覧。上から順に調べ、最初に条件を満たしたものを出す（1度に1つ）。
 * 全面の画面（決算・札・店など）を先に、手番の頭（idle）の案内を後ろに並べる。
 */
export const GUIDES: GuideDef[] = [
  // ===== 人が閉じる全面の画面 =====
  {
    id: 'city-yearend', mode: 'city', anyTurn: true, target: 'city-yearend', delayMs: 1800,
    when: c => c.phase === 'city_yearend',
    text: c => (c.finalYearEnd
      ? { title: '最後のまとめ', body: '最後のまとめだよ。総資産のランキングと賞を見たら、結果発表へ進もう。' }
      : { title: '1年のまとめ', body: '3月は総資産のランキングと賞の発表。賞には賞金がつくものもあるよ。' }),
  },
  {
    // 大決算のいちばん下（最終決算には出ないので、指す先が無ければ出ない）
    id: 'city-quest-next', mode: 'city', anyTurn: true, target: 'quest-next', delayMs: 500, chain: true,
    when: c => c.phase === 'city_yearend' && !c.finalYearEnd,
    text: () => ({ title: '来年の目標', body: `来年はこの${QUEST_GROUPS.length}つが目標。目的地は「注目の地方」に出やすいよ。` }),
  },
  {
    id: 'city-report', mode: 'city', anyTurn: true, target: 'city-report', delayMs: 1600,
    when: c => c.phase === 'city_report',
    text: () => ({ title: '月末のまとめ', body: '建物の持ち主にお金が入る。条件の良い建物は育つ（▲）よ。' }),
  },
  // ===== 止まったマスの画面 =====
  {
    id: 'event', mode: 'fishing', target: 'event-card', delayMs: 900,
    when: c => c.phase === 'event',
    text: () => ({ title: '何が起きる？', body: 'カードをめくろう。良いことも、悪いことも起きるよ。' }),
  },
  {
    id: 'city-event', mode: 'city', target: 'city-event', delayMs: 900,
    when: c => c.phase === 'city_event',
    text: () => ({ title: '町の出来事', body: 'カードをめくろう。お金がもらえることも、地震や台風が来ることもあるよ。' }),
  },
  {
    id: 'festival', mode: 'both', target: 'festival', delayMs: 1000,
    when: c => c.phase === 'capital_event' && !c.capitalResultShown,
    text: () => ({ title: '県庁のお祭り', body: 'どれか1つ選んで参加しよう。お金や魚がもらえることもある。' }),
  },
  {
    id: 'shop', mode: 'both', target: 'shop', delayMs: 900,
    when: c => c.phase === 'shop',
    text: () => ({ title: '釣具店', body: '釣りざお・リール・ルアーが買える。レベルの高い道具ほど釣りやすい。' }),
  },
  {
    id: 'rest', mode: 'both', target: 'rest', delayMs: 900,
    when: c => c.phase === 'rest',
    text: () => ({ title: '温泉でひと休み', body: 'お金がもらえて、いたんだ道具を直せるよ。' }),
  },
  {
    id: 'fish-choice', mode: 'both', target: 'fish-normal', delayMs: 800,
    when: c => c.phase === 'fishing_choice',
    text: () => ({ title: '釣り方を選ぼう', body: 'まずは「おまかせ」。小さい魚をたくさん釣るか、レアな大物をねらうかも選べるよ。' }),
  },
  {
    id: 'fish-spot', mode: 'both', target: 'fish-spot', delayMs: 800,
    when: c => c.phase === 'fishing_choice',
    text: () => ({ title: 'この釣り場の魚', body: 'ここで釣れる魚の数だよ。黒いかげは、まだ見ていない魚。良い道具で会える魚もいるよ。' }),
  },
  {
    id: 'fish-quick', mode: 'both', target: 'fish-quick', delayMs: 800,
    when: c => c.phase === 'fishing_choice',
    text: () => ({ title: 'かんたん釣り', body: '良い道具があると、ふつうの魚はタップが決まればすぐ釣れる。ここで切り替えられるよ。' }),
  },
  {
    // 釣果の画面（釣りの最中は時間を競うので出さない。釣り上げた後だけ）
    id: 'fish-sale', mode: 'city', target: 'fish-sale', delayMs: 1200,
    when: c => c.phase === 'fishing' && !!c.fishSaleShown,
    text: () => ({ title: '魚が売れた！', body: '売れた値段は、お店の多さと釣り場の状態で変わる。くわしくはここに出るよ。' }),
  },
  // ===== 分かれ道 =====
  {
    id: 'path', mode: 'both', target: 'path-list', delayMs: 600, map: ['path'],
    when: c => c.phase === 'path_selection',
    text: () => ({ title: '行き先を選ぼう', body: '金の輪がおすすめ。光っているマスならどこへでも行けるよ。' }),
  },
  {
    // 分かれ道の続き: 下の金の札（おすすめを切っているときは無いので出ない）
    id: 'path-best', mode: 'both', target: 'path-best', delayMs: 400, chain: true,
    when: c => c.phase === 'path_selection',
    text: () => ({ title: '行き先の札', body: '金の札が、いちばんのおすすめ。押すと1回で進めるよ。' }),
  },
  // ===== まちづくり: 町の画面 =====
  {
    id: 'city-dest-first', mode: 'city', delayMs: 900, map: ['destination'],
    target: c => (c.phase === 'city' ? 'actions-left' : 'destination'),
    when: c => (c.phase === 'city' || c.phase === 'action_choice') && !!c.toastTitle && c.toastTitle.includes('一番乗り'),
    keep: c => c.phase === 'city' || c.phase === 'action_choice',
    text: () => ({ title: '一番乗り！', body: '賞金に加えて、この町では工事が1回多くできる。次の目的地も決まったよ。' }),
  },
  {
    id: 'city-build', mode: 'city', target: 'build-options', delayMs: 300, chain: true,
    when: c => c.phase === 'city',
    text: () => ({ title: '何を建てる？', body: '◎は早く元が取れる。月にいくらお金が入るかを見て決めよう。' }),
  },
  {
    // 建物のある区画を選ぶと出る、再開発・買収の見込みの行
    id: 'city-preview', mode: 'city', target: 'action-preview', delayMs: 300, chain: true,
    when: c => c.phase === 'city',
    text: () => ({ title: 'もうかるか見てみよう', body: 'レベルアップや買い取りで、月にいくら増えるかと、何か月で元が取れるかが出るよ。' }),
  },
  {
    // 町の画面のいちばん上の札（おすすめを切っているとき・お金が足りないときは無いので出ない）
    id: 'city-best', mode: 'city', target: 'town-best', delayMs: 700,
    when: c => c.phase === 'city',
    text: () => ({ title: 'おすすめの工事', body: `押すと、すぐ工事ができる。1回の訪問で工事は${CITY_ACTIONS_PER_VISIT}回まで。` }),
  },
  {
    id: 'city-town', mode: 'city', target: 'plot-empty', delayMs: 700,
    when: c => c.phase === 'city',
    text: () => ({ title: '空き地に建てよう', body: `絵の中の空き地をタップして、建てる物を選ぼう。1回の訪問で工事は${CITY_ACTIONS_PER_VISIT}回まで。` }),
  },
  {
    id: 'city-needs', mode: 'city', target: 'town-needs', delayMs: 700,
    when: c => c.phase === 'city' && !!c.needsHere,
    text: () => ({ title: 'この町に足りないもの', body: '電気や公園が足りないと、建物が育ちにくい。足りない物を建てると町が育つよ。' }),
  },
  {
    id: 'city-recovery', mode: 'city', target: 'recovery', delayMs: 700,
    when: c => c.phase === 'city' && !!c.recoveringHere,
    text: () => ({
      title: '復興中！',
      body: `被害のあった町は${RECOVERY.months}か月のあいだ、建設・レベルアップ・空き家の修理が${Math.round((1 - RECOVERY.costMul) * 10)}割引き。住宅とお店も育ちやすい。`,
    }),
  },
  {
    id: 'city-specialty', mode: 'city', target: 'specialty', delayMs: 700,
    when: c => c.phase === 'city' && c.hasSpecialtyHere,
    text: () => ({ title: '名物を買おう', body: `この町には名物がある。持っていると毎月収入が入る。地方の名物を全部集めると収入${SPECIALTY_ECONOMY.monopolyMul}倍！` }),
  },
  {
    id: 'city-mayor', mode: 'city', target: 'enact-open', delayMs: 700,
    when: c => c.phase === 'city' && c.mayorHere === c.playerIndex,
    text: () => ({ title: '町長になった！', body: '町長は1か月に1回、町の決まりを作れる。この町にある全部の建物に効くよ。' }),
  },
  {
    id: 'city-fish', mode: 'city', target: 'town-fish', delayMs: 700,
    when: c => c.phase === 'city' && !!c.fishTownHere,
    text: () => ({ title: '魚市場で売ろう', body: '釣った魚はこの町で売れる。お店と漁港があると高く売れる。工場の公害がひどいと、釣り場の状態が悪くなる。' }),
  },
  {
    id: 'city-traits', mode: 'city', target: 'town-traits', delayMs: 700,
    when: c => c.phase === 'city' && !!c.traitsHere,
    text: () => ({ title: '町の特色', body: '建てられる物や、もうかる建物が、町ごとにちがうよ。' }),
  },
  {
    id: 'city-rail', mode: 'city', target: 'rail-build', delayMs: 700,
    when: c => c.phase === 'city' && !!c.railHere,
    text: () => ({ title: '線路を作れる', body: '線路は、サイコロの数をへらさずに通れる。ほかの人が通ると運賃がもらえるよ。' }),
  },
  {
    id: 'city-monopoly', mode: 'city', target: 'plots', delayMs: 700,
    when: c => c.phase === 'city' && c.myPlotsHere >= 2 && c.monopolyHere === null,
    text: () => ({ title: '独占をねらおう', body: `はじめからある土地を全部自分の建物にすると独占。収入が${CITY_ECONOMY.monopolyMul}倍になる。` }),
  },
  {
    id: 'city-hand', mode: 'city', target: 'hand', delayMs: 800,
    when: c => (c.phase === 'idle' || c.phase === 'city') && c.handSize > 0,
    text: () => ({ title: 'カードが来た！', body: 'カードをタップすると説明が出て、「使う」で使える。サイコロの前に使うものと、町で使うものがあるよ。' }),
  },
  // ===== 手番の頭 =====
  {
    id: 'roll', mode: 'both', target: 'roll', delayMs: IDLE_DELAY, map: ['token', 'goal'],
    when: c => c.phase === 'idle',
    text: c => (c.mode === 'city'
      ? { title: 'サイコロを振ろう', body: '出た目の数だけ駒が進む。光っている輪があなたの駒だよ。' }
      : { title: 'サイコロを振ろう', body: '出た目の数だけ駒が進む。矢印の方にゴールの那覇があるよ。' }),
  },
  {
    id: 'city-binbo', mode: 'city', target: 'binbo-card', delayMs: IDLE_DELAY, map: ['binbo'],
    when: c => c.phase === 'idle' && c.binboHolder !== null,
    text: c => (c.binboHolder === c.playerIndex
      ? { title: '貧乏神がとりついた', body: '月末に悪さをする。ほかの駒とすれ違うか、同じマスに止まると移せるよ。' }
      : { title: `${c.binboHolderName}に貧乏神`, body: 'すれ違ったり同じマスに止まったりすると移される。近づきすぎに注意！' }),
  },
  {
    id: 'city-destination', mode: 'city', target: 'destination', delayMs: IDLE_DELAY, map: ['destination'],
    when: c => c.phase === 'idle' && c.hasDestination,
    text: () => ({ title: '目的地をめざそう', body: '旗の立った町が目的地。一番乗りで賞金がもらえる。矢印の方へ進もう。' }),
  },
  {
    id: 'city-quest', mode: 'city', target: 'quest', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && !!c.hasQuests,
    text: () => ({ title: '目標に挑戦', body: `今年の目標は${QUEST_GROUPS.length}つ。達成すると賞金。ここを押すと、みんなの進み具合が見えるよ。` }),
  },
  {
    id: 'city-derby', mode: 'city', target: 'fish-derby', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && !!c.derbyNow,
    text: () => ({ title: `${FISH_MARKET.derbyMonth}月は釣り大会`, body: '今月、魚の売上が1位の人に賞金が出る。釣り場の町で釣ろう。' }),
  },
  {
    id: 'city-monthend', mode: 'city', target: 'players-bar', delayMs: IDLE_DELAY, skipIfSeen: ['city-report'],
    when: c => c.phase === 'idle' && c.hasMonthReport,
    text: () => ({ title: '月末のまとめ', body: '毎月の終わりに建物からお金が入る。下にある総資産で比べよう。' }),
  },
  {
    id: 'city-season', mode: 'city', target: 'season', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.turn >= 2,
    text: () => ({ title: '季節の行事', body: '月ごとの行事で、観光やお店の収入が変わる。今の季節は上に出るよ。' }),
  },
  {
    id: 'tournament', mode: 'fishing', target: 'tournament', delayMs: IDLE_DELAY, map: ['tournament'],
    when: c => c.phase === 'idle' && !!c.hasTournament,
    text: () => ({ title: '釣り大会が開かれた！', body: '旗の釣り場で釣った1匹の大きさと点を競うよ。1位はお金と大きな得点！' }),
  },
  {
    id: 'deadline', mode: 'fishing', target: 'deadline', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.firstFinishTurn !== null,
    text: () => ({ title: 'ゴールした人がいる', body: `最初のゴールから${GOAL_CLOSE_ROUNDS}ターンで終わり（${MIN_CLOSE_TURN}ターン目までは続く）。残りは上に出るよ。` }),
  },
  {
    id: 'tools', mode: 'fishing', target: 'side-tools', union: true, delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.caughtCount > 0,
    text: () => ({ title: '道具箱・釣った魚・図鑑', body: '道具を替えたり直したり、みんなが釣った魚や図鑑を見たりできるよ。' }),
  },
  // ===== 行動選択 =====
  {
    id: 'fish-again', mode: 'fishing', target: 'action-choice', delayMs: 700,
    when: c => c.phase === 'action_choice' && c.canFishAgain,
    text: c => ({ title: 'もう一度釣れる', body: `同じ釣り場では、1回の番で${c.maxFishing}回まで釣れるよ。` }),
  },
  {
    id: 'turn-end', mode: 'both', target: 'action-choice', delayMs: 700,
    when: c => c.phase === 'action_choice' && !c.canFishAgain,
    text: () => ({ title: '番を終わる', body: 'やることが終わったら「番を終わる」。次の人の番になるよ。' }),
  },
  {
    id: 'cpu-speed', mode: 'both', target: 'cpu-speed', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.anyCpu && c.turn >= 2,
    text: () => ({ title: 'CPUの速さ', body: 'CPUの番の速さはここで変えられる。CPUの番に画面をタップすると早送りできるよ。' }),
  },
  {
    id: 'kuni', mode: 'both', target: 'kuni', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.turn >= 2,
    text: () => ({ title: 'くにづくり', body: 'とまったマスで、そざいをひろったよ。ここを押すと、ブロックのしまに自分のくにをつくれる。' }),
  },
  {
    id: 'howto-button', mode: 'both', target: 'howto', delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.turn >= 3,
    text: () => ({ title: '遊び方はここ', body: 'わからなくなったら、このボタンで遊び方を見られるよ。' }),
  },
  {
    id: 'session-menu', mode: 'both', target: 'session-menu', union: true, delayMs: IDLE_DELAY,
    when: c => c.phase === 'idle' && c.turn >= 4,
    text: () => ({ title: 'やめる・なかま', body: '「やめる」でセーブしてやめるか、ここで順位を決めて終われる。「なかま」で途中から仲間を増やせるよ。' }),
  },
];

const GUIDE_BY_ID = new Map(GUIDES.map(g => [g.id, g]));

export function guideById(id: string | null | undefined): GuideDef | undefined {
  return id ? GUIDE_BY_ID.get(id) : undefined;
}

export function targetOf(g: GuideDef, ctx: GuideContext): string {
  return typeof g.target === 'function' ? g.target(ctx) : g.target;
}

function turnOk(g: GuideDef, ctx: GuideContext): boolean {
  return g.anyTurn ? ctx.anyHuman : ctx.humanTurn;
}

export interface PickOptions {
  seen: ReadonlySet<string>;
  /** 指し示す要素が画面にあるか */
  hasTarget: (target: string) => boolean;
  /** 直前に案内を閉じた段階（同じ段階では chain の案内だけ続けて出す） */
  lastPhaseKey?: string | null;
}

/** いま出すべき案内（なければ null） */
export function pickGuide(ctx: GuideContext, opts: PickOptions): GuideDef | null {
  if (!ctx.onGame || ctx.binboEventShown) return null;
  for (const g of GUIDES) {
    if (opts.seen.has(g.id)) continue;
    if (g.skipIfSeen?.some(id => opts.seen.has(id))) continue;
    if (g.mode !== 'both' && g.mode !== ctx.mode) continue;
    if (!turnOk(g, ctx)) continue;
    if (opts.lastPhaseKey === ctx.phaseKey && !g.chain) continue;
    if (!g.when(ctx)) continue;
    if (!opts.hasTarget(targetOf(g, ctx))) continue;
    return g;
  }
  return null;
}

/** 出している案内を、まだ出し続けてよいか（状況が過ぎたら閉じる） */
export function stillValid(g: GuideDef, ctx: GuideContext): boolean {
  if (!ctx.onGame || ctx.binboEventShown || !turnOk(g, ctx)) return false;
  return (g.keep ?? g.when)(ctx);
}

/** ストアの状態から、案内の判定に使う状況をまとめる */
export function buildGuideContext(
  s: Pick<GameState,
    'screen' | 'settings' | 'turnPhase' | 'players' | 'currentPlayerIndex' | 'turn' | 'nodeActionsThisTurn'
    | 'cityCards' | 'city' | 'cityToast' | 'cityBinboEvent' | 'lastCapitalResult' | 'firstFinishTurn' | 'cityReport'
    | 'fishingState' | 'cityYearEnd'> & { tournament?: GameState['tournament'] },
  maxFishingPerTurn: number,
): GuideContext {
  const pi = s.currentPlayerIndex;
  const player = s.players[pi];
  const node = player ? NODE_MAP.get(player.currentNode) : undefined;
  const mode: GameMode = s.settings.mode === 'city' ? 'city' : 'fishing';
  const town = node && s.city ? s.city.towns[node.id] : undefined;
  const holder = s.city?.binbo?.playerIndex ?? null;
  const isFishingNode = !!node && FISHING_NODES.has(node.type);
  return {
    onGame: s.screen === 'game' && !!player,
    mode,
    phase: s.turnPhase,
    humanTurn: !!player && !player.isCpu,
    anyHuman: s.players.some(p => !p.isCpu),
    anyCpu: s.players.some(p => !!p.isCpu),
    phaseKey: `${s.turn}:${pi}:${s.turnPhase}`,
    turn: s.turn,
    playerIndex: pi,
    nodeType: node?.type ?? null,
    inTown: mode === 'city' && isTown(node),
    canFishAgain: mode === 'fishing' && isFishingNode && s.nodeActionsThisTurn > 0 && s.nodeActionsThisTurn < maxFishingPerTurn,
    maxFishing: maxFishingPerTurn,
    caughtCount: player?.caughtFish.length ?? 0,
    handSize: s.cityCards?.hands[pi]?.length ?? 0,
    hasDestination: !!s.city?.destination,
    binboHolder: holder,
    binboHolderName: holder !== null ? s.players[holder]?.name ?? '' : '',
    toastTitle: s.cityToast?.title ?? null,
    binboEventShown: !!s.cityBinboEvent && s.turnPhase !== 'city_report' && s.turnPhase !== 'city_yearend',
    capitalResultShown: !!s.lastCapitalResult,
    firstFinishTurn: s.firstFinishTurn,
    hasMonthReport: !!s.cityReport && s.turn >= 2,
    myPlotsHere: town ? town.plots.filter(p => p && p.owner === pi).length : 0,
    monopolyHere: town ? monopolyOwner(town) : null,
    hasSpecialtyHere: !!node && !!getSpecialty(node.id),
    recoveringHere: recoveryMonthsLeft(town) > 0,
    mayorHere: mayorOf(town),
    traitsHere: mode === 'city' && !!node && traitIdsOf(node.id).length > 0,
    // 線路の候補は町の画面にいるときだけ調べる（釣りの最中などに毎回数えない）
    railHere: s.turnPhase === 'city' && !!s.city && !!node && !!player
      && railOptions(s.city, node.id, pi, player.money).some(o => o.owner === null && !o.reason),
    // 足りないものは町の状態を数えるので、町の画面にいるときだけ調べる
    needsHere: s.turnPhase === 'city' && !!s.city && !!node && townNeeds(s.city, node.id).length > 0,
    fishTownHere: mode === 'city' && !!node && isFishingSpot(node.id),
    derbyNow: mode === 'city' && !!s.city && isDerbyTurn(s.turn),
    fishSaleShown: mode === 'city' && s.fishingState?.phase === 'result' && !!s.fishingState.sale,
    hasQuests: !!s.city?.quests,
    hasTournament: mode === 'fishing' && !!s.tournament,
    finalYearEnd: !!s.cityYearEnd?.final,
  };
}
