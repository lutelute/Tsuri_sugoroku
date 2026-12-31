import { describe, expect, it } from 'vitest';
import { EVENT_CARDS } from './eventCards';
import { toRubySegments } from './furigana';

const KANJI = /[㐀-䶿一-鿿々]/;

describe('マスのカード', () => {
  it('書いてあることと、起きることが合っている', () => {
    const wrong: string[] = [];
    for (const c of EVENT_CARDS) {
      const e = c.effect;
      const t = c.description;
      const say = (ok: boolean, what: string) => { if (!ok) wrong.push(`${c.name}: ${what}`); };
      // お金は、もらう・使う分だけが書いてある
      const yen = [...t.matchAll(/¥([\d,]+)/g)].map(m => Number(m[1].replace(',', '')));
      if (e.kind === 'money') say(yen.length === 0 || (yen.length === 1 && yen[0] === Math.abs(e.amount)), `¥${e.amount}`);
      else say(yen.length === 0, '書いてあるお金は動かない');
      if (e.kind === 'fish_bonus') say(t.includes(`${e.duration}ターン`) && t.includes(`${e.multiplier}倍`), `${e.duration}ターン ${e.multiplier}倍`);
      if (e.kind === 'move_steps') say(t.includes(`${Math.abs(e.steps)}マス${e.steps > 0 ? '進む' : '戻る'}`), `${e.steps}マス`);
      say((e.kind === 'skip_turn') === t.includes('1回休み'), '1回休み');
      say((e.kind === 'extra_turn') === t.includes('もう一度サイコロを振れる'), 'もう一度サイコロ');
    }
    expect(wrong).toEqual([]);
  });

  it('漢字がすべて ふりがなで読める', () => {
    const missing = EVENT_CARDS.flatMap(c => [c.name, c.description])
      .flatMap(t => toRubySegments(t).filter(s => !s.r && KANJI.test(s.t)).map(s => `${s.t}（${t}）`));
    expect(missing).toEqual([]);
  });

  // 前に使っていた、ふだんの日本語では見ない言い方
  it('見なれない言葉を使わない', () => {
    const OLD = /降臨|到来|成就|加護|浸水|被弾|爆釣|マズメ|遡上|秘湯|魚群|魚影|古の|骨董|名匠|老漁師|導き|惨事|没収|襲撃|損傷|紛失|便乗/;
    expect(EVENT_CARDS.filter(c => OLD.test(c.name + c.description)).map(c => c.name)).toEqual([]);
  });

  it('カードの魚は運だけで決まりすぎない（大漁は4匹まで・幻の魚はカードからは出ない）', () => {
    for (const c of EVENT_CARDS) {
      if (c.effect.kind === 'multi_fish') {
        expect(c.effect.count, c.id).toBeGreaterThanOrEqual(2);
        expect(c.effect.count, c.id).toBeLessThanOrEqual(4);
      }
      if (c.effect.kind === 'random_fish' || c.effect.kind === 'multi_fish') {
        expect(c.effect.rarity, c.id).not.toBe('mythical');
      }
    }
  });
});
