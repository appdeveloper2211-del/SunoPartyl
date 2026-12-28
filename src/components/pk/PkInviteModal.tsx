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
} from 'lucide-react';
import type {
  PkBattleMode,
  PkBattleRecord,
  PkOpponentCandidate,
  PkSettings,
} from '../../types';
import { DEFAULT_AVATAR_SVG } from '../../data/mockData';

interface PkInviteSheetProps {
  opponents: PkOpponentCandidate[];
  loading: boolean;
  pendingBattle: PkBattleRecord | null;
  settings: PkSettings | null;
  onSearch: (q: string) => void;
  onSendInvite: (opponentStreamId: string, mode: PkBattleMode, durationSeconds: number) => Promise<void>;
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
  { id: 'friendly', label: 'Friendly PK', desc: 'Casual battle fun', icon: Handshake },
  { id: 'timed', label: 'Timed PK', desc: 'Fast score sprint', icon: Timer },
  { id: 'guest', label: 'Guest PK', desc: 'Up to 4 guests/team', icon: Users },
];

export const PkInviteSheet: React.FC<PkInviteSheetProps> = ({
  opponents,
  loading,
  pendingBattle,
  settings,
  onSearch,
  onSendInvite,
  onCancelInvite,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<PkBattleMode>('1v1');
  const durations =
    settings?.allowedDurations && settings.allowedDurations.length > 0
      ? settings.allowedDurations
      : [60, 120, 180, 300];
  const [duration, setDuration] = useState<number>(
    settings?.defaultDurationSeconds || durations[0] || 180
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

  return (
    <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col justify-end">
      <div className="max-h-[84%] rounded-t-3xl bg-[#070716]/98 border-t border-purple-400/50 shadow-[0_-12px_40px_rgba(168,85,247,0.28)] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white">
              <Swords className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-bold text-white">PK Battle Arena</h2>
              <p className="text-[10px] text-cyan-200/80">
                Invite another live host · {settings?.giftPointMultiplier || 1}× gift scoring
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

        {/* Pending outgoing invite banner */}
        {pendingBattle && pendingBattle.status === 'pending' && (
          <div className="rounded-2xl p-3 bg-gradient-to-r from-blue-950/90 to-purple-950/90 border border-cyan-400/50 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={pendingBattle.hostB.hostAvatar || DEFAULT_AVATAR_SVG}
                alt={pendingBattle.hostB.hostName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border-2 border-purple-400"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  Waiting for {pendingBattle.hostB.hostName}
                </div>
                <div className="text-[10px] text-cyan-200 tabular-nums">
                  {pendingBattle.mode.toUpperCase()} · {pendingBattle.durationSeconds}s · expires in {remainingSec}s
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
                  className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all ${
                    active
                      ? 'bg-gradient-to-r from-blue-600/35 to-purple-600/35 border-cyan-400 text-white'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-zinc-400'}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight truncate">{opt.label}</div>
                    <div className="text-[10px] text-zinc-400 truncate">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Duration Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-300">
            <Clock className="w-3.5 h-3.5 text-cyan-300" />
            <span>Battle Duration</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {durations.map((sec) => {
              const active = duration === sec;
              const label = sec >= 60 ? `${Math.round(sec / 60)} min` : `${sec}s`;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDuration(sec)}
                  className={`px-3 min-h-[34px] rounded-lg text-[11px] font-bold border tabular-nums transition-colors ${
                    active
                      ? 'bg-blue-500 border-cyan-300 text-white'
                      : 'bg-white/5 border-white/10 text-zinc-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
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
              className="w-full h-10 rounded-xl bg-white/5 border border-white/15 pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="button"
            onClick={() => onSearch(query)}
            aria-label="Refresh Live Hosts"
            className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-cyan-200 hover:bg-white/15"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Opponent List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-0.5 no-scrollbar min-h-[120px]">
          {settings && !settings.pkEnabled ? (
            <div className="py-8 text-center text-xs text-amber-200">
              PK Battles are currently paused by the administrator.
            </div>
          ) : loading && opponents.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-400">
              Searching active live broadcasts...
            </div>
          ) : opponents.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <div className="text-xs font-semibold text-zinc-300">No live opponents available right now</div>
              <div className="text-[11px] text-zinc-500">
                Another host must be live to receive a PK invitation.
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
                    className="w-10 h-10 rounded-full object-cover border border-purple-400/70 shrink-0"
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
                  disabled={opp.busyInPk || Boolean(pendingBattle) || busyId === opp.streamId}
                  onClick={async () => {
                    setBusyId(opp.streamId);
                    await onSendInvite(opp.streamId, mode, duration);
                    setBusyId(null);
                  }}
                  className="px-3.5 min-h-[36px] rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 text-[11px] font-bold text-white whitespace-nowrap shrink-0 disabled:opacity-40"
                >
                  {opp.busyInPk ? 'In PK' : busyId === opp.streamId ? 'Sending...' : 'Invite'}
                </button>
              </div>
            ))
          )}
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
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0C1232] to-[#1A0930] border border-cyan-400/60 shadow-[0_0_50px_rgba(168,85,247,0.45)] p-5 text-center space-y-4">
        <div className="text-[11px] font-bold tracking-[0.2em] text-cyan-300 uppercase">
          PK Battle Invitation
        </div>

        <div className="relative w-20 h-20 mx-auto">
          <div className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 blur-md opacity-70" />
          <img
            src={battle.hostA.hostAvatar || DEFAULT_AVATAR_SVG}
            alt={battle.hostA.hostName}
            referrerPolicy="no-referrer"
            className="relative w-20 h-20 rounded-full object-cover border-2 border-cyan-300"
          />
          <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 border-2 border-[#0C1232] flex items-center justify-center text-white">
            <Swords className="w-4 h-4" />
          </div>
        </div>

        <div className="space-y-1">
          <h3 className="text-base font-display font-extrabold text-white">
            {battle.hostA.hostName}
          </h3>
          <p className="text-xs text-zinc-300">
            challenged you to a <span className="text-cyan-300 font-bold">{battle.mode.toUpperCase()}</span> PK Battle
          </p>
          <p className="text-[11px] text-purple-200 tabular-nums">
            Duration: {Math.round(battle.durationSeconds / 60) >= 1 ? `${Math.round(battle.durationSeconds / 60)} min` : `${battle.durationSeconds}s`} · Expires in {left}s
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onReject}
            className="min-h-[44px] rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-zinc-200 hover:bg-white/15 disabled:opacity-50"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onAccept}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600 text-xs font-extrabold text-white shadow-[0_0_24px_rgba(56,189,248,0.4)] inline-flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>Accept PK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
