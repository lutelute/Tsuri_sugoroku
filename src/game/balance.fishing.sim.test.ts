// 釣り旅モードのヘッドレス・バランスシミュレーション。
// ストア(useGameStore)と同じ純粋関数（selectFish / applyEvent / applyDurabilityLoss / calculateScore …）を
// そのまま使い、80巡のプレイを「典型的な方針」で模擬して数値の偏りを測る。
//
// ■ 仮定（人間の操作を置き換えた部分）
//  - ミニゲーム成功率 = ストライク成功率 × 取り込み成功率。
//      ストライク: 緑ゾーン幅 g に対して min(0.95, 0.25 + 1.8g)（Lv1≈0.74 / Lv5≈0.95）
//      取り込み: ミニゲーム係のボット計測（reelSim.ts・慣れた子）をレア度×実効リールLvで補間（reelProb。リール無しは×0.6）
//  - 移動: 到達可能マスの中から「釣り場・県庁所在地・店を好み、最終巡までにゴールへ着くペース」で選ぶ（寄り道型）。
//          直行型は常にゴールへ最短で進む（4人戦で「早抜け」が得かを見る）。
//  - 止まったら釣る（1ターン最大3回）。店（県庁所在地は祭りの後）ではお金が貯まっていれば最も弱い装備から買い替える。
//  - 県庁所在地の祭りは「装備の修理代＋賞金」「特産品の装備」「名物釣り」から期待値が最大の選択肢を選ぶ。
//  - 休憩所では耐久度70未満の装着品を修理する。お金に余裕があり装備が育っていれば名所で船釣りする。
//  - 締め切りはストアと同じ deadline.fishingLastTurn（最初のゴール + GOAL_CLOSE_ROUNDS。ただし MIN_CLOSE_TURN 巡目までは続く）。
//    寄り道型は締め切りまでの巡数を見て急ぐ（画面上部の「締切まで N巡」を見て動く人を想定）。
//    CPU は cpuStep.ts と同じく、締め切りの巡を最大巡数として道を選ぶ。
//  - 仕掛け（数ねらい・ふつう・大物ねらい）: 人のボットは「ふつう」で釣る（これまでの釣りと同じ抽選・同じ乱数の使い方）。
//    「仕掛けの比較」だけ、選べるときはいつもその仕掛けで釣る局を回して、1局の得点が「ふつう」の2割以内に収まることを確かめる。
//    「雑魚は手早く」（道具が育つと小物のやり取りを省く）は成功率をほとんど変えない（common 99%→100%・uncommon 97%→100%）ので模擬しない。
//  - cpu 型は本物の CPU の判断（cpuAI.ts の chooseCpuPath / cpuCatchChance / chooseShopPurchase / chooseCapitalChoice と
//    cpuStep.ts の流れ）で動く。性格は席順に 堅実・独占・目的地（ストアの割り当てと同じ）。
//
// 計測結果を見たいときは BALANCE_REPORT_DIR=/path npx vitest run src/game/balance.fishing.sim.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { writeFileSync } from 'node:fs';
import type { Player, EquipmentType, FishRarity, FishingRig, EventCard, PlayerEquipment, ScoreBreakdown, CapitalChoiceEffect, FishingTournament } from './types';
import { selectFish, createCaughtFish, checkTairyou, getEffectiveLevel, getStrikeGreenZone, RIGS, RIG_ORDER, rigBlockReason } from './fishing';
import {
  createInitialEquipment, createEquipmentItem, applyDurabilityLoss, getEquipmentLevels, getEquippedItem,
  getEquippedLevel, isBroken, calculateRepairCost, repairItem,
} from './equipment';
import { applyEvent } from './events';
import { calculateScore } from './scoring';
import {
  FISH_SELL_PRICE, INITIAL_MONEY, REST_MONEY_BONUS, GOAL_MONEY_REWARD, BOAT_FISHING_COST, SHOP_TIER_MAX_LEVEL,
  DEFAULT_MAX_TURNS, REGION_COMPLETE_BONUS, GOAL_CLOSE_ROUNDS, MONEY_TO_POINTS_RATE,
  SHORT_TRIP_TURNS, SHORT_TRIP_INITIAL_MONEY, SHORT_TRIP_EQUIP_LEVEL,
} from './constants';
import { chooseCpuPath, cpuCatchChance, chooseShopPurchase, chooseCapitalChoice, CPU_STYLES } from './cpuAI';
import { fishingLastTurn, MIN_CLOSE_TURN, isShortTrip } from './deadline';
import {
  isTournamentStartTurn, openTournament, recordTournamentCatch, settleTournament, tournamentDistancesFrom,
} from './tournament';
import { getEquipment } from '../data/equipmentData';
import { NODE_MAP } from '../data/boardNodes';
import { EVENT_CARDS } from '../data/eventCards';
import { getCapitalEvent } from '../data/capitalEvents';
import { FISH_DATABASE } from '../data/fishDatabase';
import { getReachableNodes, computeDistanceToGoal } from '../utils/pathfinding';
import { setRandomSource, resetRandomSource, mulberry32, random, randomInt } from '../utils/random';
import type { BoardNode } from './types';

const RARITIES: FishRarity[] = ['common', 'uncommon', 'rare', 'legendary', 'mythical'];
const TYPES: EquipmentType[] = ['rod', 'lure', 'reel']; // 同レベル時の買い替え優先順
const GOAL_DIST = computeDistanceToGoal();
const START_DIST = GOAL_DIST.get('start') ?? 36;
const FISH_MAP = new Map(FISH_DATABASE.map(f => [f.id, f]));
const MAX_FISHING_PER_TURN = 3; // useGameStore と同じ


export type Policy = 'wander' | 'direct' | 'cpu';
type Phase = 'early' | 'mid' | 'late';

interface Tracker {
  policy: Policy;
  moneyAt: number[]; // index = 巡
  avgLvAt: number[];
  lv3Turn: number | null;
  firstRarityTurn: Partial<Record<FishRarity, number>>;
  fished: Record<Phase, Record<FishRarity, number>>;
  eventFish: Record<FishRarity, number>;
  attempts: number;
  successes: number;
  income: { fish: number; eventPlus: number; eventMinus: number; capital: number; rest: number; goal: number; tournament: number };
  spend: { equip: number; repair: number; boat: number };
  goalTurn: number | null;
  upgrades: number;
  boatTrips: number;
  shopVisits: number;
  capitalChoices: Record<string, number>;
  recent: string[];
  speciesByRegion: Record<string, Set<string>>; // 釣った場所の地方ごとの魚種
  freeUpgrades: number;
  rigCasts: Record<FishingRig, number>; // 仕掛けごとの投げた回数
}

function emptyRarity(): Record<FishRarity, number> {
  return { common: 0, uncommon: 0, rare: 0, legendary: 0, mythical: 0 };
}

function newTracker(policy: Policy): Tracker {
  return {
    policy,
    moneyAt: [],
    avgLvAt: [],
    lv3Turn: null,
    firstRarityTurn: {},
    fished: { early: emptyRarity(), mid: emptyRarity(), late: emptyRarity() },
    eventFish: emptyRarity(),
    attempts: 0,
    successes: 0,
    income: { fish: 0, eventPlus: 0, eventMinus: 0, capital: 0, rest: 0, goal: 0, tournament: 0 },
    spend: { equip: 0, repair: 0, boat: 0 },
    goalTurn: null,
    upgrades: 0,
    boatTrips: 0,
    shopVisits: 0,
    capitalChoices: {},
    recent: [],
    speciesByRegion: {},
    freeUpgrades: 0,
    rigCasts: { kazu: 0, futsu: 0, oomono: 0 },
  };
}

function makePlayer(i: number, policy: Policy = 'wander', cpuIndex = 0, short = false): Player {
  const money = short ? SHORT_TRIP_INITIAL_MONEY : INITIAL_MONEY;
  return {
    ...(policy === 'cpu' ? { isCpu: true, cpuStyle: CPU_STYLES[cpuIndex % CPU_STYLES.length] } : {}),
    id: i,
    name: `P${i + 1}`,
    color: '#fff',
    currentNode: 'start',
    money,
    startMoney: money,
    equipment: createInitialEquipment(short ? SHORT_TRIP_EQUIP_LEVEL : 1),
    caughtFish: [],
    score: 0,
    hasFinished: false,
    finishOrder: null,
    skipNextTurn: false,
    extraTurn: false,
    fishBonusMultiplier: 1,
    fishBonusTurnsLeft: 0,
  };
}

function avgLevel(eq: PlayerEquipment): number {
  const l = getEquipmentLevels(eq);
  return (l.rod + l.reel + l.lure) / 3;
}

