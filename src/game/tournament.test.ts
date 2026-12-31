import { describe, it, expect, afterEach } from 'vitest';
import type { Player } from './types';
import {
  TOURNAMENT, isTournamentStartTurn, openTournament, pickTournamentVenue,
  recordTournamentCatch, settleTournament, tournamentDistancesFrom, tournamentFishValue,
} from './tournament';
import { createInitialEquipment } from './equipment';
import { NODE_MAP } from '../data/boardNodes';
import { FISH_DATABASE } from '../data/fishDatabase';
import { setRandomSource, resetRandomSource, mulberry32 } from '../utils/random';

afterEach(() => resetRandomSource());

function makePlayer(id: number, currentNode = 'start', over: Partial<Player> = {}): Player {
  return {
    id,
    name: `P${id + 1}`,
    color: '#fff',
    currentNode,
    money: 3000,
    equipment: createInitialEquipment(),
    caughtFish: [],
    score: 0,
    hasFinished: false,
    finishOrder: null,
    skipNextTurn: false,
    extraTurn: false,
    fishBonusMultiplier: 1,
    fishBonusTurnsLeft: 0,
    ...over,
  };
}

describe('釣り大会: 開催スケジュールと会場選び', () => {
  it('5ターン目から10ターンごとに開かれる', () => {
    expect(isTournamentStartTurn(1, 80)).toBe(false);
    expect(isTournamentStartTurn(5, 80)).toBe(true);
    expect(isTournamentStartTurn(10, 80)).toBe(false);
    expect(isTournamentStartTurn(15, 80)).toBe(true);
    expect(isTournamentStartTurn(25, 30)).toBe(true);
    // 残り1ターンしかないときは開かない
    expect(isTournamentStartTurn(35, 35)).toBe(false);
  });

  it('会場は釣り場マスから選ばれ、全員から程よい距離（6〜14マス）を優先する', () => {
    setRandomSource(mulberry32(42));
    const venue = pickTournamentVenue(['start', 'start']);
    expect(venue).not.toBeNull();
    const node = NODE_MAP.get(venue!);
    expect(node?.type === 'fishing' || node?.type === 'fishing_special').toBe(true);
    const d = tournamentDistancesFrom(venue!).get('start')!;
    expect(d).toBeGreaterThanOrEqual(TOURNAMENT.minDist);
    expect(d).toBeLessThanOrEqual(TOURNAMENT.maxDist);
  });

  it('前の会場とは別の釣り場が選ばれる', () => {
    setRandomSource(mulberry32(7));
    const first = pickTournamentVenue(['start']);
    const second = pickTournamentVenue(['start'], first);
    expect(second).not.toBe(first);
  });

  it('プレイヤーが南北に離れていても、中間の釣り場を破綻なく選べる', () => {
    setRandomSource(mulberry32(9));
    const t = openTournament(15, [makePlayer(0, 'start'), makePlayer(1, 'fukuoka')], 80);
    expect(t).not.toBeNull();
    expect(t!.endsTurn).toBe(20);
    expect(t!.no).toBe(2);
  });
});

describe('釣り大会: 釣果の記録と表彰', () => {
  const small = FISH_DATABASE.find(f => f.rarity === 'common')!;
  const big = FISH_DATABASE.find(f => f.rarity === 'rare')!;

  it('会場で自分で釣った魚だけを記録し、大漁・イベント・祭りの魚は数えない', () => {
    const base = { no: 1, nodeId: 'choshi', endsTurn: 10, entries: [] };
    // 別の釣り場は対象外
    expect(recordTournamentCatch(base, 0, { fishId: big.id, caughtAt: 'kushiro', turn: 5, size: 1 }).improved).toBe(false);
    // via 付き（大漁・イベント・お祭り）は対象外
    expect(recordTournamentCatch(base, 0, { fishId: big.id, caughtAt: 'choshi', turn: 5, size: 1, via: 'tairyou' }).improved).toBe(false);
    expect(recordTournamentCatch(base, 0, { fishId: big.id, caughtAt: 'choshi', turn: 5, size: 1, via: 'event' }).improved).toBe(false);
    expect(recordTournamentCatch(base, 0, { fishId: big.id, caughtAt: 'choshi', turn: 5, size: 1, via: 'capital' }).improved).toBe(false);

    // 通常の釣りは記録され、より高い1匹を釣ると更新される
    const r1 = recordTournamentCatch(base, 0, { fishId: small.id, caughtAt: 'choshi', turn: 5, size: 1 });
    expect(r1.improved).toBe(true);
    expect(r1.tookLead).toBe(true);
    expect(r1.tournament?.entries).toHaveLength(1);

    // それより小さい魚では更新されない
    const rSame = recordTournamentCatch(r1.tournament, 0, { fishId: small.id, caughtAt: 'choshi', turn: 6, size: 0.8 });
    expect(rSame.improved).toBe(false);

    // 別の人がさらに大きい魚を釣ると1位が入れ替わる
    const r2 = recordTournamentCatch(r1.tournament, 1, { fishId: big.id, caughtAt: 'choshi', turn: 6, size: 1.2 });
    expect(r2.improved).toBe(true);
    expect(r2.tookLead).toBe(true);
    expect(r2.tournament?.entries.map(e => e.playerIndex)).toEqual([1, 0]);
  });

  it('締め切りで1位・2位に賞金と大会点、3位以下に参加賞が配られる', () => {
    const players = [makePlayer(0), makePlayer(1), makePlayer(2)];
    const t = {
      no: 1,
      nodeId: 'choshi',
      endsTurn: 10,
      entries: [
        { playerIndex: 1, fishId: big.id, size: 1.2, value: tournamentFishValue(big.id, 1.2) },
        { playerIndex: 0, fishId: small.id, size: 1.1, value: tournamentFishValue(small.id, 1.1) },
        { playerIndex: 2, fishId: small.id, size: 0.9, value: tournamentFishValue(small.id, 0.9) },
      ],
    };
    const res = settleTournament(t, players);
    expect(res.players[1].money).toBe(3000 + TOURNAMENT.firstMoney);
    expect(res.players[1].tournamentPoints).toBe(TOURNAMENT.firstPoints);
    expect(res.players[0].money).toBe(3000 + TOURNAMENT.secondMoney);
    expect(res.players[0].tournamentPoints).toBe(TOURNAMENT.secondPoints);
    expect(res.players[2].money).toBe(3000 + TOURNAMENT.entryMoney);
    expect(res.players[2].tournamentPoints).toBe(0);
  });
});
