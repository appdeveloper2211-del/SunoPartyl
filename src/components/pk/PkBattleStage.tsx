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
  UserPlus,
  LogOut,
  VideoOff,
  Crown,
  BarChart3,
} from 'lucide-react';
import type { PkBattleRecord, PkGiftEvent } from '../../types';
import { DEFAULT_AVATAR_SVG } from '../../data/mockData';
import { GiftArtwork } from '../VidMateBrand';

interface PkBattleStageProps {
  battle: PkBattleRecord;
  serverOffsetMs: number;
  currentStreamId: string;
  currentUserId: string;
  isHost: boolean;
  localVideoRef: React.RefObject<HTMLDivElement | null>;
  localAvatarFallback: string;
  cameraOn: boolean;
  lastGiftBurst: PkGiftEvent | null;
  onSendGiftToTeam: (team: 'A' | 'B', recipientUserId?: string, recipientName?: string) => void;
  onReactToTeam: (team: 'A' | 'B') => void;
  onEndBattle: () => void;
  onReportBattle: () => void;
  onInviteGuest?: () => void;
  onToggleOwnGuestMic?: (guestUserId: string, currentlyMuted: boolean) => void;
  onRemoveGuest?: (guestUserId: string) => void;
  onToggleSelfGuestMic?: () => void;
  onLeaveGuestSeat?: () => void;
  onAttachGuestVideo?: (guestUserId: string, el: HTMLDivElement | null, isSelf: boolean) => void;
}