// 取り込み（ミニゲーム）の成功率。ミニゲーム係のボット計測（src/components/fishing/reelSim.ts・装備3種同レベル・
// 各600回の「慣れた子」）を実効リールLvで補間した近似。
//   common 100% / uncommon 97% / rare Lv1 48%・Lv2以上 100% / legendary Lv2 75%・Lv3以上 100% / mythical Lv4 84%・Lv5 85%
function reelProb(eq: PlayerEquipment, rarity: FishRarity): number {
  const lv = getEffectiveLevel(eq, 'reeling');
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  let p: number;
  switch (rarity) {
    case 'common': p = 0.99; break;
    case 'uncommon': p = 0.97; break;
    case 'rare': p = clamp(0.48 + 0.51 * (lv - 1), 0.48, 0.99); break;
    case 'legendary': p = clamp(0.75 + 0.24 * (lv - 2), 0.3, 0.99); break;
    case 'mythical': p = clamp(0.84 + 0.01 * (lv - 4), 0.2, 0.85) - (lv < 4 ? 0.3 * (4 - lv) : 0); break;
  }
  return getEquippedItem(eq, 'reel') ? Math.max(0.05, p) : Math.max(0.05, p) * 0.6;
}

/** ミニゲーム成功率の近似（仮定はファイル冒頭） */
export function successProb(eq: PlayerEquipment, rarity: FishRarity): number {
  const g = getStrikeGreenZone(getEffectiveLevel(eq, 'strike'));
  const pStrike = Math.min(0.95, 0.25 + 1.8 * g);
  return Math.max(0, pStrike * reelProb(eq, rarity));
}

/** 壊れて外れたスロットに、持ち物のうち最良の壊れていない装備を付け直す */
function reequip(eq: PlayerEquipment): PlayerEquipment {
  const equipped = { ...eq.equipped };
  for (const t of TYPES) {
    if (equipped[t]) continue;
    const cand = eq.inventory.filter(i => i.type === t && !isBroken(i)).sort((a, b) => b.level - a.level)[0];
    if (cand) equipped[t] = cand.id;
  }
  return { ...eq, equipped };
}

function phaseOf(turn: number, maxTurns: number): Phase {
  if (turn <= maxTurns / 3) return 'early';
  if (turn <= (maxTurns * 2) / 3) return 'mid';
  return 'late';
}

function drawEvent(type?: 'good' | 'bad' | 'random'): EventCard {
  const pool = type ? EVENT_CARDS.filter(e => e.type === type) : EVENT_CARDS;
  return pool[Math.floor(random() * pool.length)];
}

/** シナリオ切り替え。capitalShop: 県庁所在地（shopTier あり）では祭りの結果の後に店へ進む（v4.1 の本番仕様） */
export const SIM_OPTIONS = { capitalShop: true };

export interface GameOptions {
  /** 最初のゴールから何巡で締め切るか（既定 GOAL_CLOSE_ROUNDS。掃引用に上書きできる） */
  closeRounds?: number;
  /** CPU が締め切りの巡を最大巡数として道を選ぶか（既定 true = 本番。false は v4.3.0 までの CPU） */
  cpuDeadlineAware?: boolean;
  /** 締め切りはこの巡より前には来ない（既定 MIN_CLOSE_TURN = 本番。0 は v4.3.0 までの締め切り） */
  minCloseTurn?: number;
  /** 人（寄り道型・直行型）が使う仕掛け（既定は「ふつう」= これまでの釣り。仕掛けの比較で上書きする） */
  rig?: FishingRig;
}

interface Game {
  players: Player[];
  trackers: Tracker[];
  encs: Record<string, boolean>[];
  maxTurns: number;
  finished: number;
  closeRounds: number;
  cpuDeadlineAware: boolean;
  minCloseTurn: number;
  firstFinish: number | null;
  rig: FishingRig;
  tournament: FishingTournament | null;
}

/** 実際に遊べる最後の巡。既定の設定ではストアと同じ fishingLastTurn を使い、掃引で上書きしたときだけ同じ式に上書き値を入れる */
function endTurnOf(g: Game): number {
  if (g.closeRounds === GOAL_CLOSE_ROUNDS && g.minCloseTurn === MIN_CLOSE_TURN) return fishingLastTurn(g.firstFinish, g.maxTurns);
  return g.firstFinish !== null ? Math.min(g.maxTurns, Math.max(g.minCloseTurn, g.firstFinish + g.closeRounds)) : g.maxTurns;
}

function recordCatch(g: Game, i: number, fishId: string, turn: number, fromEvent: boolean) {
  const f = FISH_MAP.get(fishId);
  if (!f) return;
  g.encs[i][fishId] = true;
  const tr = g.trackers[i];
  const region = NODE_MAP.get(g.players[i].currentNode)?.region;
  if (region) (tr.speciesByRegion[region] ??= new Set()).add(fishId);
  if (fromEvent) tr.eventFish[f.rarity]++;
  else tr.fished[phaseOf(turn, g.maxTurns)][f.rarity]++;
  if (tr.firstRarityTurn[f.rarity] === undefined) tr.firstRarityTurn[f.rarity] = turn;
}

function finish(g: Game, i: number, turn: number) {
  const p = g.players[i];
  if (p.hasFinished) return;
  const reward = GOAL_MONEY_REWARD[g.finished] ?? GOAL_MONEY_REWARD[GOAL_MONEY_REWARD.length - 1];
  p.hasFinished = true;
  p.finishOrder = g.finished;
  if (g.firstFinish === null) g.firstFinish = turn;
  p.money += reward;
  g.trackers[i].income.goal += reward;
  g.trackers[i].goalTurn = turn;
  g.finished++;
}

function typeValue(node: BoardNode, p: Player): number {
  const hasRod = !!getEquippedItem(p.equipment, 'rod');
  switch (node.type) {
    case 'fishing': return hasRod ? 3 : 0;
    case 'fishing_special': return hasRod ? 4.5 : 0;
    case 'capital': return 3;
    case 'shop': return p.money >= 2500 ? 3.5 : 0.5;
    case 'rest': {
      const worn = TYPES.some(t => (getEquippedItem(p.equipment, t)?.durability ?? 0) < 50);
      return worn ? 2.5 : 1;
    }
    case 'event_good': return 2;
    case 'event_random': return 1;
    case 'event_bad': return -2;
    case 'start': return -1;
    default: return 0;
  }
}

function chooseEndpoint(g: Game, i: number, paths: string[][], turn: number): string {
  const p = g.players[i];
  const tr = g.trackers[i];
  const ends = paths.map(pa => pa[pa.length - 1]);
  const curD = GOAL_DIST.get(p.currentNode) ?? 99;
  const remaining = endTurnOf(g) - turn;
  // 1ターン平均3マス前進として、最終巡に間に合わなくなりそうなら急ぐ
  const hurry = tr.policy === 'direct' || curD / 3 >= remaining - 3;
  let best = ends[0];
  let bestScore = -Infinity;
  for (const e of ends) {
    const node = NODE_MAP.get(e);
    if (!node) continue;
    const d = GOAL_DIST.get(e) ?? 99;
    let s: number;
    if (e === 'goal') s = hurry ? 1e6 : -1e6;
    else if (hurry) s = -d * 10 + typeValue(node, p) * 0.5 + random() * 0.1;
    else {
      // 目標ペース: 最終巡の数ターン前にゴール圏へ
      const desired = START_DIST * Math.max(0, 1 - (turn + 1) / Math.max(8, g.maxTurns - 6));
      let tourneyScore = 0;
      if (g.tournament && getEquippedItem(p.equipment, 'rod')) {
        const td = tournamentDistancesFrom(g.tournament.nodeId);
        const td0 = td.get(p.currentNode) ?? 40;
        const td1 = td.get(e) ?? 40;
        const left = Math.max(1, g.tournament.endsTurn - turn + 1);
        if (e === g.tournament.nodeId) tourneyScore = 5;
        else if (td1 < td0 && td1 <= left * 4) tourneyScore = (td0 - td1) * 0.9;
      }
      s = typeValue(node, p)
        + tourneyScore
        - 0.6 * Math.max(0, d - desired)
        - 0.15 * Math.max(0, desired - d)
        - (tr.recent.includes(e) ? 1.5 : 0)
        + random();
    }
    if (s > bestScore) {
      bestScore = s;
      best = e;
    }
  }
  return best;
}

/**
 * 1回釣る（成功/失敗にかかわらず耐久度が減る＝endFishing と同じ）。
 * rig は仕掛け（「ふつう」ならこれまでと同じ抽選・同じ乱数の使い方）。大物ねらいで逃がすと耐久度が倍減る。
 */
