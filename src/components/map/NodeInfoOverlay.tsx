// ノード属性表示モーダル。
// サイコロを振っていない時にノードをタップすると、そのマスの情報が下から出る。

import type { BoardNode } from '../../game/types';
import { getCapitalEvent } from '../../data/capitalEvents';
import SpotCard from '../fishing/SpotCard';
import CatchChances from '../fishing/CatchChances';
import { catchForecast } from '../../game/catchForecast';
import { fisheryOf, isFishingSpot } from '../../game/fishMarket';
import Icon from '../shared/Icon';
import Ruby from '../shared/Ruby';
import { computeDistanceToGoal } from '../../utils/pathfinding';
import TownInfoSection from '../city/TownInfoSection';
import PointPicture from './pointArt/PointPicture';
import { pointSpec } from './pointArt/look';
import { useGameStore } from '../../store/useGameStore';
import { RAIL_ECONOMY, railPrice } from '../../game/railways';
import { RailGlyph } from '../city/RailSection';

const distanceToGoal = computeDistanceToGoal();

const NODE_TYPE_LABEL: Record<BoardNode['type'], string> = {
  start: 'スタート',
  goal: 'ゴール',
  fishing: '釣り場',
  fishing_special: '特別な釣り場',
  shop: '釣具店',
  event_good: 'ラッキーのマス',
  event_bad: 'ピンチのマス',
  event_random: 'ハテナのマス',
  rest: '温泉',
  route: '道のマス',
  capital: 'お祭りの町',
};

const REGION_LABEL: Record<BoardNode['region'], string> = {
  hokkaido: '北海道', tohoku: '東北', kanto: '関東', chubu: '中部',
  kinki: '近畿', chugoku: '中国', shikoku: '四国', kyushu: '九州',
};

const ROUTE_THEME_LABEL = {
  mountain: '山道',
  sea: '船の道',
  river: '川沿い',
  town: '町をつなぐ道',
} as const;

const NODE_TYPE_COLOR: Record<BoardNode['type'], string> = {
  start: 'text-emerald-300',
  goal: 'text-shu-300',
  fishing: 'text-ai-300',
  fishing_special: 'text-purple-300',
  shop: 'text-kin-300',
  event_good: 'text-emerald-300',
  event_bad: 'text-shu-300',
  event_random: 'text-purple-300',
  rest: 'text-teal-300',
  route: 'text-washi/65',
  capital: 'text-kin-300',
};

interface NodeInfoOverlayProps {
  node: BoardNode;
  onClose: () => void;
}

