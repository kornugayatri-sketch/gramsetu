import React, { useEffect, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CheckCircle2, Download, FileText, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { formatDate, formatINR, humanize } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, PageHeader } from '../components/ui';

export const GramSabhaReportPage: React.FC = () => {
  const [reports, setReports] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [month, setMonth] = useState('2026-12');
  const [generating, setGenerating] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const { data } = await api.get('/analytics/gram-sabha-reports');
    setReports(data);
    if (data[0] && !selected) setSelected(data[0]);
  };

  useEffect(() => {
    load();
  }, []);

  const generateReport = async () => {
    setGenerating(true);
    setMsg('');
    try {
      const { data } = await api.post('/analytics/gram-sabha-reports/generate', null, {
        params: { report_month: month },
      });
      setSelected(data);
      await load();
      setMsg(`Generated ${data.report_code} (${data.ai_mode} mode). Human review required before finalizing budget.`);
    } catch (err: any) {
      setMsg(err.response?.data?.detail || 'Requires Admin or Officer login.');
    } finally {
      setGenerating(false);
    }
  };

  const markReviewed = async () => {
    if (!selected) return;
    await api.put(`/analytics/gram-sabha-reports/${selected.id}/review`);
    setSelected({ ...selected, human_reviewed: true });
    load();
  };

  const exportPDF = () => {
    if (!selected?.report_json) return;
    const r = selected.report_json;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.setTextColor(15, 41, 74);
    doc.text('GRAM SETU - Gram Sabha Priority Report', 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(80);
    doc.text(`${r.village_name_en} | Month: ${r.report_month} | Code: ${selected.report_code}`, 14, 25);
    doc.text('NOTICE: AI-assisted draft for human Gram Sabha review. Not a final budget decision.', 14, 31);

    doc.setFontSize(11);
    doc.setTextColor(15, 41, 74);
    doc.text('Executive Summary', 14, 41);
    doc.setFontSize(9.5);
    doc.setTextColor(40);
    const wrapped = doc.splitTextToSize(r.executive_summary || '', 182);
    doc.text(wrapped, 14, 47);

    autoTable(doc, {
      startY: 66,
      head: [['Cluster', 'Issue', 'Ward', 'Affected', 'Severity', 'Score']],
      body: (r.recurring_problems || []).map((p: any) => [
        p.cluster_code, p.title_en, `Ward ${p.ward_number}`, p.affected_citizens, humanize(p.severity), p.priority_score,
      ]),
    });

    const nextY = (doc as any).lastAutoTable.finalY + 10;
    autoTable(doc, {
      startY: nextY,
      head: [['Ward', 'Total', 'Pending', 'Confirmed', 'Disputed', 'Primary Issue']],
      body: (r.ward_summaries || []).map((w: any) => [
        `Ward ${w.ward_number}`, w.total_complaints, w.pending, w.citizen_confirmed, w.disputed, w.primary_issue_en,
      ]),
    });

    const nextY2 = (doc as any).lastAutoTable.finalY + 10;
    autoTable(doc, {
      startY: nextY2,
      head: [['Suggested Budget Category (For Review)', 'Basis', 'Priority Tier']],
      body: (r.suggested_budget_categories || []).map((b: any) => [b.category_en, b.basis_en, b.suggested_tier]),
    });

    doc.save(`GramSetu_GramSabha_${r.report_month}.pdf`);
  };

  const r = selected?.report_json;

  return (
    <div className="space-y-6">
      <PageHeader
        badge="AI Gram Sabha Priority Generator"
        title="Monthly Gram Sabha Briefs"
        subtitle="Convert village complaints, disputed closures, and land concerns into structured, exportable PDF agendas for human review."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white"
            />
            <Button variant="teal" size="sm" onClick={generateReport} disabled={generating}>
              <Sparkles className="w-4 h-4" />
              {generating ? 'Generating...' : 'Generate New Brief'}
            </Button>
            {selected && (
              <Button variant="primary" size="sm" onClick={exportPDF}>
                <Download className="w-4 h-4" /> Export PDF
              </Button>
            )}
          </div>
        }
      />

      <DemoBanner message="HUMAN GOVERNANCE REQUIRED: AI suggestions below are discussion aids only. AI does NOT make final budget allocations or legal decisions." />
      {msg && <div className="rounded-xl bg-tealbrand-50 border border-tealbrand-200 px-4 py-2.5 text-xs text-tealbrand-900">{msg}</div>}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Saved Reports List */}
        <Card className="lg:col-span-3 p-4 space-y-2">
          <p className="text-xs font-bold uppercase text-slate-500 mb-2">Generated Reports</p>
          {reports.map((rep) => (
            <button
              key={rep.id}
              onClick={() => setSelected(rep)}
              className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                selected?.id === rep.id ? 'bg-navy-800 text-white border-navy-800' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <div className="font-mono font-bold">{rep.report_code}</div>
              <div className={selected?.id === rep.id ? 'text-tealbrand-200' : 'text-slate-500'}>
                {rep.report_month} • {rep.ai_mode}
              </div>
            </button>
          ))}
        </Card>

        {/* Report Body */}
        {r && (
          <Card className="lg:col-span-9 p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-tealbrand-600" />
                  <h2 className="text-xl font-bold text-navy-900">Gram Sabha Priority Report — {r.report_month}</h2>
                </div>
                <p className="text-xs text-slate-500 mt-1">{r.village_name_en} • Generated {formatDate(r.generated_at)} • Mode: {selected.ai_mode}</p>
              </div>
              <div className="flex items-center gap-2">
                {selected.human_reviewed ? (
                  <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200"><CheckCircle2 className="w-3.5 h-3.5" /> Human Reviewed</Badge>
                ) : (
                  <Button variant="outline" size="sm" onClick={markReviewed}>Mark Human Reviewed</Button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-navy-50 border border-navy-100 text-sm text-navy-900 leading-relaxed">
              {r.executive_summary}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-xs text-slate-500">Complaints</p><p className="text-xl font-bold text-navy-900">{r.overview.total_complaints}</p></div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200"><p className="text-xs text-emerald-700">Confirmed</p><p className="text-xl font-bold text-emerald-900">{r.overview.citizen_confirmed_resolutions}</p></div>
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200"><p className="text-xs text-rose-700">Disputed</p><p className="text-xl font-bold text-rose-900">{r.overview.disputed_or_reopened}</p></div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200"><p className="text-xs text-amber-700">Comp. Disputed</p><p className="text-xl font-bold text-amber-900">{r.compensation_summary.disputed}</p></div>
            </div>

            <div>
              <h3 className="font-bold text-navy-900 mb-2">Suggested Gram Sabha Discussion Topics</h3>
              <ul className="space-y-2 text-sm">
                {(r.suggested_discussion_topics || []).map((tItem: any, i: number) => (
                  <li key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <span>{tItem.topic_en}</span>
                    <Badge className="bg-amber-50 text-amber-800 border-amber-200">{humanize(tItem.priority)}</Badge>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-navy-900 mb-2">Suggested Budget Review Categories (Draft)</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                    <tr><th className="p-2.5">Category</th><th className="p-2.5">Evidence Basis</th><th className="p-2.5">Review Tier</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(r.suggested_budget_categories || []).map((b: any, idx: number) => (
                      <tr key={idx}>
                        <td className="p-2.5 font-semibold text-navy-900">{b.category_en}</td>
                        <td className="p-2.5 text-slate-600">{b.basis_en}</td>
                        <td className="p-2.5"><Badge className="bg-tealbrand-50 text-tealbrand-800 border-tealbrand-200">{b.suggested_tier}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              <strong>Compensation Overview (Aggregate):</strong> Assessed {formatINR(r.compensation_summary.total_assessed_inr)} • Officer-recorded paid {formatINR(r.compensation_summary.total_officer_recorded_paid_inr)} • {r.compensation_summary.citizen_confirmed} confirmed, {r.compensation_summary.awaiting_verification} awaiting verification, {r.compensation_summary.disputed} disputed.
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
