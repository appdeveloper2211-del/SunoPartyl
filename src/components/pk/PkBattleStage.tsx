import React, { useEffect, useRef, useState } from 'react';
import {
  Gift,
  Heart,
  MicOff,
  Mic,
  Swords,
  Flag,
  X,
  UserPlus,
  LogOut,
  Video,
  VideoOff,
  Crown,
  Clock,
  User,
} from 'lucide-react';
import type { PkBattleRecord, PkContributor, PkGiftEvent } from '../../types';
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
  remoteReactionBurst?: { id: number; team: 'A' | 'B'; count: number } | null;
  onSendGiftToTeam: (team: 'A' | 'B', recipientUserId?: string, recipientName?: string) => void;
  onReactToTeam: (team: 'A' | 'B', count?: number) => void;
  onSyncBattle?: () => void;
  onEndBattle: () => void;
  onReportBattle: () => void;
  onInviteGuest?: () => void;
  onToggleOwnGuestMic?: (guestUserId: string, currentlyMuted: boolean) => void;
  onRemoveGuest?: (guestUserId: string) => void;
  onToggleSelfGuestMic?: () => void;
  onLeaveGuestSeat?: () => void;
  onAttachGuestVideo?: (guestUserId: string, el: HTMLDivElement | null, isSelf: boolean) => void;
}