function fishOnce(g: Game, i: number, node: BoardNode, turn: number, boat: boolean, rig: FishingRig = 'futsu') {
  const p = g.players[i];
  const tr = g.trackers[i];
  const isSpecial = node.type === 'fishing_special';
  const R = RIGS[rig];
  const fish = selectFish(node.id, node.region, p.equipment, isSpecial, boat, R.select);
  tr.attempts++;
  tr.rigCasts[rig]++;
  let wear = 1;
  if (random() < successProb(p.equipment, fish.rarity)) {
    tr.successes++;
    const mainCaught = createCaughtFish(fish.id, node.id, turn, p.equipment);
    const all = [mainCaught];
    const bonus = checkTairyou(p.equipment, isSpecial, R.tairyouAdd);
    for (let k = 0; k < bonus; k++) {
      const extra = selectFish(node.id, node.region, p.equipment, isSpecial, boat, R.select);
      all.push({ ...createCaughtFish(extra.id, node.id, turn, p.equipment), via: 'tairyou' });
    }
    g.tournament = recordTournamentCatch(g.tournament, i, mainCaught).tournament;
    let sale = 0;
    for (const c of all) {
      const fd = FISH_MAP.get(c.fishId);
      sale += fd ? Math.round((FISH_SELL_PRICE[fd.rarity] ?? 200) * c.size) : 200;
      recordCatch(g, i, c.fishId, turn, false);
    }
    p.caughtFish = [...p.caughtFish, ...all.map(c => ({ ...c, bonusMultiplier: p.fishBonusMultiplier }))];
    p.money += sale;
    tr.income.fish += sale;
  } else {
    wear = R.escapeWearMul;
  }
  for (let k = 0; k < wear; k++) p.equipment = applyDurabilityLoss(p.equipment);
  p.equipment = reequip(p.equipment);
}

function doFishing(g: Game, i: number, node: BoardNode, turn: number) {
  const p = g.players[i];
  if (!getEquippedItem(p.equipment, 'rod')) return;
  const tr = g.trackers[i];
  // 船釣り: お金と装備に余裕があるときだけ（¥10,000で3回）
  const boat = node.type === 'fishing_special' && p.money >= BOAT_FISHING_COST + 6000 && avgLevel(p.equipment) >= 3;
  if (boat) {
    p.money -= BOAT_FISHING_COST;
    tr.spend.boat += BOAT_FISHING_COST;
    tr.boatTrips++;
  }
  // 仕掛け: 船釣りは「ふつう」。選べない仕掛け（竿のレベル・残りの枠が足りない）も「ふつう」に戻す（ストアの startFishing と同じ）
  for (let used = 0; used < MAX_FISHING_PER_TURN;) {
    if (!getEquippedItem(p.equipment, 'rod')) break;
    const rig: FishingRig = !boat && rigBlockReason(g.rig, p.equipment, MAX_FISHING_PER_TURN - used) === null ? g.rig : 'futsu';
    fishOnce(g, i, node, turn, boat, rig);
    used += RIGS[rig].slots;
  }
}

/** 店: 最も弱い装備から、買える範囲で最も良いものに買い替える（予備費¥1,000は残す） */
function doShop(g: Game, i: number, maxLevel: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  tr.shopVisits++;
  const RESERVE = 1000;
  for (let guard = 0; guard < 6; guard++) {
    const order = [...TYPES].sort((a, b) => getEquippedLevel(p.equipment, a) - getEquippedLevel(p.equipment, b));
    let bought = false;
    for (const t of order) {
      const cur = getEquippedLevel(p.equipment, t);
      for (let lv = maxLevel; lv > cur; lv--) {
        const eq = getEquipment(t, lv);
        if (!eq || eq.cost <= 0) continue;
        if (p.money - RESERVE >= eq.cost) {
          const item = createEquipmentItem(t, lv);
          p.money -= eq.cost;
          tr.spend.equip += eq.cost;
          tr.upgrades++;
          p.equipment = { equipped: { ...p.equipment.equipped, [t]: item.id }, inventory: [...p.equipment.inventory, item] };
          bought = true;
          break;
        }
      }
      if (bought) break;
    }
    if (!bought) break;
  }
}

function doRest(g: Game, i: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  p.money += REST_MONEY_BONUS;
  tr.income.rest += REST_MONEY_BONUS;
  // 各種の最良装備（壊れていても）を耐久度70未満なら修理
  for (const t of TYPES) {
    const best = p.equipment.inventory.filter(it => it.type === t).sort((a, b) => b.level - a.level)[0];
    if (!best || best.durability >= 70) continue;
    const cost = calculateRepairCost(best);
    if (p.money >= cost + 300) {
      p.money -= cost;
      tr.spend.repair += cost;
      p.equipment = repairItem(p.equipment, best.id);
      p.equipment = { ...p.equipment, equipped: { ...p.equipment.equipped, [t]: best.id } };
    }
  }
}

