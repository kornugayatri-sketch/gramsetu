import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardList, Layers, Scale, ShieldAlert } from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { humanize } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, PageHeader, StatCard } from '../components/ui';

export const OfficerDashboard: React.FC = () => {
  const { t } = useLang();
  const [analytics, setAnalytics] = useState<any>(null);
  const [clusters, setClusters] = useState<any[]>([]);

  useEffect(() => {
    api.get('/analytics/village').then((r) => setAnalytics(r.data)).catch(() => {});
    api.get('/issue-clusters').then((r) => setClusters(r.data)).catch(() => {});
  }, []);

  const s = analytics?.summary || {};

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Panchayat Officer Desk', 'పంచాయతీ అధికారి డెస్క్')}
        title={t('Action Queue & Priority Clusters', 'చర్యల క్యూ & ప్రాధాన్యత క్లస్టర్లు')}
        subtitle={t(
          'Resolve root-cause clusters instead of getting buried in duplicate tickets. Citizen confirmation closes the loop.',
          'డూప్లికేట్ ఫిర్యాదుల బదులు మూల సమస్యల క్లస్టర్లను పరిష్కరించండి.'
        )}
        actions={
          <div className="flex gap-2">
            <Link to="/officer/complaints"><Button variant="teal" size="sm">Manage Complaints</Button></Link>
            <Link to="/officer/verifications"><Button variant="primary" size="sm">Verification Centre</Button></Link>
          </div>
        }
      />

      <DemoBanner />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Grievances" value={s.total_complaints ?? '—'} sub={`${s.active_clusters ?? 0} issue clusters`} icon={<ClipboardList className="w-5 h-5" />} />
        <StatCard label="Awaiting Verification" value={s.awaiting_verification ?? '—'} sub="Officer marked resolved" icon={<AlertTriangle className="w-5 h-5" />} accent="bg-purple-50 text-purple-700" />
        <StatCard label="Disputed Closures" value={s.disputed_closures ?? '—'} sub="Needs field revisit" icon={<ShieldAlert className="w-5 h-5" />} accent="bg-rose-50 text-rose-700" />
        <StatCard label="Citizen Confirmed" value={s.citizen_confirmed ?? '—'} sub={`${s.verification_rate_pct ?? 0}% verified`} icon={<CheckCircle2 className="w-5 h-5" />} accent="bg-emerald-50 text-emerald-700" />
      </div>

      {/* Priority Issue Clusters */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-navy-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-tealbrand-600" />
            Village Issue Intelligence Clusters
          </h2>
          <Link to="/officer/complaints" className="text-xs font-semibold text-tealbrand-700 hover:underline">Open full manager →</Link>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {clusters.slice(0, 6).map((cl) => (
            <div key={cl.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-bold text-navy-800">{cl.cluster_code}</span>
                  <h3 className="text-sm font-bold text-navy-900 mt-0.5">{t(cl.title_en, cl.title_te)}</h3>
                </div>
                <Badge
                  className={
                    cl.severity === 'critical'
                      ? 'bg-rose-50 text-rose-800 border-rose-300'
                      : cl.severity === 'high'
                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                      : 'bg-sky-50 text-sky-800 border-sky-200'
                  }
                >
                  {humanize(cl.severity)}
                </Badge>
              </div>
              <p className="text-xs text-slate-600">{t(cl.summary_en, cl.summary_te)}</p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-navy-800">
                <span>👥 {cl.complaint_count} citizens affected</span>
                <span>⚡ Score: {cl.priority_score}</span>
                <span>Ward {cl.ward_number}</span>
                {cl.disputed_count > 0 && <span className="text-rose-700">⚠ {cl.disputed_count} disputed</span>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-navy-900 flex items-center gap-2"><Scale className="w-4 h-4 text-amber-600" /> Farmer Objections Under Review</h3>
            <p className="text-sm text-slate-600 mt-1">{s.farmer_objections ?? 0} preserved individual objection(s) awaiting officer notes / hearing.</p>
          </div>
          <Link to="/land-acquisition/objections"><Button variant="outline" size="sm">Review</Button></Link>
        </Card>
        <Card className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-navy-900">Compensation Verification Alerts</h3>
            <p className="text-sm text-slate-600 mt-1">{s.compensation_disputed ?? 0} disputed • {s.compensation_awaiting ?? 0} awaiting citizen confirmation.</p>
          </div>
          <Link to="/officer/verifications"><Button variant="teal" size="sm">Inspect</Button></Link>
        </Card>
      </div>
    </div>
  );
};
