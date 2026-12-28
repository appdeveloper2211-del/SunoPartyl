import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Swords,
  Sparkles,
  Flag,
  SlidersHorizontal,
  History,
  RefreshCw,
  Check,
  Plus,
  Shield,
  Square,
} from 'lucide-react';
import type {
  ArFilterCategory,
  ArFilterItem,
  ArFilterOverlayType,
  PkAdminOverviewData,
  PkSettings,
} from '../types';
import { AR_FILTER_CATEGORIES } from '../data/arFilters';
import {
  createAdminFilterApi,
  endAdminPkBattleApi,
  fetchAdminPkOverviewApi,
  resolveAdminPkReportApi,
  updateAdminFilterApi,
  updateAdminPkSettingsApi,
} from '../services/permissionsApi';

interface PkAdminPanelProps {
  onClose: () => void;
}

type AdminTab = 'overview' | 'battles' | 'history' | 'reports' | 'settings' | 'filters';

export const PkAdminPanel: React.FC<PkAdminPanelProps> = ({ onClose }) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<PkAdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [draftSettings, setDraftSettings] = useState<PkSettings | null>(null);
  const [durationsInput, setDurationsInput] = useState('180, 300, 600');
  const [filterCatFilter, setFilterCatFilter] = useState<'All' | ArFilterCategory>('All');
  const [showAddFilter, setShowAddFilter] = useState(false);
  const [newFilterName, setNewFilterName] = useState('');
  const [newFilterCategory, setNewFilterCategory] = useState<ArFilterCategory>('Fantasy');
  const [newFilterOverlay, setNewFilterOverlay] = useState<ArFilterOverlayType>('magic_sparkles');
  const [newFilterDesc, setNewFilterDesc] = useState('');
  const [newFilterPremium, setNewFilterPremium] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchAdminPkOverviewApi();
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error || 'Super Admin access required.');
      return;
    }
    setData(res.data);
    setDraftSettings(res.data.settings);
    setDurationsInput((res.data.settings.allowedDurations || [180, 300, 600]).join(', '));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleEndBattle = async (battleId: string) => {
    setBusyId(battleId);
    const res = await endAdminPkBattleApi(battleId);
    setBusyId(null);
    if (!res.ok) {
      notify(res.error || 'Could not end battle');
      return;
    }
    notify('Battle ended by admin');
    await load();
  };

  const handleResolveReport = async (reportId: string, status: 'reviewed' | 'dismissed') => {
    setBusyId(reportId);
    const res = await resolveAdminPkReportApi(reportId, status);
    setBusyId(null);
    if (!res.ok) {
      notify(res.error || 'Could not update report');
      return;
    }
    notify(`Report marked ${status}`);
    await load();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftSettings) return;
    const parsedDurations = durationsInput
      .split(',')
      .map((s) => Math.round(Number(s.trim())))
      .filter((n) => Number.isFinite(n) && n >= 30 && n <= 3600);
    setBusyId('settings');
    const res = await updateAdminPkSettingsApi({
      pkEnabled: draftSettings.pkEnabled,
      defaultDurationSeconds: Math.max(30, Number(draftSettings.defaultDurationSeconds || 300)),
      allowedDurations: parsedDurations.length > 0 ? parsedDurations : [180, 300, 600],
      giftPointMultiplier: Math.max(0.1, Number(draftSettings.giftPointMultiplier || 1)),
      maxGuestsPerTeam: Math.min(4, Math.max(1, Number(draftSettings.maxGuestsPerTeam || 4))),
    });
    setBusyId(null);
    if (!res.ok) {
      notify(res.error || 'Failed to save PK settings');
      return;
    }
    notify('PK settings saved');
    await load();
  };

  const handleToggleFilter = async (
    item: ArFilterItem,
    field: 'enabled' | 'isPremium'
  ) => {
    setBusyId(item.id);
    const res = await updateAdminFilterApi(item.id, {
      [field]: !item[field],
    });
    setBusyId(null);
    if (!res.ok) {
      notify(res.error || 'Failed to update filter');
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            filters: prev.filters.map((f) => (f.id === item.id && res.filter ? res.filter : f)),
            metrics: {
              ...prev.metrics,
              enabledFilters: prev.filters.reduce((sum, f) => {
                const eff = f.id === item.id && res.filter ? res.filter : f;
                return sum + (eff.enabled ? 1 : 0);
              }, 0),
            },
          }
        : prev
    );
    notify(`${item.name} ${field === 'enabled' ? (!item.enabled ? 'enabled' : 'disabled') : 'updated'}`);
  };

  const handleCreateFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFilterName.trim()) return;
    setBusyId('new-filter');
    const res = await createAdminFilterApi({
      name: newFilterName.trim(),
      category: newFilterCategory,
      overlayType: newFilterOverlay,
      description: newFilterDesc.trim() || `${newFilterCategory} AR effect`,
      isPremium: newFilterPremium,
      accentFrom: '#3B82F6',
      accentTo: '#A855F7',
    });
    setBusyId(null);
    if (!res.ok) {
      notify(res.error || 'Could not create filter');
      return;
    }
    setNewFilterName('');
    setNewFilterDesc('');
    setNewFilterPremium(false);
    setShowAddFilter(false);
    notify('Filter added to catalog');
    await load();
  };

  const visibleFilters = (data?.filters || []).filter(
    (f) => filterCatFilter === 'All' || f.category === filterCatFilter
  );

  const tabs: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Shield },
    { id: 'battles', label: 'Active', icon: Swords },
    { id: 'history', label: 'History', icon: History },
    { id: 'reports', label: 'Reports', icon: Flag },
    { id: 'settings', label: 'Rules', icon: SlidersHorizontal },
    { id: 'filters', label: 'Filters', icon: Sparkles },
  ];

  return (
    <div className="fixed inset-0 z-[70] bg-[#070611] text-white flex flex-col">
      {/* Header */}
      <header className="px-4 py-3 border-b border-purple-500/30 bg-gradient-to-r from-[#0e1026] to-[#190c2b] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shrink-0">
            <Swords className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-display font-bold truncate">
              Sunoparty Admin: PK & AR Filters
            </h1>
            <p className="text-[10px] text-purple-200/75 truncate">
              Server-authoritative battle rules, reports, and live filter catalog
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh Admin Data"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Panel"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav className="px-2 py-2 border-b border-white/10 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 h-9 rounded-full text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-[0_0_16px_rgba(99,102,241,0.45)]'
                  : 'bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.id === 'reports' && (data?.metrics.openReports || 0) > 0 && (
                <span className="ml-0.5 px-1.5 rounded-full bg-rose-500 text-[9px] text-white font-mono-num">
                  {data?.metrics.openReports}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
        {error ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 text-center space-y-2">
            <Shield className="w-8 h-8 text-rose-400 mx-auto" />
            <div className="text-sm font-bold text-white">Access Denied</div>
            <p className="text-xs text-rose-200/80">{error}</p>
          </div>
        ) : loading && !data ? (
          <div className="py-12 text-center text-xs text-zinc-400">
            Loading PK & Filter administration...
          </div>
        ) : data ? (
          <>
            {tab === 'overview' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: 'Active Battles', value: data.metrics.activeBattles, tone: 'text-blue-300' },
                    { label: 'Pending Invites', value: data.metrics.pendingInvites, tone: 'text-amber-300' },
                    { label: 'Completed Battles', value: data.metrics.completedBattles, tone: 'text-emerald-300' },
                    { label: 'PK Gift Coins', value: data.metrics.totalPkGiftsValue.toLocaleString(), tone: 'text-purple-300' },
                    { label: 'Open Reports', value: data.metrics.openReports, tone: 'text-rose-300' },
                    {
                      label: 'Active Filters',
                      value: `${data.metrics.enabledFilters}/${data.metrics.totalFilters}`,
                      tone: 'text-cyan-300',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5"
                    >
                      <div className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                        {kpi.label}
                      </div>
                      <div className={`mt-1 text-xl font-black font-mono-num ${kpi.tone}`}>
                        {kpi.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-gradient-to-br from-blue-950/50 to-purple-950/50 border border-purple-500/30 p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-white">
                      PK Battle System Status
                    </div>
                    <div className="text-[11px] text-zinc-300 mt-0.5">
                      {data.settings.pkEnabled
                        ? `Enabled · ${data.settings.giftPointMultiplier}x gift score · Default ${data.settings.defaultDurationSeconds}s`
                        : 'Temporarily disabled for all live hosts'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === 'quick-toggle'}
                    onClick={async () => {
                      setBusyId('quick-toggle');
                      const res = await updateAdminPkSettingsApi({
                        pkEnabled: !data.settings.pkEnabled,
                      });
                      setBusyId(null);
                      if (res.ok) {
                        notify(`PK ${!data.settings.pkEnabled ? 'enabled' : 'disabled'}`);
                        await load();
                      }
                    }}
                    className={`px-3.5 h-9 rounded-full text-[11px] font-bold shrink-0 ${
                      data.settings.pkEnabled
                        ? 'bg-emerald-600/90 text-white'
                        : 'bg-rose-600/90 text-white'
                    }`}
                  >
                    {data.settings.pkEnabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'battles' && (
              <div className="space-y-2.5">
                {data.activeBattles.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-zinc-400">
                    No active or pending PK battles right now.
                  </div>
                ) : (
                  data.activeBattles.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-blue-500/30 bg-white/[0.04] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-300">
                          {b.mode} · {b.status}
                        </span>
                        <span className="text-[10px] text-zinc-400 font-mono-num">
                          {b.durationSeconds}s
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-blue-200 truncate max-w-[40%]">
                          {b.hostA.hostName}: <span className="font-mono-num">{b.hostA.score}</span>
                        </span>
                        <span className="text-purple-400 font-black">VS</span>
                        <span className="text-purple-200 truncate max-w-[40%] text-right">
                          <span className="font-mono-num">{b.hostB.score}</span> :{b.hostB.hostName}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void handleEndBattle(b.id)}
                        className="w-full h-9 rounded-xl bg-rose-600/85 hover:bg-rose-600 text-[11px] font-bold text-white flex items-center justify-center gap-1.5"
                      >
                        <Square className="w-3 h-3 fill-white" />
                        <span>Force End Battle</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-2">
                {data.battleHistory.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-zinc-400">
                    No completed PK battles yet.
                  </div>
                ) : (
                  data.battleHistory.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {b.hostA.hostName} vs {b.hostB.hostName}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {b.mode} · Winner:{' '}
                          <span className="text-amber-300 font-semibold">
                            {b.winnerSide === 'A'
                              ? b.hostA.hostName
                              : b.winnerSide === 'B'
                              ? b.hostB.hostName
                              : 'Draw'}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-black font-mono-num text-purple-200 shrink-0">
                        {b.hostA.score} - {b.hostB.score}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'reports' && (
              <div className="space-y-2.5">
                {data.reports.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-xs text-zinc-400">
                    No PK reports submitted.
                  </div>
                ) : (
                  data.reports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white truncate">
                          {r.reporterName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                            r.status === 'open'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-300">{r.reason}</p>
                      <div className="text-[10px] text-zinc-500 font-mono-num">
                        Battle: {r.battleId}
                      </div>
                      {r.status === 'open' && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => void handleResolveReport(r.id, 'reviewed')}
                            className="h-9 rounded-xl bg-emerald-600/85 text-[11px] font-bold text-white"
                          >
                            Mark Reviewed
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => void handleResolveReport(r.id, 'dismissed')}
                            className="h-9 rounded-xl bg-white/10 text-[11px] font-bold text-zinc-200"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'settings' && draftSettings && (
              <form onSubmit={handleSaveSettings} className="space-y-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-white">Enable PK Battles</div>
                      <div className="text-[10px] text-zinc-400">
                        Allow live hosts to send and accept PK challenges
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftSettings.pkEnabled}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, pkEnabled: e.target.checked })
                      }
                      className="w-5 h-5 accent-purple-500"
                    />
                  </label>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Gift Scoring Multiplier (points per coin)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="100"
                      value={draftSettings.giftPointMultiplier}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          giftPointMultiplier: Number(e.target.value),
                        })
                      }
                      className="w-full h-10 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono-num"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Default Battle Duration (seconds)
                    </label>
                    <input
                      type="number"
                      min="30"
                      max="3600"
                      value={draftSettings.defaultDurationSeconds}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          defaultDurationSeconds: Number(e.target.value),
                        })
                      }
                      className="w-full h-10 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono-num"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Allowed Durations (comma-separated seconds)
                    </label>
                    <input
                      type="text"
                      value={durationsInput}
                      onChange={(e) => setDurationsInput(e.target.value)}
                      placeholder="180, 300, 600"
                      className="w-full h-10 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono-num"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300">
                      Max Guests Per Team (Guest PK)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="4"
                      value={draftSettings.maxGuestsPerTeam}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          maxGuestsPerTeam: Number(e.target.value),
                        })
                      }
                      className="w-full h-10 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono-num"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyId === 'settings'}
                  className="w-full h-11 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 text-xs font-extrabold text-white flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{busyId === 'settings' ? 'Saving...' : 'Save PK Settings'}</span>
                </button>
              </form>
            )}

            {tab === 'filters' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(['All', ...AR_FILTER_CATEGORIES] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFilterCatFilter(cat)}
                        className={`px-2.5 h-8 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                          filterCatFilter === cat
                            ? 'bg-purple-600 text-white'
                            : 'bg-white/5 text-zinc-300'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddFilter((v) => !v)}
                    className="px-3 h-8 rounded-full bg-blue-600 text-[10px] font-bold text-white flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {showAddFilter && (
                  <form
                    onSubmit={handleCreateFilter}
                    className="rounded-2xl border border-blue-500/35 bg-blue-950/25 p-3.5 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-white">Add Custom AR Filter</div>
                    <input
                      type="text"
                      required
                      value={newFilterName}
                      onChange={(e) => setNewFilterName(e.target.value)}
                      placeholder="Filter name"
                      className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newFilterCategory}
                        onChange={(e) => setNewFilterCategory(e.target.value as ArFilterCategory)}
                        className="h-9 rounded-xl bg-black/60 border border-white/15 px-2 text-xs text-white"
                      >
                        {AR_FILTER_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newFilterOverlay}
                        onChange={(e) =>
                          setNewFilterOverlay(e.target.value as ArFilterOverlayType)
                        }
                        className="h-9 rounded-xl bg-black/60 border border-white/15 px-2 text-xs text-white"
                      >
                        <option value="magic_sparkles">Magic Sparkles</option>
                        <option value="neon_energy">Neon Energy</option>
                        <option value="royal_crown">Royal Crown</option>
                        <option value="angel_wings">Angel Wings</option>
                        <option value="galaxy_glow">Galaxy Glow</option>
                        <option value="cinematic_lighting">Cinematic Lighting</option>
                        <option value="vintage">Vintage</option>
                        <option value="neon">Neon</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={newFilterDesc}
                      onChange={(e) => setNewFilterDesc(e.target.value)}
                      placeholder="Short description"
                      className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                      <input
                        type="checkbox"
                        checked={newFilterPremium}
                        onChange={(e) => setNewFilterPremium(e.target.checked)}
                        className="accent-purple-500"
                      />
                      <span>Mark as Premium</span>
                    </label>
                    <button
                      type="submit"
                      disabled={busyId === 'new-filter'}
                      className="w-full h-9 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 text-xs font-bold text-white"
                    >
                      {busyId === 'new-filter' ? 'Adding...' : 'Create Filter'}
                    </button>
                  </form>
                )}

                <div className="space-y-2">
                  {visibleFilters.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl shrink-0 border border-white/20"
                          style={{
                            background: `linear-gradient(135deg, ${f.accentFrom}, ${f.accentTo})`,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{f.name}</div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {f.category} · {f.description}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === f.id}
                          onClick={() => void handleToggleFilter(f, 'isPremium')}
                          className={`px-2.5 h-8 rounded-full text-[10px] font-bold ${
                            f.isPremium
                              ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                              : 'bg-white/5 text-zinc-400 border border-white/10'
                          }`}
                        >
                          {f.isPremium ? 'VIP' : 'Free'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === f.id}
                          onClick={() => void handleToggleFilter(f, 'enabled')}
                          className={`px-2.5 h-8 rounded-full text-[10px] font-bold ${
                            f.enabled
                              ? 'bg-emerald-600/85 text-white'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {f.enabled ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 text-xs font-bold text-white shadow-xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
};
