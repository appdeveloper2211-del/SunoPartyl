import React from 'react';
import { Crown, Trophy, RotateCcw, X, Heart, Gift, Clock } from 'lucide-react';
import type { PkBattleRecord } from '../../types';
import { DEFAULT_AVATAR_SVG } from '../../data/mockData';

interface PkResultModalProps {
  battle: PkBattleRecord;
  currentHostUid: string;
  isHost: boolean;
  rematchBusy: boolean;
  onRematch: () => void;
  onClose: () => void;
}

export const PkResultModal: React.FC<PkResultModalProps> = ({
  battle,
  currentHostUid,
  isHost,
  rematchBusy,
  onRematch,
  onClose,
}) => {
  const isDraw = battle.winnerSide === 'draw' || !battle.winnerSide;
  const winnerTeam = battle.winnerSide === 'B' ? battle.hostB : battle.hostA;
  const viewerWon =
    !isDraw &&
    ((battle.winnerSide === 'A' && battle.hostA.hostUid === currentHostUid) ||
      (battle.winnerSide === 'B' && battle.hostB.hostUid === currentHostUid));
  const totalGifts = battle.recentGifts.length;
  const totalReactions = (battle.reactionsA || 0) + (battle.reactionsB || 0);

  return (
    <div className="absolute inset-0 z-[65] bg-black/82 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0C1338] via-[#130930] to-[#080514] border border-cyan-400/50 shadow-[0_0_60px_rgba(168,85,247,0.45)] p-5 space-y-4 relative overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close PK Result"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Winner header */}
        <div className="text-center space-y-1.5 pt-1">
          <div className="w-12 h-12 rounded-2xl mx-auto bg-gradient-to-br from-yellow-400 to-amber-600 flex items-center justify-center shadow-[0_0_24px_rgba(251,191,36,0.65)]">
            {isDraw ? <Trophy className="w-6 h-6 text-[#080514]" /> : <Crown className="w-6 h-6 text-[#080514]" />}
          </div>
          <h2 className="text-xl font-display font-black text-white">
            {isDraw
              ? 'Epic Draw!'
              : isHost
              ? viewerWon
                ? 'Victory!'
                : 'Battle Complete'
              : `${winnerTeam.hostName} Wins!`}
          </h2>
          <p className="text-xs text-cyan-200/80">
            {battle.mode.toUpperCase()} PK Result · {Math.round(battle.durationSeconds / 60) >= 1 ? `${Math.round(battle.durationSeconds / 60)} min` : `${battle.durationSeconds}s`}
          </p>
        </div>

        {/* Team A vs Team B final score cards */}
        <div className="grid grid-cols-2 gap-2.5">
          {[battle.hostA, battle.hostB].map((team) => {
            const won = battle.winnerSide === team.side;
            return (
              <div
                key={team.side}
                className={`rounded-2xl p-3 text-center border space-y-1.5 ${
                  team.side === 'A'
                    ? 'bg-blue-950/60 border-cyan-400/50'
                    : 'bg-purple-950/60 border-fuchsia-400/50'
                } ${won ? 'ring-2 ring-yellow-300/80' : ''}`}
              >
                <div className="relative w-12 h-12 mx-auto">
                  <img
                    src={team.hostAvatar || DEFAULT_AVATAR_SVG}
                    alt={team.hostName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border-2 border-white/60"
                  />
                  {won && (
                    <Crown className="w-4 h-4 text-yellow-300 absolute -top-2 left-1/2 -translate-x-1/2 drop-shadow" />
                  )}
                </div>
                <div className="text-xs font-bold text-white truncate">{team.hostName}</div>
                <div className="text-lg font-mono font-black text-white tabular-nums">
                  {team.score.toLocaleString()}
                </div>
                <div className="text-[10px] font-semibold text-zinc-300">
                  Team {team.side} {won ? '· Winner' : isDraw ? '· Draw' : ''}
                </div>
              </div>
            );
          })}
        </div>

        {/* Top supporters breakdown */}
        {(battle.hostA.topContributors.length > 0 || battle.hostB.topContributors.length > 0) && (
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            {[battle.hostA, battle.hostB].map((team) => (
              <div key={`sup-${team.side}`} className="space-y-1">
                <div className={`text-[10px] font-bold ${team.side === 'A' ? 'text-cyan-300' : 'text-fuchsia-300'}`}>
                  Top Team {team.side}
                </div>
                {team.topContributors.length === 0 ? (
                  <div className="text-[10px] text-zinc-500">No gifts yet</div>
                ) : (
                  team.topContributors.slice(0, 3).map((c) => (
                    <div key={c.userId} className="flex items-center justify-between gap-1 text-[10px] text-zinc-200">
                      <span className="truncate">{c.username}</span>
                      <span className="font-mono tabular-nums text-yellow-300 shrink-0">{c.points}</span>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        )}

        {/* Battle summary stats */}
        <div className="flex items-center justify-around text-[11px] text-zinc-300 border-t border-white/10 pt-3">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Gift className="w-3.5 h-3.5 text-yellow-300" /> {totalGifts} gifts
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Heart className="w-3.5 h-3.5 text-pink-400" /> {totalReactions}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-cyan-300" /> {battle.durationSeconds}s
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white"
          >
            Close
          </button>
          {isHost ? (
            <button
              type="button"
              disabled={rematchBusy}
              onClick={onRematch}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{rematchBusy ? 'Sending...' : 'Rematch'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 text-xs font-extrabold text-white"
            >
              Back to Live
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
