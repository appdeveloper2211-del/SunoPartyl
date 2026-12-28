import React, { useEffect, useState } from 'react';
import {
  Gift,
  Heart,
  MicOff,
  Mic,
  Swords,
  Flag,
  X,
  Trophy,
} from 'lucide-react';
import type { PkBattleRecord, PkGiftEvent } from '../../types';
import { DEFAULT_AVATAR_SVG } from '../../data/mockData';
import { GiftArtwork } from '../VidMateBrand';

interface PkBattleStageProps {
  battle: PkBattleRecord;
  serverOffsetMs: number;
  currentStreamId: string;
  isHost: boolean;
  localVideoRef: React.RefObject<HTMLDivElement | null>;
  localAvatarFallback: string;
  cameraOn: boolean;
  lastGiftBurst: PkGiftEvent | null;
  onSendGiftToTeam: (team: 'A' | 'B') => void;
  onReactToTeam: (team: 'A' | 'B') => void;
  onEndBattle: () => void;
  onReportBattle: () => void;
  onToggleOwnGuestMic?: (guestUserId: string, currentlyMuted: boolean) => void;
}

export const PkBattleStage: React.FC<PkBattleStageProps> = ({
  battle,
  serverOffsetMs,
  currentStreamId,
  isHost,
  localVideoRef,
  localAvatarFallback,
  cameraOn,
  lastGiftBurst,
  onSendGiftToTeam,
  onReactToTeam,
  onEndBattle,
  onReportBattle,
  onToggleOwnGuestMic,
}) => {
  const [remainingSec, setRemainingSec] = useState(battle.durationSeconds);
  const [countdownVal, setCountdownVal] = useState<number | null>(null);
  const [floatingHearts, setFloatingHearts] = useState<Array<{ id: number; team: 'A' | 'B'; left: number }>>([]);

  const amStreamA = battle.hostA.streamId === currentStreamId;

  useEffect(() => {
    const updateClock = () => {
      const serverNow = Date.now() + serverOffsetMs;
      if (battle.status === 'countdown' && battle.countdownEndsAt) {
        const cd = Math.ceil((battle.countdownEndsAt - serverNow) / 1000);
        setCountdownVal(cd > 0 ? cd : 0);
        setRemainingSec(battle.durationSeconds);
      } else if (battle.status === 'active' && battle.endsAt) {
        setCountdownVal(null);
        setRemainingSec(Math.max(0, Math.ceil((battle.endsAt - serverNow) / 1000)));
      } else {
        setCountdownVal(null);
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 250);
    return () => clearInterval(timer);
  }, [battle.status, battle.countdownEndsAt, battle.endsAt, battle.durationSeconds, serverOffsetMs]);

  const totalScore = Math.max(1, battle.hostA.score + battle.hostB.score);
  const pctA =
    battle.hostA.score === 0 && battle.hostB.score === 0
      ? 50
      : Math.max(10, Math.min(90, Math.round((battle.hostA.score / totalScore) * 100)));
  const pctB = 100 - pctA;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const triggerHeart = (team: 'A' | 'B') => {
    const id = Date.now() + Math.random();
    const left = team === 'A' ? 12 + Math.random() * 26 : 62 + Math.random() * 26;
    setFloatingHearts((prev) => [...prev.slice(-10), { id, team, left }]);
    setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1200);
    onReactToTeam(team);
  };

  const isGuestMode = battle.mode === 'guest' || battle.hostA.guests.length > 0 || battle.hostB.guests.length > 0;

  return (
    <div className="relative flex-1 flex flex-col bg-[#040312] overflow-hidden">
      {/* Top Scoreboard & Battle Timer */}
      <div className="relative z-20 px-2.5 pt-2 pb-1.5 space-y-1.5 bg-gradient-to-b from-black/85 to-transparent">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-blue-600 to-cyan-500 text-[9px] font-black text-white tracking-wider uppercase">
              {battle.mode === 'guest' ? 'GUEST PK' : 'PK BATTLE'}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-black/70 border border-cyan-400/40 text-[11px] font-mono font-bold text-cyan-200 tabular-nums">
              {battle.status === 'countdown' ? 'READY' : formatTimer(remainingSec)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onReportBattle}
              aria-label="Report PK Battle"
              className="w-7 h-7 rounded-full bg-black/65 border border-white/15 flex items-center justify-center text-red-300"
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onEndBattle}
                className="px-2.5 h-7 rounded-full bg-red-600/90 border border-red-300/40 text-[10px] font-bold text-white inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>End PK</span>
              </button>
            )}
          </div>
        </div>

        {/* Tug-of-war neon progress bar */}
        <div className="relative h-7 rounded-full overflow-hidden bg-zinc-900 border border-white/20 shadow-[0_0_24px_rgba(99,102,241,0.35)] flex">
          <div
            className="h-full bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-400 transition-all duration-300 flex items-center pl-2.5"
            style={{ width: `${pctA}%` }}
          >
            <span className="text-xs font-black text-white font-mono tabular-nums drop-shadow">
              {battle.hostA.score.toLocaleString()}
            </span>
          </div>
          <div
            className="h-full bg-gradient-to-l from-purple-700 via-purple-500 to-fuchsia-400 transition-all duration-300 flex items-center justify-end pr-2.5"
            style={{ width: `${pctB}%` }}
          >
            <span className="text-xs font-black text-white font-mono tabular-nums drop-shadow">
              {battle.hostB.score.toLocaleString()}
            </span>
          </div>
          {/* Center lightning divider */}
          <div
            className="absolute top-0 bottom-0 w-1 bg-white shadow-[0_0_12px_#FFFFFF] transition-all duration-300"
            style={{ left: `calc(${pctA}% - 2px)` }}
          />
        </div>
      </div>

      {/* Side-by-side Dual Video Feeds */}
      <div className="relative flex-1 grid grid-cols-2 gap-[2px] bg-gradient-to-r from-blue-500/40 via-white/30 to-purple-500/40 min-h-[260px]">
        {/* TEAM A (LEFT) */}
        <div className="relative overflow-hidden bg-[#060B24]">
          <img
            src={amStreamA ? localAvatarFallback : battle.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
            alt={battle.hostA.hostName}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${amStreamA && !cameraOn ? 'opacity-20' : ''}`}
          />
          {amStreamA && (
            <div ref={localVideoRef} className="absolute inset-0 pointer-events-none" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050B26]/90 via-transparent to-black/30 pointer-events-none" />

          {/* Host A label */}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
            <div className="flex items-center gap-1.5 bg-blue-950/75 border border-cyan-400/50 rounded-full pl-0.5 pr-2 py-0.5 min-w-0">
              <img
                src={battle.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
                alt={battle.hostA.hostName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover"
              />
              <span className="text-[10px] font-bold text-white truncate max-w-[68px]">
                {battle.hostA.hostName}
              </span>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-blue-600/90 text-[8px] font-black text-white">A</span>
          </div>

          {/* Team A top contributors */}
          <div className="absolute bottom-14 left-2 flex items-center gap-1 z-10">
            {battle.hostA.topContributors.slice(0, 3).map((c, idx) => (
              <div key={c.userId} className="relative" title={`${c.username}: ${c.points} pts`}>
                <img
                  src={c.avatar || DEFAULT_AVATAR_SVG}
                  alt={c.username}
                  referrerPolicy="no-referrer"
                  className={`w-6 h-6 rounded-full object-cover border ${
                    idx === 0 ? 'border-yellow-300' : 'border-cyan-300/70'
                  }`}
                />
                {idx === 0 && (
                  <Trophy className="w-2.5 h-2.5 text-yellow-300 absolute -top-1 -right-1 drop-shadow" />
                )}
              </div>
            ))}
          </div>

          {/* Team A quick actions */}
          <div className="absolute bottom-2 inset-x-2 flex items-center gap-1.5 z-10">
            <button
              type="button"
              onClick={() => onSendGiftToTeam('A')}
              className="flex-1 min-h-[34px] rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-[10px] font-extrabold text-white inline-flex items-center justify-center gap-1 shadow-lg"
            >
              <Gift className="w-3 h-3" />
              <span>Gift A</span>
            </button>
            <button
              type="button"
              aria-label="Send Heart to Team A"
              onClick={() => triggerHeart('A')}
              className="w-9 h-[34px] rounded-xl bg-blue-950/80 border border-cyan-400/50 flex items-center justify-center text-cyan-300"
            >
              <Heart className="w-3.5 h-3.5 fill-cyan-400/60" />
            </button>
          </div>
        </div>

        {/* TEAM B (RIGHT) */}
        <div className="relative overflow-hidden bg-[#17062A]">
          <img
            src={!amStreamA ? localAvatarFallback : battle.hostB.hostAvatar || DEFAULT_AVATAR_SVG}
            alt={battle.hostB.hostName}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${!amStreamA && !cameraOn ? 'opacity-20' : ''}`}
          />
          {!amStreamA && (
            <div ref={localVideoRef} className="absolute inset-0 pointer-events-none" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#19052B]/90 via-transparent to-black/30 pointer-events-none" />

          {/* Host B label */}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
            <span className="px-1.5 py-0.5 rounded bg-purple-600/90 text-[8px] font-black text-white">B</span>
            <div className="flex items-center gap-1.5 bg-purple-950/75 border border-fuchsia-400/50 rounded-full pl-2 pr-0.5 py-0.5 min-w-0">
              <span className="text-[10px] font-bold text-white truncate max-w-[68px]">
                {battle.hostB.hostName}
              </span>
              <img
                src={battle.hostB.hostAvatar || DEFAULT_AVATAR_SVG}
                alt={battle.hostB.hostName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover"
              />
            </div>
          </div>

          {/* Team B top contributors */}
          <div className="absolute bottom-14 right-2 flex items-center gap-1 z-10">
            {battle.hostB.topContributors.slice(0, 3).map((c, idx) => (
              <div key={c.userId} className="relative" title={`${c.username}: ${c.points} pts`}>
                <img
                  src={c.avatar || DEFAULT_AVATAR_SVG}
                  alt={c.username}
                  referrerPolicy="no-referrer"
                  className={`w-6 h-6 rounded-full object-cover border ${
                    idx === 0 ? 'border-yellow-300' : 'border-fuchsia-300/70'
                  }`}
                />
                {idx === 0 && (
                  <Trophy className="w-2.5 h-2.5 text-yellow-300 absolute -top-1 -right-1 drop-shadow" />
                )}
              </div>
            ))}
          </div>

          {/* Team B quick actions */}
          <div className="absolute bottom-2 inset-x-2 flex items-center gap-1.5 z-10">
            <button
              type="button"
              aria-label="Send Heart to Team B"
              onClick={() => triggerHeart('B')}
              className="w-9 h-[34px] rounded-xl bg-purple-950/80 border border-fuchsia-400/50 flex items-center justify-center text-fuchsia-300"
            >
              <Heart className="w-3.5 h-3.5 fill-fuchsia-400/60" />
            </button>
            <button
              type="button"
              onClick={() => onSendGiftToTeam('B')}
              className="flex-1 min-h-[34px] rounded-xl bg-gradient-to-l from-purple-600 to-fuchsia-500 text-[10px] font-extrabold text-white inline-flex items-center justify-center gap-1 shadow-lg"
            >
              <Gift className="w-3 h-3" />
              <span>Gift B</span>
            </button>
          </div>
        </div>

        {/* Animated Center VS Emblem */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none flex flex-col items-center">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 border-2 border-white shadow-[0_0_26px_rgba(168,85,247,0.9)] flex items-center justify-center animate-pulse">
            <span className="font-display font-black italic text-sm text-white tracking-tight">VS</span>
          </div>
        </div>

        {/* Countdown Overlay */}
        {countdownVal !== null && countdownVal >= 0 && (
          <div className="absolute inset-0 z-30 bg-black/45 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none">
            <div className="text-6xl font-display font-black text-transparent bg-clip-text bg-gradient-to-b from-cyan-300 to-purple-400 drop-shadow-[0_0_32px_rgba(56,189,248,0.9)] animate-bounce">
              {countdownVal === 0 ? 'GO!' : countdownVal}
            </div>
            <div className="mt-1 text-xs font-bold tracking-[0.25em] text-white uppercase inline-flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-cyan-300" />
              <span>Get Ready</span>
            </div>
          </div>
        )}

        {/* Animated PK Gift Burst */}
        {lastGiftBurst && (
          <div
            key={lastGiftBurst.id}
            className={`absolute top-12 z-30 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-xl animate-bounce ${
              lastGiftBurst.team === 'A'
                ? 'left-2 bg-blue-950/90 border-cyan-300'
                : 'right-2 bg-purple-950/90 border-fuchsia-300'
            }`}
          >
            <GiftArtwork id={lastGiftBurst.giftArt as never} className="w-6 h-6" />
            <div className="text-[10px] leading-tight text-white">
              <div className="font-bold truncate max-w-[90px]">{lastGiftBurst.senderName}</div>
              <div className="text-yellow-300 font-black">+{lastGiftBurst.pointsAdded} pts</div>
            </div>
          </div>
        )}

        {/* Floating Reaction Hearts */}
        {floatingHearts.map((h) => (
          <Heart
            key={h.id}
            style={{ left: `${h.left}%` }}
            className={`absolute bottom-14 w-5 h-5 z-20 pointer-events-none animate-ping ${
              h.team === 'A' ? 'text-cyan-300 fill-cyan-400' : 'text-fuchsia-300 fill-fuchsia-400'
            }`}
          />
        ))}
      </div>

      {/* Guest PK Participant Video Tile Strips (shown for Guest PK or active guests) */}
      {isGuestMode && (
        <div className="relative z-20 grid grid-cols-2 gap-[2px] bg-black/85 border-t border-white/10 px-1.5 py-1.5">
          {[battle.hostA, battle.hostB].map((team) => {
            const isOwnSide = team.streamId === currentStreamId;
            return (
              <div key={team.side} className="space-y-1">
                <div className="flex items-center justify-between px-1 text-[9px] font-bold">
                  <span className={team.side === 'A' ? 'text-cyan-300' : 'text-fuchsia-300'}>
                    Team {team.side} Guests ({team.guests.length}/4)
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {Array.from({ length: 4 }).map((_, idx) => {
                    const g = team.guests[idx];
                    if (!g) {
                      return (
                        <div
                          key={idx}
                          className="aspect-square rounded-lg bg-white/[0.03] border border-dashed border-white/15 flex items-center justify-center text-[8px] text-zinc-500"
                        >
                          Open
                        </div>
                      );
                    }
                    return (
                      <div
                        key={g.userId}
                        className={`relative aspect-square rounded-lg overflow-hidden border ${
                          team.side === 'A' ? 'border-cyan-400/50' : 'border-fuchsia-400/50'
                        } bg-zinc-900`}
                      >
                        <img
                          src={g.avatar || DEFAULT_AVATAR_SVG}
                          alt={g.username}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-black/75 px-0.5 py-0.5 flex items-center justify-between gap-0.5">
                          <span className="text-[7px] font-semibold text-white truncate">{g.username}</span>
                          {isHost && isOwnSide && onToggleOwnGuestMic ? (
                            <button
                              type="button"
                              aria-label={g.muted ? 'Unmute Guest' : 'Mute Guest'}
                              onClick={() => onToggleOwnGuestMic(g.userId, g.muted)}
                              className="text-white"
                            >
                              {g.muted ? (
                                <MicOff className="w-2.5 h-2.5 text-red-400" />
                              ) : (
                                <Mic className="w-2.5 h-2.5 text-emerald-300" />
                              )}
                            </button>
                          ) : g.muted ? (
                            <MicOff className="w-2.5 h-2.5 text-red-400 shrink-0" />
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
