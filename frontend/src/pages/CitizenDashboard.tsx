import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bell,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Landmark,
  Mic,
  Scale,
  Volume2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { useOffline } from '../contexts/OfflineContext';
import { api } from '../lib/api';
import { formatDate, formatINR, STATUS_BADGE, speakBrowserTTS } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, PageHeader, StatCard } from '../components/ui';

export const CitizenDashboard: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useLang();
  const { drafts } = useOffline();

  const [complaints, setComplaints] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [compensations, setCompensations] = useState<any[]>([]);

  useEffect(() => {
    api.get('/complaints', { params: { mine_only: Boolean(user), limit: 6 } }).then((r) => setComplaints(r.data)).catch(() => {});
    api.get('/announcements').then((r) => setAnnouncements(r.data.slice(0, 3))).catch(() => {});
    if (user) {
      api.get('/compensation').then((r) => setCompensations(r.data)).catch(() => {});
    }
  }, [user]);

  const awaitingVerification = complaints.filter((c) => c.status === 'resolved_pending_verification');
  const pendingComp = compensations.filter((c) => c.citizen_verification_status === 'awaiting_verification');
  const offlinePending = drafts.filter((d) => d.sync_state === 'pending_sync').length;

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Citizen & Farmer Hub', 'పౌర & రైతు కేంద్రం')}
        title={t(`Namaste, ${user?.full_name || 'Villager'}`, `నమస్తే, ${user?.full_name || 'గ్రామస్థులకు స్వాగతం'}`)}
        subtitle={t(
          'Speak your problem in Telugu or English, track real resolutions, and stay informed on land & village rights.',
          'తెలుగు లేదా ఇంగ్లీష్‌లో మీ సమస్యను చెప్పండి, పరిష్కారాన్ని ట్రాక్ చేయండి, మీ హక్కులను తెలుసుకోండి.'
        )}
        actions={
          user && (user.role === 'admin' || user.role === 'officer') ? (
            <Link to="/admin">
              <Button variant="primary" size="sm">
                {t('Back to Panchayat Admin Dashboard', 'పంచాయతీ అడ్మిన్ డ్యాష్‌బోర్డ్‌కు వెళ్లండి')}
              </Button>
            </Link>
          ) : undefined
        }
      />

      <DemoBanner />

      {/* Hero Voice CTA Banner */}
      <Card className="p-6 sm:p-8 bg-gradient-to-r from-navy-900 via-navy-800 to-tealbrand-700 text-white border-0 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center md:text-left">
          <h2 className="text-2xl sm:text-3xl font-bold">
            {t('Prefer speaking instead of typing?', 'టైప్ చేయడానికి బదులుగా మాట్లాడండి!')}
          </h2>
          <p className="text-tealbrand-100 text-sm sm:text-base max-w-xl">
            {t(
              'Tap the microphone and say: "మా వీధిలో మూడు రోజులుగా నీళ్లు రావడం లేదు" or ask about land notices, compensation, or government schemes.',
              'మైక్రోఫోన్ నొక్కి చెప్పండి: "మా వీధిలో మూడు రోజులుగా నీళ్లు రావడం లేదు" — లేదా భూ సేకరణ, పరిహారం, పథకాల గురించి అడగండి.'
            )}
          </p>
          <div className="pt-2 flex flex-wrap gap-3 justify-center md:justify-start">
            <Link to="/voice">
              <Button variant="teal" size="lg" className="bg-tealbrand-500 hover:bg-tealbrand-400">
                <Mic className="w-5 h-5" />
                {t('Open Voice Assistant', 'వాయిస్ అసిస్టెంట్ తెరవండి')}
              </Button>
            </Link>
            <Link to="/complaints/new">
              <Button variant="outline" size="lg" className="bg-white/10 text-white border-white/30 hover:bg-white/20">
                <ClipboardList className="w-4 h-4" />
                {t('Register Form', 'ఫారమ్ ద్వారా నమోదు')}
              </Button>
            </Link>
          </div>
        </div>
        <Link
          to="/voice"
          className="relative mic-pulse w-24 h-24 rounded-full bg-tealbrand-500 hover:bg-tealbrand-400 text-white flex items-center justify-center shadow-2xl shrink-0"
          aria-label="Start Voice Assistant"
        >
          <Mic className="w-10 h-10" />
        </Link>
      </Card>

      {/* Action Required Alerts */}
      {(awaitingVerification.length > 0 || pendingComp.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4">
          {awaitingVerification.length > 0 && (
            <Card className="p-5 border-l-4 border-l-purple-600 bg-purple-50/60">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-purple-950">
                    {awaitingVerification.length} {t('Complaint(s) Awaiting Your Verification', 'ఫిర్యాదులు మీ ధృవీకరణ కోసం వేచి ఉన్నాయి')}
                  </h3>
                  <p className="text-xs text-purple-800 mt-1">
                    {t('An officer marked work as resolved. Confirm if it is truly fixed.', 'అధికారి సమస్య పరిష్కారమైనట్లు నమోదు చేశారు. దయచేసి నిర్ధారించండి.')}
                  </p>
                </div>
                <Link to="/complaints">
                  <Button variant="primary" size="sm">{t('Verify Now', 'ధృవీకరించండి')}</Button>
                </Link>
              </div>
            </Card>
          )}
          {pendingComp.length > 0 && (
            <Card className="p-5 border-l-4 border-l-amber-500 bg-amber-50/60">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-amber-950">
                    {pendingComp.length} {t('Compensation Payout Awaiting Confirmation', 'పరిహార చెల్లింపు ధృవీకరణ పెండింగ్')}
                  </h3>
                  <p className="text-xs text-amber-900 mt-1">
                    {t(`Recorded amount: ${formatINR(pendingComp[0].recorded_paid_amount_inr)}`, `నమోదైన మొత్తం: ${formatINR(pendingComp[0].recorded_paid_amount_inr)}`)}
                  </p>
                </div>
                <Link to="/compensation/verify">
                  <Button variant="teal" size="sm">{t('Confirm / Dispute', 'నిర్ధారించండి')}</Button>
                </Link>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Quick KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label={t('My Complaints', 'నా ఫిర్యాదులు')}
          value={complaints.length}
          sub={offlinePending > 0 ? `${offlinePending} pending sync` : t('Synced', 'సింక్ అయ్యింది')}
          icon={<Activity className="w-5 h-5" />}
          accent="bg-sky-50 text-sky-700"
        />
        <StatCard
          label={t('To Verify', 'ధృవీకరణ పెండింగ్')}
          value={awaitingVerification.length}
          sub={t('Officer marked resolved', 'అధికారి పరిష్కరించారు')}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="bg-purple-50 text-purple-700"
        />
        <StatCard
          label={t('Land & Payouts', 'భూమి & పరిహారం')}
          value={compensations.length}
          sub={`${pendingComp.length} ${t('awaiting confirm', 'పెండింగ్')}`}
          icon={<Landmark className="w-5 h-5" />}
          accent="bg-amber-50 text-amber-700"
        />
        <StatCard
          label={t('Village Alerts', 'గ్రామ ప్రకటనలు')}
          value={announcements.length}
          sub={t('Read aloud available', 'ఆడియోలో వినవచ్చు')}
          icon={<Bell className="w-5 h-5" />}
          accent="bg-tealbrand-50 text-tealbrand-700"
        />
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { to: '/complaints/new', en: 'Report Issue', te: 'ఫిర్యాదు చేయండి', icon: <ClipboardList className="w-5 h-5 text-tealbrand-600" /> },
          { to: '/complaints', en: 'Track Status', te: 'స్థితి చూడండి', icon: <Activity className="w-5 h-5 text-sky-600" /> },
          { to: '/land-acquisition', en: 'Land Notices', te: 'భూ నోటీసులు', icon: <Landmark className="w-5 h-5 text-amber-600" /> },
          { to: '/land-acquisition/objections', en: 'Objections', te: 'రైతు అభ్యంతరాలు', icon: <Scale className="w-5 h-5 text-rose-600" /> },
          { to: '/compensation/estimator', en: 'Estimator', te: 'పరిహార అంచనా', icon: <Calculator className="w-5 h-5 text-indigo-600" /> },
          { to: '/schemes', en: 'Govt Schemes', te: 'ప్రభుత్వ పథకాలు', icon: <BookOpen className="w-5 h-5 text-emerald-600" /> },
        ].map((q) => (
          <Link key={q.to} to={q.to}>
            <Card className="p-4 text-center hover:shadow-card hover:border-tealbrand-300 transition h-full flex flex-col items-center justify-center gap-2">
              <div className="p-2.5 rounded-xl bg-slate-50">{q.icon}</div>
              <span className="text-xs font-semibold text-navy-900">{t(q.en, q.te)}</span>
            </Card>
          </Link>
        ))}
      </div>

      {/* Bottom 2 columns: Recent complaints + Announcements */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-navy-900">{t('Recent Complaints', 'తాజా ఫిర్యాదులు')}</h3>
            <Link to="/complaints" className="text-xs font-semibold text-tealbrand-700 hover:underline">
              {t('View all', 'అన్నీ చూడండి')}
            </Link>
          </div>
          <div className="space-y-3">
            {complaints.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">{t('No complaints yet.', 'ఇంకా ఫిర్యాదులు లేవు.')}</p>
            ) : (
              complaints.slice(0, 4).map((c) => {
                const st = STATUS_BADGE[c.status] || { en: c.status, te: c.status, cls: 'bg-slate-100 text-slate-700' };
                return (
                  <div key={c.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-tealbrand-700 font-semibold">{c.tracking_id}</p>
                      <p className="text-sm font-semibold text-navy-900 truncate">{c.title}</p>
                      <p className="text-xs text-slate-500">Ward {c.ward_number} • {c.cluster_count} linked reports</p>
                    </div>
                    <Badge className={st.cls}>{t(st.en, st.te)}</Badge>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-navy-900">{t('Public Village Announcements', 'గ్రామ ప్రకటనలు')}</h3>
            <Link to="/notifications" className="text-xs font-semibold text-tealbrand-700 hover:underline">
              {t('All alerts', 'అన్నీ చూడండి')}
            </Link>
          </div>
          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-navy-900">{t(a.title_en, a.title_te)}</p>
                  <button
                    onClick={() => speakBrowserTTS(t(`${a.title_en}. ${a.body_en}`, `${a.title_te}. ${a.body_te}`), lang)}
                    className="p-1.5 rounded-lg bg-tealbrand-50 text-tealbrand-700 hover:bg-tealbrand-100 shrink-0"
                    title="Read aloud"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-600">{t(a.body_en, a.body_te)}</p>
                {a.event_date && <p className="text-[11px] font-medium text-navy-700">Event Date: {formatDate(a.event_date)}</p>}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