function doCapital(g: Game, i: number, node: BoardNode, turn: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  const ev = node.capitalEventId ? getCapitalEvent(node.capitalEventId) : undefined;
  if (!ev) {
    doShop(g, i, SHOP_TIER_MAX_LEVEL[node.shopTier ?? 1] ?? 3);
    return;
  }
  const repairValue = p.equipment.inventory
    .filter(it => TYPES.some(t => p.equipment.equipped[t] === it.id) || isBroken(it))
    .reduce((a, it) => a + calculateRepairCost(it), 0);
  const lv = getEquipmentLevels(p.equipment);
  const avg = (lv.rod + lv.reel + lv.lure) / 3;
  let best = ev.choices[0];
  let bestV = -Infinity;
  for (const c of ev.choices) {
    const e = c.effect;
    let v = -Infinity;
    switch (e.kind) {
      case 'feast': v = e.moneyBonus + repairValue; break;
      case 'specialty_shop': v = e.level > getEquippedLevel(p.equipment, e.equipmentType) && p.money >= e.price + 500 ? 1e5 : -Infinity; break;
      case 'special_fishing': {
        const chance = Math.max(0.15, Math.min(0.92, 0.55 + (avg / 5) * 0.32 - (e.difficulty - 1) * 0.08));
        const f = FISH_MAP.get(e.fishId);
        v = chance * (e.reward + (f ? f.points * 1.3 : 0));
        break;
      }
      case 'money': v = e.amount; break;
      case 'extra_turn': v = 1500; break;
      case 'lore_event': v = 0; break;
    }
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  tr.capitalChoices[best.effect.kind] = (tr.capitalChoices[best.effect.kind] ?? 0) + 1;
  applyCapitalEffect(g, i, node, turn, best.effect);
  // 祭りの結果を閉じた後、県庁所在地に店があれば寄る
  if (SIM_OPTIONS.capitalShop && node.shopTier) doShop(g, i, SHOP_TIER_MAX_LEVEL[node.shopTier] ?? 3);
}

/** 祭りで選んだ効果を適用する（ストアの applyCapitalChoice と同じ） */
function applyCapitalEffect(g: Game, i: number, node: BoardNode, turn: number, e: CapitalChoiceEffect) {
  const p = g.players[i];
  const tr = g.trackers[i];
  const lv = getEquipmentLevels(p.equipment);
  const avg = (lv.rod + lv.reel + lv.lure) / 3;
  switch (e.kind) {
    case 'feast':
      p.money += e.moneyBonus;
      tr.income.capital += e.moneyBonus;
      p.equipment = reequip({ ...p.equipment, inventory: p.equipment.inventory.map(it => ({ ...it, durability: 100 })) });
      break;
    case 'specialty_shop': {
      if (p.money < e.price) break; // 所持金が足りなければ買えない（ストアと同じ）
      const item = createEquipmentItem(e.equipmentType, e.level);
      p.money -= e.price;
      tr.spend.equip += e.price;
      tr.upgrades++;
      p.equipment = { equipped: { ...p.equipment.equipped, [e.equipmentType]: item.id }, inventory: [...p.equipment.inventory, item] };
      break;
    }
    case 'special_fishing': {
      const chance = Math.max(0.15, Math.min(0.92, 0.55 + (avg / 5) * 0.32 - (e.difficulty - 1) * 0.08));
      if (random() < chance) {
        p.caughtFish = [...p.caughtFish, { fishId: e.fishId, caughtAt: node.id, turn, size: 1.3 }];
        p.money += e.reward;
        tr.income.capital += e.reward;
        recordCatch(g, i, e.fishId, turn, true);
      }
      break;
    }
    case 'money':
      p.money += e.amount;
      tr.income.capital += e.amount;
      break;
    case 'extra_turn':
      p.extraTurn = true;
      break;
    default:
      break;
  }
}

function doEvent(g: Game, i: number, card: EventCard, turn: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  const beforeMoney = p.money;
  const beforeFish = p.caughtFish.length;
  const prevNode = p.currentNode;
  const res = applyEvent(p, card, turn);
  if (card.effect.kind === 'free_upgrade') tr.freeUpgrades++;
  Object.assign(p, res.player);
  const dm = p.money - beforeMoney;
  if (dm > 0) tr.income.eventPlus += dm;
  else tr.income.eventMinus += -dm;
  for (const c of p.caughtFish.slice(beforeFish)) recordCatch(g, i, c.fishId, turn, true);
  p.equipment = reequip(p.equipment);
  if (p.currentNode !== prevNode && NODE_MAP.get(p.currentNode)?.type === 'goal') finish(g, i, turn);
}

// ===== CPU（cpuStep.ts と同じ流れ） =====

function cpuFishOnce(g: Game, i: number, node: BoardNode, turn: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  const fish = selectFish(node.id, node.region, p.equipment, node.type === 'fishing_special', false);
  tr.attempts++;
  if (random() < cpuCatchChance(p, fish)) {
    tr.successes++;
    const c = createCaughtFish(fish.id, node.id, turn, p.equipment);
    g.tournament = recordTournamentCatch(g.tournament, i, c).tournament;
    const sale = Math.round((FISH_SELL_PRICE[fish.rarity] ?? 200) * c.size);
    recordCatch(g, i, c.fishId, turn, false);
    p.caughtFish = [...p.caughtFish, { ...c, bonusMultiplier: p.fishBonusMultiplier }];
    p.money += sale;
    tr.income.fish += sale;
  }
  p.equipment = reequip(applyDurabilityLoss(p.equipment));
}

function cpuShop(g: Game, i: number, shopTier: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  tr.shopVisits++;
  for (let guard = 0; guard < 6; guard++) {
    const buy = chooseShopPurchase(p, shopTier);
    if (!buy) break;
    const item = createEquipmentItem(buy.type, buy.level);
    p.money -= buy.cost;
    tr.spend.equip += buy.cost;
    tr.upgrades++;
    p.equipment = { equipped: { ...p.equipment.equipped, [buy.type]: item.id }, inventory: [...p.equipment.inventory, item] };
  }
}

function cpuTurn(g: Game, i: number, turn: number) {
  const p = g.players[i];
  const tr = g.trackers[i];
  const dice = randomInt(1, 6);
  const stops = g.tournament ? [g.tournament.nodeId] : [];
  const paths = getReachableNodes(p.currentNode, dice, stops);
  // CPU は「今の巡 ÷ 最大巡数」で終盤を判断する。本番（cpuStep.ts）は締め切りの巡を最大巡数として渡す
  const maxTurns = g.cpuDeadlineAware ? endTurnOf(g) : g.maxTurns;
  const idx = chooseCpuPath({ paths, mode: 'fishing', player: p, playerIndex: i, city: null, turn, maxTurns, goalClaims: [], tournament: g.tournament });
  const dest = paths[idx][paths[idx].length - 1];
  p.currentNode = dest;
  const node = NODE_MAP.get(dest)!;
  switch (node.type) {
    case 'fishing':
    case 'fishing_special':
      for (let k = 0; k < MAX_FISHING_PER_TURN; k++) {
        if (!getEquippedItem(p.equipment, 'rod')) break;
        cpuFishOnce(g, i, node, turn);
      }
      break;
    case 'shop':
    case 'start':
      cpuShop(g, i, node.shopTier ?? 1);
      break;
    case 'event_good':
    case 'event_bad':
    case 'event_random':
    case 'route': {
      if (node.type === 'route' && random() >= 0.5) break;
      const card = node.type === 'event_good' ? drawEvent('good') : node.type === 'event_bad' ? drawEvent('bad') : drawEvent();
      // 魚のイベントは人ならファイトが要るので、CPU は6割の確率でだけ獲得する
      const fishEvent = card.effect.kind === 'random_fish' || card.effect.kind === 'multi_fish';
      if (!fishEvent || random() < 0.6) doEvent(g, i, card, turn);
      break;
    }
    case 'rest': {
      p.money += REST_MONEY_BONUS;
      tr.income.rest += REST_MONEY_BONUS;
      const worn = Object.values(p.equipment.equipped)
        .map(id => p.equipment.inventory.find(it => it.id === id))
        .filter((it): it is NonNullable<typeof it> => !!it && it.durability < 70)
        .sort((a, b) => a.durability - b.durability)[0];
      if (worn) {
        const cost = (100 - worn.durability) * 15;
        if (p.money - cost >= 1500) {
          p.money -= cost;
          tr.spend.repair += cost;
          p.equipment = repairItem(p.equipment, worn.id);
        }
      }
      break;
    }
    case 'capital': {
      const ev = node.capitalEventId ? getCapitalEvent(node.capitalEventId) : undefined;
      if (ev) {
        const choice = ev.choices.find(c => c.id === chooseCapitalChoice(ev, p)) ?? ev.choices[0];
        applyCapitalEffect(g, i, node, turn, choice.effect);
        tr.capitalChoices[choice.effect.kind] = (tr.capitalChoices[choice.effect.kind] ?? 0) + 1;
      }
      if (node.shopTier) cpuShop(g, i, node.shopTier);
      break;
    }
    case 'goal':
      finish(g, i, turn);
      break;
  }
  if (p.fishBonusTurnsLeft > 0) {
    p.fishBonusTurnsLeft--;
    if (p.fishBonusTurnsLeft === 0) p.fishBonusMultiplier = 1;
  }
}

function playTurn(g: Game, i: number, turn: number) {
  if (g.trackers[i].policy === 'cpu') {
    cpuTurn(g, i, turn);
    return;
  }
  const p = g.players[i];
  const tr = g.trackers[i];
  const dice = randomInt(1, 6);
  const stops = g.tournament ? [g.tournament.nodeId] : [];
  const paths = getReachableNodes(p.currentNode, dice, stops);
  const dest = chooseEndpoint(g, i, paths, turn);
  p.currentNode = dest;
  tr.recent = [...tr.recent.slice(-4), dest];
  const node = NODE_MAP.get(dest)!;
  switch (node.type) {
    case 'fishing':
    case 'fishing_special':
      doFishing(g, i, node, turn);
      break;
    case 'shop':
    case 'start':
      doShop(g, i, SHOP_TIER_MAX_LEVEL[node.shopTier ?? 1] ?? 3);
      break;
    case 'event_good':
      doEvent(g, i, drawEvent('good'), turn);
      break;
    case 'event_bad':
      doEvent(g, i, drawEvent('bad'), turn);
      break;
    case 'event_random':
      doEvent(g, i, drawEvent(), turn);
      break;
    case 'rest':
      doRest(g, i);
      break;
    case 'route':
      if (random() < 0.5) doEvent(g, i, drawEvent(), turn);
      break;
    case 'capital':
      doCapital(g, i, node, turn);
      break;
    case 'goal':
      finish(g, i, turn);
      break;
  }
  // ターン終了: 釣りポイント倍率の残りターンを減らす（endTurn と同じ）
  if (p.fishBonusTurnsLeft > 0) {
    p.fishBonusTurnsLeft--;
    if (p.fishBonusTurnsLeft === 0) p.fishBonusMultiplier = 1;
  }
}

export interface FishingGameResult {
  players: Player[];
  trackers: Tracker[];
  scores: ScoreBreakdown[];
  /** 実際に遊んだ巡数（締め切り・全員ゴール・最大巡数のどれかで終わった巡） */
  rounds: number;
  firstFinish: number | null;
}

export function simulateFishingGame(seed: number, policies: Policy[], maxTurns = DEFAULT_MAX_TURNS, opts: GameOptions = {}): FishingGameResult {
  setRandomSource(mulberry32(seed));
  const short = isShortTrip({ mode: 'fishing', maxTurns });
  let cpuCount = 0;
  const g: Game = {
    players: policies.map((pol, i) => makePlayer(i, pol, pol === 'cpu' ? cpuCount++ : 0, short)),
    trackers: policies.map(pol => newTracker(pol)),
    encs: policies.map(() => ({})),
    maxTurns,
    finished: 0,
    closeRounds: opts.closeRounds ?? GOAL_CLOSE_ROUNDS,
    cpuDeadlineAware: opts.cpuDeadlineAware ?? true,
    minCloseTurn: opts.minCloseTurn ?? MIN_CLOSE_TURN,
    firstFinish: null,
    rig: opts.rig ?? 'futsu',
    tournament: null,
  };
  const applySettle = (t: FishingTournament) => {
    const res = settleTournament(t, g.players);
    res.awards.forEach(a => { g.trackers[a.playerIndex].income.tournament += a.money; });
    g.players.forEach((p, idx) => Object.assign(p, res.players[idx]));
  };
  let prevVenue: string | null = null;
  let rounds = maxTurns;
  for (let turn = 1; turn <= maxTurns; turn++) {
    if (g.tournament && turn > g.tournament.endsTurn) {
      prevVenue = g.tournament.nodeId;
      applySettle(g.tournament);
      g.tournament = null;
    }
    const lastTurn = endTurnOf(g);
    if (!g.tournament && isTournamentStartTurn(turn, lastTurn)) {
      g.tournament = openTournament(turn, g.players, lastTurn, prevVenue);
    }
    for (let i = 0; i < g.players.length; i++) {
      const p = g.players[i];
      if (p.hasFinished) continue;
      if (p.skipNextTurn) {
        p.skipNextTurn = false;
        continue;
      }
      for (let guard = 0; guard < 4; guard++) {
        playTurn(g, i, turn);
        if (!p.extraTurn || p.hasFinished) break;
        p.extraTurn = false;
      }
      p.extraTurn = false;
      const tr = g.trackers[i];
      if (tr.lv3Turn === null && avgLevel(p.equipment) >= 3) tr.lv3Turn = turn;
    }
    g.players.forEach((p, i) => {
      g.trackers[i].moneyAt[turn] = p.money;
      g.trackers[i].avgLvAt[turn] = avgLevel(p.equipment);
    });
    // 全員ゴール、または最初のゴールから closeRounds 巡たったら終わり
    const closed = g.firstFinish !== null && turn >= endTurnOf(g);
    if (g.players.every(p => p.hasFinished) || closed) {
      rounds = turn;
      for (let t = turn + 1; t <= maxTurns; t++) g.players.forEach((p, i) => {
        g.trackers[i].moneyAt[t] = p.money;
        g.trackers[i].avgLvAt[t] = avgLevel(p.equipment);
      });
      break;
    }
  }
  if (g.tournament && g.tournament.entries.length > 0) {
    applySettle(g.tournament);
    g.tournament = null;
  }
  resetRandomSource();
  return { players: g.players, trackers: g.trackers, scores: g.players.map((p, i) => calculateScore(p, g.encs[i])), rounds, firstFinish: g.firstFinish };
}

// ===== 集計 =====

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function quantile(xs: number[], q: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
}
const r0 = (v: number) => (Number.isFinite(v) ? Math.round(v) : NaN);
const r2 = (v: number) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN);

