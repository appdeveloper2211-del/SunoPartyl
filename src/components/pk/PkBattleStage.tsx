import React, { useEffect, useRef, useState } from 'react';
import {
  Gift,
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
  ArrowLeftRight,
  Lock,
  Unlock,
  Globe,
  EyeOff,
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
  onSendGiftToTeam: (team: 'A' | 'B', recipientUserId?: string, recipientName?: string) => void;
  onTapScore: (team: 'A' | 'B', count: number) => void;
  onSwitchSide?: () => Promise<void>;
  onToggleAllowSwitchSide?: (allowed: boolean) => Promise<void>;
  onCancelOpenMatch?: () => Promise<void>;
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
  onTapScore,
  onSwitchSide,
  onToggleAllowSwitchSide,
  onCancelOpenMatch,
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
  const [pendingTapA, setPendingTapA] = useState(0);
  const [pendingTapB, setPendingTapB] = useState(0);
  const [pulseTeam, setPulseTeam] = useState<'A' | 'B' | null>(null);
  const [switchModalOpen, setSwitchModalOpen] = useState(false);
  const [switchBusy, setSwitchBusy] = useState(false);

  const lastTapRef = useRef<{ team: 'A' | 'B'; time: number; burstActive: boolean }>({
    team: 'A',
    time: 0,
    burstActive: false,
  });
  const pendingFlushRef = useRef<{ A: number; B: number }>({ A: 0, B: 0 });
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zeroSyncedRef = useRef(false);

  const isWaitingOpenMatch = battle.status === 'pending' && Boolean(battle.openMatch);
  const amStreamA = battle.hostA.streamId === currentStreamId;
  const amMatchOwner =
    battle.hostA.hostUid === currentUserId || battle.createdByUid === currentUserId;
  const isHostParticipant =
    battle.hostA.hostUid === currentUserId || battle.hostB.hostUid === currentUserId;
  const isGuestParticipant =
    battle.hostA.guests.some((g) => g.userId === currentUserId) ||
    battle.hostB.guests.some((g) => g.userId === currentUserId);
  const canSeeSwitchSide =
    !isWaitingOpenMatch && (isHostParticipant || isGuestParticipant);
  const switchLocked =
    (battle.status === 'active' || battle.status === 'countdown') &&
    !battle.allowSwitchSide;
  const currentParticipantTeam: 'A' | 'B' =
    battle.hostB.hostUid === currentUserId ||
    battle.hostB.guests.some((g) => g.userId === currentUserId)
      ? 'B'
      : 'A';

  const tapPointsPerTap = Math.max(1, battle.tapPointsPerTap || 1);
  const maxGuests = 4;

  // Clear optimistic tap offsets whenever server score updates
  useEffect(() => {
    setPendingTapA(0);
  }, [battle.hostA.tapScore, battle.hostA.score, battle.id]);

  useEffect(() => {
    setPendingTapB(0);
  }, [battle.hostB.tapScore, battle.hostB.score, battle.id]);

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
      } else if (battle.status === 'pending') {
        setCountdownVal(null);
        setRemainingSec(battle.durationSeconds || 300);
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

  // Flush batched double-tap score events to backend (server-authoritative, idempotent)
  const queueTapScoreFlush = (team: 'A' | 'B') => {
    pendingFlushRef.current[team] = Math.min(10, pendingFlushRef.current[team] + 1);
    if (flushTimerRef.current) return;
    flushTimerRef.current = setTimeout(() => {
      flushTimerRef.current = null;
      const sendA = pendingFlushRef.current.A;
      const sendB = pendingFlushRef.current.B;
      pendingFlushRef.current = { A: 0, B: 0 };
      if (sendA > 0) onTapScore('A', sendA);
      if (sendB > 0) onTapScore('B', sendB);
    }, 260);
  };

  useEffect(() => {
    return () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, []);

  // TikTok-style full-panel double-tap handler (NO hearts, NO coins deducted, REAL tap score!)
  const handleVideoPointerUp = (
    team: 'A' | 'B',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (battle.status !== 'active') return;
    if ((e.target as HTMLElement)?.closest('button')) return;

    const now = Date.now();
    const prev = lastTapRef.current;
    const isSameTeam = prev.team === team;
    const delta = now - prev.time;

    const isDoubleOrBurst =
      (isSameTeam && delta < 380) || (isSameTeam && prev.burstActive && delta < 650);

    lastTapRef.current = { team, time: now, burstActive: isDoubleOrBurst };
    if (!isDoubleOrBurst) return;

    // Optimistic score bump & subtle border/bar pulse (zero floating hearts!)
    if (team === 'A') setPendingTapA((v) => v + tapPointsPerTap);
    else setPendingTapB((v) => v + tapPointsPerTap);

    setPulseTeam(team);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => setPulseTeam(null), 220);

    queueTapScoreFlush(team);
  };

  const displayTapA = (battle.hostA.tapScore ?? 0) + pendingTapA;
  const displayTapB = (battle.hostB.tapScore ?? 0) + pendingTapB;
  const displayGiftA =
    typeof battle.hostA.giftScore === 'number'
      ? battle.hostA.giftScore
      : Math.max(0, (battle.hostA.score || 0) - (battle.hostA.tapScore || 0));
  const displayGiftB =
    typeof battle.hostB.giftScore === 'number'
      ? battle.hostB.giftScore
      : Math.max(0, (battle.hostB.score || 0) - (battle.hostB.tapScore || 0));
  const displayScoreA = battle.hostA.score + pendingTapA;
  const displayScoreB = battle.hostB.score + pendingTapB;

  const totalScore = displayScoreA + displayScoreB;
  const pctA =
    totalScore <= 0
      ? 50
      : Math.max(14, Math.min(86, Math.round((displayScoreA / totalScore) * 100)));
  const pctB = 100 - pctA;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const hasGuests =
    !isWaitingOpenMatch &&
    (battle.mode === 'guest' ||
      battle.hostA.guests.length > 0 ||
      battle.hostB.guests.length > 0);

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
    <div className="relative flex-1 min-h-0 h-full flex flex-col gap-1.5 bg-[#050103] rounded-2xl px-1 pt-1 pb-1 overflow-hidden border border-[#FF1E56]/25">
      {/* 1. RED DRAGON vs BLUE DRAGON SCORE BAR + GOLDEN FLAMING CROWN & LAUREL WREATH (NO PK LOGO) */}
      <div className="relative z-20 pt-5 px-2">
        {/* Left Red/Pink Dragon SVG framing left cap */}
        <svg
          aria-hidden="true"
          viewBox="0 0 96 68"
          className="absolute -left-0.5 top-0 w-[68px] h-[48px] z-30 pointer-events-none drop-shadow-[0_0_12px_rgba(255,20,100,0.9)]"
        >
          <defs>
            <linearGradient id="redDragonBody" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#B8003C" />
              <stop offset="50%" stopColor="#FF1464" />
              <stop offset="100%" stopColor="#FF85B3" />
            </linearGradient>
            <linearGradient id="redDragonHighlight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFD1E1" />
              <stop offset="100%" stopColor="#FF1E56" />
            </linearGradient>
          </defs>
          {/* Sweeping mane spikes curving behind neck */}
          <path
            d="M16 64C6 52 5 35 14 23C10 29 10 38 14 45C12 31 19 18 32 11C26 17 24 23 26 28C32 14 44 7 58 6C51 11 47 16 47 21C54 14 62 12 68 14L63 23L77 25L68 31C72 34 74 37 74 40C68 41 61 40 55 37L61 45C54 45 48 42 44 37C35 37 26 42 22 50C20 55 19 60 22 65Z"
            fill="url(#redDragonBody)"
          />
          {/* Horns & jaw detail */}
          <path
            d="M44 10L62 2L56 14L67 13L57 22L48 18Z"
            fill="url(#redDragonHighlight)"
            opacity="0.9"
          />
          {/* Upper snout & fierce open jaw */}
          <path
            d="M52 20L76 22C82 23 86 27 86 31C80 31 74 30 68 29L60 32L72 36L77 41C68 43 57 42 49 36L42 28Z"
            fill="url(#redDragonHighlight)"
          />
          {/* Lower fangs */}
          <path d="M58 34L62 39L66 36L70 40L73 37" stroke="#FFE4EC" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          {/* Glowing eye */}
          <ellipse cx="63" cy="24.5" rx="3.4" ry="1.8" transform="rotate(-10 63 24.5)" fill="#FFFFFF" />
          <ellipse cx="63.5" cy="24.5" rx="1.6" ry="1.1" fill="#FF85B3" />
          {/* Neck ridge glow */}
          <path
            d="M17 58C13 44 18 30 31 23C40 19 48 21 55 24"
            stroke="#FF9EC2"
            strokeWidth="1.8"
            fill="none"
            opacity="0.8"
            strokeLinecap="round"
          />
        </svg>

        {/* Right Blue/Cyan Dragon SVG framing right cap */}
        <svg
          aria-hidden="true"
          viewBox="0 0 96 68"
          className="absolute -right-0.5 top-0 w-[68px] h-[48px] z-30 pointer-events-none scale-x-[-1] drop-shadow-[0_0_12px_rgba(0,180,255,0.9)]"
        >
          <defs>
            <linearGradient id="blueDragonBody" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#003EB8" />
              <stop offset="50%" stopColor="#009BFF" />
              <stop offset="100%" stopColor="#72F2FF" />
            </linearGradient>
            <linearGradient id="blueDragonHighlight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#D6FAFF" />
              <stop offset="100%" stopColor="#00B4FF" />
            </linearGradient>
          </defs>
          <path
            d="M16 64C6 52 5 35 14 23C10 29 10 38 14 45C12 31 19 18 32 11C26 17 24 23 26 28C32 14 44 7 58 6C51 11 47 16 47 21C54 14 62 12 68 14L63 23L77 25L68 31C72 34 74 37 74 40C68 41 61 40 55 37L61 45C54 45 48 42 44 37C35 37 26 42 22 50C20 55 19 60 22 65Z"
            fill="url(#blueDragonBody)"
          />
          <path
            d="M44 10L62 2L56 14L67 13L57 22L48 18Z"
            fill="url(#blueDragonHighlight)"
            opacity="0.9"
          />
          <path
            d="M52 20L76 22C82 23 86 27 86 31C80 31 74 30 68 29L60 32L72 36L77 41C68 43 57 42 49 36L42 28Z"
            fill="url(#blueDragonHighlight)"
          />
          <path d="M58 34L62 39L66 36L70 40L73 37" stroke="#E0FCFF" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <ellipse cx="63" cy="24.5" rx="3.4" ry="1.8" transform="rotate(-10 63 24.5)" fill="#FFFFFF" />
          <ellipse cx="63.5" cy="24.5" rx="1.6" ry="1.1" fill="#67E8F9" />
          <path
            d="M17 58C13 44 18 30 31 23C40 19 48 21 55 24"
            stroke="#9BEFFF"
            strokeWidth="1.8"
            fill="none"
            opacity="0.8"
            strokeLinecap="round"
          />
        </svg>

        {/* Horizontal glowing split score bar */}
        <div
          className={`relative h-8 rounded-full overflow-hidden bg-[#0a0407] flex border-2 transition-shadow duration-150 ${
            pulseTeam === 'A'
              ? 'border-[#FF7EB3] shadow-[0_0_26px_rgba(255,30,100,0.75)]'
              : pulseTeam === 'B'
              ? 'border-[#72F2FF] shadow-[0_0_26px_rgba(0,180,255,0.75)]'
              : 'border-white/75 shadow-[0_0_22px_rgba(255,30,100,0.35),0_0_22px_rgba(0,155,255,0.3)]'
          }`}
        >
          {/* Team A — Pink/Red Dragon Gradient */}
          <div
            className="h-full bg-gradient-to-r from-[#C80046] via-[#FF1464] to-[#FF75A8] transition-all duration-300 ease-out flex items-center pl-7 min-w-0"
            style={{ width: `${pctA}%` }}
          >
            <span className="text-[16px] font-black text-white font-mono tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] leading-none truncate">
              {displayScoreA.toLocaleString()}
            </span>
          </div>

          {/* Team B — Blue/Cyan Dragon Gradient */}
          <div
            className="h-full bg-gradient-to-l from-[#0044CC] via-[#009BFF] to-[#5CE1FF] transition-all duration-300 ease-out flex items-center justify-end pr-7 min-w-0"
            style={{ width: `${pctB}%` }}
          >
            <span className="text-[16px] font-black text-white font-mono tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] leading-none truncate">
              {displayScoreB.toLocaleString()}
            </span>
          </div>

          {/* Glowing white clash seam */}
          <div
            className="absolute top-0 bottom-0 w-7 -ml-3.5 bg-gradient-to-r from-transparent via-white/95 to-transparent transition-all duration-300 ease-out pointer-events-none"
            style={{ left: `${pctA}%` }}
          />
        </div>

        {/* Center Golden Flaming Crown & Laurel Wreath (NO PK logo!) */}
        <div
          aria-hidden="true"
          className="absolute left-1/2 -top-1.5 -translate-x-1/2 z-30 pointer-events-none flex items-center justify-center"
        >
          <svg
            width="92"
            height="64"
            viewBox="0 0 92 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-[0_0_12px_rgba(255,175,0,0.9)]"
          >
            <defs>
              <linearGradient id="flameWreath" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#FF5500" />
                <stop offset="55%" stopColor="#FFB800" />
                <stop offset="100%" stopColor="#FFF59D" />
              </linearGradient>
              <linearGradient id="royalCrown" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFF9C4" />
                <stop offset="45%" stopColor="#FFD54F" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>
            {/* Outer subtle fire glow arcs */}
            <path
              d="M27 52C14 44 12 24 26 12C20 22 21 36 31 46C34 49 38 51 42 52"
              stroke="#FF6D00"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.45"
            />
            <path
              d="M65 52C78 44 80 24 66 12C72 22 71 36 61 46C58 49 54 51 50 52"
              stroke="#FF6D00"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.45"
            />
            {/* Left flaming laurel leaves */}
            <path
              d="M42 54C26 52 16 39 18 22C21 16 25 11 29 9C24 17 24 28 29 37C33 44 38 49 44 52Z"
              fill="url(#flameWreath)"
            />
            <path d="M21 36L13 33L18 40Z" fill="#FFAB00" />
            <path d="M20 28L13 24L18 31Z" fill="#FFD54F" />
            <path d="M22 20L17 15L21 23Z" fill="#FFF176" />
            <path d="M27 45L19 46L25 49Z" fill="#FF6D00" />
            {/* Right flaming laurel leaves */}
            <path
              d="M50 54C66 52 76 39 74 22C71 16 67 11 63 9C68 17 68 28 63 37C59 44 54 49 48 52Z"
              fill="url(#flameWreath)"
            />
            <path d="M71 36L79 33L74 40Z" fill="#FFAB00" />
            <path d="M72 28L79 24L74 31Z" fill="#FFD54F" />
            <path d="M70 20L75 15L71 23Z" fill="#FFF176" />
            <path d="M65 45L73 46L67 49Z" fill="#FF6D00" />
            {/* Golden 3-pointed crown resting on top */}
            <path
              d="M32 23L29 10L39 15L46 4L53 15L63 10L60 23H32Z"
              fill="url(#royalCrown)"
              stroke="#B45309"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <circle cx="29" cy="9.5" r="1.8" fill="#FFFDE7" />
            <circle cx="46" cy="3.8" r="2.2" fill="#FFFDE7" />
            <circle cx="63" cy="9.5" r="1.8" fill="#FFFDE7" />
            <rect x="31.5" y="21.5" width="29" height="4" rx="2" fill="#F59E0B" stroke="#78350F" strokeWidth="0.7" />
            <polygon points="46,12 48.2,16 46,19.5 43.8,16" fill="#FF3D00" />
          </svg>
        </div>

        {/* Row beneath Dragon bar: WIN xN | 05:00 | WIN xN + compact controls */}
        <div className="mt-2 flex items-center justify-between gap-1 px-0.5">
          <div className="px-2.5 py-0.5 rounded-full bg-[#120408] border border-[#FF1E56]/80 inline-flex items-center gap-1 shadow-[0_0_10px_rgba(255,30,86,0.28)]">
            <span className="text-[11px] font-black italic text-[#FFE047] tracking-wide">
              WIN
            </span>
            <span className="text-[11px] font-extrabold text-white tabular-nums">
              ×{battle.hostA.winStreak ?? 0}
            </span>
          </div>

          <div
            className={`px-3.5 py-0.5 rounded-full bg-[#120306] border inline-flex items-center gap-1.5 shadow-[0_0_14px_rgba(255,30,100,0.3)] ${
              remainingSec <= 15 && battle.status === 'active'
                ? 'border-[#FF3B5C] text-[#FF6B81] animate-pulse'
                : 'border-[#FF2B6B]/85 text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-white/90" />
            <span className="text-xs font-extrabold font-mono tabular-nums tracking-wider">
              {isWaitingOpenMatch
                ? 'WAIT'
                : battle.status === 'countdown'
                ? 'READY'
                : formatTimer(remainingSec)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <div className="px-2.5 py-0.5 rounded-full bg-[#041422] border border-[#00A8FF]/80 inline-flex items-center gap-1 shadow-[0_0_10px_rgba(0,168,255,0.28)]">
              <span className="text-[11px] font-black italic text-[#FFE047] tracking-wide">
                WIN
              </span>
              <span className="text-[11px] font-extrabold text-white tabular-nums">
                ×{battle.hostB.winStreak ?? 0}
              </span>
            </div>
            {canSeeSwitchSide && (
              <button
                type="button"
                onClick={() => setSwitchModalOpen(true)}
                aria-label="Switch Side"
                title={
                  switchLocked
                    ? 'Switch Side locked by host'
                    : 'Switch Side'
                }
                className={`w-6 h-6 rounded-full border flex items-center justify-center ${
                  switchLocked
                    ? 'bg-zinc-900/90 border-zinc-600 text-zinc-400'
                    : 'bg-[#081b2a] border-[#38BDF8]/70 text-[#7DD3FC]'
                }`}
              >
                {switchLocked ? (
                  <Lock className="w-2.5 h-2.5" />
                ) : (
                  <ArrowLeftRight className="w-3 h-3" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onReportBattle}
              aria-label="Report PK Battle"
              className="w-6 h-6 rounded-full bg-black/75 border border-white/15 flex items-center justify-center text-red-300"
            >
              <Flag className="w-2.5 h-2.5" />
            </button>
            {(isHost || amMatchOwner) && (
              <button
                type="button"
                onClick={isWaitingOpenMatch && onCancelOpenMatch ? onCancelOpenMatch : onEndBattle}
                aria-label={isWaitingOpenMatch ? 'Cancel PK Match' : 'End PK Battle'}
                className="w-6 h-6 rounded-full bg-[#E50914] border border-white/25 flex items-center justify-center text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. TWO SIDE-BY-SIDE LIVE VIDEO FEEDS (ENLARGED + FULL-PANEL DOUBLE-TAP SCORING, NO HEART BUTTON/ANIMATIONS) */}
      <div className="relative flex-1 min-h-0 grid grid-cols-2 gap-1.5">
        {(['A', 'B'] as const).map((side) => {
          const team = side === 'A' ? battle.hostA : battle.hostB;
          const isEmptyWaitingSlot = side === 'B' && isWaitingOpenMatch;
          const isLocalSide =
            !isEmptyWaitingSlot && (side === 'A' ? amStreamA : !amStreamA);
          const showCamOffPlaceholder = isLocalSide && !cameraOn;
          const teamTapScore = side === 'A' ? displayTapA : displayTapB;
          const teamGiftScore = side === 'A' ? displayGiftA : displayGiftB;
          const isPulsing = pulseTeam === side;

          if (isEmptyWaitingSlot) {
            return (
              <div
                key={side}
                className="relative h-full min-h-[260px] rounded-xl overflow-hidden bg-gradient-to-b from-[#06182a] via-[#040d18] to-[#02050a] border-2 border-[#009BFF]/75 flex flex-col items-center justify-center p-4 text-center gap-3"
              >
                <div className="w-16 h-16 rounded-full bg-[#009BFF]/15 border-2 border-dashed border-[#38BDF8]/80 flex items-center justify-center animate-pulse">
                  <Swords className="w-8 h-8 text-[#7DD3FC]" />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-display font-extrabold text-white">
                    Waiting for Opponent...
                  </div>
                  <div className="text-[10px] text-[#7DD3FC]/90 leading-snug">
                    {battle.mode.toUpperCase()} · {Math.round(battle.durationSeconds / 60)} min
                  </div>
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[9px] font-bold text-zinc-200 mt-1">
                    {battle.visibility === 'private' ? (
                      <>
                        <EyeOff className="w-2.5 h-2.5 text-amber-300" />
                        <span>Private Match</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-2.5 h-2.5 text-emerald-300" />
                        <span>Public Match</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-[9px] text-zinc-400 max-w-[150px] leading-relaxed">
                  You are Team A. Another live host must join to start the battle.
                </div>
                {amMatchOwner && onCancelOpenMatch && (
                  <button
                    type="button"
                    onClick={() => void onCancelOpenMatch()}
                    className="px-3.5 py-1.5 rounded-full bg-white/10 border border-red-400/55 text-[10px] font-bold text-red-200"
                  >
                    Cancel Match
                  </button>
                )}
              </div>
            );
          }

          return (
            <div
              key={side}
              onPointerUp={(e) => handleVideoPointerUp(side, e)}
              onDoubleClick={(e) => e.preventDefault()}
              className={`relative h-full min-h-[260px] rounded-xl overflow-hidden bg-[#121113] border-2 select-none touch-manipulation cursor-pointer transition-shadow duration-150 ${
                side === 'A'
                  ? isPulsing
                    ? 'border-[#FF85B3] shadow-[inset_0_0_36px_rgba(255,30,100,0.48),0_0_16px_rgba(255,30,100,0.6)]'
                    : 'border-[#FF1E56]/90 shadow-[inset_0_0_24px_rgba(255,30,86,0.18)]'
                  : isPulsing
                  ? 'border-[#72F2FF] shadow-[inset_0_0_36px_rgba(0,180,255,0.48),0_0_16px_rgba(0,180,255,0.6)]'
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

              {/* Compact Score Split Indicator + Gift Button (NO Heart / Like Button!) */}
              <div className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-between gap-1 z-10">
                <div
                  className={`px-1.5 py-0.5 rounded-full bg-black/70 border inline-flex items-center gap-1.5 text-[8px] font-bold tabular-nums pointer-events-none ${
                    side === 'A'
                      ? 'border-[#FF2B6B]/55 text-[#FFD1E1]'
                      : 'border-[#0EA5E9]/55 text-[#D6FAFF]'
                  }`}
                >
                  <span title="Gift score">G:{teamGiftScore.toLocaleString()}</span>
                  <span className="text-white/40">·</span>
                  <span title="Tap score">T:{teamTapScore.toLocaleString()}</span>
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
              <span>{Math.round(battle.durationSeconds / 60)}:00 Battle</span>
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
      <div className="relative z-20 rounded-full bg-gradient-to-r from-[#28060e] via-[#100306] to-[#041829] border border-[#FF1E56]/70 px-2.5 py-2 flex items-center justify-between gap-1 shadow-[0_0_20px_rgba(255,30,86,0.2)]">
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
            <span className="block w-3 h-[2px] rounded-full bg-[#009BFF]" />
            <span className="block w-2 h-[2px] rounded-full bg-[#009BFF]/75" />
          </div>
        </div>

        {/* Team B Top 3 Gifters */}
        <div className="flex items-center gap-1.5">
          {([1, 2, 3] as const).map((rank) =>
            renderTopGifterSlot(battle.hostB.topContributors[rank - 1], rank, 'B')
          )}
        </div>
      </div>

      {/* Conditional Multi-Guest Strip */}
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

      {/* Switch Side Confirmation Popup (with Host Lock/Unlock toggle) */}
      {switchModalOpen && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-[300px] rounded-2xl bg-[#12040a] border border-[#38BDF8]/65 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
                <ArrowLeftRight className="w-4 h-4 text-[#38BDF8]" />
                <span>Switch Side</span>
              </div>
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-[11px] text-zinc-300 leading-relaxed">
              {switchLocked ? (
                <>
                  Switching sides is <strong className="text-amber-300">locked</strong> during an active match unless the match host enables it.
                </>
              ) : (
                <>
                  Move from <strong className={currentParticipantTeam === 'A' ? 'text-[#FF75A8]' : 'text-[#72F2FF]'}>Team {currentParticipantTeam}</strong> to{' '}
                  <strong className={currentParticipantTeam === 'A' ? 'text-[#72F2FF]' : 'text-[#FF75A8]'}>
                    Team {currentParticipantTeam === 'A' ? 'B' : 'A'}
                  </strong>
                  ? Team scores stay tied safely to each team.
                </>
              )}
            </p>

            {amMatchOwner && onToggleAllowSwitchSide && (
              <button
                type="button"
                disabled={switchBusy}
                onClick={async () => {
                  setSwitchBusy(true);
                  await onToggleAllowSwitchSide(!battle.allowSwitchSide);
                  setSwitchBusy(false);
                }}
                className="w-full min-h-[34px] rounded-xl bg-white/5 border border-white/15 px-3 flex items-center justify-between text-[11px] font-semibold text-white"
              >
                <span className="inline-flex items-center gap-1.5">
                  {battle.allowSwitchSide ? (
                    <Unlock className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                  )}
                  <span>Allow Switch Side</span>
                </span>
                <span
                  className={`text-[10px] font-bold ${
                    battle.allowSwitchSide ? 'text-emerald-300' : 'text-zinc-400'
                  }`}
                >
                  {battle.allowSwitchSide ? 'ON' : 'OFF'}
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSwitchModalOpen(false)}
                className="min-h-[36px] rounded-xl bg-white/10 text-[11px] font-bold text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={switchLocked || switchBusy || !onSwitchSide}
                onClick={async () => {
                  if (!onSwitchSide) return;
                  setSwitchBusy(true);
                  await onSwitchSide();
                  setSwitchBusy(false);
                  setSwitchModalOpen(false);
                }}
                className="min-h-[36px] rounded-xl bg-gradient-to-r from-[#0077FF] to-[#38BDF8] text-[11px] font-extrabold text-white disabled:opacity-40"
              >
                {switchBusy ? 'Switching...' : 'Confirm Swap'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
