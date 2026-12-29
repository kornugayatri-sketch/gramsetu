import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, Calendar, CheckCircle2, FileText, MapPin, Scale, Volume2 } from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { formatDate, formatINR, humanize, speakBrowserTTS } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, PageHeader } from '../components/ui';

export const LandAcquisitionPage: React.FC = () => {
  const { lang, t } = useLang();
  const [notices, setNotices] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [activeProject, setActiveProject] = useState<number | null>(null);

  useEffect(() => {
    api.get('/land-acquisition/notices').then((r) => {
      setNotices(r.data);
      if (r.data[0]) setActiveProject(r.data[0].id);
    });
    api.get('/land-acquisition/records').then((r) => setRecords(r.data));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Land Rights Transparency Centre', 'భూ హక్కుల పారదర్శక కేంద్రం')}
        title={t('Land Acquisition Tracker', 'భూ సేకరణ సమాచార ట్రాకర్')}
        subtitle={t(
          'Understand affected villages, survey numbers, hearing dates, and objection deadlines in plain Telugu and English.',
          'ప్రభావిత గ్రామాలు, సర్వే నంబర్లు, ప్రజా విచారణ తేదీలు మరియు అభ్యంతర గడువులను సులభంగా తెలుసుకోండి.'
        )}
        actions={
          <div className="flex gap-2">
            <Link to="/compensation/estimator">
              <Button variant="outline" size="sm"><Calculator className="w-4 h-4" /> {t('Impact Simulator', 'పరిహార అంచనా')}</Button>
            </Link>
            <Link to="/land-acquisition/objections">
              <Button variant="teal" size="sm"><Scale className="w-4 h-4" /> {t('Submit Objection', 'అభ్యంతరం నమోదు')}</Button>
            </Link>
          </div>
        }
      />

      <DemoBanner message="Demonstration Data Only: Land acquisition projects, survey numbers, dates, and reference rates below are fictional demo samples for hackathon presentation and are NOT official government notifications." />

      <div className="grid gap-6">
        {notices.map((p) => {
          const projRecords = records.filter((r) => r.project_id === p.id);
          return (
            <Card key={p.id} className={`p-6 transition ${activeProject === p.id ? 'border-tealbrand-400' : ''}`}>
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy-800">{p.project_code}</span>
                    <Badge className="bg-amber-50 text-amber-800 border-amber-200">{humanize(p.status)}</Badge>
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200">DEMO DATA</Badge>
                  </div>
                  <h2 className="text-xl font-bold text-navy-900">{t(p.title_en, p.title_te)}</h2>
                  <p className="text-xs font-medium text-tealbrand-700">{p.department}</p>
                  <p className="text-sm text-slate-600 telugu-text">{t(p.description_en, p.description_te)}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    speakBrowserTTS(
                      t(
                        `${p.title_en}. Public hearing on ${p.public_hearing_date}. Objection deadline ${p.objection_deadline}.`,
                        `${p.title_te}. ప్రజా విచారణ తేదీ ${p.public_hearing_date}. అభ్యంతర గడువు ${p.objection_deadline}.`
                      ),
                      lang
                    )
                  }
                >
                  <Volume2 className="w-4 h-4 text-tealbrand-600" /> {t('Read Aloud', 'వినండి')}
                </Button>
              </div>

              {/* Key Dates & Info Grid */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-[11px] text-slate-500 flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Notification Date</p>
                  <p className="text-sm font-bold text-navy-900 mt-0.5">{formatDate(p.notification_date)}</p>
                  <p className="text-[10px] text-slate-500 font-mono truncate">{p.notification_number}</p>
                </div>
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
                  <p className="text-[11px] text-sky-700 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Public Hearing</p>
                  <p className="text-sm font-bold text-sky-950 mt-0.5">{formatDate(p.public_hearing_date)}</p>
                  <p className="text-[10px] text-sky-800 truncate">{p.public_hearing_venue}</p>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-100">
                  <p className="text-[11px] text-rose-700 flex items-center gap-1"><Scale className="w-3.5 h-3.5" /> Objection Deadline</p>
                  <p className="text-sm font-bold text-rose-950 mt-0.5">{formatDate(p.objection_deadline)}</p>
                  <p className="text-[10px] text-rose-800">{p.objection_count} preserved objection(s)</p>
                </div>
                <div className="p-3 rounded-xl bg-tealbrand-50 border border-tealbrand-100">
                  <p className="text-[11px] text-tealbrand-700 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> Affected Area</p>
                  <p className="text-sm font-bold text-tealbrand-950 mt-0.5">{p.total_area_acres} Acres</p>
                  <p className="text-[10px] text-tealbrand-800 truncate">{(p.affected_villages || []).join(', ')}</p>
                </div>
              </div>

              {/* Rate Transparency Note */}
              <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong>Reference Rate:</strong>{' '}
                  {p.official_base_rate_per_acre ? (
                    <span>{formatINR(p.official_base_rate_per_acre)} / acre — <span className="text-amber-700">{p.rate_source_reference}</span></span>
                  ) : (
                    <span className="text-slate-600">No verified official rate loaded yet (simulator will not invent a rate).</span>
                  )}
                </div>
                <Link to={`/compensation/estimator?project=${p.id}`} className="font-semibold text-tealbrand-700 hover:underline">
                  Open Impact Simulator →
                </Link>
              </div>

              {/* Survey Records Table */}
              {projRecords.length > 0 && (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Survey No.</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Extent (Acres)</th>
                        <th className="py-2 pr-3">Survey Status</th>
                        <th className="py-2 pr-3">Available Valuation</th>
                        <th className="py-2">Stage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {projRecords.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-navy-900">{r.survey_number}</td>
                          <td className="py-2.5 pr-3">{humanize(r.land_category)}</td>
                          <td className="py-2.5 pr-3">{r.area_acres}</td>
                          <td className="py-2.5 pr-3">
                            {r.is_survey_verified ? (
                              <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200"><CheckCircle2 className="w-3 h-3" /> Verified (Demo)</Badge>
                            ) : (
                              <Badge className="bg-amber-50 text-amber-800 border-amber-200">Pending Verification</Badge>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">{r.verified_valuation_inr ? formatINR(r.verified_valuation_inr) : 'Not published'}</td>
                          <td className="py-2.5">{humanize(r.acquisition_stage)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
