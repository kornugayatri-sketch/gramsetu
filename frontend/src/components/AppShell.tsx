import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardList,
  FileText,
  Globe,
  Home,
  Landmark,
  LogOut,
  MapPin,
  Menu,
  Mic,
  RefreshCw,
  Scale,
  Settings,
  ShieldCheck,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { useOffline } from '../contexts/OfflineContext';
import { cn } from '../lib/utils';

interface NavItem {
  to: string;
  en: string;
  te: string;
  icon: React.ReactNode;
  roles?: string[];
  highlight?: boolean;
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const { effectiveOnline, drafts, syncNow, isSyncing } = useOffline();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pendingCount = drafts.filter((d) => d.sync_state === 'pending_sync' || d.sync_state === 'failed').length;

  const navGroups: { titleEn: string; titleTe: string; items: NavItem[] }[] = [
    {
      titleEn: 'Citizen Services',
      titleTe: 'పౌర సేవలు',
      items: [
        { to: '/citizen', en: 'Citizen Dashboard', te: 'పౌర డ్యాష్‌బోర్డ్', icon: <Home className="w-4 h-4" /> },
        { to: '/voice', en: 'Voice Assistant', te: 'వాయిస్ అసిస్టెంట్', icon: <Mic className="w-4 h-4" />, highlight: true },
        { to: '/complaints/new', en: 'Register Complaint', te: 'ఫిర్యాదు నమోదు', icon: <ClipboardList className="w-4 h-4" /> },
        { to: '/complaints', en: 'Track Complaints', te: 'ఫిర్యాదుల ట్రాకింగ్', icon: <Activity className="w-4 h-4" /> },
        { to: '/notifications', en: 'Notifications', te: 'ప్రకటనలు & అలర్ట్స్', icon: <Bell className="w-4 h-4" /> },
        { to: '/schemes', en: 'Govt Schemes', te: 'ప్రభుత్వ పథకాలు', icon: <BookOpen className="w-4 h-4" /> },
      ],
    },
    {
      titleEn: 'Land & Farmer Rights',
      titleTe: 'భూమి & రైతు హక్కులు',
      items: [
        { to: '/land-acquisition', en: 'Land Acquisition', te: 'భూ సేకరణ సమాచారం', icon: <Landmark className="w-4 h-4" /> },
        { to: '/land-acquisition/objections', en: 'Farmer Objections', te: 'రైతు అభ్యంతరాలు', icon: <Scale className="w-4 h-4" /> },
        { to: '/compensation/estimator', en: 'Impact Simulator', te: 'పరిహార అంచనా', icon: <Calculator className="w-4 h-4" /> },
        { to: '/compensation/verify', en: 'Verify Payout', te: 'చెల్లింపు ధృవీకరణ', icon: <CheckCircle2 className="w-4 h-4" /> },
      ],
    },
    {
      titleEn: 'Governance & Intelligence',
      titleTe: 'పరిపాలన & విశ్లేషణ',
      items: [
        { to: '/map', en: 'Village Issue Map', te: 'గ్రామ సమస్యల మ్యాప్', icon: <MapPin className="w-4 h-4" /> },
        { to: '/scorecard', en: 'Public Scorecard', te: 'పబ్లిక్ స్కోర్‌కార్డ్', icon: <ShieldCheck className="w-4 h-4" /> },
        { to: '/admin', en: 'Panchayat Admin', te: 'పంచాయతీ అడ్మిన్', icon: <ShieldCheck className="w-4 h-4" />, roles: ['admin', 'officer'] },
        { to: '/officer', en: 'Officer Dashboard', te: 'అధికారి డ్యాష్‌బోర్డ్', icon: <UserCheck className="w-4 h-4" />, roles: ['officer', 'admin'] },
        { to: '/officer/complaints', en: 'Manage & Clusters', te: 'ఫిర్యాదులు & క్లస్టర్లు', icon: <ClipboardList className="w-4 h-4" />, roles: ['officer', 'admin'] },
        { to: '/officer/verifications', en: 'Verification Centre', te: 'ధృవీకరణ కేంద్రం', icon: <CheckCircle2 className="w-4 h-4" />, roles: ['officer', 'admin'] },
        { to: '/admin/analytics', en: 'Village Analytics', te: 'గ్రామ విశ్లేషణ', icon: <BarChart3 className="w-4 h-4" />, roles: ['admin', 'officer'] },
        { to: '/admin/gram-sabha', en: 'Gram Sabha Reports', te: 'గ్రామ సభ నివేదికలు', icon: <FileText className="w-4 h-4" />, roles: ['admin', 'officer'] },
      ],
    },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-navy-900 text-white">
      {/* Brand */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setSidebarOpen(false)}>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-tealbrand-500 to-tealbrand-700 flex items-center justify-center shadow-md font-bold text-white text-sm">
            GS
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide leading-tight">GRAM SETU</div>
            <div className="text-[11px] text-tealbrand-200 telugu-text">గ్రామ సేతు</div>
          </div>
        </Link>
        <button className="lg:hidden p-1.5 text-slate-300 hover:text-white" onClick={() => setSidebarOpen(false)}>
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.roles || (user && item.roles.includes(user.role))
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.titleEn}>
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {t(group.titleEn, group.titleTe)}
              </div>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        'flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors',
                        active
                          ? 'bg-tealbrand-600 text-white shadow-sm'
                          : item.highlight
                          ? 'bg-white/10 text-tealbrand-100 hover:bg-tealbrand-700/60'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      )}
                    >
                      {item.icon}
                      <span className="truncate">{t(item.en, item.te)}</span>
                      {item.highlight && !active && (
                        <span className="ml-auto h-2 w-2 rounded-full bg-tealbrand-400 animate-pulse" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Profile & Settings */}
      <div className="p-3 border-t border-white/10 space-y-2">
        <Link
          to="/profile"
          onClick={() => setSidebarOpen(false)}
          className={cn(
            'flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors',
            location.pathname === '/profile' ? 'bg-tealbrand-600 text-white' : 'text-slate-300 hover:bg-white/10'
          )}
        >
          <Settings className="w-4 h-4" />
          <span>{t('Profile & Settings', 'ప్రొఫైల్ & సెట్టింగ్స్')}</span>
        </Link>
        {user ? (
          <div className="px-3 py-2 rounded-xl bg-white/5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.full_name}</p>
              <p className="text-[11px] text-tealbrand-200 truncate">
                {t(user.role_display_en, user.role_display_te)}
              </p>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              className="p-1.5 rounded-lg text-slate-300 hover:bg-rose-500/20 hover:text-rose-200"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex items-center justify-center gap-2 w-full py-2 rounded-xl bg-tealbrand-600 hover:bg-tealbrand-500 text-sm font-semibold"
          >
            {t('Sign In / Select Role', 'లాగిన్ చేయండి')}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f7fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{renderSidebarContent()}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{renderSidebarContent()}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 hidden sm:block">
              <div className="text-xs font-semibold text-tealbrand-700 uppercase tracking-wider">
                {t('Kondapur Gram Panchayat (Demo)', 'కొండాపూర్ గ్రామ పంచాయతీ (డెమో)')}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {t('Bridging Villages. Empowering Voices.', 'గ్రామాలను కలుపుతూ — గొంతుకలకు శక్తినిస్తూ.')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Offline / Sync Pill */}
            {pendingCount > 0 ? (
              <button
                onClick={() => syncNow()}
                disabled={!effectiveOnline || isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', isSyncing && 'animate-spin')} />
                <span>
                  {pendingCount} {t('Pending Sync', 'సింక్ పెండింగ్')}
                </span>
              </button>
            ) : (
              <span
                className={cn(
                  'hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
                  effectiveOnline
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                )}
              >
                {effectiveOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {effectiveOnline ? t('Online', 'ఆన్‌లైన్') : t('Offline', 'ఆఫ్‌లైన్')}
              </span>
            )}

            {/* Telugu / English Language Toggle */}
            <button
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-navy-200 bg-navy-50 text-navy-800 text-xs font-semibold hover:bg-navy-100 transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-tealbrand-600" />
              <span>{lang === 'en' ? 'తెలుగు' : 'English'}</span>
            </button>

            {/* Quick Voice Button */}
            <Link
              to="/voice"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-tealbrand-600 hover:bg-tealbrand-700 text-white text-xs font-semibold shadow-sm"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('Speak Now', 'మాట్లాడండి')}</span>
            </Link>
          </div>
        </header>

        {/* Offline Banner */}
        {!effectiveOnline && (
          <div className="bg-amber-600 text-white text-xs font-medium px-4 py-2 flex items-center justify-center gap-2">
            <WifiOff className="w-4 h-4" />
            <span>
              {t(
                'You are currently offline. New complaint drafts are saved locally and will sync automatically when connectivity returns.',
                'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు. కొత్త ఫిర్యాదులు ఫోన్‌లోనే సేవ్ అవుతాయి మరియు ఇంటర్నెట్ రాగానే సింక్ అవుతాయి.'
              )}
            </span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 flex items-center justify-around px-2 py-1.5 shadow-lg">
        <Link to="/citizen" className="flex flex-col items-center gap-0.5 text-[10px] font-medium text-slate-600">
          <Home className="w-5 h-5" />
          <span>{t('Home', 'హోమ్')}</span>
        </Link>
        <Link to="/complaints" className="flex flex-col items-center gap-0.5 text-[10px] font-medium text-slate-600">
          <Activity className="w-5 h-5" />
          <span>{t('Track', 'ట్రాక్')}</span>
        </Link>
        <Link
          to="/voice"
          className="-mt-6 w-14 h-14 rounded-full bg-tealbrand-600 text-white shadow-lg flex items-center justify-center border-4 border-white"
          aria-label="Voice Assistant"
        >
          <Mic className="w-6 h-6" />
        </Link>
        <Link to="/land-acquisition" className="flex flex-col items-center gap-0.5 text-[10px] font-medium text-slate-600">
          <Landmark className="w-5 h-5" />
          <span>{t('Land', 'భూమి')}</span>
        </Link>
        <Link to="/map" className="flex flex-col items-center gap-0.5 text-[10px] font-medium text-slate-600">
          <MapPin className="w-5 h-5" />
          <span>{t('Map', 'మ్యాప్')}</span>
        </Link>
      </nav>
    </div>
  );
};
