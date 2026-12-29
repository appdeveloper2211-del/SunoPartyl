import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  Coins,
  Crown,
  Flag,
  Gift,
  LayoutDashboard,
  Palette,
  Plus,
  Radio,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  StopCircle,
  Swords,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AccountStatus,
  AdminAuditEntry,
  AdminDashboardData,
  AdminNotificationBroadcast,
  AdminUserRecord,
  AdminWalletTransaction,
  AppThemeId,
  GiftItem,
  PublicAppSettings,
  ReportRecord,
  ScreenId,
  StoreCatalogItem,
} from '../types';
import {
  adjustAdminWalletApi,
  adminForceEndLiveApi,
  adminForceEndRoomApi,
  createAdminGiftApi,
  createAdminStoreItemApi,
  deleteAdminGiftApi,
  deleteAdminStoreItemApi,
  fetchAdminActiveRoomsApi,
  fetchAdminAuditApi,
  fetchAdminDashboardApi,
  fetchAdminGiftsApi,
  fetchAdminNotificationsApi,
  fetchAdminReportsApi,
  fetchAdminSettingsApi,
  fetchAdminStoreApi,
  fetchAdminUsersApi,
  fetchAdminWalletTransactionsApi,
  resolveAdminReportApi,
  sendAdminNotificationApi,
  ServerLiveStream,
  ServerRoom,
  setAdminUserStatusApi,
  updateAdminGiftApi,
  updateAdminSettingsApi,
  updateAdminStoreItemApi,
  updateAdminVipLevelApi,
} from '../services/permissionsApi';
import { VIDMATE_THEMES } from '../theme/themes';
import { PkAdminPanel } from '../components/PkAdminPanel';
import { DEFAULT_AVATAR_SVG } from '../data/mockData';

type AdminTab =
  | 'dashboard'
  | 'users'
  | 'live'
  | 'wallet'
  | 'gifts'
  | 'store'
  | 'notifications'
  | 'reports'
  | 'settings'
  | 'audit';

interface AdminPanelScreenProps {
  onClose: () => void;
  onNavigate?: (screen: ScreenId) => void;
}

const TABS: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'live', label: 'Live & Party', icon: Radio },
  { id: 'wallet', label: 'Coins & Wallet', icon: Coins },
  { id: 'gifts', label: 'Gifts', icon: Gift },
  { id: 'store', label: 'Store', icon: ShoppingBag },
  { id: 'notifications', label: 'Alerts', icon: Bell },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText },
];

