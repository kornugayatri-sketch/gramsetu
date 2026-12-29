import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CheckCircle2, Sparkles, TrendingUp } from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { CATEGORY_META, humanize } from '../lib/utils';
import { Badge, Card, DemoBanner, PageHeader, StatCard } from '../components/ui';

export const VillageAnalyticsPage: React.FC = () => {
  const { t } = useLang();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api.get('/analytics/village').then((r) => setData(r.data)).catch(() => {});
  }, []);

  if (!data) {
    return <Card className="p-10 text-center text-sm text-slate-500">Loading village intelligence...</Card>;
  }

  const s = data.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Village Administrator Intelligence"
        title={t('Village Analytics & Predictions', 'గ్రామ విశ్లేషణ & ముందస్తు అంచనాలు')}
        subtitle={`${data.village.name_en} • ${data.village.total_wards} Wards • Population ${data.village.population.toLocaleString()}`}
      />

      <DemoBanner />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Complaints" value={s.total_complaints} sub={`${s.active_clusters} clusters`} icon={<Activity className="w-5 h-5" />} />
        <StatCard label="Citizen Confirmed" value={s.citizen_confirmed} sub={`${s.verification_rate_pct}% confirmed rate`} icon={<CheckCircle2 className="w-5 h-5" />} accent="bg-emerald-50 text-emerald-700" />
        <StatCard label="Disputed Closures" value={s.disputed_closures} sub="Needs review" icon={<AlertTriangle className="w-5 h-5" />} accent="bg-rose-50 text-rose-700" />
        <StatCard label="Farmer Objections" value={s.farmer_objections} sub={`${s.compensation_disputed} payout dispute(s)`} icon={<TrendingUp className="w-5 h-5" />} accent="bg-amber-50 text-amber-700" />
      </div>

      {/* Charts Row 1 */}
      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-5">
          <h3 className="font-bold text-navy-900 mb-4">Ward-wise Grievance Breakdown</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.ward_counts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="ward" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="pending" name="Pending" fill="#0f294a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="confirmed" name="Citizen Confirmed" fill="#0d7a7b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="disputed" name="Disputed" fill="#e11d48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5">
          <h3 className="font-bold text-navy-900 mb-4">Complaints by Category</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.category_counts} dataKey="count" nameKey="label_en" cx="50%" cy="50%" outerRadius={90} label>
                  {data.category_counts.map((entry: any) => (
                    <Cell key={entry.category} fill={CATEGORY_META[entry.category]?.color || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Monthly Trend */}
      <Card className="p-5">
        <h3 className="font-bold text-navy-900 mb-4">Monthly Grievance & Verification Trend</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.monthly_trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="received" name="Received" stroke="#0f294a" strokeWidth={2.5} />
              <Line type="monotone" dataKey="confirmed" name="Citizen Confirmed" stroke="#0d7a7b" strokeWidth={2.5} />
              <Line type="monotone" dataKey="disputed" name="Disputed" stroke="#e11d48" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Predictive Village Issue Intelligence */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-navy-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-tealbrand-600" />
              Predictive Village Issue Intelligence
            </h2>
            <p className="text-xs text-slate-500">
              Historical recurrence patterns with confidence estimates — NOT guaranteed future outcomes.
            </p>
          </div>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(data.predictions || []).map((p: any, idx: number) => (
            <div key={idx} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-navy-900">Ward {p.ward_number} • {t(p.category_label_en, p.category_label_te)}</span>
                <Badge className={p.risk_level === 'high' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'}>
                  {humanize(p.risk_level)} Risk
                </Badge>
              </div>
              <p className="text-xs text-slate-700">{t(p.forecast_note_en, p.forecast_note_te)}</p>
              <div className="text-[11px] text-slate-500 flex justify-between pt-1 border-t border-slate-200/70">
                <span>Confidence: <strong>{Math.round(p.confidence * 100)}%</strong></span>
                <span>History: {p.supporting_total_complaints} complaints</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
