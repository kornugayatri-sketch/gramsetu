import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  FileText,
  Home,
  Layers,
  Megaphone,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { formatDate, humanize, STATUS_BADGE } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, Input, PageHeader, Select, StatCard, Textarea } from '../components/ui';

export const PanchayatAdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLang();

  const [analytics, setAnalytics] = useState<any>(null);
  const [clusters, setClusters] = useState<any[]>([]);
  const [recentComplaints, setRecentComplaints] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  // Publish Announcement to Citizen Dashboard
  const [category, setCategory] = useState('gram_sabha');
  const [titleEn, setTitleEn] = useState('');
  const [titleTe, setTitleTe] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyTe, setBodyTe] = useState('');
  const [priority, setPriority] = useState('important');
  const [publishing, setPublishing] = useState(false);
  const [publishMsg, setPublishMsg] = useState('');

  const loadAll = async () => {
    const [anRes, clRes, cmpRes, annRes] = await Promise.all([
      api.get('/analytics/village').catch(() => ({ data: null })),
      api.get('/issue-clusters').catch(() => ({ data: [] })),
      api.get('/complaints', { params: { limit: 8 } }).catch(() => ({ data: [] })),
      api.get('/announcements').catch(() => ({ data: [] })),
    ]);
    setAnalytics(anRes.data);
    setClusters(clRes.data || []);
    setRecentComplaints(cmpRes.data || []);
    setAnnouncements((annRes.data || []).slice(0, 4));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    setPublishMsg('');
    try {
      const { data } = await api.post('/announcements', {
        category,
        title_en: titleEn,
        title_te: titleTe || titleEn,
        body_en: bodyEn,
        body_te: bodyTe || bodyEn,
        priority,
      });
      setPublishMsg(
        t(
          `Published to Citizen Dashboard & notified ${data.notified_users} citizen account(s).`,
          `సిటిజన్ డ్యాష్‌బోర్డ్‌లో ప్రచురించబడింది & ${data.notified_users} మందికి అలర్ట్ పంపబడింది.`
        )
      );
      setTitleEn('');
      setTitleTe('');
      setBodyEn('');
      setBodyTe('');
      await loadAll();
    } catch (err: any) {
      setPublishMsg(err.response?.data?.detail || 'Could not publish announcement.');
    } finally {
      setPublishing(false);
    }
  };

  const s = analytics?.summary || {};

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Panchayat Admin Control Center', 'పంచాయతీ అడ్మిన్ నియంత్రణ కేంద్రం')}
        title={t(`Panchayat Admin Dashboard`, `పంచాయతీ అడ్మిన్ డ్యాష్‌బోర్డ్`)}
        subtitle={t(
          `Signed in as ${user?.full_name || 'Administrator'} — Connected live to Citizen Dashboard feeds, clusters, and notifications.`,
          `లాగిన్: ${user?.full_name || 'అడ్మిన్'} — పౌర డ్యాష్‌బోర్డ్, క్లస్టర్లు మరియు ప్రకటనలతో నేరుగా అనుసంధానించబడింది.`
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/citizen">
              <Button variant="teal" size="sm">
                <Home className="w-4 h-4" />
                {t('Open Citizen Dashboard', 'సిటిజన్ డ్యాష్‌బోర్డ్ చూడండి')}
              </Button>
            </Link>
            <Link to="/admin/analytics">
              <Button variant="outline" size="sm">
                <BarChart3 className="w-4 h-4" /> {t('Village Analytics', 'విశ్లేషణలు')}
              </Button>
            </Link>
            <Link to="/admin/gram-sabha">
              <Button variant="primary" size="sm">
                <FileText className="w-4 h-4" /> {t('Gram Sabha PDF', 'గ్రామ సభ PDF')}
              </Button>
            </Link>
          </div>
        }
      />

      <DemoBanner />

      {/* Direct Citizen Connection Banner */}
      <Card className="p-5 bg-gradient-to-r from-navy-900 via-navy-800 to-tealbrand-700 text-white border-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-tealbrand-200">
            {t('Live Citizen ↔ Panchayat Sync', 'పౌరుడు ↔ పంచాయతీ లైవ్ అనుసంధానం')}
          </p>
          <h2 className="text-lg sm:text-xl font-bold">
            {t('Announcements & status updates pushed here appear immediately on Citizen Dashboards.', 'ఇక్కడ ప్రచురించే ప్రకటనలు మరియు స్థితి నవీకరణలు వెంటనే సిటిజన్ డ్యాష్‌బోర్డ్‌లో కనిపిస్తాయి.')}
          </h2>
        </div>
        <Link to="/citizen" className="shrink-0">
          <Button variant="teal" className="bg-tealbrand-500 hover:bg-tealbrand-400">
            <Users className="w-4 h-4" /> {t('Access Citizen Dashboard', 'సిటిజన్ డ్యాష్‌బోర్డ్‌కు వెళ్లండి')}
          </Button>
        </Link>
      </Card>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={t('Citizen Grievances', 'పౌర ఫిర్యాదులు')} value={s.total_complaints ?? '—'} sub={`${s.active_clusters ?? 0} ${t('clusters', 'క్లస్టర్లు')}`} icon={<ClipboardList className="w-5 h-5" />} />
        <StatCard label={t('Citizen Confirmed', 'పౌరులు నిర్ధారించినవి')} value={s.citizen_confirmed ?? '—'} sub={`${s.verification_rate_pct ?? 0}% ${t('verified', 'ధృవీకరణ')}`} icon={<CheckCircle2 className="w-5 h-5" />} accent="bg-emerald-50 text-emerald-700" />
        <StatCard label={t('Disputed / Open', 'వివాదాస్పదం')} value={s.disputed_closures ?? '—'} sub={`${s.awaiting_verification ?? 0} ${t('awaiting verify', 'పెండింగ్')}`} icon={<ShieldAlert className="w-5 h-5" />} accent="bg-rose-50 text-rose-700" />
        <StatCard label={t('Farmer Objections', 'రైతు అభ్యంతరాలు')} value={s.farmer_objections ?? '—'} sub={`${s.compensation_disputed ?? 0} ${t('payout disputes', 'చెల్లింపు వివాదాలు')}`} icon={<Activity className="w-5 h-5" />} accent="bg-amber-50 text-amber-700" />
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Broadcast Announcement directly to Citizen Dashboard */}
        <Card className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-tealbrand-600" />
            <h2 className="font-bold text-navy-900">{t('Broadcast to Citizen Dashboard', 'సిటిజన్ డ్యాష్‌బోర్డ్‌కు ప్రకటన పంపండి')}</h2>
          </div>
          <form onSubmit={handlePublishAnnouncement} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="gram_sabha">Gram Sabha</option>
                  <option value="public_hearing">Public Hearing</option>
                  <option value="village_alert">Village Alert</option>
                  <option value="scheme_deadline">Scheme Deadline</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </Select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title (English)</label>
              <Input required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="e.g. Ward 3 Water Tank Repair Tomorrow" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title (Telugu — optional)</label>
              <Input value={titleTe} onChange={(e) => setTitleTe(e.target.value)} placeholder="ఉదా: రేపు వార్డు 3 వాటర్ ట్యాంక్ మరమ్మత్తు" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message (English)</label>
              <Textarea required rows={2} value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} placeholder="Details for villagers..." />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message (Telugu — optional)</label>
              <Textarea rows={2} value={bodyTe} onChange={(e) => setBodyTe(e.target.value)} placeholder="గ్రామస్థుల కోసం వివరాలు..." />
            </div>
            {publishMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">{publishMsg}</div>
            )}
            <Button type="submit" variant="teal" className="w-full" disabled={publishing}>
              <Send className="w-4 h-4" />
              {publishing ? t('Publishing...', 'ప్రచురిస్తోంది...') : t('Publish to Citizen Dashboard', 'సిటిజన్ డ్యాష్‌బోర్డ్‌లో ప్రచురించండి')}
            </Button>
          </form>
        </Card>

        {/* Right: Live Citizen Feed + Top Priority Clusters */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-navy-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-tealbrand-600" />
                {t('Live Citizen Complaints Feed', 'తాజా పౌర ఫిర్యాదులు')}
              </h2>
              <Link to="/officer/complaints" className="text-xs font-semibold text-tealbrand-700 hover:underline">
                {t('Manage all →', 'అన్నీ నిర్వహించండి →')}
              </Link>
            </div>
            <div className="space-y-2.5">
              {recentComplaints.slice(0, 5).map((c) => {
                const st = STATUS_BADGE[c.status] || { en: c.status, te: c.status, cls: 'bg-slate-100 text-slate-700' };
                return (
                  <div key={c.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-navy-800">{c.tracking_id}</span>
                        <span className="text-[11px] text-slate-500">Ward {c.ward_number}</span>
                      </div>
                      <p className="text-sm font-semibold text-navy-900 truncate">{c.title}</p>
                      <p className="text-[11px] text-slate-500">{c.citizen_name || 'Citizen'} • {formatDate(c.created_at)}</p>
                    </div>
                    <Badge className={st.cls}>{t(st.en, st.te)}</Badge>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-navy-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-navy-700" />
                {t('Top Issue Clusters & Live Announcements', 'ప్రధాన క్లస్టర్లు & ప్రకటనలు')}
              </h2>
              <Link to="/citizen" className="text-xs font-semibold text-tealbrand-700 hover:underline">
                {t('Preview on Citizen Dashboard →', 'సిటిజన్ డ్యాష్‌బోర్డ్‌లో చూడండి →')}
              </Link>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {clusters.slice(0, 2).map((cl) => (
                <div key={cl.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs font-bold text-navy-900">
                    <span className="font-mono">{cl.cluster_code}</span>
                    <Badge className="bg-rose-50 text-rose-800 border-rose-200">{humanize(cl.severity)}</Badge>
                  </div>
                  <p className="text-xs font-semibold text-navy-900 mt-1">{t(cl.title_en, cl.title_te)}</p>
                  <p className="text-[11px] text-tealbrand-700 font-semibold mt-1">{cl.complaint_count} citizens affected</p>
                </div>
              ))}
              {announcements.slice(0, 2).map((a) => (
                <div key={a.id} className="p-3.5 rounded-xl bg-tealbrand-50/60 border border-tealbrand-200">
                  <span className="text-[10px] font-bold uppercase text-tealbrand-800">Active Citizen Alert</span>
                  <p className="text-xs font-bold text-navy-900 mt-0.5">{t(a.title_en, a.title_te)}</p>
                  <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{t(a.body_en, a.body_te)}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
