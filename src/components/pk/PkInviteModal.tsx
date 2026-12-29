import React, { useEffect, useState } from 'react';
import {
  Search,
  Swords,
  Users,
  Clock,
  X,
  Check,
  RefreshCw,
  Handshake,
  Timer,
  Shuffle,
  Play,
  Globe,
  EyeOff,
  Lock,
  Unlock,
} from 'lucide-react';
import type {
  PkBattleMode,
  PkBattleRecord,
  PkOpponentCandidate,
  PkSettings,
} from '../../types';
import { DEFAULT_AVATAR_SVG } from '../../data/mockData';

interface PkInviteSheetProps {
  currentUserId: string;
  opponents: PkOpponentCandidate[];
  openMatches: PkBattleRecord[];
  loading: boolean;
  pendingBattle: PkBattleRecord | null;
  settings: PkSettings | null;
  onSearch: (q: string) => void;
  onSendInvite: (
    opponentStreamId: string,
    mode: PkBattleMode,
    durationSeconds: number,
    visibility: 'public' | 'private',
    allowSwitchSide: boolean
  ) => Promise<void>;
  onStartOpenMatch: (
    mode: PkBattleMode,
    durationSeconds: number,
    visibility: 'public' | 'private',
    allowSwitchSide: boolean
  ) => Promise<void>;
  onJoinOpenMatch: (battleId: string) => Promise<void>;
  onRandomMatch: (
    mode: PkBattleMode,
    durationSeconds: number,
    allowSwitchSide: boolean
  ) => Promise<void>;
  onCancelInvite: (battleId: string) => Promise<void>;
  onClose: () => void;
}

const MODE_OPTIONS: Array<{
  id: PkBattleMode;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: '1v1', label: '1 vs 1 PK', desc: 'Classic head-to-head', icon: Swords },
  { id: 'guest', label: 'Guest PK', desc: 'Up to 4 guests/team', icon: Users },
  { id: 'friendly', label: 'Friendly PK', desc: 'Casual battle fun', icon: Handshake },
  { id: 'timed', label: 'Timed PK', desc: 'Fast score sprint', icon: Timer },
];

