import { describe, it, expect } from 'vitest';
import type { Player } from './types';
import { calculateScore, summarizeFishingScore } from './scoring';
import { createInitialEquipment } from './equipment';
import { FISH_DATABASE } from '../data/fishDatabase';
import { RARITY_BONUS, FINISH_BONUS, GIANT_FISH_BONUS, MONEY_TO_POINTS_RATE, REGION_COMPLETE_SPECIES, REGION_COMPLETE_BONUS } from './constants';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 0,
    name: 'P',
    color: '#fff',
    currentNode: 'start',
    money: 0,
    equipment: createInitialEquipment(),
    caughtFish: [],
    score: 0,
    hasFinished: false,
    finishOrder: null,
    skipNextTurn: false,
    extraTurn: false,
    fishBonusMultiplier: 1,
    fishBonusTurnsLeft: 0,
    ...overrides,
  };
}

const fish = FISH_DATABASE[0];

describe('calculateScore', () => {
  it('内訳の合計が total と一致する', () => {
    const player = makePlayer({
      money: 1000,
      finishOrder: 0,
      tournamentPoints: 2000,
      caughtFish: [{ fishId: fish.id, caughtAt: 'x', turn: 1, size: 1, bonusMultiplier: 1 }],
    });
    const s = calculateScore(player, { [fish.id]: true });
    const sum = s.fishPoints + s.rarityBonus + s.regionBonus + s.encyclopediaBonus
      + s.giantFishBonus + s.finishBonus + s.moneyBonus + s.tournamentBonus;
    expect(s.tournamentBonus).toBe(2000);
    expect(s.total).toBe(sum);
  });

  it('画面用の内訳は4〜5行にまとまり、合計が total と一致する', () => {
    const base = calculateScore(makePlayer({ money: 1000, finishOrder: 0, caughtFish: [{ fishId: fish.id, caughtAt: 'choshi', turn: 1, size: 1.6 }] }), { [fish.id]: true });
    const rows4 = summarizeFishingScore(base);
    expect(rows4).toHaveLength(4);
    expect(rows4.reduce((a, r) => a + r.value, 0)).toBe(base.total);

    const withTourney = calculateScore(makePlayer({ money: 1000, tournamentPoints: 3000 }), {});
    const rows5 = summarizeFishingScore(withTourney);
    expect(rows5).toHaveLength(5);
    expect(rows5.find(r => r.key === 'tournament')?.value).toBe(3000);
    expect(rows5.reduce((a, r) => a + r.value, 0)).toBe(withTourney.total);
  });

  it('魚ポイントは points × size × bonusMultiplier', () => {
    const player = makePlayer({
      caughtFish: [{ fishId: fish.id, caughtAt: 'x', turn: 1, size: 1, bonusMultiplier: 2 }],
    });
    const s = calculateScore(player, {});
    expect(s.fishPoints).toBe(Math.round(fish.points * 1 * 2));
  });

  it('残金ボーナスは money × 0.5（切り捨て）', () => {
    const s = calculateScore(makePlayer({ money: 999 }), {});
    expect(s.moneyBonus).toBe(Math.floor(999 * MONEY_TO_POINTS_RATE));
  });

  it('ゴール順位ボーナスが finishOrder に対応', () => {
    const s = calculateScore(makePlayer({ finishOrder: 0 }), {});
    expect(s.finishBonus).toBe(FINISH_BONUS[0]);
  });

  it('レアリティボーナスはユニークな魚種でのみ加算', () => {
    const player = makePlayer({
      caughtFish: [
        { fishId: fish.id, caughtAt: 'x', turn: 1, size: 1 },
        { fishId: fish.id, caughtAt: 'x', turn: 2, size: 1 }, // 同じ魚種
      ],
    });
    const s = calculateScore(player, {});
    expect(s.rarityBonus).toBe(RARITY_BONUS[fish.rarity]);
  });

  it('サイズ1.5以上で巨大魚ボーナスが付く', () => {
    const player = makePlayer({
      caughtFish: [{ fishId: fish.id, caughtAt: 'x', turn: 1, size: 2 }],
    });
    const s = calculateScore(player, {});
    expect(s.giantFishBonus).toBe(GIANT_FISH_BONUS);
  });

  it('釣った魚なしなら魚ポイントと巨大魚ボーナスは0', () => {
    const s = calculateScore(makePlayer(), {});
    expect(s.fishPoints).toBe(0);
    expect(s.giantFishBonus).toBe(0);
  });

  it('地域制覇: その地方のマスで REGION_COMPLETE_SPECIES 種以上釣った地方ごとに加点', () => {
    const species = FISH_DATABASE.slice(0, REGION_COMPLETE_SPECIES).map(f => f.id);
    // 銚子(関東)で必要種数ちょうど、釧路(北海道)では1種足りない
    const kanto = species.map((id, k) => ({ fishId: id, caughtAt: 'choshi', turn: k, size: 1 }));
    const hokkaido = species.slice(1).map((id, k) => ({ fishId: id, caughtAt: 'kushiro', turn: k, size: 1 }));
    const s = calculateScore(makePlayer({ caughtFish: [...kanto, ...hokkaido] }), {});
    expect(s.regionBonus).toBe(REGION_COMPLETE_BONUS);
  });

  it('地域制覇: 同じ魚種を何匹釣っても1種として数える', () => {
    const many = Array.from({ length: 20 }, (_, k) => ({ fishId: fish.id, caughtAt: 'choshi', turn: k, size: 1 }));
    expect(calculateScore(makePlayer({ caughtFish: many }), {}).regionBonus).toBe(0);
  });
});