export default function NodeInfoOverlay({ node, onClose }: NodeInfoOverlayProps) {
  // まちづくり: 中継マスの線路（持ち主と運賃。無ければ敷く値段）
  const city = useGameStore(s => s.city);
  const isCity = !!city;
  const player = useGameStore(s => s.players[s.currentPlayerIndex]);
  const seen = useGameStore(s => s.encyclopedias[s.currentPlayerIndex]) ?? {};
  const spot = isFishingSpot(node.id);
  const select = city && spot ? fisheryOf(city, node.id).select : undefined;
  const forecast = spot && player ? catchForecast(node, player.equipment, seen, select) : null;
  const railOwner = useGameStore(s => {
    const o = s.city?.rails?.[node.id];
    return o === undefined ? null : s.players[o] ?? null;
  });
  const capitalEvent = node.capitalEventId ? getCapitalEvent(node.capitalEventId) : null;
  const dist = distanceToGoal.get(node.id);
  const famous = node.type === 'start' || node.type === 'goal' ? undefined : pointSpec(node)?.what;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="panel-ai relative rounded-t-2xl border-t border-x border-kin-500/30 shadow-2xl p-5 w-full max-w-md max-h-[65vh] overflow-y-auto animate-slide-in-up"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="閉じる"
          className="absolute top-3 right-3 w-9 h-9 rounded-full bg-ai-800/60 border border-kin-500/30 text-washi/80 hover:text-washi flex items-center justify-center cursor-pointer transition"
        >
          <Icon name="close" size={18} />
        </button>

        {/* ヘッダー */}
        <div className="mb-3 pr-10 flex items-center gap-3">
          <PointPicture node={node} size={node.type === 'route' ? 40 : 66} className="shrink-0" />
          <div className="min-w-0">
          <div className="text-[10px] tracking-[0.4em] text-washi/45 mb-1">このマスのこと</div>
          <h3 className="font-mincho text-xl font-bold text-kin-300">
            <Ruby>{node.name}</Ruby>
          </h3>
          <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-1 text-xs items-center [&>span]:whitespace-nowrap">
            <span className="text-washi/55"><Ruby>{REGION_LABEL[node.region]}</Ruby></span>
            <span className="text-washi/25">·</span>
            <span className={NODE_TYPE_COLOR[node.type]}>
              <Ruby>{NODE_TYPE_LABEL[node.type]}</Ruby>
            </span>
            {dist !== undefined && dist > 0 && (
              <>
                <span className="text-washi/25">·</span>
                <span className="text-washi/55 tabular-nums">
                  <Ruby>ゴールまで</Ruby>{dist}<Ruby>マス</Ruby>
                </span>
              </>
            )}
            {dist === 0 && (
              <>
                <span className="text-washi/25">·</span>
                <span className="text-kin-300"><Ruby>ゴール地点</Ruby></span>
              </>
            )}
          </div>
          {famous && <p className="mt-1.5 text-xs text-washi/75"><Ruby>この町といえば</Ruby> <span className="font-bold text-kin-300"><Ruby>{famous}</Ruby></span></p>}
          </div>
        </div>

        {/* 説明 */}
        {node.description && (
          <p className="text-sm text-washi/75 mb-3 font-mincho leading-relaxed">
            <Ruby>{node.description}</Ruby>
          </p>
        )}

        {/* まちづくり: 町の状況 */}
        <TownInfoSection nodeId={node.id} />

        {/* 県メインイベント */}
        {capitalEvent && (
          <div className="mt-3 p-3 rounded-lg bg-ai-800/40 border border-kin-500/25">
            <div className="text-[10px] text-kin-300/80 mb-1 tracking-[0.3em]">町のお祭り</div>
            <div className="font-mincho font-bold text-kin-300">
              <Ruby>{capitalEvent.title}</Ruby>
            </div>
            <div className="text-xs text-washi/65 mt-1.5">
              <Ruby>{capitalEvent.flavor}</Ruby>
            </div>
            <div className="text-[10px] text-washi/45 mt-2">
              <Ruby>できること:</Ruby> {capitalEvent.choices.length}<Ruby>つ</Ruby>
            </div>
          </div>
        )}

        {/* まちづくり: 線路 */}
        {isCity && node.type === 'route' && (
          <div className="mt-3 p-2.5 rounded-lg bg-ai-800/30 border border-kin-500/15 text-xs text-washi/75 flex items-center gap-2">
            <RailGlyph sea={node.routeTheme === 'sea'} laid={!!railOwner} />
            {railOwner ? (
              <span>
                <b style={{ color: railOwner.color }}>{railOwner.name}</b>
                <Ruby>{`の${node.routeTheme === 'sea' ? '船の道' : '線路'}。サイコロの数をへらさずに通れる（ほかの人は運賃¥${RAIL_ECONOMY.fare}）`}</Ruby>
              </span>
            ) : (
              <span><Ruby>{`線路はまだない。となりの町に自分の建物があれば作れる（¥${railPrice(node.id).toLocaleString()}）`}</Ruby></span>
            )}
          </div>
        )}

        {/* 街道テーマ */}
        {node.type === 'route' && node.routeTheme && (
          <div className="mt-3 p-2.5 rounded-lg bg-ai-800/30 border border-kin-500/15 text-xs text-washi/65">
            <span className="text-washi/45"><Ruby>道の種類:</Ruby></span>
            <span className="ml-2 text-washi/85"><Ruby>{ROUTE_THEME_LABEL[node.routeTheme]}</Ruby></span>
          </div>
        )}

        {/* ショップ Tier */}
        {node.shopTier && node.type !== 'capital' && (
          <div className="mt-3 p-2.5 rounded-lg bg-ai-800/30 border border-kin-500/15 text-xs text-washi/65">
            <span className="text-washi/45"><Ruby>売っている物:</Ruby></span>
            <span className="ml-2 text-kin-300 tabular-nums">Lv.{node.shopTier}<Ruby>の道具まで</Ruby></span>
          </div>
        )}

        {/* マス種別の補足 */}
        {spot && player && (
          <SpotCard nodeId={node.id} equipment={player.equipment} seen={seen} selectOpts={select}
            caughtFish={isCity ? undefined : player.caughtFish}
            footer={forecast ? (
              <div className="text-xs text-washi/75">
                <Ruby>「おまかせ」で最初に食いつく魚の確率</Ruby>
                <CatchChances forecast={forecast} />
              </div>
            ) : <p className="text-xs text-shu-300"><Ruby>釣りざおをつけると、釣れる魚の予想が出るよ</Ruby></p>} />
        )}
        {node.type === 'rest' && (
          <div className="mt-3 p-2.5 rounded-lg bg-ai-800/30 border border-kin-500/15 text-xs text-washi/65">
            <Ruby>止まるとお金が少しもらえて、道具も直せる。</Ruby>
          </div>
        )}
        {node.type === 'event_good' && (
          <div className="mt-3 p-2.5 rounded-lg bg-emerald-700/15 border border-emerald-400/25 text-xs text-emerald-200/85">
            <Ruby>良いことが起きるマス。</Ruby>
          </div>
        )}
        {node.type === 'event_bad' && (
          <div className="mt-3 p-2.5 rounded-lg bg-shu-700/15 border border-shu-400/25 text-xs text-shu-200/85">
            <Ruby>こまったことが起きるマス。注意！</Ruby>
          </div>
        )}
        {node.type === 'event_random' && (
          <div className="mt-3 p-2.5 rounded-lg bg-purple-700/15 border border-purple-400/25 text-xs text-purple-200/85">
            <Ruby>良いことも悪いことも起きる。何が出るかはお楽しみ。</Ruby>
          </div>
        )}
      </div>
    </div>
  );
}
