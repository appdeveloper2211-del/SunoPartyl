import React, { useEffect, useState } from 'react';
import { Swords, Trophy, RefreshCw } from 'lucide-react';
import type { PkHistoryStats } from '../../types';
import { DEFAULT_AVATAR_SVG } from '../../data/mockData';
import { fetchPkHistoryApi } from '../../services/permissionsApi';

interface PkHistorySectionProps {
  userId: string;
}

export const PkHistorySection: React.FC<PkHistorySectionProps> = ({ userId }) => {
  const [stats, setStats] = useState<PkHistoryStats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const data = await fetchPkHistoryApi(userId);
    setStats(data);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [userId]);

  if (loading) {
    return (
      <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
        Loading PK battle history...
      </div>
    );
  }

  const total = stats?.totalBattles || 0;
  const wins = stats?.wins || 0;
  const losses = stats?.losses || 0;
  const winRate = stats?.winRate || 0;
  const records = stats?.records || [];

  return (
    <div className="px-3 py-3 space-y-3 pb-6">
      {/* KPI summary grid */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Battles', value: String(total), accent: 'text-slate-900 dark:text-white' },
          { label: 'Wins', value: String(wins), accent: 'text-emerald-500 dark:text-emerald-400' },
          { label: 'Losses', value: String(losses), accent: 'text-rose-500 dark:text-rose-400' },
          { label: 'Win Rate', value: `${winRate}%`, accent: 'text-cyan-600 dark:text-cyan-300' },
        ].map((item) => (
          <div
            key={item.label}
            className="vm-card rounded-2xl p-2.5 text-center border border-blue-500/20"
          >
            <div className={`text-base font-mono font-black tabular-nums ${item.accent}`}>
              {item.value}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-zinc-400">{item.label}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between px-0.5">
        <div className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
          <Swords className="w-3.5 h-3.5 text-purple-400" />
          <span>Recent PK Battles</span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Refresh PK History"
          className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {records.length === 0 ? (
        <div className="vm-card rounded-2xl p-6 text-center space-y-1.5">
          <Trophy className="w-7 h-7 text-purple-400/70 mx-auto" />
          <div className="text-xs font-bold text-slate-900 dark:text-white">No PK Battles Yet</div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Start a Live broadcast and challenge another host to see your battle record here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {records.map((b) => {
            const isA = b.hostA.hostUid === userId;
            const myTeam = isA ? b.hostA : b.hostB;
            const oppTeam = isA ? b.hostB : b.hostA;
            const outcome =
              b.winnerSide === 'draw' || !b.winnerSide
                ? 'Draw'
                : (isA && b.winnerSide === 'A') || (!isA && b.winnerSide === 'B')
                ? 'Win'
                : 'Loss';
            return (
              <div
                key={b.id}
                className="vm-card rounded-2xl p-3 flex items-center justify-between gap-2.5 border border-purple-500/20"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={oppTeam.hostAvatar || DEFAULT_AVATAR_SVG}
                    alt={oppTeam.hostName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-purple-400/60 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      vs {oppTeam.hostName}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                      {b.mode.toUpperCase()} · {new Date(b.endedAt || b.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {myTeam.score.toLocaleString()} - {oppTeam.score.toLocaleString()}
                  </div>
                  <div
                    className={`text-[10px] font-bold ${
                      outcome === 'Win'
                        ? 'text-emerald-500 dark:text-emerald-400'
                        : outcome === 'Loss'
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-amber-500 dark:text-amber-300'
                    }`}
                  >
                    {outcome}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
