// 釣り旅の「釣り大会」（純粋関数）。
// まちづくりの目的地にあたる「みんなで競う動く目標」を釣り旅に置く。
// - 5ターン目から10ターンごとに開く（期間は6ターン: 5〜10、15〜20、25〜30…）。
// - 会場は、まだゴールしていない人たちの現在地から6〜14マスの釣り場のうち、いちばん遠い人の距離が最小の所を選ぶ（不公平を避ける）。
// - 期間中に会場で「自分で釣った魚」（via が無い通常の釣果）の「点 × 大きさ」がいちばん高い1匹を比べる。
// - 締め切り時に 1位 ¥2,000 + 2,500pt、2位 ¥1,000 + 1,200pt、3位以下で1匹でも釣った人に参加賞 ¥400 を配る。
import type { CaughtFish, FishingTournament, Player, TournamentEntry } from './types';
import { BOARD_NODES, NODE_MAP } from '../data/boardNodes';
import { buildAdjacencyList } from '../data/boardEdges';
import { FISH_DATABASE } from '../data/fishDatabase';
import { random } from '../utils/random';

export const TOURNAMENT = {
  /** 最初の大会が始まるターン */
  firstTurn: 5,
  /** 大会が開かれる間隔（ターン） */
  interval: 10,
  /** 1回の開催期間（ターン。5ターン目開始なら endsTurn = 10） */
  duration: 6,
  /** 会場選びの理想距離の範囲（マス） */
  minDist: 6,
  maxDist: 14,
  /** 1位の賞金とボーナス点 */
  firstMoney: 2000,
  firstPoints: 2500,
  /** 2位の賞金とボーナス点 */
  secondMoney: 1000,
  secondPoints: 1200,
  /** 3位以下の参加賞（会場で1匹でも釣った人） */
  entryMoney: 400,
} as const;

const ADJ = buildAdjacencyList();
const FISHING_SPOTS = BOARD_NODES.filter(n => n.type === 'fishing' || n.type === 'fishing_special');
const FISH_BY_ID = new Map(FISH_DATABASE.map(f => [f.id, f]));
const DIST_CACHE = new Map<string, Map<string, number>>();

/** 指定ノードからの最短歩数（双方向の盤面距離。キャッシュ済み） */
export function tournamentDistancesFrom(targetId: string): Map<string, number> {
  const cached = DIST_CACHE.get(targetId);
  if (cached) return cached;
  const dist = new Map<string, number>([[targetId, 0]]);
  const queue = [targetId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const d = dist.get(cur)!;
    for (const nb of ADJ.get(cur) ?? []) {
      if (!dist.has(nb)) {
        dist.set(nb, d + 1);
        queue.push(nb);
      }
    }
  }
  DIST_CACHE.set(targetId, dist);
  return dist;
}

/** このターンに新しい釣り大会を開くか（残り2ターン未満のときは開かない） */
export function isTournamentStartTurn(turn: number, lastPlayableTurn: number): boolean {
  if (turn < TOURNAMENT.firstTurn) return false;
  if ((turn - TOURNAMENT.firstTurn) % TOURNAMENT.interval !== 0) return false;
  if (Number.isFinite(lastPlayableTurn) && turn + 1 > lastPlayableTurn) return false;
  return true;
}

/** 第何回の大会か（5ターン目=1、15ターン目=2…） */
export function tournamentNumberForTurn(turn: number): number {
  return Math.max(1, Math.floor((turn - TOURNAMENT.firstTurn) / TOURNAMENT.interval) + 1);
}

/**
 * 全員の現在地から、不公平の少ない釣り場を1つ選ぶ。
 * まず「全員から3マス以上離れ、いちばん遠い人の距離が6〜14マス」の釣り場から最大距離が最小のものを選ぶ。
 * 該当が無ければ（全員が大きく離れている等）、全員から2マス以上離れた釣り場のうち最大距離が最小のものを選ぶ。
 */
export function pickTournamentVenue(playerNodes: readonly string[], prevNodeId?: string | null): string | null {
  if (FISHING_SPOTS.length === 0) return null;
  const origins = playerNodes.filter(id => NODE_MAP.has(id));
  const pool = FISHING_SPOTS.filter(n => n.id !== prevNodeId);
  const spots = pool.length > 0 ? pool : FISHING_SPOTS;
  if (origins.length === 0) return spots[Math.floor(random() * spots.length)].id;

  interface Scored {
    id: string;
    minD: number;
    maxD: number;
    spread: number;
  }
  const scored: Scored[] = spots.map(sp => {
    const dm = tournamentDistancesFrom(sp.id);
    const ds = origins.map(o => dm.get(o) ?? 40);
    const minD = Math.min(...ds);
    const maxD = Math.max(...ds);
    return { id: sp.id, minD, maxD, spread: maxD - minD };
  });

  const ideal = scored.filter(s => s.minD >= 3 && s.maxD >= TOURNAMENT.minDist && s.maxD <= TOURNAMENT.maxDist);
  const pickFrom = (list: Scored[], keyFn: (s: Scored) => number): string => {
    const sorted = [...list].sort((a, b) => keyFn(a) - keyFn(b) || a.spread - b.spread);
    const bestKey = keyFn(sorted[0]);
    const bestSpread = sorted[0].spread;
    const ties = sorted.filter(s => keyFn(s) === bestKey && s.spread <= bestSpread + 1);
    return ties[Math.floor(random() * ties.length)].id;
  };

  if (ideal.length > 0) {
    return pickFrom(ideal, s => s.maxD);
  }
  const away = scored.filter(s => s.minD >= 2);
  if (away.length > 0) {
    return pickFrom(away, s => Math.max(TOURNAMENT.minDist, s.maxD));
  }
  return pickFrom(scored, s => s.maxD);
}

