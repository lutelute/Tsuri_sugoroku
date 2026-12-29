// マス情報パネル用: まちづくりモードでの町の状況（区画・持ち主・人口・名産など）
// 名産は県庁だけでなく名物で知られる町にもあるので、地図でマスを押したときに分かるようここにも出す。
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/useGameStore';
import { getTownInfo, computeAllStats, TOWN_CLASS_INFO, BUILDING_INFO, buildCost, monopolyOwner, effectiveLandValue, CITY_ECONOMY, TIER_LABEL, recoveryMonthsLeft, RECOVERY } from '../../game/city';
import { getSpecialty, ownerOf, isSpecialtyMonopolized } from '../../game/citySpecialties';
import BuildingGlyph from './BuildingGlyph';
import SpecialtyIcon from './SpecialtyIcon';
import RecoveryIcon from './RecoveryMark';
import TownTraitBadges from './TownTraitBadges';
import TownScene from './TownScene';
import Ruby from '../shared/Ruby';

export default function TownInfoSection({ nodeId }: { nodeId: string }) {
  const { city, players, turn } = useGameStore(useShallow(s => ({ city: s.city, players: s.players, turn: s.turn })));
  const stats = useMemo(() => (city ? computeAllStats(city) : null), [city]);
  const info = getTownInfo(nodeId);
  if (!city || !info || !stats) return null;
  const town = city.towns[nodeId];
  const st = stats.get(nodeId);
  if (!town || !st) return null;
  const mono = monopolyOwner(town);
  const isDest = city.destination === nodeId;
  const sp = getSpecialty(nodeId);
  const spOwner = sp ? ownerOf(city.specialties, nodeId) : null;
  const spOwnerPlayer = spOwner !== null ? players[spOwner] : undefined;

  return (
    <div className="mt-3 p-3 rounded-lg bg-emerald-900/20 border border-emerald-500/25">
      <div className="flex items-center gap-2 text-[11px] mb-2 flex-wrap">
        <span className="px-2 py-0.5 rounded-full bg-kin-500/20 border border-kin-500/35 text-kin-200"><Ruby>{TOWN_CLASS_INFO[info.cls].name}</Ruby></span>
        {(town.tier ?? 0) > 0 && <span className="px-2 py-0.5 rounded-full bg-shu-600/30 border border-shu-400/50 text-shu-100"><Ruby>町レベル</Ruby> {TIER_LABEL[town.tier ?? 0]}</span>}
        <span className="text-washi/60"><Ruby>土地の値段</Ruby> ×{effectiveLandValue(nodeId, town).toFixed(2)}（<Ruby>住宅</Ruby> ¥{buildCost('res', nodeId, town).toLocaleString()}〜）</span>
        {isDest && <span className="px-2 py-0.5 rounded-full bg-shu-600/40 border border-shu-400/50 text-shu-100"><Ruby>目的地</Ruby> ¥{city.destinationReward.toLocaleString()}</span>}
        {recoveryMonthsLeft(town) > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-kin-500/25 border border-kin-400/55 text-kin-100 inline-flex items-center gap-1" title="災害のあとの復興中。建設・レベルアップ・空き家の修理が割引き">
            <RecoveryIcon size={13} />
            <Ruby>復興中</Ruby> <Ruby>あと</Ruby>{recoveryMonthsLeft(town)}<Ruby>か月</Ruby>（{Math.round((1 - RECOVERY.costMul) * 10)}<Ruby>割引き</Ruby>）
          </span>
        )}
      </div>
      <TownTraitBadges nodeId={nodeId} compact />
      {/* 町の今の姿（押せない街並みの絵。小さめに置く） */}
      <TownScene city={city} nodeId={nodeId} players={players} turn={turn} stats={st} className="mb-2 mx-auto max-w-[19rem]" />
      {sp && (
        <div className="flex items-center gap-1.5 text-[11px] mb-2 rounded-md bg-washi/10 border border-kin-500/25 px-2 py-1">
          <SpecialtyIcon icon={sp.icon} size={20} className="shrink-0" />
          <span className="text-washi/55 shrink-0"><Ruby>名物</Ruby></span>
          <span className="font-mincho font-bold text-kin-200 truncate"><Ruby>{sp.name}</Ruby></span>
          <span className="ml-auto shrink-0 tabular-nums" style={spOwnerPlayer ? { color: spOwnerPlayer.color } : undefined}>
            {spOwnerPlayer ? (
              <>
                {spOwnerPlayer.name}
                {isSpecialtyMonopolized(city.specialties, nodeId) && <Ruby>（名物王）</Ruby>}
              </>
            ) : (
              <span className="text-washi/60"><Ruby>売り出し中</Ruby> ¥{sp.price.toLocaleString()}</span>
            )}
          </span>
        </div>
      )}
      <div className="grid grid-cols-4 gap-1 text-center text-[11px] mb-2">
        <div><div className="text-washi/45"><Ruby>人口</Ruby></div><div className="font-bold tabular-nums">{st.population.toLocaleString()}</div></div>
        <div><div className="text-washi/45"><Ruby>幸福度</Ruby></div><div className="font-bold tabular-nums">{Math.max(0, st.happiness).toFixed(1)}</div></div>
        <div><div className="text-washi/45"><Ruby>公害</Ruby></div><div className="font-bold tabular-nums">{st.pollution.toFixed(1)}</div></div>
        <div><div className="text-washi/45"><Ruby>電力</Ruby></div><div className={`font-bold ${st.powered ? 'text-kin-300' : 'text-shu-400'}`}>{st.powered ? 'あり' : 'なし'}</div></div>
      </div>
      <div className="flex gap-1 flex-wrap">
        {town.plots.map((p, i) => (
          <div
            key={i}
            className="w-10 h-10 rounded-md border flex items-center justify-center bg-ai-950/40"
            style={{ borderColor: p ? players[p.owner]?.color : 'rgba(255,255,255,0.12)' }}
            title={p ? `${BUILDING_INFO[p.kind].name}（${players[p.owner]?.name}）` : '空き地'}
          >
            {p ? <BuildingGlyph kind={p.kind} level={p.level} size={26} className={p.vacant ? 'grayscale opacity-50' : ''} /> : <span className="text-washi/25 text-xs"><Ruby>空き</Ruby></span>}
          </div>
        ))}
      </div>
      {mono !== null && (
        <p className="text-[11px] mt-1.5" style={{ color: players[mono]?.color }}>{players[mono]?.name}<Ruby>が独占中（収入</Ruby>{CITY_ECONOMY.monopolyMul}<Ruby>倍）</Ruby></p>
      )}
    </div>
  );
}