export interface FishingSummary {
  label: string;
  n: number;
  goalRate: number;
  goalTurnMedian: number;
  moneyMedianAt: Record<number, number>;
  moneyMaxMedian: number;
  avgLvAt: Record<number, number>;
  lv3TurnMedian: number;
  lv3Never: number;
  rarityShare: Record<Phase, Record<FishRarity, number>>;
  fishedPerGame: Record<FishRarity, number>;
  eventFishPerGame: Record<FishRarity, number>;
  eventFishShareOfPoints: number;
  reachRate: Record<FishRarity, number>;
  firstTurnMedian: Record<FishRarity, number>;
  successRate: number;
  attemptsPerGame: number;
  score: Record<keyof ScoreBreakdown, number>;
  scoreShare: Record<string, number>;
  income: Record<string, number>;
  spend: Record<string, number>;
  upgradesPerGame: number;
  shopVisitsPerGame: number;
  boatTripsPerGame: number;
  capitalChoices: Record<string, number>;
  regionsWith: Record<number, number>; // k種以上釣った地方の数（平均）
  freeUpgradesPerGame: number;
}

export function summarize(label: string, results: { tr: Tracker; score: ScoreBreakdown; player: Player }[], maxTurns = DEFAULT_MAX_TURNS): FishingSummary {
  const n = results.length;
  const checkpoints = [10, 20, 40, 60, maxTurns];
  const moneyMedianAt: Record<number, number> = {};
  const avgLvAt: Record<number, number> = {};
  for (const t of checkpoints) {
    moneyMedianAt[t] = r0(quantile(results.map(r => r.tr.moneyAt[t] ?? r.tr.moneyAt[r.tr.moneyAt.length - 1]), 0.5));
    avgLvAt[t] = r2(mean(results.map(r => r.tr.avgLvAt[t] ?? r.tr.avgLvAt[r.tr.avgLvAt.length - 1])));
  }
  const rarityShare = { early: emptyRarity(), mid: emptyRarity(), late: emptyRarity() } as Record<Phase, Record<FishRarity, number>>;
  for (const ph of ['early', 'mid', 'late'] as Phase[]) {
    const tot = results.reduce((a, r) => a + RARITIES.reduce((b, k) => b + r.tr.fished[ph][k], 0), 0);
    for (const k of RARITIES) rarityShare[ph][k] = r2((results.reduce((a, r) => a + r.tr.fished[ph][k], 0) / Math.max(1, tot)) * 100);
  }
  const fishedPerGame = emptyRarity();
  const eventFishPerGame = emptyRarity();
  const reachRate = emptyRarity();
  const firstTurnMedian = emptyRarity();
  for (const k of RARITIES) {
    fishedPerGame[k] = r2(mean(results.map(r => r.tr.fished.early[k] + r.tr.fished.mid[k] + r.tr.fished.late[k])));
    eventFishPerGame[k] = r2(mean(results.map(r => r.tr.eventFish[k])));
    const reached = results.filter(r => r.tr.firstRarityTurn[k] !== undefined);
    reachRate[k] = r2((reached.length / n) * 100);
    firstTurnMedian[k] = r0(quantile(reached.map(r => r.tr.firstRarityTurn[k]!), 0.5));
  }
  // イベント由来の魚が魚ポイントに占める割合（おおよそ: 平均pt×匹数）
  const avgPts: Record<FishRarity, number> = emptyRarity();
  for (const k of RARITIES) avgPts[k] = mean(FISH_DATABASE.filter(f => f.rarity === k).map(f => f.points));
  const evPts = RARITIES.reduce((a, k) => a + eventFishPerGame[k] * avgPts[k], 0);
  const fiPts = RARITIES.reduce((a, k) => a + fishedPerGame[k] * avgPts[k], 0);
  const scoreKeys: (keyof ScoreBreakdown)[] = ['fishPoints', 'rarityBonus', 'regionBonus', 'encyclopediaBonus', 'giantFishBonus', 'finishBonus', 'moneyBonus', 'tournamentBonus', 'total'];
  const score = {} as Record<keyof ScoreBreakdown, number>;
  for (const k of scoreKeys) score[k] = r0(mean(results.map(r => r.score[k])));
  const scoreShare: Record<string, number> = {};
  for (const k of scoreKeys) if (k !== 'total') scoreShare[k] = r2((score[k] / Math.max(1, score.total)) * 100);
  const income: Record<string, number> = {};
  for (const k of Object.keys(results[0].tr.income) as (keyof Tracker['income'])[]) income[k] = r0(mean(results.map(r => r.tr.income[k])));
  const spend: Record<string, number> = {};
  for (const k of Object.keys(results[0].tr.spend) as (keyof Tracker['spend'])[]) spend[k] = r0(mean(results.map(r => r.tr.spend[k])));
  const capitalChoices: Record<string, number> = {};
  for (const r of results) for (const [k, v] of Object.entries(r.tr.capitalChoices)) capitalChoices[k] = (capitalChoices[k] ?? 0) + v / n;
  for (const k of Object.keys(capitalChoices)) capitalChoices[k] = r2(capitalChoices[k]);
  const lv3 = results.filter(r => r.tr.lv3Turn !== null).map(r => r.tr.lv3Turn!);
  return {
    label,
    n,
    goalRate: r2((results.filter(r => r.tr.goalTurn !== null).length / n) * 100),
    goalTurnMedian: r0(quantile(results.filter(r => r.tr.goalTurn !== null).map(r => r.tr.goalTurn!), 0.5)),
    moneyMedianAt,
    moneyMaxMedian: r0(quantile(results.map(r => Math.max(...r.tr.moneyAt.filter(v => v !== undefined))), 0.5)),
    avgLvAt,
    lv3TurnMedian: r0(quantile(lv3, 0.5)),
    lv3Never: r2(((n - lv3.length) / n) * 100),
    rarityShare,
    fishedPerGame,
    eventFishPerGame,
    eventFishShareOfPoints: r2((evPts / Math.max(1, evPts + fiPts)) * 100),
    reachRate,
    firstTurnMedian,
    successRate: r2((results.reduce((a, r) => a + r.tr.successes, 0) / Math.max(1, results.reduce((a, r) => a + r.tr.attempts, 0))) * 100),
    attemptsPerGame: r2(mean(results.map(r => r.tr.attempts))),
    score,
    scoreShare,
    income,
    spend,
    upgradesPerGame: r2(mean(results.map(r => r.tr.upgrades))),
    shopVisitsPerGame: r2(mean(results.map(r => r.tr.shopVisits))),
    boatTripsPerGame: r2(mean(results.map(r => r.tr.boatTrips))),
    capitalChoices,
    regionsWith: Object.fromEntries([3, 5, 8, 12].map(k => [k, r2(mean(results.map(r => Object.values(r.tr.speciesByRegion).filter(set => set.size >= k).length)))])),
    freeUpgradesPerGame: r2(mean(results.map(r => r.tr.freeUpgrades))),
  };
}