export const AdminPanelScreen: React.FC<AdminPanelScreenProps> = ({
  onClose,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [showPkAdmin, setShowPkAdmin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);

  // Users
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [vipDraft, setVipDraft] = useState({ vipLevel: 0, level: 1 });
  const [statusReason, setStatusReason] = useState('Admin moderation review');

  // Live & Party
  const [liveStreams, setLiveStreams] = useState<ServerLiveStream[]>([]);
  const [partyRooms, setPartyRooms] = useState<ServerRoom[]>([]);

  // Wallet
  const [transactions, setTransactions] = useState<AdminWalletTransaction[]>([]);
  const [walletForm, setWalletForm] = useState({
    userId: '',
    mode: 'add' as 'add' | 'deduct',
    amount: '100',
    reason: 'Admin coin adjustment',
  });

  // Gifts
  const [gifts, setGifts] = useState<Array<GiftItem & { enabled: boolean }>>([]);
  const [newGift, setNewGift] = useState({
    name: '',
    price: '50',
    category: 'Gifts' as GiftItem['category'],
    art: 'rose' as GiftItem['art'],
    description: '',
    effectLabel: 'Burst',
  });

  // Store
  const [storeItems, setStoreItems] = useState<StoreCatalogItem[]>([]);
  const [newStoreItem, setNewStoreItem] = useState({
    type: 'frame' as StoreCatalogItem['type'],
    name: '',
    coinPrice: '500',
    description: '',
  });

  // Notifications
  const [broadcasts, setBroadcasts] = useState<AdminNotificationBroadcast[]>([]);
  const [notifForm, setNotifForm] = useState({
    targetMode: 'all' as 'all' | 'vip' | 'uids',
    minVipLevel: '1',
    targetUids: '',
    title: '',
    message: '',
  });

  // Reports
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [reportFilter, setReportFilter] = useState('open');

  // Settings
  const [settings, setSettings] = useState<PublicAppSettings | null>(null);

  // Audit
  const [adminAudit, setAdminAudit] = useState<AdminAuditEntry[]>([]);
  const [systemAudit, setSystemAudit] = useState<AdminDashboardData['recentSystemEvents']>([]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const loadTabData = useCallback(
    async (tab: AdminTab) => {
      setLoading(true);
      setAuthError(null);
      try {
        if (tab === 'dashboard') {
          const res = await fetchAdminDashboardApi();
          if (!res.ok) {
            setAuthError(res.error || 'Admin access denied');
          } else if (res.data) {
            setDashboard(res.data);
            setSettings(res.data.settings);
          }
        } else if (tab === 'users') {
          const res = await fetchAdminUsersApi(userQuery, userStatusFilter, 1, 50);
          if (!res.ok) setAuthError(res.error || 'Failed to load users');
          else setUsers(res.users);
        } else if (tab === 'live') {
          const res = await fetchAdminActiveRoomsApi();
          setLiveStreams(res.liveStreams);
          setPartyRooms(res.partyRooms);
        } else if (tab === 'wallet') {
          const res = await fetchAdminWalletTransactionsApi('', 100);
          if (res.ok) setTransactions(res.transactions);
        } else if (tab === 'gifts') {
          setGifts(await fetchAdminGiftsApi());
        } else if (tab === 'store') {
          setStoreItems(await fetchAdminStoreApi());
        } else if (tab === 'notifications') {
          setBroadcasts(await fetchAdminNotificationsApi());
        } else if (tab === 'reports') {
          setReports(await fetchAdminReportsApi(reportFilter));
        } else if (tab === 'settings') {
          const s = await fetchAdminSettingsApi();
          if (s) setSettings(s);
        } else if (tab === 'audit') {
          const res = await fetchAdminAuditApi();
          setAdminAudit(res.adminEntries);
          setSystemAudit(res.systemEntries);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to reach backend server');
      } finally {
        setLoading(false);
      }
    },
    [userQuery, userStatusFilter, reportFilter]
  );

  useEffect(() => {
    void loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  const handleSetUserStatus = async (userId: string, status: AccountStatus) => {
    const res = await setAdminUserStatusApi(userId, {
      status,
      reason: statusReason.trim() || 'Admin action',
    });
    if (!res.ok) {
      notify(res.error || 'Could not update status');
      return;
    }
    notify(`User set to ${status}`);
    setSelectedUser(res.user || null);
    void loadTabData('users');
  };

  const handleSaveVipLevel = async () => {
    if (!selectedUser) return;
    const res = await updateAdminVipLevelApi(selectedUser.uid, {
      vipLevel: Math.max(0, Math.min(10, Number(vipDraft.vipLevel) || 0)),
      level: Math.max(1, Math.min(100, Number(vipDraft.level) || 1)),
      reason: 'Admin VIP/Level update',
    });
    if (!res.ok) {
      notify(res.error || 'Could not update VIP/level');
      return;
    }
    notify('VIP & Level updated');
    setSelectedUser(res.user || null);
    void loadTabData('users');
  };

  const handleWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.floor(Number(walletForm.amount));
    if (!walletForm.userId.trim() || !Number.isFinite(amount) || amount <= 0) {
      notify('Enter a valid User ID and positive amount');
      return;
    }
    const res = await adjustAdminWalletApi({
      userId: walletForm.userId.trim(),
      mode: walletForm.mode,
      amount,
      reason: walletForm.reason.trim() || 'Admin adjustment',
      idempotencyKey: `adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    });
    if (!res.ok) {
      notify(res.error || 'Wallet adjustment failed');
      return;
    }
    notify(`Done! New balance: ${res.coins?.toLocaleString() ?? '—'} coins`);
    setWalletForm((f) => ({ ...f, amount: '100' }));
    void loadTabData('wallet');
  };

  const handleAddGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Math.floor(Number(newGift.price));
    if (!newGift.name.trim() || !Number.isFinite(price) || price <= 0) {
      notify('Enter gift name and coin price');
      return;
    }
    const res = await createAdminGiftApi({
      name: newGift.name.trim(),
      price,
      category: newGift.category,
      art: newGift.art,
      description: newGift.description.trim() || `${newGift.name.trim()} gift`,
      effectLabel: newGift.effectLabel.trim() || 'Burst',
      enabled: true,
    });
    if (!res.ok) {
      notify(res.error || 'Could not add gift');
      return;
    }
    setGifts(res.gifts || []);
    setNewGift((g) => ({ ...g, name: '', price: '50', description: '' }));
    notify('Gift added live');
  };

  const handleAddStoreItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreItem.name.trim()) {
      notify('Enter item name');
      return;
    }
    const res = await createAdminStoreItemApi({
      type: newStoreItem.type,
      name: newStoreItem.name.trim(),
      coinPrice: Math.max(0, Math.floor(Number(newStoreItem.coinPrice) || 0)),
      description: newStoreItem.description.trim() || `${newStoreItem.name.trim()} store item`,
      enabled: true,
    });
    if (!res.ok) {
      notify(res.error || 'Could not add store item');
      return;
    }
    setStoreItems(res.items || []);
    setNewStoreItem({ type: 'frame', name: '', coinPrice: '500', description: '' });
    notify('Store item added');
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifForm.title.trim() || !notifForm.message.trim()) {
      notify('Enter title and message');
      return;
    }
    const res = await sendAdminNotificationApi({
      targetMode: notifForm.targetMode,
      minVipLevel: notifForm.targetMode === 'vip' ? Number(notifForm.minVipLevel) || 1 : undefined,
      targetUids:
        notifForm.targetMode === 'uids'
          ? notifForm.targetUids
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      title: notifForm.title.trim(),
      message: notifForm.message.trim(),
    });
    if (!res.ok) {
      notify(res.error || 'Notification send failed');
      return;
    }
    notify(`Sent to ${res.broadcast?.sentCount ?? 0} users`);
    setNotifForm((f) => ({ ...f, title: '', message: '' }));
    void loadTabData('notifications');
  };

  const handleToggleSetting = async (
    key: keyof Pick<
      PublicAppSettings,
      | 'allowPersonalThemes'
      | 'storeEnabled'
      | 'giftsEnabled'
      | 'gamesEnabled'
      | 'liveEnabled'
      | 'roomsEnabled'
      | 'maintenanceMode'
    >
  ) => {
    if (!settings) return;
    const res = await updateAdminSettingsApi({ [key]: !settings[key] });
    if (!res.ok) {
      notify(res.error || 'Could not save setting');
      return;
    }
    if (res.settings) setSettings(res.settings);
    notify('Setting saved live');
  };

  const handleGlobalTheme = async (themeId: AppThemeId) => {
    const res = await updateAdminSettingsApi({ globalTheme: themeId });
    if (!res.ok) {
      notify(res.error || 'Could not update theme');
      return;
    }
    if (res.settings) setSettings(res.settings);
    notify(`Global theme updated`);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#070205] text-white flex flex-col overflow-hidden">
      {/* Header */}
      <header className="px-3.5 pt-3 pb-2.5 border-b border-[#F5B82E]/35 bg-gradient-to-r from-[#1a050b] via-[#0b030d] to-[#061829] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Panel"
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#FFE07D] shrink-0" />
              <h1 className="text-sm font-display font-extrabold truncate">
                Sunoparty Super Admin
              </h1>
            </div>
            <p className="text-[10px] text-zinc-400 truncate">
              Connected live to backend & Firestore
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadTabData(activeTab)}
          aria-label="Refresh"
          className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-[#FFE07D] shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {/* Scrollable Tab Bar */}
      <nav className="px-2.5 py-2 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-[#0a0308]">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                active
                  ? 'vm-gloss-red border-[#FFE07D]/60 text-white'
                  : 'bg-white/5 border-white/10 text-zinc-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick linked modules (PK & Filters, CP, GenC) */}
      <div className="px-3 py-1.5 border-b border-white/5 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-black/50 shrink-0">
        <button
          type="button"
          onClick={() => setShowPkAdmin(true)}
          className="px-2.5 py-1 rounded-lg bg-purple-950/60 border border-purple-400/45 text-[10px] font-bold text-purple-200 inline-flex items-center gap-1 shrink-0"
        >
          <Swords className="w-3 h-3" />
          <span>PK & AR Filters</span>
        </button>
        {onNavigate && (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('cp');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-950/60 border border-[#F5B82E]/45 text-[10px] font-bold text-[#FFE07D] inline-flex items-center gap-1 shrink-0"
            >
              <Briefcase className="w-3 h-3" />
              <span>CP Management</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('genc');
              }}
              className="px-2.5 py-1 rounded-lg bg-red-950/60 border border-[#FF3847]/45 text-[10px] font-bold text-red-200 inline-flex items-center gap-1 shrink-0"
            >
              <Building2 className="w-3 h-3" />
              <span>GenC Agencies</span>
            </button>
          </>
        )}
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-3 space-y-3 no-scrollbar">
        {authError && (
          <div className="rounded-2xl bg-red-950/70 border border-red-400/50 p-3 text-xs text-red-100">
            {authError}
          </div>
        )}

        {/* 1. DASHBOARD */}
        {activeTab === 'dashboard' && dashboard && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Total Users', value: dashboard.metrics.totalUsers, color: 'text-white' },
                { label: 'Active Users', value: dashboard.metrics.activeUsers, color: 'text-emerald-300' },
                { label: 'Live Streams', value: dashboard.metrics.activeLiveStreams, color: 'text-[#FF75A8]' },
                { label: 'Party Rooms', value: dashboard.metrics.activeRooms, color: 'text-[#72F2FF]' },
                { label: 'Coins Circulated', value: dashboard.metrics.totalCoinsCirculation.toLocaleString(), color: 'text-[#FFE07D]' },
                { label: 'Transactions', value: dashboard.metrics.transactionCount, color: 'text-purple-200' },
                { label: 'Open Reports', value: dashboard.metrics.openReportsCount, color: 'text-amber-300' },
                { label: 'Total Reports', value: dashboard.metrics.totalReportsCount, color: 'text-zinc-300' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-1"
                >
                  <div className="text-[10px] text-zinc-400 font-semibold">{kpi.label}</div>
                  <div className={`text-lg font-mono font-black tabular-nums ${kpi.color}`}>
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-1.5">
              <div className="text-xs font-bold inline-flex items-center gap-1.5 text-white">
                <Activity className="w-3.5 h-3.5 text-emerald-300" />
                <span>System Connections</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/5 flex justify-between">
                  <span className="text-zinc-400">Firebase</span>
                  <span className={dashboard.health.firebaseAdminReady ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                    {dashboard.health.firebaseAdminReady ? 'Connected' : 'Check Env'}
                  </span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/5 flex justify-between">
                  <span className="text-zinc-400">Agora RTC</span>
                  <span className={dashboard.health.agoraConfigured ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
                    {dashboard.health.agoraConfigured ? 'Ready' : 'Not Set'}
                  </span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/5 flex justify-between">
                  <span className="text-zinc-400">Persistence</span>
                  <span className={dashboard.health.persistenceConfigured ? 'text-emerald-300 font-bold' : 'text-zinc-300 font-bold'}>
                    {dashboard.health.persistenceConfigured ? 'Active' : 'Memory'}
                  </span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/5 flex justify-between">
                  <span className="text-zinc-400">Live Sockets</span>
                  <span className="text-[#72F2FF] font-bold tabular-nums">
                    {dashboard.health.sseConnectedClients}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
              <div className="text-xs font-bold text-white">Recent Admin Actions</div>
              {dashboard.recentAdminEvents.length === 0 ? (
                <div className="text-[11px] text-zinc-500">No admin actions recorded yet.</div>
              ) : (
                dashboard.recentAdminEvents.slice(0, 8).map((ev) => (
                  <div
                    key={ev.id}
                    className="text-[11px] border-t border-white/5 pt-1.5 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#FFE07D] truncate">{ev.action}</div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {ev.details || ev.targetId || ev.actorEmail}
                      </div>
                    </div>
                    <span className="text-[9px] text-zinc-500 shrink-0">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 2. USERS */}
        {activeTab === 'users' && (
          <div className="space-y-2.5">
            <div className="flex gap-1.5">
              <div className="flex-1 relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void loadTabData('users');
                  }}
                  placeholder="Search name, email, or ID..."
                  className="w-full h-9 rounded-xl bg-white/5 border border-white/15 pl-8 pr-3 text-xs text-white"
                />
              </div>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="h-9 rounded-xl bg-[#160a10] border border-white/15 px-2 text-[11px] text-white"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="banned">Banned</option>
              </select>
              <button
                type="button"
                onClick={() => void loadTabData('users')}
                className="px-3 h-9 rounded-xl vm-gloss-red text-[11px] font-bold"
              >
                Go
              </button>
            </div>

            {users.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">No matching users found.</div>
            ) : (
              users.map((u) => (
                <div
                  key={u.uid}
                  className="p-2.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={u.avatar || DEFAULT_AVATAR_SVG}
                      alt={u.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-white/20 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{u.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {u.email || u.uid} · VIP {u.vipLevel} · Lv.{u.level}
                      </div>
                      <div className="text-[10px] font-mono text-[#FFE07D] tabular-nums">
                        {u.coins.toLocaleString()} coins ·{' '}
                        <span
                          className={
                            u.accountStatus === 'active'
                              ? 'text-emerald-300'
                              : 'text-red-300'
                          }
                        >
                          {u.accountStatus}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedUser(u);
                      setVipDraft({ vipLevel: u.vipLevel, level: u.level });
                    }}
                    className="px-3 h-8 rounded-xl bg-white/10 text-[10px] font-bold text-white shrink-0"
                  >
                    Manage
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* 3. LIVE & PARTY */}
        {activeTab === 'live' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#FF75A8]">
                Active Live Streams ({liveStreams.length})
              </div>
              {liveStreams.length === 0 ? (
                <div className="text-[11px] text-zinc-500 py-3">No active live streams.</div>
              ) : (
                liveStreams.map((s) => (
                  <div
                    key={s.id}
                    className="p-2.5 rounded-2xl bg-white/[0.04] border border-[#FF1E56]/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{s.title}</div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        Host: {s.hostName} · {s.viewers} viewers
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminForceEndLiveApi(s.id);
                        notify(res.ok ? 'Live stream ended' : res.error || 'Failed');
                        void loadTabData('live');
                      }}
                      className="px-2.5 h-8 rounded-xl bg-[#E50914] text-[10px] font-bold text-white inline-flex items-center gap-1 shrink-0"
                    >
                      <StopCircle className="w-3 h-3" />
                      <span>End</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#72F2FF]">
                Active Party Rooms ({partyRooms.length})
              </div>
              {partyRooms.length === 0 ? (
                <div className="text-[11px] text-zinc-500 py-3">No active party rooms.</div>
              ) : (
                partyRooms.map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-2xl bg-white/[0.04] border border-[#009BFF]/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{r.title}</div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        Host: {r.hostName} · {r.membersCount} members
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminForceEndRoomApi(r.id);
                        notify(res.ok ? 'Party room closed' : res.error || 'Failed');
                        void loadTabData('live');
                      }}
                      className="px-2.5 h-8 rounded-xl bg-[#E50914] text-[10px] font-bold text-white inline-flex items-center gap-1 shrink-0"
                    >
                      <StopCircle className="w-3 h-3" />
                      <span>Close</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 4. COINS & WALLET */}
        {activeTab === 'wallet' && (
          <div className="space-y-3">
            <form
              onSubmit={handleWalletAdjust}
              className="rounded-2xl bg-white/[0.04] border border-[#F5B82E]/40 p-3 space-y-2"
            >
              <div className="text-xs font-bold text-[#FFE07D]">Adjust User Wallet</div>
              <input
                type="text"
                value={walletForm.userId}
                onChange={(e) => setWalletForm((f) => ({ ...f, userId: e.target.value }))}
                placeholder="User UID"
                className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={walletForm.mode}
                  onChange={(e) =>
                    setWalletForm((f) => ({ ...f, mode: e.target.value as 'add' | 'deduct' }))
                  }
                  className="h-9 rounded-xl bg-[#14070d] border border-white/15 px-2.5 text-xs text-white"
                >
                  <option value="add">Add Coins (+)</option>
                  <option value="deduct">Deduct Coins (-)</option>
                </select>
                <input
                  type="number"
                  min={1}
                  value={walletForm.amount}
                  onChange={(e) => setWalletForm((f) => ({ ...f, amount: e.target.value }))}
                  placeholder="Amount"
                  className="h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono"
                />
              </div>
              <input
                type="text"
                value={walletForm.reason}
                onChange={(e) => setWalletForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Reason for adjustment"
                className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl vm-gloss-gold text-xs font-extrabold text-[#1A0904]"
              >
                Apply Coin Adjustment
              </button>
            </form>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-white">
                Admin Wallet Ledger ({transactions.length})
              </div>
              {transactions.length === 0 ? (
                <div className="text-[11px] text-zinc-500 py-3">No admin wallet transactions yet.</div>
              ) : (
                transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {tx.targetName} ({tx.userId})
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">{tx.reason}</div>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <div className={tx.mode === 'add' ? 'text-emerald-300 font-bold' : 'text-red-300 font-bold'}>
                        {tx.mode === 'add' ? '+' : '-'}
                        {tx.amount.toLocaleString()}
                      </div>
                      <div className="text-[9px] text-zinc-500">
                        Bal: {tx.balanceAfter.toLocaleString()}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. GIFTS */}
        {activeTab === 'gifts' && (
          <div className="space-y-3">
            <form
              onSubmit={handleAddGift}
              className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2"
            >
              <div className="text-xs font-bold text-white">Add New Gift</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newGift.name}
                  onChange={(e) => setNewGift((g) => ({ ...g, name: e.target.value }))}
                  placeholder="Gift Name"
                  className="h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={newGift.price}
                  onChange={(e) => setNewGift((g) => ({ ...g, price: e.target.value }))}
                  placeholder="Price (coins)"
                  className="h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono"
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={newGift.category}
                  onChange={(e) =>
                    setNewGift((g) => ({ ...g, category: e.target.value as GiftItem['category'] }))
                  }
                  className="flex-1 h-9 rounded-xl bg-[#14070d] border border-white/15 px-2 text-xs text-white"
                >
                  <option value="Gifts">Gifts</option>
                  <option value="Frames">Frames</option>
                  <option value="Entry">Entry</option>
                  <option value="VIP">VIP</option>
                </select>
                <button
                  type="submit"
                  className="px-4 h-9 rounded-xl vm-gloss-red text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>

            <div className="space-y-1.5">
              {gifts.map((g) => (
                <div
                  key={g.id}
                  className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{g.name}</div>
                    <div className="text-[10px] text-[#FFE07D] font-mono">
                      {g.price.toLocaleString()} coins · {g.category}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await updateAdminGiftApi(g.id, { enabled: !g.enabled });
                        if (res.ok && res.gifts) setGifts(res.gifts);
                      }}
                      className={`px-2.5 h-7 rounded-lg text-[10px] font-bold border ${
                        g.enabled
                          ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
                          : 'bg-zinc-900 border-zinc-600 text-zinc-400'
                      }`}
                    >
                      {g.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await deleteAdminGiftApi(g.id);
                        if (res.ok && res.gifts) {
                          setGifts(res.gifts);
                          notify('Gift deleted');
                        }
                      }}
                      aria-label={`Delete ${g.name}`}
                      className="w-7 h-7 rounded-lg bg-red-950/60 border border-red-400/40 flex items-center justify-center text-red-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. STORE */}
        {activeTab === 'store' && (
          <div className="space-y-3">
            <form
              onSubmit={handleAddStoreItem}
              className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2"
            >
              <div className="text-xs font-bold text-white">Add Store Item</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newStoreItem.type}
                  onChange={(e) =>
                    setNewStoreItem((s) => ({
                      ...s,
                      type: e.target.value as StoreCatalogItem['type'],
                    }))
                  }
                  className="h-9 rounded-xl bg-[#14070d] border border-white/15 px-2 text-xs text-white"
                >
                  <option value="frame">Frame</option>
                  <option value="entry">Entry Effect</option>
                  <option value="vip_package">VIP Package</option>
                  <option value="coin_package">Coin Package</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={newStoreItem.coinPrice}
                  onChange={(e) =>
                    setNewStoreItem((s) => ({ ...s, coinPrice: e.target.value }))
                  }
                  placeholder="Coin Price"
                  className="h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white font-mono"
                />
              </div>
              <input
                type="text"
                value={newStoreItem.name}
                onChange={(e) => setNewStoreItem((s) => ({ ...s, name: e.target.value }))}
                placeholder="Item Name"
                className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
              />
              <input
                type="text"
                value={newStoreItem.description}
                onChange={(e) =>
                  setNewStoreItem((s) => ({ ...s, description: e.target.value }))
                }
                placeholder="Short description"
                className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl vm-gloss-red text-xs font-bold"
              >
                Add Store Item
              </button>
            </form>

            <div className="space-y-1.5">
              {storeItems.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{item.name}</div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {item.type} · {(item.coinPrice ?? 0).toLocaleString()} coins
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await updateAdminStoreItemApi(item.id, {
                          enabled: !item.enabled,
                        });
                        if (res.ok && res.items) setStoreItems(res.items);
                      }}
                      className={`px-2.5 h-7 rounded-lg text-[10px] font-bold border ${
                        item.enabled
                          ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
                          : 'bg-zinc-900 border-zinc-600 text-zinc-400'
                      }`}
                    >
                      {item.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await deleteAdminStoreItemApi(item.id);
                        if (res.ok && res.items) {
                          setStoreItems(res.items);
                          notify('Item deleted');
                        }
                      }}
                      className="w-7 h-7 rounded-lg bg-red-950/60 border border-red-400/40 flex items-center justify-center text-red-300"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="space-y-3">
            <form
              onSubmit={handleSendNotification}
              className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2"
            >
              <div className="text-xs font-bold text-white">Send Broadcast Notification</div>
              <select
                value={notifForm.targetMode}
                onChange={(e) =>
                  setNotifForm((f) => ({
                    ...f,
                    targetMode: e.target.value as 'all' | 'vip' | 'uids',
                  }))
                }
                className="w-full h-9 rounded-xl bg-[#14070d] border border-white/15 px-2.5 text-xs text-white"
              >
                <option value="all">All Users</option>
                <option value="vip">VIP Users Only</option>
                <option value="uids">Specific User UIDs</option>
              </select>
              {notifForm.targetMode === 'vip' && (
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={notifForm.minVipLevel}
                  onChange={(e) =>
                    setNotifForm((f) => ({ ...f, minVipLevel: e.target.value }))
                  }
                  placeholder="Min VIP Level"
                  className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                />
              )}
              {notifForm.targetMode === 'uids' && (
                <input
                  type="text"
                  value={notifForm.targetUids}
                  onChange={(e) =>
                    setNotifForm((f) => ({ ...f, targetUids: e.target.value }))
                  }
                  placeholder="Comma-separated UIDs"
                  className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                />
              )}
              <input
                type="text"
                value={notifForm.title}
                onChange={(e) => setNotifForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Notification Title"
                className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
              />
              <textarea
                rows={2}
                value={notifForm.message}
                onChange={(e) => setNotifForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="Message body..."
                className="w-full rounded-xl bg-black/50 border border-white/15 p-2.5 text-xs text-white resize-none"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-xl vm-gloss-gold text-xs font-extrabold text-[#1A0904]"
              >
                Send Notification
              </button>
            </form>

            <div className="space-y-1.5">
              {broadcasts.map((b) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-0.5"
                >
                  <div className="text-xs font-bold text-white">{b.title}</div>
                  <div className="text-[11px] text-zinc-300">{b.message}</div>
                  <div className="text-[9px] text-zinc-500">
                    Target: {b.targetMode} · Sent to {b.sentCount}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 8. REPORTS */}
        {activeTab === 'reports' && (
          <div className="space-y-2.5">
            <div className="flex gap-1.5">
              {(['open', 'reviewed', 'dismissed', 'all'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setReportFilter(s)}
                  className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase border ${
                    reportFilter === s
                      ? 'vm-gloss-red border-[#FFE07D]/50 text-white'
                      : 'bg-white/5 border-white/10 text-zinc-400'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            {reports.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">
                No {reportFilter} reports.
              </div>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {r.targetType.toUpperCase()} · {r.targetId}
                      </div>
                      <div className="text-[11px] text-zinc-300">{r.reason}</div>
                      <div className="text-[9px] text-zinc-500">
                        By {r.reporterName} · {r.status}
                      </div>
                    </div>
                  </div>
                  {r.status === 'open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveAdminReportApi(r.id, { status: 'reviewed' });
                          notify('Report marked reviewed');
                          void loadTabData('reports');
                        }}
                        className="flex-1 h-8 rounded-lg bg-emerald-700/80 text-[10px] font-bold text-white inline-flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Resolve</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await resolveAdminReportApi(r.id, { status: 'dismissed' });
                          notify('Report dismissed');
                          void loadTabData('reports');
                        }}
                        className="flex-1 h-8 rounded-lg bg-zinc-800 text-[10px] font-bold text-zinc-200 inline-flex items-center justify-center gap-1"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* 9. APP SETTINGS & THEMES */}
        {activeTab === 'settings' && settings && (
          <div className="space-y-3">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
              <div className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#FFE07D]" />
                <span>Global App Theme</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {VIDMATE_THEMES.map((t) => {
                  const active = settings.globalTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void handleGlobalTheme(t.id)}
                      className={`p-2 rounded-xl border text-left flex items-center justify-between ${
                        active
                          ? 'bg-purple-950/70 border-[#FFE07D] text-white'
                          : 'bg-black/40 border-white/10 text-zinc-300'
                      }`}
                    >
                      <span className="text-[10px] font-bold truncate">{t.name}</span>
                      <span className="flex gap-0.5 shrink-0">
                        {t.swatches.slice(0, 2).map((c, idx) => (
                          <span
                            key={idx}
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
              <div className="text-xs font-bold text-white">Live Feature Switches</div>
              {(
                [
                  ['allowPersonalThemes', 'Allow Personal Themes'],
                  ['liveEnabled', 'Live Streaming'],
                  ['roomsEnabled', 'Party Rooms'],
                  ['storeEnabled', 'Store'],
                  ['giftsEnabled', 'Gifts'],
                  ['gamesEnabled', 'Games'],
                  ['maintenanceMode', 'Maintenance Mode'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => void handleToggleSetting(key)}
                  className="w-full h-10 rounded-xl bg-black/45 border border-white/10 px-3 flex items-center justify-between text-xs font-semibold"
                >
                  <span>{label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      settings[key]
                        ? key === 'maintenanceMode'
                          ? 'bg-red-600 text-white'
                          : 'bg-emerald-600 text-white'
                        : 'bg-zinc-700 text-zinc-300'
                    }`}
                  >
                    {settings[key] ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 10. AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#FFE07D]">
                Admin Audit Logs ({adminAudit.length})
              </div>
              {adminAudit.length === 0 ? (
                <div className="text-[11px] text-zinc-500">No admin entries yet.</div>
              ) : (
                adminAudit.slice(0, 60).map((e) => (
                  <div
                    key={e.id}
                    className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-[11px]"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-white truncate">{e.action}</span>
                      <span className="text-[9px] text-zinc-500 shrink-0">
                        {new Date(e.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {e.actorEmail} · {e.details || e.targetId}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#72F2FF]">
                System Security Events ({systemAudit.length})
              </div>
              {systemAudit.slice(0, 30).map((e) => (
                <div
                  key={e.id}
                  className="p-2 rounded-xl bg-white/[0.03] border border-white/5 text-[10px] flex justify-between gap-2"
                >
                  <span className="text-zinc-200 truncate">
                    {e.action} · {e.userId}
                  </span>
                  <span className={e.allowed ? 'text-emerald-300' : 'text-red-300'}>
                    {e.allowed ? 'OK' : 'DENY'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Selected User Action Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#13050b] border border-[#F5B82E]/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={selectedUser.avatar || DEFAULT_AVATAR_SVG}
                  alt={selectedUser.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{selectedUser.name}</div>
                  <div className="text-[10px] text-zinc-400 truncate">{selectedUser.uid}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-zinc-400 inline-flex items-center gap-1">
                  <Crown className="w-3 h-3 text-[#FFE07D]" /> VIP (0-10)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={vipDraft.vipLevel}
                  onChange={(e) =>
                    setVipDraft((v) => ({ ...v, vipLevel: Number(e.target.value) }))
                  }
                  className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-zinc-400">Level (1-100)</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={vipDraft.level}
                  onChange={(e) =>
                    setVipDraft((v) => ({ ...v, level: Number(e.target.value) }))
                  }
                  className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveVipLevel()}
              className="w-full h-9 rounded-xl vm-gloss-gold text-xs font-extrabold text-[#1A0904]"
            >
              Save VIP & Level
            </button>

            <input
              type="text"
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder="Moderation reason"
              className="w-full h-9 rounded-xl bg-black/50 border border-white/15 px-3 text-xs text-white"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => void handleSetUserStatus(selectedUser.uid, 'active')}
                className="h-8 rounded-lg bg-emerald-700 text-[10px] font-bold text-white"
              >
                Activate
              </button>
              <button
                type="button"
                onClick={() => void handleSetUserStatus(selectedUser.uid, 'suspended')}
                className="h-8 rounded-lg bg-amber-600 text-[10px] font-bold text-white"
              >
                Suspend
              </button>
              <button
                type="button"
                onClick={() => void handleSetUserStatus(selectedUser.uid, 'banned')}
                className="h-8 rounded-lg bg-red-600 text-[10px] font-bold text-white"
              >
                Ban
              </button>
            </div>
          </div>
        </div>
      )}

      {showPkAdmin && <PkAdminPanel onClose={() => setShowPkAdmin(false)} />}

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100%-24px)] px-4 py-2 rounded-2xl vm-gloss-gold text-[11px] font-extrabold shadow-lg text-center">
          {toast}
        </div>
      )}
    </div>
  );
};