/** 新しい釣り大会を開く */
export function openTournament(
  turn: number,
  players: readonly Pick<Player, 'currentNode' | 'hasFinished'>[],
  lastPlayableTurn: number,
  prevNodeId?: string | null,
): FishingTournament | null {
  const active = players.filter(p => !p.hasFinished);
  const targets = (active.length > 0 ? active : players).map(p => p.currentNode);
  const nodeId = pickTournamentVenue(targets, prevNodeId);
  if (!nodeId) return null;
  const rawEnd = turn + TOURNAMENT.duration - 1;
  const endsTurn = Number.isFinite(lastPlayableTurn) && lastPlayableTurn > 0 ? Math.min(lastPlayableTurn, rawEnd) : rawEnd;
  return {
    no: tournamentNumberForTurn(turn),
    nodeId,
    endsTurn,
    entries: [],
  };
}

/** 大会での1匹の評価点（魚の得点 × 大きさ、四捨五入） */
export function tournamentFishValue(fishId: string, size: number): number {
  const fish = FISH_BY_ID.get(fishId);
  return fish ? Math.round(fish.points * size) : 0;
}

/**
 * 釣果を大会に記録する。
 * 数えるのは「開催中の会場で、自分で釣り上げた魚（via が無いもの）」だけ（大漁のおまけ・カード・お祭りは対象外）。
 */
export function recordTournamentCatch(
  tournament: FishingTournament | null,
  playerIndex: number,
  caught: CaughtFish,
): { tournament: FishingTournament | null; improved: boolean; tookLead: boolean; entry: TournamentEntry | null } {
  if (!tournament || caught.via || caught.caughtAt !== tournament.nodeId) {
    return { tournament, improved: false, tookLead: false, entry: null };
  }
  const value = tournamentFishValue(caught.fishId, caught.size);
  if (value <= 0) return { tournament, improved: false, tookLead: false, entry: null };

  const prev = tournament.entries.find(e => e.playerIndex === playerIndex);
  if (prev && prev.value >= value) {
    return { tournament, improved: false, tookLead: false, entry: prev };
  }

  const prevLeader = tournament.entries[0]?.playerIndex;
  const nextEntry: TournamentEntry = { playerIndex, fishId: caught.fishId, size: caught.size, value };
  const others = tournament.entries.filter(e => e.playerIndex !== playerIndex);
  // 同点は先に釣った人を上位に保つ（新しい記録は、自分より高い記録の後ろ・同点以下の後ろに入れるか？→ より高い値だけ上回る）
  const entries = [...others, nextEntry].sort((a, b) => b.value - a.value);
  const next: FishingTournament = { ...tournament, entries };
  const tookLead = entries[0]?.playerIndex === playerIndex && (prevLeader !== playerIndex || prev === undefined);
  return { tournament: next, improved: true, tookLead, entry: nextEntry };
}

export interface TournamentAward {
  rank: number; // 0 = 1位, 1 = 2位, 2〜 = 参加賞
  playerIndex: number;
  fishId: string;
  size: number;
  value: number;
  money: number;
  points: number;
}

/** 大会を締め切って賞金とボーナス点を配る */
export function settleTournament(
  tournament: FishingTournament,
  players: readonly Player[],
): { players: Player[]; awards: TournamentAward[]; title: string; body: string } {
  const venue = NODE_MAP.get(tournament.nodeId)?.name ?? tournament.nodeId;
  if (tournament.entries.length === 0) {
    return {
      players: players.map(p => ({ ...p })),
      awards: [],
      title: `釣り大会の結果（${venue}）`,
      body: '今回はだれも会場で釣れなかった…次の釣り大会をねらおう！',
    };
  }

  const awards: TournamentAward[] = tournament.entries.map((e, rank) => {
    const money = rank === 0 ? TOURNAMENT.firstMoney : rank === 1 ? TOURNAMENT.secondMoney : TOURNAMENT.entryMoney;
    const points = rank === 0 ? TOURNAMENT.firstPoints : rank === 1 ? TOURNAMENT.secondPoints : 0;
    return { rank, playerIndex: e.playerIndex, fishId: e.fishId, size: e.size, value: e.value, money, points };
  });

  const nextPlayers = players.map(p => ({ ...p }));
  for (const a of awards) {
    const p = nextPlayers[a.playerIndex];
    if (!p) continue;
    nextPlayers[a.playerIndex] = {
      ...p,
      money: p.money + a.money,
      tournamentPoints: (p.tournamentPoints ?? 0) + a.points,
    };
  }

  const lines = awards.slice(0, 2).map(a => {
    const name = nextPlayers[a.playerIndex]?.name ?? '';
    const fishName = FISH_BY_ID.get(a.fishId)?.name ?? a.fishId;
    return `${a.rank + 1}位 ${name}（${fishName}）+¥${a.money.toLocaleString()}・+${a.points.toLocaleString()}pt`;
  });
  if (awards.length > 2) lines.push(`参加賞 +¥${TOURNAMENT.entryMoney.toLocaleString()}`);

  return {
    players: nextPlayers,
    awards,
    title: `釣り大会の結果（${venue}）`,
    body: lines.join(' ／ '),
  };
}