function runMany(label: string, seeds: number, policies: Policy[], pick: (i: number) => boolean = () => true) {
  const rows: { tr: Tracker; score: ScoreBreakdown; player: Player }[] = [];
  const games: FishingGameResult[] = [];
  for (let s = 1; s <= seeds; s++) {
    const res = simulateFishingGame(1000 + s, policies);
    games.push(res);
    res.players.forEach((p, i) => {
      if (pick(i)) rows.push({ tr: res.trackers[i], score: res.scores[i], player: p });
    });
  }
  return { summary: summarize(label, rows), games };
}

function formatSummary(s: FishingSummary): string {
  const L: string[] = [];
  L.push(`### ${s.label}（n=${s.n}）`);
  L.push(`ゴール到達率 ${s.goalRate}% / 到達巡(中央値) ${s.goalTurnMedian} / 試行 ${s.attemptsPerGame}回 成功率 ${s.successRate}%`);
  L.push(`所持金(中央値) ${Object.entries(s.moneyMedianAt).map(([t, v]) => `T${t}:¥${v}`).join(' ')} / 最高額(中央値) ¥${s.moneyMaxMedian}`);
  L.push(`平均道具Lv ${Object.entries(s.avgLvAt).map(([t, v]) => `T${t}:${v}`).join(' ')} / 平均Lv3到達巡(中央値) ${s.lv3TurnMedian}（未到達 ${s.lv3Never}%）`);
  L.push(`買い替え ${s.upgradesPerGame}回 / 無料アップグレード ${s.freeUpgradesPerGame}回 / 店訪問 ${s.shopVisitsPerGame}回 / 船釣り ${s.boatTripsPerGame}回 / 祭りの選択 ${JSON.stringify(s.capitalChoices)}`);
  L.push(`k種以上を釣った地方の数(平均) ${JSON.stringify(s.regionsWith)}`);
  L.push('| 時期 | common | uncommon | rare | legendary | mythical |');
  L.push('|---|---|---|---|---|---|');
  for (const ph of ['early', 'mid', 'late'] as Phase[]) L.push(`| ${ph} | ${RARITIES.map(k => s.rarityShare[ph][k] + '%').join(' | ')} |`);
  L.push(`| 釣った魚/局 | ${RARITIES.map(k => s.fishedPerGame[k]).join(' | ')} |`);
  L.push(`| イベント魚/局 | ${RARITIES.map(k => s.eventFishPerGame[k]).join(' | ')} |`);
  L.push(`| 到達率 | ${RARITIES.map(k => s.reachRate[k] + '%').join(' | ')} |`);
  L.push(`| 初回巡(中央値) | ${RARITIES.map(k => s.firstTurnMedian[k]).join(' | ')} |`);
  L.push(`イベント魚が魚ptに占める割合(概算) ${s.eventFishShareOfPoints}%`);
  L.push(`スコア平均 ${JSON.stringify(s.score)}`);
  L.push(`スコア構成比 ${JSON.stringify(s.scoreShare)}`);
  L.push(`収入平均 ${JSON.stringify(s.income)} / 支出平均 ${JSON.stringify(s.spend)}`);
  return L.join('\n');
}

// ===== テスト =====

const ENV = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const REPORT_DIR = ENV.BALANCE_REPORT_DIR;
const report: string[] = [];

// ===== 締め切り（GOAL_CLOSE_ROUNDS）の比較 =====

export interface CloseSummary {
  label: string;
  games: number;
  roundsMean: number;
  roundsMedian: number;
  firstFinishMean: number;
  winRate: number[]; // 席ごと
  finishRate: number[]; // 席ごと（締め切りまでにゴールできた割合）
  scoreMean: number[];
  firstFinisherWins: number; // 最初にゴールした人が勝つ率
  nonFinisherWins: number; // ゴールできなかった人が勝つ率
  finishShare: number; // 勝者のスコアに占めるゴール順位ボーナス＋ゴール賞金の割合
}

/** 並びごとの結果をまとめる。rotate=true なら seat0 の方針を全席に回して席の有利を消す（seat の統計は「その方針」の席） */
export function runClose(label: string, policies: Policy[], seeds: number, opts: GameOptions, seedBase = 7000, rotate = false): CloseSummary {
  const n = policies.length;
  const wins = new Array(n).fill(0);
  const fin = new Array(n).fill(0);
  const score = new Array(n).fill(0);
  const rounds: number[] = [];
  const firsts: number[] = [];
  let firstWins = 0;
  let firstGames = 0;
  let nonFinWins = 0;
  const shares: number[] = [];
  const rots = rotate ? n : 1;
  for (let rot = 0; rot < rots; rot++) {
    // 方針の並びを rot だけずらす（統計は元の並びの位置で集計する）
    const seats = policies.map((_, k) => policies[(k - rot + n) % n]);
    for (let sd = 1; sd <= seeds; sd++) {
      const res = simulateFishingGame(seedBase + rot * 1000 + sd, seats, DEFAULT_MAX_TURNS, opts);
      rounds.push(res.rounds);
      if (res.firstFinish !== null) firsts.push(res.firstFinish);
      const totals = res.scores.map(sc => sc.total);
      const w = totals.indexOf(Math.max(...totals));
      const orig = (k: number) => (k + rot) % n; // 席k は元の並びの orig(k) 番目の方針
      wins[orig(w)]++;
      res.players.forEach((p, k) => {
        if (p.hasFinished) fin[orig(k)]++;
        score[orig(k)] += res.scores[k].total;
      });
      const first = res.players.findIndex(p => p.finishOrder === 0);
      if (first >= 0) {
        firstGames++;
        if (first === w) firstWins++;
      }
      if (!res.players[w].hasFinished) nonFinWins++;
      const ws = res.scores[w];
      const goalMoney = res.trackers[w].income.goal * MONEY_TO_POINTS_RATE;
      shares.push((ws.finishBonus + goalMoney) / Math.max(1, ws.total));
    }
  }
  const total = rots * seeds;
  return {
    label,
    games: total,
    roundsMean: r2(mean(rounds)),
    roundsMedian: quantile(rounds, 0.5),
    firstFinishMean: r2(mean(firsts)),
    winRate: wins.map(v => r2((v / total) * 100)),
    finishRate: fin.map(v => r2((v / total) * 100)),
    scoreMean: score.map(v => r0(v / total)),
    firstFinisherWins: r2((firstWins / Math.max(1, firstGames)) * 100),
    nonFinisherWins: r2((nonFinWins / total) * 100),
    finishShare: r2(mean(shares) * 100),
  };
}

function formatClose(s: CloseSummary): string {
  return `| ${s.label} | ${s.roundsMean}（中央値${s.roundsMedian}・最初のゴール${s.firstFinishMean}） | ${s.winRate.join(' / ')} | ${s.finishRate.join(' / ')} | ${s.firstFinisherWins}% | ${s.nonFinisherWins}% | ${s.finishShare}% |`;
}

const CLOSE_SWEEP = ENV.BALANCE_CLOSE_SWEEP; // 例: '5,6,7,8,10'

// ===== 仕掛け（数ねらい・ふつう・大物ねらい）の比較 =====

export interface RigSummary {
  rig: FishingRig;
  /** 1局の得点（平均） */
  total: number;
  /** 釣りで決まる部分: 魚の点・めずらしさ・地域制覇・図鑑・巨大魚 ＋ 魚の売値の得点換算 */
  fishing: number;
  score: Record<keyof ScoreBreakdown, number>;
  fishIncome: number;
  attempts: number;
  successRate: number;
  /** その仕掛けで投げた回数（1局あたり） */
  rigCasts: number;
  fishedPerGame: Record<FishRarity, number>;
  lv3Turn: number;
  regions8: number;
}

/** 1人・寄り道型で、選べるときはいつもその仕掛けで釣る局を seeds 回まわす（種は3つの仕掛けで共通） */
export function runRig(rig: FishingRig, seeds: number): RigSummary {
  const rows: { tr: Tracker; score: ScoreBreakdown; player: Player }[] = [];
  for (let sd = 1; sd <= seeds; sd++) {
    const res = simulateFishingGame(3000 + sd, ['wander'], DEFAULT_MAX_TURNS, { rig });
    rows.push({ tr: res.trackers[0], score: res.scores[0], player: res.players[0] });
  }
  const sm = summarize(RIGS[rig].name, rows);
  const fishing = sm.score.fishPoints + sm.score.rarityBonus + sm.score.regionBonus + sm.score.encyclopediaBonus + sm.score.giantFishBonus
    + Math.round(sm.income.fish * MONEY_TO_POINTS_RATE);
  return {
    rig,
    total: sm.score.total,
    fishing,
    score: sm.score,
    fishIncome: sm.income.fish,
    attempts: sm.attemptsPerGame,
    successRate: sm.successRate,
    rigCasts: r2(mean(rows.map(r => r.tr.rigCasts[rig]))),
    fishedPerGame: sm.fishedPerGame,
    lv3Turn: sm.lv3TurnMedian,
    regions8: sm.regionsWith[8],
  };
}