interface FloatingHeartItem {
  id: number;
  team: 'A' | 'B';
  x: number;
  y: number;
  rot: number;
  drift: number;
  size: number;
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
  remoteReactionBurst,
  onSendGiftToTeam,
  onReactToTeam,
  onSyncBattle,
  onEndBattle,
  onReportBattle,
  onInviteGuest,
  onToggleOwnGuestMic,
  onRemoveGuest,
  onToggleSelfGuestMic,
  onLeaveGuestSeat,
  onAttachGuestVideo,
}) => {
  const [remainingSec, setRemainingSec] = useState(battle.durationSeconds || 300);
  const [countdownVal, setCountdownVal] = useState<number | null>(null);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeartItem[]>([]);
  const [localBonusA, setLocalBonusA] = useState(0);
  const [localBonusB, setLocalBonusB] = useState(0);

  const lastTapRef = useRef<{ team: 'A' | 'B'; time: number; burstActive: boolean }>({
    team: 'A',
    time: 0,
    burstActive: false,
  });
  const pendingFlushRef = useRef<{ A: number; B: number }>({ A: 0, B: 0 });
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zeroSyncedRef = useRef(false);
  const heartIdRef = useRef(1);

  const amStreamA = battle.hostA.streamId === currentStreamId;
  const maxGuests = 4;

  // Reset optimistic reaction deltas whenever server totals advance
  useEffect(() => {
    setLocalBonusA(0);
  }, [battle.reactionsA, battle.id]);

  useEffect(() => {
    setLocalBonusB(0);
  }, [battle.reactionsB, battle.id]);

  useEffect(() => {
    zeroSyncedRef.current = false;
  }, [battle.id, battle.status]);

  // Synchronized server-anchored countdown timer (05:00 -> 00:00)
  useEffect(() => {
    const updateClock = () => {
      const serverNow = Date.now() + serverOffsetMs;
      if (battle.status === 'countdown' && battle.countdownEndsAt) {
        const cd = Math.ceil((battle.countdownEndsAt - serverNow) / 1000);
        setCountdownVal(cd > 0 ? cd : 0);
        setRemainingSec(battle.durationSeconds || 300);
      } else if (battle.status === 'active' && battle.endsAt) {
        setCountdownVal(null);
        const left = Math.max(0, Math.ceil((battle.endsAt - serverNow) / 1000));
        setRemainingSec(left);
        if (left === 0 && !zeroSyncedRef.current) {
          zeroSyncedRef.current = true;
          onSyncBattle?.();
        }
      } else {
        setCountdownVal(null);
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 250);
    return () => clearInterval(timer);
  }, [
    battle.status,
    battle.countdownEndsAt,
    battle.endsAt,
    battle.durationSeconds,
    serverOffsetMs,
    onSyncBattle,
  ]);

  // Flush batched free double-tap likes to backend
  const queueReactionFlush = (team: 'A' | 'B') => {
    pendingFlushRef.current[team] = Math.min(10, pendingFlushRef.current[team] + 1);
    if (flushTimerRef.current) return;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      const sendA = pendingFlushRef.current.A;
      const sendB = pendingFlushRef.current.B;
      pendingFlushRef.current = { A: 0, B: 0 };
      if (sendA > 0) onReactToTeam('A', sendA);
      if (sendB > 0) onReactToTeam('B', sendB);
    }, 420);
  };

  useEffect(() => {
    return () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    };
  }, []);

  const spawnHearts = (team: 'A' | 'B', xPct: number, yPct: number, qty = 2) => {
    const newItems: FloatingHeartItem[] = Array.from({ length: qty }).map((_, i) => ({
      id: heartIdRef.current++,
      team,
      x: Math.max(8, Math.min(92, xPct + (Math.random() - 0.5) * (i === 0 ? 6 : 22))),
      y: Math.max(12, Math.min(88, yPct + (Math.random() - 0.5) * 10)),
      rot: (Math.random() - 0.5) * 32,
      drift: (Math.random() - 0.5) * 38,
      size: i === 0 ? 28 + Math.random() * 8 : 18 + Math.random() * 10,
    }));
    setFloatingHearts((prev) => [...prev.slice(-18), ...newItems]);
    const ids = new Set(newItems.map((h) => h.id));
    setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 980);
  };

  // Spawn hearts when remote viewers double-tap
  useEffect(() => {
    if (!remoteReactionBurst) return;
    const count = Math.min(3, Math.max(1, remoteReactionBurst.count));
    spawnHearts(
      remoteReactionBurst.team,
      30 + Math.random() * 40,
      58 + Math.random() * 18,
      count
    );
  }, [remoteReactionBurst?.id]);

  // TikTok-style double-tap & repeated burst tap handler (free — zero coins deducted)
  const handleVideoPointerUp = (
    team: 'A' | 'B',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (battle.status !== 'active') return;
    // Ignore taps directly on action buttons
    if ((e.target as HTMLElement)?.closest('button')) return;

    const now = Date.now();
    const prev = lastTapRef.current;
    const isSameTeam = prev.team === team;
    const delta = now - prev.time;

    const isDoubleOrBurst =
      (isSameTeam && delta < 330) || (isSameTeam && prev.burstActive && delta < 580);

    lastTapRef.current = { team, time: now, burstActive: isDoubleOrBurst };

    if (!isDoubleOrBurst) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = rect.width > 0 ? ((e.clientX - rect.left) / rect.width) * 100 : 50;
    const yPct = rect.height > 0 ? ((e.clientY - rect.top) / rect.height) * 100 : 50;

    spawnHearts(team, xPct, yPct, 2);
    if (team === 'A') setLocalBonusA((v) => v + 1);
    else setLocalBonusB((v) => v + 1);
    queueReactionFlush(team);
  };

  const totalScore = battle.hostA.score + battle.hostB.score;
  const pctA =
    totalScore <= 0
      ? 50
      : Math.max(12, Math.min(88, Math.round((battle.hostA.score / totalScore) * 100)));
  const pctB = 100 - pctA;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const reactionsA = (battle.reactionsA || 0) + localBonusA;
  const reactionsB = (battle.reactionsB || 0) + localBonusB;

  const hasGuests =
    battle.mode === 'guest' ||
    battle.hostA.guests.length > 0 ||
    battle.hostB.guests.length > 0;

  const renderTopGifterSlot = (
    contributor: PkContributor | undefined,
    rank: 1 | 2 | 3,
    team: 'A' | 'B'
  ) => {
    const crownColor =
      rank === 1 ? 'text-[#FFE047]' : rank === 2 ? 'text-[#E2E8F0]' : 'text-[#F59E6C]';
    const ringClass =
      rank === 1
        ? team === 'A'
          ? 'border-[#F5B82E]'
          : 'border-[#38BDF8]'
        : rank === 2
        ? team === 'A'
          ? 'border-[#F472B6]'
          : 'border-[#7DD3FC]'
        : 'border-[#D97742]';
    const badgeClass =
      rank === 1
        ? team === 'A'
          ? 'bg-[#F5B82E] text-[#1a0508]'
          : 'bg-[#0EA5E9] text-white'
        : rank === 2
        ? team === 'A'
          ? 'bg-[#E2E8F0] text-[#1a0508]'
          : 'bg-[#38BDF8] text-[#051b2c]'
        : 'bg-[#EA580C] text-white';

    return (
      <div
        key={`${team}-gifter-${rank}`}
        className="relative flex flex-col items-center shrink-0 w-[40px]"
        title={
          contributor
            ? `${contributor.username}: ${contributor.points.toLocaleString()} pts`
            : `Rank ${rank} Open`
        }
      >
        <div className="relative flex flex-col items-center">
          <Crown
            className={`w-3.5 h-3.5 -mb-1.5 z-10 fill-current drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${crownColor}`}
          />
          <div
            className={`w-8 h-8 rounded-full border-2 overflow-hidden bg-[#2b292c] flex items-center justify-center shadow-md ${ringClass}`}
          >
            {contributor ? (
              <img
                src={contributor.avatar || DEFAULT_AVATAR_SVG}
                alt={contributor.username}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-4 h-4 text-zinc-500 fill-zinc-500" />
            )}
          </div>
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full text-[8px] font-black flex items-center justify-center border border-[#0b0205] tabular-nums ${badgeClass}`}
          >
            {rank}
          </span>
        </div>
        {contributor ? (
          <span className="mt-0.5 max-w-[40px] truncate text-[8px] font-bold text-zinc-100 leading-none">
            {contributor.username}
          </span>
        ) : (
          <span className="mt-0.5 text-[8px] font-medium text-zinc-600 leading-none">—</span>
        )}
      </div>
    );
  };

  return (
    <div className="relative flex-1 min-h-0 h-full flex flex-col gap-1.5 bg-[#060204] rounded-2xl px-1 pt-1.5 pb-1 overflow-hidden border border-[#FF1E56]/25">
      {/* 1. TIKTOK-STYLE HORIZONTAL SPLIT PK SCORE BAR + CENTER FLAMING PK CREST */}
      <div className="relative z-20 pt-2">
        {/* Horizontal split bar */}
        <div className="relative h-7 rounded-full overflow-hidden bg-[#0a0407] flex shadow-[0_0_24px_rgba(255,30,86,0.28)] border border-white/10">
          {/* Team A — Pink/Red */}
          <div
            className="h-full bg-gradient-to-r from-[#FF0A54] via-[#FF2B6B] to-[#FF85A1] transition-all duration-500 ease-out flex items-center pl-3 min-w-0"
            style={{ width: `${pctA}%` }}
          >
            <span className="text-[15px] font-black text-white font-mono tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)] leading-none">
              {battle.hostA.score.toLocaleString()}
            </span>
          </div>

          {/* Team B — Blue/Cyan */}
          <div
            className="h-full bg-gradient-to-l from-[#005EFF] via-[#009BFF] to-[#5CE1FF] transition-all duration-500 ease-out flex items-center justify-end pr-3 min-w-0"
            style={{ width: `${pctB}%` }}
          >
            <span className="text-[15px] font-black text-white font-mono tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)] leading-none">
              {battle.hostB.score.toLocaleString()}
            </span>
          </div>

          {/* Glowing white clash seam */}
          <div
            className="absolute top-0 bottom-0 w-7 -ml-3.5 bg-gradient-to-r from-transparent via-white/95 to-transparent transition-all duration-500 ease-out pointer-events-none"
            style={{ left: `${pctA}%` }}
          />
        </div>

        {/* Center Flaming Winged PK Crest */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 -top-0.5 -translate-x-1/2 z-30 pointer-events-none flex items-center justify-center"
        >
          <svg
            width="86"
            height="42"
            viewBox="0 0 86 42"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-[0_2px_10px_rgba(255,40,70,0.85)]"
          >
            <defs>
              <linearGradient id="pkWingL" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FF1744" />
                <stop offset="65%" stopColor="#FF5A24" />
                <stop offset="100%" stopColor="#FFC107" />
              </linearGradient>
              <linearGradient id="pkGoldTxt" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFF6A3" />
                <stop offset="50%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
            </defs>
            {/* Left wing */}
            <path
              d="M36 22C24 20 12 13 6 5C12 9 20 11 26 11C18 14 14 15 11 14C17 19 25 22 33 23Z"
              fill="url(#pkWingL)"
            />
            <path
              d="M36 27C25 26 16 22 10 17C16 20 22 21 29 22L36 27Z"
              fill="#D90429"
            />
            {/* Right wing */}
            <path
              d="M50 22C62 20 74 13 80 5C74 9 66 11 60 11C68 14 72 15 75 14C69 19 61 22 53 23Z"
              fill="url(#pkWingL)"
            />
            <path
              d="M50 27C61 26 70 22 76 17C70 20 64 21 57 22L50 27Z"
              fill="#D90429"
            />
            {/* Center shield flame */}
            <path
              d="M43 2L48 11L56 9L52 21L56 29L43 37L30 29L34 21L30 9L38 11L43 2Z"
              fill="#990018"
              stroke="#FF4D6D"
              strokeWidth="1.2"
            />
            <text
              x="43"
              y="26.5"
              textAnchor="middle"
              fill="url(#pkGoldTxt)"
              fontSize="19"
              fontWeight="900"
              fontStyle="italic"
              letterSpacing="-0.5"
              stroke="#5C000A"
              strokeWidth="1"
              paintOrder="stroke"
            >
              PK
            </text>
          </svg>
        </div>

        {/* Row beneath score bar: WIN xN | 05:00 | WIN xN */}
        <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5">
          <div className="px-2.5 py-0.5 rounded-full bg-[#120408] border border-[#FF1E56]/55 inline-flex items-center gap-1 shadow-sm">
            <span className="text-[11px] font-black italic text-[#FFE047] tracking-wide">
              WIN
            </span>
            <span className="text-[11px] font-extrabold text-white tabular-nums">
              ×{battle.hostA.winStreak ?? 0}
            </span>
          </div>

          <div
            className={`px-3.5 py-0.5 rounded-full bg-[#120306] border inline-flex items-center gap-1.5 shadow-[0_0_14px_rgba(255,30,86,0.3)] ${
              remainingSec <= 15 && battle.status === 'active'
                ? 'border-[#FF3B5C] text-[#FF6B81] animate-pulse'
                : 'border-[#FF2B5E]/85 text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-white/90" />
            <span className="text-xs font-extrabold font-mono tabular-nums tracking-wider">
              {battle.status === 'countdown' ? 'READY' : formatTimer(remainingSec)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <div className="px-2.5 py-0.5 rounded-full bg-[#120408] border border-[#FF1E56]/55 inline-flex items-center gap-1 shadow-sm">
              <span className="text-[11px] font-black italic text-[#FFE047] tracking-wide">
                WIN
              </span>
              <span className="text-[11px] font-extrabold text-white tabular-nums">
                ×{battle.hostB.winStreak ?? 0}
              </span>
            </div>
            <button
              type="button"
              onClick={onReportBattle}
              aria-label="Report PK Battle"
              className="w-6 h-6 rounded-full bg-black/75 border border-white/15 flex items-center justify-center text-red-300"
            >
              <Flag className="w-2.5 h-2.5" />
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onEndBattle}
                aria-label="End PK Battle"
                className="w-6 h-6 rounded-full bg-[#E50914] border border-white/25 flex items-center justify-center text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. TWO SIDE-BY-SIDE LIVE VIDEO FEEDS (ENLARGED FULL-HEIGHT + DOUBLE-TAP HEARTS) */}
      <div className="relative flex-1 min-h-0 grid grid-cols-2 gap-1.5">
        {(['A', 'B'] as const).map((side) => {
          const team = side === 'A' ? battle.hostA : battle.hostB;
          const isLocalSide = side === 'A' ? amStreamA : !amStreamA;
          const showCamOffPlaceholder = isLocalSide && !cameraOn;
          const teamHearts = floatingHearts.filter((h) => h.team === side);
          const teamReactionCount = side === 'A' ? reactionsA : reactionsB;

          return (
            <div
              key={side}
              onPointerUp={(e) => handleVideoPointerUp(side, e)}
              onDoubleClick={(e) => e.preventDefault()}
              className={`relative h-full min-h-[260px] rounded-xl overflow-hidden bg-[#121113] border-2 select-none touch-manipulation cursor-pointer ${
                side === 'A'
                  ? 'border-[#FF1E56]/90 shadow-[inset_0_0_24px_rgba(255,30,86,0.18)]'
                  : 'border-[#009BFF]/90 shadow-[inset_0_0_24px_rgba(0,155,255,0.18)]'
              }`}
            >
              <img
                src={
                  isLocalSide
                    ? localAvatarFallback
                    : team.hostAvatar || DEFAULT_AVATAR_SVG
                }
                alt={team.hostName}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover pointer-events-none ${
                  showCamOffPlaceholder ? 'opacity-15' : ''
                }`}
              />
              {isLocalSide && (
                <div
                  ref={localVideoRef}
                  className="absolute inset-0 pointer-events-none"
                />
              )}
              {showCamOffPlaceholder && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center">
                    <Video className="w-8 h-8 text-zinc-400" />
                  </div>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/35 pointer-events-none" />

              {/* Compact Host Name Chip */}
              <div
                className={`absolute top-1.5 flex items-center gap-1 bg-black/65 border rounded-full py-0.5 z-10 pointer-events-none ${
                  side === 'A'
                    ? 'left-1.5 pl-0.5 pr-2 border-[#FF2B6B]/70'
                    : 'right-1.5 pr-0.5 pl-2 border-[#0EA5E9]/70 flex-row-reverse'
                }`}
              >
                <img
                  src={team.hostAvatar || DEFAULT_AVATAR_SVG}
                  alt={team.hostName}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-full object-cover"
                />
                <span className="text-[9px] font-bold text-white truncate max-w-[74px]">
                  {team.hostName}
                </span>
              </div>

              {/* Compact Live Reaction Count + Gift Button */}
              <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1 z-10">
                <div
                  className={`px-1.5 py-0.5 rounded-full bg-black/65 border inline-flex items-center gap-1 text-[9px] font-bold tabular-nums pointer-events-none ${
                    side === 'A'
                      ? 'border-[#FF2B6B]/60 text-[#FF85A1]'
                      : 'border-[#0EA5E9]/60 text-[#7DD3FC]'
                  }`}
                >
                  <Heart
                    className={`w-2.5 h-2.5 fill-current ${
                      side === 'A' ? 'text-[#FF2B6B]' : 'text-[#38BDF8]'
                    }`}
                  />
                  <span>{teamReactionCount.toLocaleString()}</span>
                </div>

                <button
                  type="button"
                  onPointerUp={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSendGiftToTeam(side, team.hostUid, team.hostName);
                  }}
                  aria-label={`Send gift to Team ${side}`}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 shadow-md ${
                    side === 'A'
                      ? 'bg-gradient-to-r from-[#FF0A54] to-[#FF477E] text-white'
                      : 'bg-gradient-to-r from-[#0077FF] to-[#38BDF8] text-white'
                  }`}
                >
                  <Gift className="w-3 h-3" />
                  <span>Gift</span>
                </button>
              </div>

              {/* Double-Tap Floating Hearts at Exact Tap Coordinates */}
              {teamHearts.map((h) => (
                <div
                  key={h.id}
                  style={
                    {
                      left: `${h.x}%`,
                      top: `${h.y}%`,
                      '--pk-heart-rot': `${h.rot}deg`,
                      '--pk-heart-drift': `${h.drift}px`,
                    } as React.CSSProperties
                  }
                  className="absolute z-30 pointer-events-none animate-vm-pk-heart"
                >
                  <Heart
                    style={{ width: h.size, height: h.size }}
                    className={
                      side === 'A'
                        ? 'text-[#FF2B6B] fill-[#FF1757] drop-shadow-[0_0_10px_rgba(255,43,107,0.85)]'
                        : 'text-[#38BDF8] fill-[#0EA5E9] drop-shadow-[0_0_10px_rgba(56,189,248,0.85)]'
                    }
                  />
                </div>
              ))}
            </div>
          );
        })}

        {/* Countdown Overlay */}
        {countdownVal !== null && countdownVal >= 0 && (
          <div className="absolute inset-0 z-30 rounded-xl bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center pointer-events-none">
            <div className="text-6xl font-display font-black text-transparent bg-clip-text bg-gradient-to-b from-[#FFE07D] via-[#F5B82E] to-[#FF1757] drop-shadow-[0_0_28px_rgba(255,43,107,0.85)] animate-bounce">
              {countdownVal === 0 ? 'GO!' : countdownVal}
            </div>
            <div className="mt-1 text-xs font-bold tracking-[0.22em] text-[#FFE07D] uppercase inline-flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-[#FF3847]" />
              <span>5:00 Battle</span>
            </div>
          </div>
        )}

        {/* Animated PK Gift Burst */}
        {lastGiftBurst && (
          <div
            key={lastGiftBurst.id}
            className={`absolute top-9 z-30 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-full border shadow-xl ${
              lastGiftBurst.team === 'A'
                ? 'left-1.5 bg-[#23060c]/95 border-[#FF2B6B]'
                : 'right-1.5 bg-[#041828]/95 border-[#38BDF8]'
            }`}
          >
            <GiftArtwork id={lastGiftBurst.giftArt as never} className="w-5 h-5 shrink-0" />
            <div className="text-[9px] leading-tight text-white">
              <div className="font-bold truncate max-w-[100px]">
                {lastGiftBurst.senderName}
                {lastGiftBurst.recipientName ? ` → ${lastGiftBurst.recipientName}` : ''}
              </div>
              <div className="text-[#FFE07D] font-black font-mono tabular-nums">
                {lastGiftBurst.giftName} x{lastGiftBurst.qty} · +{lastGiftBurst.pointsAdded}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. TOP GIFTERS BAR DIRECTLY BELOW BOTH VIDEO FEEDS */}
      <div className="relative z-20 rounded-full bg-gradient-to-r from-[#28060e] via-[#100306] to-[#28060e] border border-[#FF1E56]/70 px-2.5 py-2 flex items-center justify-between gap-1 shadow-[0_0_20px_rgba(255,30,86,0.2)]">
        {/* Team A Top 3 Gifters */}
        <div className="flex items-center gap-1.5">
          {([1, 2, 3] as const).map((rank) =>
            renderTopGifterSlot(battle.hostA.topContributors[rank - 1], rank, 'A')
          )}
        </div>

        {/* Center Label */}
        <div className="flex items-center gap-1 px-0.5 shrink-0">
          <div className="hidden sm:flex flex-col gap-0.5">
            <span className="block w-3 h-[2px] rounded-full bg-[#FF1E56]" />
            <span className="block w-2 h-[2px] rounded-full bg-[#FF1E56]/75 ml-1" />
          </div>
          <span className="text-[10px] font-black italic text-white tracking-tight whitespace-nowrap">
            Top Gifters
          </span>
          <div className="hidden sm:flex flex-col gap-0.5">
            <span className="block w-3 h-[2px] rounded-full bg-[#FF1E56]" />
            <span className="block w-2 h-[2px] rounded-full bg-[#FF1E56]/75" />
          </div>
        </div>

        {/* Team B Top 3 Gifters */}
        <div className="flex items-center gap-1.5">
          {([1, 2, 3] as const).map((rank) =>
            renderTopGifterSlot(battle.hostB.topContributors[rank - 1], rank, 'B')
          )}
        </div>
      </div>

      {/* Conditional Multi-Guest Strip (only visible during Guest PK or when guests are on stage) */}
      {hasGuests && (
        <div className="relative z-20 grid grid-cols-2 gap-1.5 px-0.5 pt-0.5">
          {[battle.hostA, battle.hostB].map((team) => {
            const isOwnSide = team.streamId === currentStreamId;
            const isTeamA = team.side === 'A';
            return (
              <div key={team.side} className="grid grid-cols-4 gap-1">
                {Array.from({ length: maxGuests }).map((_, idx) => {
                  const g = team.guests[idx];
                  if (!g) {
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!(isHost && isOwnSide && onInviteGuest)}
                        onClick={() => onInviteGuest?.()}
                        className={`aspect-square rounded-lg bg-white/[0.03] border border-dashed flex items-center justify-center ${
                          isTeamA ? 'border-[#FF2B6B]/35' : 'border-[#38BDF8]/35'
                        }`}
                      >
                        <UserPlus className="w-3 h-3 text-zinc-500" />
                      </button>
                    );
                  }
                  const isSelfGuest = g.userId === currentUserId;
                  return (
                    <div
                      key={g.userId}
                      className={`relative aspect-square rounded-lg overflow-hidden border bg-[#120409] ${
                        isTeamA ? 'border-[#FF2B6B]/70' : 'border-[#38BDF8]/70'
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
                        <VideoOff className="w-3 h-3 text-red-300 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                      )}
                      {isHost && isOwnSide && onRemoveGuest && (
                        <button
                          type="button"
                          aria-label={`Remove ${g.username}`}
                          onClick={() => onRemoveGuest(g.userId)}
                          className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-black/80 flex items-center justify-center text-red-300 z-10"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                      {isSelfGuest && !isHost && onLeaveGuestSeat && (
                        <button
                          type="button"
                          aria-label="Leave guest seat"
                          onClick={onLeaveGuestSeat}
                          className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-black/80 flex items-center justify-center text-[#FFE07D] z-10"
                        >
                          <LogOut className="w-2.5 h-2.5" />
                        </button>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-black/80 px-0.5 py-0.5 flex items-center justify-between gap-0.5 z-10">
                        <span className="text-[7px] font-semibold text-white truncate">
                          {isSelfGuest ? 'You' : g.username}
                        </span>
                        {isHost && isOwnSide && onToggleOwnGuestMic ? (
                          <button
                            type="button"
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
            );
          })}
        </div>
      )}
    </div>
  );
};
