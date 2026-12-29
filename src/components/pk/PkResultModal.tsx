import React from 'react';
import { Crown, Trophy, RotateCcw, X, Gift, Clock, Hand } from 'lucide-react';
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

  const tapA = battle.hostA.tapScore ?? 0;
  const tapB = battle.hostB.tapScore ?? 0;
  const giftA =
    typeof battle.hostA.giftScore === 'number'
      ? battle.hostA.giftScore
      : Math.max(0, (battle.hostA.score || 0) - tapA);
  const giftB =
    typeof battle.hostB.giftScore === 'number'
      ? battle.hostB.giftScore
      : Math.max(0, (battle.hostB.score || 0) - tapB);

  return (
    <div className="absolute inset-0 z-[65] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#23060c] via-[#120307] to-[#041422] border border-[#F5B82E]/65 shadow-[0_0_55px_rgba(229,9,20,0.4)] p-5 space-y-4 relative overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close PK Result"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Winner / Loser / Draw header */}
        <div className="text-center space-y-1.5 pt-1">
          <div className="w-14 h-14 rounded-2xl mx-auto bg-gradient-to-br from-[#FFE07D] via-[#F5B82E] to-[#B45309] flex items-center justify-center shadow-[0_0_28px_rgba(245,184,46,0.65)]">
            {isDraw ? (
              <Trophy className="w-7 h-7 text-[#1a0508]" />
            ) : (
              <Crown className="w-7 h-7 text-[#1a0508]" />
            )}
          </div>
          <h2 className="text-xl font-display font-black text-[#FFE07D]">
            {isDraw
              ? 'Draw!'
              : isHost
              ? viewerWon
                ? 'Victory!'
                : 'Battle Complete'
              : `${winnerTeam.hostName} Wins!`}
          </h2>
          <p className="text-xs text-zinc-300">
            {battle.mode.toUpperCase()} PK Result ·{' '}
            {Math.round(battle.durationSeconds / 60) >= 1
              ? `${Math.round(battle.durationSeconds / 60)} min`
              : `${battle.durationSeconds}s`}
          </p>
        </div>

        {/* Team A vs Team B final score cards with separated Gift & Tap points */}
        <div className="grid grid-cols-2 gap-2.5">
          {[battle.hostA, battle.hostB].map((team) => {
            const won = battle.winnerSide === team.side;
            const isTeamA = team.side === 'A';
            const teamGift = isTeamA ? giftA : giftB;
            const teamTap = isTeamA ? tapA : tapB;
            return (
              <div
                key={team.side}
                className={`rounded-2xl p-3 text-center border space-y-1.5 ${
                  isTeamA
                    ? 'bg-[#2a0710]/85 border-[#FF1E56]/75'
                    : 'bg-[#041d31]/85 border-[#009BFF]/75'
                } ${won ? 'ring-2 ring-[#FFE07D] shadow-[0_0_20px_rgba(245,184,46,0.35)]' : ''}`}
              >
                <div className="relative w-12 h-12 mx-auto">
                  <img
                    src={team.hostAvatar || DEFAULT_AVATAR_SVG}
                    alt={team.hostName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border-2 border-[#FFE07D]/80"
                  />
                  {won && (
                    <Crown className="w-4 h-4 text-[#FFE07D] absolute -top-2.5 left-1/2 -translate-x-1/2 drop-shadow" />
                  )}
                </div>
                <div className="text-xs font-bold text-white truncate">{team.hostName}</div>
                <div className="text-lg font-mono font-black text-white tabular-nums">
                  {team.score.toLocaleString()}
                </div>
                <div className="flex items-center justify-center gap-2 text-[10px] font-mono tabular-nums text-zinc-200">
                  <span className="inline-flex items-center gap-0.5 text-[#FFE07D]">
                    <Gift className="w-2.5 h-2.5" />
                    {teamGift.toLocaleString()}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[#7DD3FC]">
                    <Hand className="w-2.5 h-2.5" />
                    {teamTap.toLocaleString()}
                  </span>
                </div>
                <div className={`text-[10px] font-bold ${isTeamA ? 'text-[#FF75A8]' : 'text-[#72F2FF]'}`}>
                  Team {team.side} {won ? '· Winner' : isDraw ? '· Draw' : '· Runner-Up'}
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
                <div
                  className={`text-[10px] font-bold ${
                    team.side === 'A' ? 'text-[#FF75A8]' : 'text-[#72F2FF]'
                  }`}
                >
                  Top Team {team.side}
                </div>
                {team.topContributors.length === 0 ? (
                  <div className="text-[10px] text-zinc-500">No gifts sent</div>
                ) : (
                  team.topContributors.slice(0, 3).map((c) => (
                    <div
                      key={c.userId}
                      className="flex items-center justify-between gap-1 text-[10px] text-zinc-200"
                    >
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <img
                          src={c.avatar || DEFAULT_AVATAR_SVG}
                          alt={c.username}
                          referrerPolicy="no-referrer"
                          className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
                        />
                        <span className="truncate">{c.username}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#FFE07D] shrink-0">
                        {c.points.toLocaleString()}
                      </span>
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
            <Gift className="w-3.5 h-3.5 text-[#FFE07D]" /> {totalGifts} gifts
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Hand className="w-3.5 h-3.5 text-[#7DD3FC]" /> {(tapA + tapB).toLocaleString()} tap pts
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#F5B82E]" /> {Math.round(battle.durationSeconds / 60)}m
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl vm-gloss-dark-btn text-xs font-bold text-white"
          >
            Exit
          </button>
          {isHost ? (
            <button
              type="button"
              disabled={rematchBusy}
              onClick={onRematch}
              className="min-h-[44px] rounded-xl vm-gloss-gold text-xs font-extrabold text-[#1A0904] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{rematchBusy ? 'Sending...' : 'Rematch'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl vm-gloss-red text-xs font-extrabold text-white"
            >
              Back to Live
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