function formatRig(s: RigSummary, base: RigSummary): string {
  const pct = (a: number, b: number) => `${r0((a / Math.max(1, b)) * 100)}%`;
  return `| ${RIGS[s.rig].name} | ${s.total}（${pct(s.total, base.total)}） | ${s.fishing}（${pct(s.fishing, base.fishing)}） | ${s.score.fishPoints} | ${s.score.rarityBonus} | ${s.score.regionBonus} | ¥${s.fishIncome} | ${s.attempts}回・${s.successRate}%（うち${RIGS[s.rig].name} ${s.rigCasts}回） | ${RARITIES.map(k => s.fishedPerGame[k]).join(' / ')} | ${s.lv3Turn} | ${s.regions8} |`;
}

const RIG_SWEEP = ENV.BALANCE_RIG_SWEEP; // 例: 'kazu.tairyouAdd=0.15,0.2,0.25;oomono.rareMul=2.5,3'（select の中身は rareMul / commonMul で指定）

describe.skipIf(!RIG_SWEEP)('すごろく: 仕掛けの数値の掃引（調整用）', () => {
  it('掃引', () => {
    const G = Number(ENV.BALANCE_RIG_GAMES ?? 100);
    const base = runRig('futsu', G);
    const out: string[] = ['| 設定 | 1局の得点 | 釣りで決まる部分 | 魚の点 | めずらしさ | 地域制覇 | 魚の売値 | 投げた回数・成功率 | 釣った魚/局 | 平均Lv3到達巡 | 8種以上の地方 |', '|---|---|---|---|---|---|---|---|---|---|---|', formatRig(base, base)];
    for (const spec of RIG_SWEEP!.split(';')) {
      const [path, vals] = spec.split('=');
      const [rigId, key] = path.split('.') as [FishingRig, string];
      const R = RIGS[rigId] as unknown as Record<string, number> & { select?: Record<string, number> };
      const inSelect = key === 'rareMul' || key === 'commonMul';
      const holder = inSelect ? (R.select ??= {}) : R;
      const orig = holder[key];
      for (const v of vals.split(',').map(Number)) {
        holder[key] = v;
        out.push(formatRig(runRig(rigId, G), base).replace(`| ${RIGS[rigId].name} |`, `| ${RIGS[rigId].name} ${key}=${v} |`));
      }
      holder[key] = orig;
    }
    if (REPORT_DIR) writeFileSync(`${REPORT_DIR}/fishing-rig-sweep.md`, out.join('\n'));
  }, 600_000);
});

describe.skipIf(!!CLOSE_SWEEP)('すごろく: 仕掛けの比較（数をねらう・ふつう・大物をねらう）', () => {
  let rigs: Record<FishingRig, RigSummary>;

  beforeAll(() => {
    const G = Number(ENV.BALANCE_RIG_GAMES ?? 100);
    rigs = Object.fromEntries(RIG_ORDER.map(r => [r, runRig(r, G)])) as Record<FishingRig, RigSummary>;
    report.push(
      `### 仕掛けの比較（1人・寄り道型・${G}局。選べるときはいつもその仕掛け。カッコ内は「ふつう」との比）`,
      ['| 仕掛け | 1局の得点 | 釣りで決まる部分 | 魚の点 | めずらしさ | 地域制覇 | 魚の売値 | 投げた回数・成功率 | 釣った魚/局（common〜mythical） | 平均Lv3到達巡 | 8種以上の地方 |', '|---|---|---|---|---|---|---|---|---|---|---|',
        ...RIG_ORDER.map(r => formatRig(rigs[r], rigs.futsu))].join('\n'),
    );
  }, 120_000);

  it('「ふつう」の局は、すべての1投が「ふつう」（補正なしの抽選＝仕掛けを入れる前と同じ釣り）', () => {
    expect(rigs.futsu.rigCasts).toBe(rigs.futsu.attempts);
  });

  it('数をねらう・大物をねらうだけで釣っても、1局の得点は「ふつう」の2割以内に収まる（どれか一択にならない）', () => {
    for (const r of ['kazu', 'oomono'] as FishingRig[]) {
      const ratio = rigs[r].total / rigs.futsu.total;
      expect(ratio, `${RIGS[r].name}の得点の比`).toBeGreaterThanOrEqual(0.8);
      expect(ratio, `${RIGS[r].name}の得点の比`).toBeLessThanOrEqual(1.2);
    }
  });

  it('釣りで決まる部分（魚の点・めずらしさ・地域制覇・図鑑・巨大魚・売値）も「ふつう」の2割以内', () => {
    for (const r of ['kazu', 'oomono'] as FishingRig[]) {
      const ratio = rigs[r].fishing / rigs.futsu.fishing;
      expect(ratio, `${RIGS[r].name}の釣りの得点の比`).toBeGreaterThanOrEqual(0.8);
      expect(ratio, `${RIGS[r].name}の釣りの得点の比`).toBeLessThanOrEqual(1.2);
    }
  });

  it('仕掛けに持ち味がある: 数をねらうは匹数と売値、大物をねらうはレア以上の匹数で「ふつう」を上回る', () => {
    const count = (s: RigSummary) => RARITIES.reduce((a, k) => a + s.fishedPerGame[k], 0);
    const high = (s: RigSummary) => s.fishedPerGame.rare + s.fishedPerGame.legendary + s.fishedPerGame.mythical;
    expect(count(rigs.kazu)).toBeGreaterThan(count(rigs.futsu));
    expect(high(rigs.oomono)).toBeGreaterThan(high(rigs.futsu));
  });
});

describe.skipIf(!CLOSE_SWEEP)('すごろく: 締め切り巡数の比較（調整用）', () => {
  it('掃引', () => {
    const out: string[] = ['| 並び・締め切り | 巡数 | 勝率%（席順） | ゴールできた%（席順） | 1着が勝つ | ゴールせず勝つ | 勝者のゴール点の割合 |', '|---|---|---|---|---|---|---|'];
    const G = Number(ENV.BALANCE_CLOSE_GAMES ?? 100);
    const OLD: GameOptions = { cpuDeadlineAware: false, minCloseTurn: 0 };
    const variants: { tag: string; o: GameOptions }[] = [
      { tag: '旧 締切10（v4.2）', o: { ...OLD, closeRounds: 10 } },
      { tag: '旧 締切8（v4.3.0）', o: { ...OLD, closeRounds: 8 } },
      ...CLOSE_SWEEP!.split(',').map(Number).map(c => ({ tag: `新 締切${c}・40ターン目まで続く・CPU締切を見る`, o: { closeRounds: c } as GameOptions })),
    ];
    for (const { tag, o } of variants) {
      out.push(formatClose(runClose(`CPU4人 ${tag}`, ['cpu', 'cpu', 'cpu', 'cpu'], G, o)));
      out.push(formatClose(runClose(`人(寄り道)+CPU3 ${tag}`, ['wander', 'cpu', 'cpu', 'cpu'], G, o)));
      out.push(formatClose(runClose(`人(直行)+CPU3 ${tag}`, ['direct', 'cpu', 'cpu', 'cpu'], G, o)));
      out.push(formatClose(runClose(`直行1+寄り道3（席回し） ${tag}`, ['direct', 'wander', 'wander', 'wander'], Math.ceil(G / 4), o, 7000, true)));
      out.push(formatClose(runClose(`寄り道4人 ${tag}`, ['wander', 'wander', 'wander', 'wander'], G, o)));
    }
    if (REPORT_DIR) writeFileSync(`${REPORT_DIR}/fishing-close-sweep.md`, out.join('\n'));
  }, 900_000);
});