export const PkBattleStage: React.FC<PkBattleStageProps> = ({
  battle,
  serverOffsetMs,
  currentStreamId,
  currentUserId,
  isHost,
  localVideoRef,
  localAvatarFallback,
  cameraOn,
  lastGiftBurst,
  onSendGiftToTeam,
  onReactToTeam,
  onEndBattle,
  onReportBattle,
  onInviteGuest,
  onToggleOwnGuestMic,
  onRemoveGuest,
  onToggleSelfGuestMic,
  onLeaveGuestSeat,
  onAttachGuestVideo,
}) => {
  const [remainingSec, setRemainingSec] = useState(battle.durationSeconds);
  const [countdownVal, setCountdownVal] = useState<number | null>(null);
  const [showRankings, setShowRankings] = useState(false);
  const [floatingHearts, setFloatingHearts] = useState<
    Array<{ id: number; team: 'A' | 'B'; left: number }>
  >([]);

  const amStreamA = battle.hostA.streamId === currentStreamId;
  const maxGuests = 4;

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

  const isGuestMode =
    battle.mode === 'guest' ||
    battle.hostA.guests.length > 0 ||
    battle.hostB.guests.length > 0;

  return (
    <div className="relative flex-1 flex flex-col bg-[#080205] rounded-2xl overflow-hidden border border-[#F5B82E]/35 shadow-[0_0_32px_rgba(229,9,20,0.22)]">
      {/* Top Scoreboard & Battle Timer (Sunoparty Dark Red / Black / Gold) */}
      <div className="relative z-20 px-2.5 pt-2 pb-1.5 space-y-1.5 bg-gradient-to-b from-[#1a0409] via-[#0e0306] to-transparent">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#E50914] to-[#B91C1C] border border-[#F5B82E]/50 text-[9px] font-black text-[#FFE07D] tracking-wider uppercase">
              {battle.mode === 'guest' ? 'GUEST PK' : 'PK BATTLE'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md bg-black/80 border text-[11px] font-mono font-bold tabular-nums ${
                remainingSec <= 15 && battle.status === 'active'
                  ? 'border-[#FF3847] text-[#FF6B77] animate-pulse'
                  : 'border-[#F5B82E]/50 text-[#FFE07D]'
              }`}
            >
              {battle.status === 'countdown' ? 'READY' : formatTimer(remainingSec)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowRankings((v) => !v)}
              aria-label="Toggle PK Rankings"
              className={`px-2 h-7 rounded-full border text-[10px] font-bold inline-flex items-center gap-1 ${
                showRankings
                  ? 'bg-[#F5B82E] border-[#FFE07D] text-[#140409]'
                  : 'bg-black/70 border-[#F5B82E]/40 text-[#FFE07D]'
              }`}
            >
              <BarChart3 className="w-3 h-3" />
              <span>Rank</span>
            </button>
            <button
              type="button"
              onClick={onReportBattle}
              aria-label="Report PK Battle"
              className="w-7 h-7 rounded-full bg-black/70 border border-white/15 flex items-center justify-center text-red-300"
            >
              <Flag className="w-3 h-3" />
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onEndBattle}
                className="px-2.5 h-7 rounded-full bg-gradient-to-r from-[#B91C1C] to-[#E50914] border border-[#FFE07D]/45 text-[10px] font-bold text-white inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>End</span>
              </button>
            )}
          </div>
        </div>

        {/* Tug-of-war Crimson vs Gold Progress Bar */}
        <div className="relative h-7 rounded-full overflow-hidden bg-black border border-[#F5B82E]/55 shadow-[0_0_20px_rgba(229,9,20,0.35)] flex">
          <div
            className="h-full bg-gradient-to-r from-[#7f0912] via-[#E50914] to-[#FF4B5C] transition-all duration-300 flex items-center pl-2.5"
            style={{ width: `${pctA}%` }}
          >
            <span className="text-xs font-black text-white font-mono tabular-nums drop-shadow">
              {battle.hostA.score.toLocaleString()}
            </span>
          </div>
          <div
            className="h-full bg-gradient-to-l from-[#7a5209] via-[#D99A1B] to-[#FFE07D] transition-all duration-300 flex items-center justify-end pr-2.5"
            style={{ width: `${pctB}%` }}
          >
            <span className="text-xs font-black text-[#1A0904] font-mono tabular-nums drop-shadow">
              {battle.hostB.score.toLocaleString()}
            </span>
          </div>
          {/* Glowing clash divider */}
          <div
            className="absolute top-0 bottom-0 w-1 bg-[#FFF7D6] shadow-[0_0_12px_#FFE07D] transition-all duration-300"
            style={{ left: `calc(${pctA}% - 2px)` }}
          />
        </div>
      </div>

      {/* Side-by-side Dual Team Host Video Feeds */}
      <div className="relative flex-1 grid grid-cols-2 gap-[2px] bg-gradient-to-r from-[#E50914]/70 via-[#F5B82E]/90 to-[#D99A1B]/70 min-h-[210px]">
        {/* TEAM A — CRIMSON */}
        <div className="relative overflow-hidden bg-[#140408] ring-1 ring-inset ring-[#FF3847]/65">
          <img
            src={amStreamA ? localAvatarFallback : battle.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
            alt={battle.hostA.hostName}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${amStreamA && !cameraOn ? 'opacity-20' : ''}`}
          />
          {amStreamA && (
            <div ref={localVideoRef} className="absolute inset-0 pointer-events-none" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1a0308]/95 via-transparent to-black/40 pointer-events-none" />

          {/* Team A Host Pill */}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
            <div className="flex items-center gap-1.5 bg-black/75 border border-[#FF3847]/70 rounded-full pl-0.5 pr-2 py-0.5 min-w-0">
              <img
                src={battle.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
                alt={battle.hostA.hostName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover border border-[#FF3847]"
              />
              <span className="text-[10px] font-bold text-white truncate max-w-[68px]">
                {battle.hostA.hostName}
              </span>
            </div>
            <span className="px-1.5 py-0.5 rounded bg-[#E50914] border border-white/25 text-[8px] font-black text-white">
              TEAM A
            </span>
          </div>

          {/* Team A Top Contributors */}
          <div className="absolute bottom-12 left-2 flex items-center gap-1 z-10">
            {battle.hostA.topContributors.slice(0, 3).map((c, idx) => (
              <div key={c.userId} className="relative" title={`${c.username}: ${c.points} pts`}>
                <img
                  src={c.avatar || DEFAULT_AVATAR_SVG}
                  alt={c.username}
                  referrerPolicy="no-referrer"
                  className={`w-6 h-6 rounded-full object-cover border ${
                    idx === 0 ? 'border-[#FFE07D] shadow-[0_0_8px_rgba(245,184,46,0.75)]' : 'border-[#FF4657]/80'
                  }`}
                />
                {idx === 0 && (
                  <Crown className="w-2.5 h-2.5 text-[#FFE07D] absolute -top-1.5 -right-1 drop-shadow" />
                )}
              </div>
            ))}
          </div>

          {/* Team A Gift & Heart */}
          <div className="absolute bottom-2 inset-x-2 flex items-center gap-1.5 z-10">
            <button
              type="button"
              onClick={() => onSendGiftToTeam('A', battle.hostA.hostUid, battle.hostA.hostName)}
              className="flex-1 min-h-[34px] rounded-xl vm-gloss-red border border-[#FFE07D]/35 text-[10px] font-extrabold text-white inline-flex items-center justify-center gap-1 shadow-lg"
            >
              <Gift className="w-3 h-3 text-[#FFE07D]" />
              <span>Gift A</span>
            </button>
            <button
              type="button"
              aria-label="Send Heart to Team A"
              onClick={() => triggerHeart('A')}
              className="w-9 h-[34px] rounded-xl bg-black/75 border border-[#FF3847]/60 flex items-center justify-center text-[#FF5A67]"
            >
              <Heart className="w-3.5 h-3.5 fill-[#E50914]" />
            </button>
          </div>
        </div>

        {/* TEAM B — GOLD */}
        <div className="relative overflow-hidden bg-[#161004] ring-1 ring-inset ring-[#F5B82E]/65">
          <img
            src={!amStreamA ? localAvatarFallback : battle.hostB.hostAvatar || DEFAULT_AVATAR_SVG}
            alt={battle.hostB.hostName}
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover ${!amStreamA && !cameraOn ? 'opacity-20' : ''}`}
          />
          {!amStreamA && (
            <div ref={localVideoRef} className="absolute inset-0 pointer-events-none" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#191103]/95 via-transparent to-black/40 pointer-events-none" />

          {/* Team B Host Pill */}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
            <span className="px-1.5 py-0.5 rounded bg-[#F5B82E] border border-[#FFF3C4]/60 text-[8px] font-black text-[#1A0904]">
              TEAM B
            </span>
            <div className="flex items-center gap-1.5 bg-black/75 border border-[#F5B82E]/70 rounded-full pl-2 pr-0.5 py-0.5 min-w-0">
              <span className="text-[10px] font-bold text-[#FFE07D] truncate max-w-[68px]">
                {battle.hostB.hostName}
              </span>
              <img
                src={battle.hostB.hostAvatar || DEFAULT_AVATAR_SVG}
                alt={battle.hostB.hostName}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover border border-[#F5B82E]"
              />
            </div>
          </div>

          {/* Team B Top Contributors */}
          <div className="absolute bottom-12 right-2 flex items-center gap-1 z-10">
            {battle.hostB.topContributors.slice(0, 3).map((c, idx) => (
              <div key={c.userId} className="relative" title={`${c.username}: ${c.points} pts`}>
                <img
                  src={c.avatar || DEFAULT_AVATAR_SVG}
                  alt={c.username}
                  referrerPolicy="no-referrer"
                  className={`w-6 h-6 rounded-full object-cover border ${
                    idx === 0 ? 'border-[#FFE07D] shadow-[0_0_8px_rgba(245,184,46,0.75)]' : 'border-[#D99A1B]/80'
                  }`}
                />
                {idx === 0 && (
                  <Crown className="w-2.5 h-2.5 text-[#FFE07D] absolute -top-1.5 -right-1 drop-shadow" />
                )}
              </div>
            ))}
          </div>

          {/* Team B Gift & Heart */}
          <div className="absolute bottom-2 inset-x-2 flex items-center gap-1.5 z-10">
            <button
              type="button"
              aria-label="Send Heart to Team B"
              onClick={() => triggerHeart('B')}
              className="w-9 h-[34px] rounded-xl bg-black/75 border border-[#F5B82E]/65 flex items-center justify-center text-[#FFE07D]"
            >
              <Heart className="w-3.5 h-3.5 fill-[#F5B82E]" />
            </button>
            <button
              type="button"
              onClick={() => onSendGiftToTeam('B', battle.hostB.hostUid, battle.hostB.hostName)}
              className="flex-1 min-h-[34px] rounded-xl vm-gloss-gold text-[10px] font-extrabold text-[#1A0904] inline-flex items-center justify-center gap-1 shadow-lg"
            >
              <Gift className="w-3 h-3" />
              <span>Gift B</span>
            </button>
          </div>
        </div>

        {/* Animated Center VS Crest */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none flex flex-col items-center">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#E50914] via-[#120307] to-[#F5B82E] p-[2px] shadow-[0_0_26px_rgba(245,184,46,0.75)]">
            <div className="w-full h-full rounded-full bg-[#090205] flex items-center justify-center border border-[#FFE07D]/60">
              <span className="font-display font-black italic text-sm bg-gradient-to-b from-[#FFE07D] to-[#FF3847] bg-clip-text text-transparent tracking-tight">
                VS
              </span>
            </div>
          </div>
        </div>

        {/* Countdown Overlay */}
        {countdownVal !== null && countdownVal >= 0 && (
          <div className="absolute inset-0 z-30 bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none">
            <div className="text-6xl font-display font-black text-transparent bg-clip-text bg-gradient-to-b from-[#FFE07D] via-[#F5B82E] to-[#E50914] drop-shadow-[0_0_32px_rgba(245,184,46,0.9)] animate-bounce">
              {countdownVal === 0 ? 'GO!' : countdownVal}
            </div>
            <div className="mt-1 text-xs font-bold tracking-[0.25em] text-[#FFE07D] uppercase inline-flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-[#FF3847]" />
              <span>Battle Starting</span>
            </div>
          </div>
        )}

        {/* Animated PK Gift Burst (Sender -> Recipient) */}
        {lastGiftBurst && (
          <div
            key={lastGiftBurst.id}
            className={`absolute top-11 z-30 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-xl ${
              lastGiftBurst.team === 'A'
                ? 'left-2 bg-[#23060c]/95 border-[#FF3847]'
                : 'right-2 bg-[#241805]/95 border-[#F5B82E]'
            }`}
          >
            <GiftArtwork id={lastGiftBurst.giftArt as never} className="w-6 h-6 shrink-0" />
            <div className="text-[10px] leading-tight text-white">
              <div className="font-bold truncate max-w-[115px]">
                {lastGiftBurst.senderName}
                {lastGiftBurst.recipientName ? ` → ${lastGiftBurst.recipientName}` : ''}
              </div>
              <div className="text-[#FFE07D] font-black font-mono tabular-nums">
                {lastGiftBurst.giftName} x{lastGiftBurst.qty} · +{lastGiftBurst.pointsAdded} pts
              </div>
            </div>
          </div>
        )}

        {/* Floating Reaction Hearts */}
        {floatingHearts.map((h) => (
          <Heart
            key={h.id}
            style={{ left: `${h.left}%` }}
            className={`absolute bottom-14 w-5 h-5 z-20 pointer-events-none animate-ping ${
              h.team === 'A'
                ? 'text-[#FF4657] fill-[#E50914]'
                : 'text-[#FFE07D] fill-[#F5B82E]'
            }`}
          />
        ))}
      </div>

      {/* Expandable Contribution Rankings & Recent Gifts Panel */}
      {showRankings && (
        <div className="relative z-25 bg-[#120408]/98 border-t border-[#F5B82E]/45 px-2.5 py-2.5 space-y-2 max-h-40 overflow-y-auto no-scrollbar">
          <div className="grid grid-cols-2 gap-2.5">
            {[battle.hostA, battle.hostB].map((team) => (
              <div key={`rank-${team.side}`} className="space-y-1">
                <div
                  className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                    team.side === 'A' ? 'text-[#FF5A67]' : 'text-[#FFE07D]'
                  }`}
                >
                  <Trophy className="w-3 h-3" />
                  <span>Team {team.side} Top</span>
                </div>
                {team.topContributors.length === 0 ? (
                  <div className="text-[10px] text-zinc-500">No gifts yet</div>
                ) : (
                  team.topContributors.slice(0, 4).map((c, idx) => (
                    <div
                      key={c.userId}
                      className="flex items-center justify-between gap-1 text-[10px] bg-white/[0.04] rounded-lg px-1.5 py-1"
                    >
                      <span className="truncate text-zinc-100">
                        <span className="text-[#F5B82E] font-bold mr-1">#{idx + 1}</span>
                        {c.username}
                      </span>
                      <span className="font-mono font-bold text-[#FFE07D] tabular-nums shrink-0">
                        {c.points.toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Multi-Guest Responsive Participant Grid (1 Host + up to 4 Guests per Team) */}
      {(isGuestMode || isHost) && (
        <div className="relative z-20 grid grid-cols-2 gap-[2px] bg-[#0b0205] border-t border-[#F5B82E]/35 px-1.5 py-1.5">
          {[battle.hostA, battle.hostB].map((team) => {
            const isOwnSide = team.streamId === currentStreamId;
            const isTeamA = team.side === 'A';
            return (
              <div key={team.side} className="space-y-1">
                <div className="flex items-center justify-between px-1 text-[9px] font-bold">
                  <span className={isTeamA ? 'text-[#FF6B77]' : 'text-[#FFE07D]'}>
                    Team {team.side} ({team.guests.length}/{maxGuests})
                  </span>
                  {isHost && isOwnSide && team.guests.length < maxGuests && onInviteGuest && (
                    <button
                      type="button"
                      onClick={onInviteGuest}
                      className="text-[#FFE07D] hover:text-white inline-flex items-center gap-0.5"
                    >
                      <UserPlus className="w-2.5 h-2.5" />
                      <span>Invite</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {Array.from({ length: maxGuests }).map((_, idx) => {
                    const g = team.guests[idx];
                    if (!g) {
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!(isHost && isOwnSide && onInviteGuest)}
                          onClick={() => onInviteGuest?.()}
                          className={`aspect-square rounded-lg bg-white/[0.03] border border-dashed flex flex-col items-center justify-center text-[7px] transition-colors ${
                            isTeamA
                              ? 'border-[#FF3847]/35 text-zinc-400 hover:border-[#FF3847]'
                              : 'border-[#F5B82E]/35 text-zinc-400 hover:border-[#F5B82E]'
                          } disabled:cursor-default`}
                        >
                          {isHost && isOwnSide ? (
                            <>
                              <UserPlus className="w-3 h-3 text-[#FFE07D]/70 mb-0.5" />
                              <span>Invite</span>
                            </>
                          ) : (
                            <span>Open</span>
                          )}
                        </button>
                      );
                    }
                    const isSelfGuest = g.userId === currentUserId;
                    return (
                      <div
                        key={g.userId}
                        className={`relative aspect-square rounded-lg overflow-hidden border bg-[#120409] ${
                          isTeamA ? 'border-[#FF3847]/70' : 'border-[#F5B82E]/70'
                        }`}
                      >
                        <img
                          src={g.avatar || DEFAULT_AVATAR_SVG}
                          alt={g.username}
                          referrerPolicy="no-referrer"
                          className={`w-full h-full object-cover ${g.camOn === false ? 'opacity-30' : ''}`}
                        />
                        {isOwnSide && g.camOn !== false && onAttachGuestVideo && (
                          <div
                            ref={(el) => onAttachGuestVideo(g.userId, el, isSelfGuest)}
                            className="absolute inset-0 pointer-events-none"
                          />
                        )}
                        {g.camOn === false && (
                          <VideoOff className="w-3 h-3 text-[#FF6B77] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                        )}

                        {/* Host Remove or Guest Leave Quick Corner Control */}
                        {isHost && isOwnSide && onRemoveGuest && (
                          <button
                            type="button"
                            aria-label={`Remove ${g.username}`}
                            onClick={() => onRemoveGuest(g.userId)}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 border border-red-400/60 flex items-center justify-center text-red-300 z-10"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                        {isSelfGuest && !isHost && onLeaveGuestSeat && (
                          <button
                            type="button"
                            aria-label="Leave guest seat"
                            onClick={onLeaveGuestSeat}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 border border-[#FFE07D]/60 flex items-center justify-center text-[#FFE07D] z-10"
                          >
                            <LogOut className="w-2.5 h-2.5" />
                          </button>
                        )}

                        {/* Tap tile to gift this specific guest */}
                        <button
                          type="button"
                          aria-label={`Send gift to ${g.username}`}
                          onClick={() => onSendGiftToTeam(team.side, g.userId, g.username)}
                          className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-black/70 border border-[#F5B82E]/50 flex items-center justify-center text-[#FFE07D] z-10"
                        >
                          <Gift className="w-2.5 h-2.5" />
                        </button>

                        {/* Name + Mic Control Bar */}
                        <div className="absolute inset-x-0 bottom-0 bg-black/80 px-0.5 py-0.5 flex items-center justify-between gap-0.5 z-10">
                          <span className="text-[7px] font-semibold text-white truncate">
                            {isSelfGuest ? 'You' : g.username}
                          </span>
                          {isHost && isOwnSide && onToggleOwnGuestMic ? (
                            <button
                              type="button"
                              aria-label={g.muted ? 'Unmute Guest' : 'Mute Guest'}
                              onClick={() => onToggleOwnGuestMic(g.userId, g.muted)}
                              className="text-white shrink-0"
                            >
                              {g.muted ? (
                                <MicOff className="w-2.5 h-2.5 text-red-400" />
                              ) : (
                                <Mic className="w-2.5 h-2.5 text-[#FFE07D]" />
                              )}
                            </button>
                          ) : isSelfGuest && onToggleSelfGuestMic ? (
                            <button
                              type="button"
                              aria-label={g.muted ? 'Unmute Myself' : 'Mute Myself'}
                              onClick={onToggleSelfGuestMic}
                              className="text-white shrink-0"
                            >
                              {g.muted ? (
                                <MicOff className="w-2.5 h-2.5 text-red-400" />
                              ) : (
                                <Mic className="w-2.5 h-2.5 text-emerald-300" />
                              )}
                            </button>
                          ) : g.muted ? (
                            <MicOff className="w-2.5 h-2.5 text-red-400 shrink-0" />
                          ) : (
                            <Mic className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
                          )}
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