export const PkInviteSheet: React.FC<PkInviteSheetProps> = ({
  currentUserId,
  opponents,
  openMatches,
  loading,
  pendingBattle,
  settings,
  onSearch,
  onSendInvite,
  onStartOpenMatch,
  onJoinOpenMatch,
  onRandomMatch,
  onCancelInvite,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<PkBattleMode>('1v1');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [allowSwitchSide, setAllowSwitchSide] = useState(false);

  const durations =
    settings?.allowedDurations && settings.allowedDurations.length > 0
      ? settings.allowedDurations
      : [180, 300, 600];
  const [duration, setDuration] = useState<number>(
    settings?.defaultDurationSeconds || 300
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!pendingBattle?.inviteExpiresAt) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.ceil((pendingBattle.inviteExpiresAt! - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [pendingBattle?.inviteExpiresAt]);

  const pkDisabled = Boolean(settings && !settings.pkEnabled);
  const hasPending = Boolean(pendingBattle && pendingBattle.status === 'pending');

  return (
    <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col justify-end">
      <div className="max-h-[88%] rounded-t-3xl bg-[#110409]/98 border-t border-[#F5B82E]/55 shadow-[0_-12px_40px_rgba(229,9,20,0.3)] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl vm-gloss-red border border-[#F5B82E]/50 flex items-center justify-center text-[#FFE07D]">
              <Swords className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-bold text-white">PK Battle Arena</h2>
              <p className="text-[10px] text-[#FFE07D]/85">
                Double-tap video (+{settings?.tapPointsPerDoubleTap || 1}) · {settings?.giftPointMultiplier || 1}× gifts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PK Setup"
            className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pending outgoing invite or waiting open match banner */}
        {pendingBattle && pendingBattle.status === 'pending' && (
          <div className="rounded-2xl p-3 bg-gradient-to-r from-[#2c070f] to-[#081b2a] border border-[#F5B82E]/55 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {pendingBattle.openMatch ? (
                <div className="w-10 h-10 rounded-full bg-[#009BFF]/20 border-2 border-[#38BDF8] flex items-center justify-center text-[#7DD3FC] shrink-0">
                  <Swords className="w-5 h-5" />
                </div>
              ) : (
                <img
                  src={pendingBattle.hostB.hostAvatar || DEFAULT_AVATAR_SVG}
                  alt={pendingBattle.hostB.hostName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border-2 border-[#F5B82E] shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {pendingBattle.openMatch
                    ? 'Waiting for an opponent to join...'
                    : `Waiting for ${pendingBattle.hostB.hostName}`}
                </div>
                <div className="text-[10px] text-[#FFE07D] tabular-nums">
                  {pendingBattle.mode.toUpperCase()} · {Math.round(pendingBattle.durationSeconds / 60)} min
                  {pendingBattle.inviteExpiresAt ? ` · expires in ${remainingSec}s` : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                setBusyId(pendingBattle.id);
                await onCancelInvite(pendingBattle.id);
                setBusyId(null);
              }}
              disabled={busyId === pendingBattle.id}
              className="px-3 min-h-[36px] rounded-xl bg-white/10 border border-red-400/50 text-[11px] font-bold text-red-200 shrink-0 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Quick Actions: Start Open PK Match & Random Opponent */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={pkDisabled || hasPending || busyId === 'open-match'}
            onClick={async () => {
              setBusyId('open-match');
              await onStartOpenMatch(mode, duration, visibility, allowSwitchSide);
              setBusyId(null);
            }}
            className="min-h-[40px] rounded-xl vm-gloss-red border border-[#FFE07D]/45 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{busyId === 'open-match' ? 'Starting...' : 'Start PK Match'}</span>
          </button>
          <button
            type="button"
            disabled={pkDisabled || hasPending || busyId === 'random-match'}
            onClick={async () => {
              setBusyId('random-match');
              await onRandomMatch(mode, duration, allowSwitchSide);
              setBusyId(null);
            }}
            className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#005EFF] to-[#00A8FF] border border-[#7DD3FC]/55 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{busyId === 'random-match' ? 'Matching...' : 'Random Opponent'}</span>
          </button>
        </div>

        {/* Battle Mode Selector */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-zinc-300">Battle Mode</div>
          <div className="grid grid-cols-2 gap-2">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-all ${
                    active
                      ? 'bg-gradient-to-r from-[#4b081b] to-[#0b2336] border-[#F5B82E] text-white'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FFE07D]' : 'text-zinc-400'}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight truncate">{opt.label}</div>
                    <div className="text-[9px] text-zinc-400 truncate">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration + Visibility + Switch Side Rules */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-zinc-300">
              <Clock className="w-3 h-3 text-[#F5B82E]" />
              <span>Duration</span>
            </div>
            <div className="flex items-center gap-1">
              {durations.map((sec) => {
                const active = duration === sec;
                const label = sec >= 60 ? `${Math.round(sec / 60)}m` : `${sec}s`;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDuration(sec)}
                    className={`px-2.5 min-h-[30px] rounded-lg text-[11px] font-bold border tabular-nums transition-colors ${
                      active
                        ? 'vm-gloss-red border-[#FFE07D]/60 text-white'
                        : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-end gap-1.5">
            <button
              type="button"
              onClick={() => setVisibility((v) => (v === 'public' ? 'private' : 'public'))}
              className={`px-2.5 min-h-[30px] rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 ${
                visibility === 'public'
                  ? 'bg-emerald-950/60 border-emerald-400/55 text-emerald-200'
                  : 'bg-amber-950/60 border-amber-400/55 text-amber-200'
              }`}
            >
              {visibility === 'public' ? (
                <>
                  <Globe className="w-3 h-3" />
                  <span>Public</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3 h-3" />
                  <span>Private</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAllowSwitchSide((s) => !s)}
              title="Allow participants to switch sides during active match (OFF by default)"
              className={`px-2.5 min-h-[30px] rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 ${
                allowSwitchSide
                  ? 'bg-sky-950/70 border-[#38BDF8] text-[#7DD3FC]'
                  : 'bg-white/5 border-white/15 text-zinc-400'
              }`}
            >
              {allowSwitchSide ? (
                <Unlock className="w-3 h-3" />
              ) : (
                <Lock className="w-3 h-3" />
              )}
              <span>Switch {allowSwitchSide ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Search Live Users */}
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                onSearch(e.target.value);
              }}
              placeholder="Search live hosts..."
              className="w-full h-9 rounded-xl bg-white/5 border border-white/15 pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#F5B82E]"
            />
          </div>
          <button
            type="button"
            onClick={() => onSearch(query)}
            aria-label="Refresh Live Hosts"
            className="w-9 h-9 rounded-xl bg-white/10 border border-[#F5B82E]/35 flex items-center justify-center text-[#FFE07D] hover:bg-white/15"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Scrollable Open Matches + Live Opponents List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 no-scrollbar min-h-[120px]">
          {openMatches.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7DD3FC]">
                Open PK Matches Waiting
              </div>
              {openMatches.map((m) => {
                const isOwnMatch =
                  m.hostA.hostUid === currentUserId || m.createdByUid === currentUserId;
                return (
                  <div
                    key={m.id}
                    className="p-2.5 rounded-2xl bg-[#071a2b]/80 border border-[#009BFF]/55 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={m.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
                        alt={m.hostA.hostName}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-[#38BDF8] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {m.hostA.hostName}
                          {isOwnMatch ? ' (You)' : ''}
                        </div>
                        <div className="text-[10px] text-[#7DD3FC] truncate">
                          {m.mode.toUpperCase()} · {Math.round(m.durationSeconds / 60)} min · Public
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isOwnMatch || hasPending || busyId === m.id}
                      onClick={async () => {
                        setBusyId(m.id);
                        await onJoinOpenMatch(m.id);
                        setBusyId(null);
                      }}
                      className="px-3 min-h-[34px] rounded-xl bg-gradient-to-r from-[#0077FF] to-[#38BDF8] text-[11px] font-extrabold text-white whitespace-nowrap shrink-0 disabled:opacity-40"
                    >
                      {isOwnMatch ? 'Waiting...' : busyId === m.id ? 'Joining...' : 'Join'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Live Hosts to Invite
            </div>
            {pkDisabled ? (
              <div className="py-6 text-center text-xs text-amber-200">
                PK Battles are currently paused by the administrator.
              </div>
            ) : loading && opponents.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-400">
                Searching active live broadcasts...
              </div>
            ) : opponents.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <div className="text-xs font-semibold text-zinc-300">No live opponents available right now</div>
                <div className="text-[11px] text-zinc-500">
                  Start an open PK match above to wait for another host.
                </div>
              </div>
            ) : (
              opponents.map((opp) => (
                <div
                  key={opp.streamId}
                  className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={opp.hostAvatar || DEFAULT_AVATAR_SVG}
                      alt={opp.hostName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-[#F5B82E]/70 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{opp.hostName}</div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {opp.title} · {opp.viewers} watching
                        {opp.guestsCount > 0 ? ` · ${opp.guestsCount} guests` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={opp.busyInPk || hasPending || busyId === opp.streamId}
                    onClick={async () => {
                      setBusyId(opp.streamId);
                      await onSendInvite(
                        opp.streamId,
                        mode,
                        duration,
                        visibility,
                        allowSwitchSide
                      );
                      setBusyId(null);
                    }}
                    className="px-3.5 min-h-[36px] rounded-xl vm-gloss-red border border-[#FFE07D]/35 text-[11px] font-bold text-white whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    {opp.busyInPk ? 'In PK' : busyId === opp.streamId ? 'Sending...' : 'Invite'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface PkIncomingInvitePopupProps {
  battle: PkBattleRecord;
  busy: boolean;
  onAccept: () => void;
  onReject: () => void;
}

export const PkIncomingInvitePopup: React.FC<PkIncomingInvitePopupProps> = ({
  battle,
  busy,
  onAccept,
  onReject,
}) => {
  const [left, setLeft] = useState(60);

  useEffect(() => {
    if (!battle.inviteExpiresAt) return;
    const update = () => {
      setLeft(Math.max(0, Math.ceil((battle.inviteExpiresAt! - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [battle.inviteExpiresAt]);

  return (
    <div className="absolute inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-5">
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#23060c] to-[#0e0306] border border-[#F5B82E]/70 shadow-[0_0_50px_rgba(229,9,20,0.45)] p-5 text-center space-y-4">
        <div className="text-[11px] font-bold tracking-[0.2em] text-[#FFE07D] uppercase">
          PK Battle Invitation
        </div>

        <div className="relative w-20 h-20 mx-auto">
          <div className="absolute inset-0 rounded-full bg-gradient-to-r from-[#FF1464] to-[#009BFF] blur-md opacity-70" />
          <img
            src={battle.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
            alt={battle.hostA.hostName}
            referrerPolicy="no-referrer"
            className="relative w-20 h-20 rounded-full object-cover border-2 border-[#FFE07D]"
          />
          <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full vm-gloss-red border-2 border-[#120307] flex items-center justify-center text-[#FFE07D]">
            <Swords className="w-4 h-4" />
          </div>
        </div>

        <div className="space-y-1">
          <h3 className="text-base font-display font-extrabold text-white">
            {battle.hostA.hostName}
          </h3>
          <p className="text-xs text-zinc-300">
            challenged you to a <span className="text-[#FFE07D] font-bold">{battle.mode.toUpperCase()}</span> PK Battle
          </p>
          <p className="text-[11px] text-[#FF6B77] tabular-nums">
            Duration: {Math.round(battle.durationSeconds / 60) >= 1 ? `${Math.round(battle.durationSeconds / 60)} min` : `${battle.durationSeconds}s`} · Expires in {left}s
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onReject}
            className="min-h-[44px] rounded-xl vm-gloss-dark-btn text-xs font-bold text-zinc-200 disabled:opacity-50"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onAccept}
            className="min-h-[44px] rounded-xl vm-gloss-gold text-xs font-extrabold text-[#1A0904] shadow-[0_0_24px_rgba(245,184,46,0.45)] inline-flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>Accept PK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