describe.skipIf(!!CLOSE_SWEEP)('すごろくバランス（ヘッドレス80巡シミュレーション）', () => {
  let solo: FishingSummary;
  let quad: FishingSummary;
  let raceDirect: FishingSummary;
  let raceWander: FishingSummary;
  let raceWinRate = 0;
  let firstFinisherWinRate = 0;
  let withCpu: CloseSummary;
  let rushCpu: CloseSummary;

  beforeAll(() => {
    solo = runMany('1人・寄り道型', 150, ['wander']).summary;
    const q = runMany('4人・全員寄り道型', 150, ['wander', 'wander', 'wander', 'wander']);
    quad = q.summary;
    // ゴール1着が勝つ率（到着順がどれくらい勝敗に効くか）
    const firstWins = q.games.filter(res => {
      const first = res.players.findIndex(p => p.finishOrder === 0);
      const totals = res.scores.map(sc => sc.total);
      return first >= 0 && totals[first] === Math.max(...totals);
    }).length;
    firstFinisherWinRate = (firstWins / q.games.length) * 100;
    // 早抜け検証: 席順の有利を消すため直行型の席をローテーション
    const directRows: { tr: Tracker; score: ScoreBreakdown; player: Player }[] = [];
    const wanderRows: { tr: Tracker; score: ScoreBreakdown; player: Player }[] = [];
    let directWins = 0;
    let games = 0;
    for (let seat = 0; seat < 4; seat++) {
      const pol: Policy[] = ['wander', 'wander', 'wander', 'wander'];
      pol[seat] = 'direct';
      for (let s = 1; s <= 15; s++) {
        const res = simulateFishingGame(5000 + seat * 100 + s, pol);
        games++;
        const totals = res.scores.map(sc => sc.total);
        if (totals[seat] === Math.max(...totals)) directWins++;
        res.players.forEach((p, i) => (i === seat ? directRows : wanderRows).push({ tr: res.trackers[i], score: res.scores[i], player: p }));
      }
    }
    // 締め切り（GOAL_CLOSE_ROUNDS）: 本番に近い「人1人+CPU3人」と、人がゴールへ直行した場合
    withCpu = runClose('人(寄り道)+CPU3', ['wander', 'cpu', 'cpu', 'cpu'], 100, {});
    rushCpu = runClose('人(直行)+CPU3', ['direct', 'cpu', 'cpu', 'cpu'], 100, {});
    raceDirect = summarize('4人・直行型（1人）', directRows);
    raceWander = summarize('4人・寄り道型（直行型1人と同卓）', wanderRows);
    raceWinRate = (directWins / games) * 100;
    report.push('## すごろくモード', formatSummary(solo), formatSummary(quad), formatSummary(raceDirect), formatSummary(raceWander));
    report.push(`4人・全員寄り道型でゴール1着が勝つ率 ${r2(firstFinisherWinRate)}%（均等なら25%）`);
    report.push(`直行型の勝率 ${r2(raceWinRate)}%（4人中1人なので公平なら25%）`);
    report.push(`### 締め切り ${GOAL_CLOSE_ROUNDS}巡`, '| 並び | 巡数 | 勝率%（席順） | ゴールできた%（席順） | 1着が勝つ | ゴールせず勝つ | 勝者のゴール点の割合 |', '|---|---|---|---|---|---|---|', formatClose(withCpu), formatClose(rushCpu));
    SIM_OPTIONS.capitalShop = false;
    const legacy = runMany('【参考】1人・寄り道型・県庁所在地で店が使えない旧仕様', 150, ['wander']).summary;
    SIM_OPTIONS.capitalShop = true;
    report.push(formatSummary(legacy));
  }, 240_000);

  afterAll(() => {
    if (REPORT_DIR) writeFileSync(`${REPORT_DIR}/fishing-balance.md`, report.join('\n\n'));
  });

  const highTier = (r: Record<FishRarity, number>) => r.rare + r.legendary + r.mythical;

  it('序盤(Lv1道具)は common が主役で、レア以上は1割程度まで', () => {
    expect(solo.rarityShare.early.common).toBeGreaterThanOrEqual(55);
    expect(highTier(solo.rarityShare.early)).toBeLessThanOrEqual(12);
  });

  it('中盤は rare が時々（10〜28%）、legendary はまだめずらしい', () => {
    expect(solo.rarityShare.mid.rare).toBeGreaterThanOrEqual(10);
    expect(solo.rarityShare.mid.rare).toBeLessThanOrEqual(28);
    expect(solo.rarityShare.mid.legendary).toBeLessThanOrEqual(8);
  });

  it('終盤は legendary/mythical に手が届く（釣った魚の8〜25%、幻の魚は1人プレイの25〜75%が出会う）', () => {
    const lm = solo.rarityShare.late.legendary + solo.rarityShare.late.mythical;
    expect(lm).toBeGreaterThanOrEqual(8);
    expect(lm).toBeLessThanOrEqual(25);
    expect(solo.reachRate.mythical).toBeGreaterThanOrEqual(25);
    expect(solo.reachRate.mythical).toBeLessThanOrEqual(75);
  });

  it('道具の平均Lv3到達は中盤（全80巡の1/3〜2/3）', () => {
    expect(solo.lv3TurnMedian).toBeGreaterThanOrEqual(DEFAULT_MAX_TURNS / 3);
    expect(solo.lv3TurnMedian).toBeLessThanOrEqual((DEFAULT_MAX_TURNS * 2) / 3);
  });

  it('序盤にお金が足りなすぎない（20ターン目の所持金 ≥ ¥5,000）', () => {
    expect(solo.moneyMedianAt[20]).toBeGreaterThanOrEqual(5000);
  });

  it('スコア内訳が1要素に偏らない（最大でも58%、5%以上の要素が4つ以上、残金は22%以下）', () => {
    for (const sm of [solo, quad]) {
      const shares = Object.values(sm.scoreShare);
      expect(Math.max(...shares)).toBeLessThanOrEqual(58);
      expect(shares.filter(v => v >= 5).length).toBeGreaterThanOrEqual(4);
      expect(sm.scoreShare.moneyBonus).toBeLessThanOrEqual(22);
    }
  });

  it('地域制覇は日本を巡れば届く（平均2地方以上）', () => {
    expect(solo.score.regionBonus).toBeGreaterThanOrEqual(2 * REGION_COMPLETE_BONUS);
  });

  it('4人戦ではゴールを急ぐ（釣りの時間を削る）こととゴール順位ボーナスが釣り合う（1着の勝率 15〜60%）', () => {
    expect(firstFinisherWinRate).toBeGreaterThanOrEqual(15);
    expect(firstFinisherWinRate).toBeLessThanOrEqual(60);
  });

  it('シミュレーションの締め切りはストアと同じ fishingLastTurn で決まる', () => {
    for (const ff of [null, 5, 20, 33, 45, 60, 75]) {
      const g = { firstFinish: ff, maxTurns: DEFAULT_MAX_TURNS, closeRounds: GOAL_CLOSE_ROUNDS, minCloseTurn: MIN_CLOSE_TURN } as Game;
      expect(endTurnOf(g)).toBe(fishingLastTurn(ff, DEFAULT_MAX_TURNS));
    }
  });

  it('締め切り: 人+CPU3で、遅れた CPU も締め切りに間に合い（各9割以上）、着順だけで決まらない', () => {
    for (let k = 1; k < 4; k++) expect(withCpu.finishRate[k], `CPU席${k}`).toBeGreaterThanOrEqual(90);
    expect(withCpu.firstFinisherWins).toBeLessThanOrEqual(60);
    expect(withCpu.finishShare).toBeLessThanOrEqual(30);
  });

  it('締め切り: 人がゴールへ直行して早く終わらせる抜け道はない（CPU 相手の勝率3割以下・40ターン目より前には終わらない）', () => {
    expect(rushCpu.winRate[0]).toBeLessThanOrEqual(30);
    expect(rushCpu.roundsMedian).toBeGreaterThanOrEqual(Math.min(MIN_CLOSE_TURN, 30));
  });

  it('ゴールへ直行して早抜けするのが必勝にはならない', () => {
    expect(raceWinRate).toBeLessThanOrEqual(50);
    expect(raceWander.n).toBe(180);
  });

  it('30ターンの「みじかい旅」でも大会が開かれ、ゴール直行の抜け道にならず手応えよく決着する', () => {
    let rushWins = 0;
    let wanderWins = 0;
    const rounds: number[] = [];
    const tourneyTotals: number[] = [];
    const N = 60;
    for (let s = 1; s <= N; s++) {
      const w = simulateFishingGame(9000 + s, ['wander', 'cpu', 'cpu', 'cpu'], SHORT_TRIP_TURNS);
      const wt = w.scores.map(sc => sc.total);
      if (wt[0] === Math.max(...wt)) wanderWins++;
      tourneyTotals.push(w.scores.reduce((a, sc) => a + sc.tournamentBonus, 0));

      const r = simulateFishingGame(9500 + s, ['direct', 'cpu', 'cpu', 'cpu'], SHORT_TRIP_TURNS);
      const rt = r.scores.map(sc => sc.total);
      if (rt[0] === Math.max(...rt)) rushWins++;
      rounds.push(r.rounds);
    }
    // 釣り大会が機能して得点が生まれている
    expect(mean(tourneyTotals)).toBeGreaterThan(0);
    // 寄り道して釣る人がちゃんと勝てる（極端に不利でも必勝でもない）
    expect((wanderWins / N) * 100).toBeGreaterThanOrEqual(15);
    // 直行しても30ターン未満で打ち切られず、必勝にならない
    expect(quantile(rounds, 0.5)).toBe(SHORT_TRIP_TURNS);
    expect((rushWins / N) * 100).toBeLessThanOrEqual(40);
  });
});
