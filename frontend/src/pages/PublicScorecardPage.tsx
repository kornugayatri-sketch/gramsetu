import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, Clock, Landmark, Scale, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { CATEGORY_META } from '../lib/utils';
import { Card, DemoBanner, PageHeader, StatCard } from '../components/ui';

export const PublicScorecardPage: React.FC = () => {
  const { t } = useLang();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api.get('/analytics/public-scorecard').then((r) => setData(r.data));
  }, []);

  if (!data) {
    return <Card className="p-10 text-center text-sm text-slate-500">Loading public accountability scorecard...</Card>;
  }

  const m = data.metrics;

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Open Village Transparency"
        title={t('Public Accountability Scorecard', 'పబ్లిక్ అకౌంటబిలిటీ స్కోర్‌కార్డ్')}
        subtitle={`${t(data.village_name_en, data.village_name_te)} — ${data.mandal}, ${data.district}`}
      />

      <DemoBanner message={`${data.privacy_notice} All figures shown are demonstration sample metrics.`} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Complaints Received" value={m.total_complaints_received} icon={<ShieldCheck className="w-5 h-5" />} />
        <StatCard label="Officer Marked Resolved" value={m.complaints_marked_resolved} sub="Pending or confirmed" icon={<Clock className="w-5 h-5" />} accent="bg-indigo-50 text-indigo-700" />
        <StatCard label="Citizen-Confirmed" value={m.citizen_confirmed_resolutions} sub="Actually verified fixed" icon={<CheckCircle2 className="w-5 h-5" />} accent="bg-emerald-50 text-emerald-700" />
        <StatCard label="Disputed Closures" value={m.disputed_closures} sub="Citizen said not fixed" icon={<ShieldAlert className="w-5 h-5" />} accent="bg-rose-50 text-rose-700" />
        <StatCard label="Overdue Complaints" value={m.overdue_complaints} icon={<AlertTriangle className="w-5 h-5" />} accent="bg-amber-50 text-amber-700" />
        <StatCard label="Avg Resolution Time" value={`${m.avg_resolution_days} days`} icon={<Clock className="w-5 h-5" />} accent="bg-sky-50 text-sky-700" />
        <StatCard label="Compensation Pending" value={m.compensation_awaiting_verification} sub={`${m.compensation_disputed} disputed`} icon={<Landmark className="w-5 h-5" />} accent="bg-orange-50 text-orange-700" />
        <StatCard label="Objections Under Review" value={m.farmer_objections_under_review} sub={`of ${m.total_farmer_objections} total`} icon={<Scale className="w-5 h-5" />} accent="bg-violet-50 text-violet-700" />
      </div>

      <Card className="p-6">
        <h2 className="font-bold text-navy-900 mb-4">Aggregate Grievances by Category (Anonymized)</h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.category_breakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label_en" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {data.category_breakdown.map((entry: any) => (
                  <Cell key={entry.category} fill={CATEGORY_META[entry.category]?.color || '#0d7a7b'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
