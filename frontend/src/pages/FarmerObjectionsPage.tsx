import React, { useEffect, useRef, useState } from 'react';
import { Mic, Scale, ShieldAlert, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { WavMicRecorder } from '../lib/micRecorder';
import { formatDate, humanize, OBJECTION_GROUP_LABELS } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, Input, PageHeader, Select, Textarea } from '../components/ui';

export const FarmerObjectionsPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useLang();

  const [projects, setProjects] = useState<any[]>([]);
  const [data, setData] = useState<{ total_objections: number; issue_group_summary: any[]; objections: any[]; governance_note: string }>({
    total_objections: 0, issue_group_summary: [], objections: [], governance_note: '',
  });
  const [filterGroup, setFilterGroup] = useState('');

  // Form
  const [projectId, setProjectId] = useState<number>(1);
  const [surveyNumber, setSurveyNumber] = useState('');
  const [issueGroup, setIssueGroup] = useState('valuation_dispute');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [listening, setListening] = useState(false);
  const recorderRef = useRef<WavMicRecorder | null>(null);

  const load = async () => {
    const res = await api.get('/land-acquisition/objections', { params: { issue_group: filterGroup || undefined } });
    setData(res.data);
  };

  useEffect(() => {
    api.get('/land-acquisition/notices').then((r) => {
      setProjects(r.data);
      if (r.data[0]) setProjectId(r.data[0].id);
    });
  }, []);

  useEffect(() => {
    load();
  }, [filterGroup]);

  const dictateDetails = async () => {
    setStatusMsg('');
    if (listening && recorderRef.current) {
      setListening(false);
      try {
        const res = await recorderRef.current.stopAndTranscribe(lang);
        if (res.text) {
          setDetails((prev) => (prev ? `${prev} ${res.text}` : res.text));
          if (!summary) setSummary(res.text.slice(0, 70));
        }
      } catch (err: any) {
        setStatusMsg(err.response?.data?.detail || err.message || 'Voice transcription failed.');
      }
      return;
    }
    try {
      const rec = new WavMicRecorder();
      await rec.start();
      recorderRef.current = rec;
      setListening(true);
    } catch (err: any) {
      setStatusMsg(err.message || 'Could not access microphone.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setStatusMsg('Please sign in first to submit a farmer objection.');
      return;
    }
    setSubmitting(true);
    setStatusMsg('');
    try {
      const res = await api.post('/land-acquisition/objections', {
        project_id: projectId,
        survey_number: surveyNumber,
        issue_group: issueGroup,
        summary,
        details,
        language: lang,
        source_channel: 'web',
      });
      if (file && res.data.id) {
        const fd = new FormData();
        fd.append('entity_type', 'objection');
        fd.append('entity_id', String(res.data.id));
        fd.append('file_type', 'document');
        fd.append('file', file);
        await api.post('/evidence', fd).catch(() => {});
      }
      setStatusMsg(`Objection ${res.data.objection_code} recorded and preserved for human review.`);
      setSurveyNumber('');
      setSummary('');
      setDetails('');
      setFile(null);
      await load();
    } catch (err: any) {
      setStatusMsg(err.response?.data?.detail || 'Failed to submit objection.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Farmer Objection Intelligence', 'రైతు అభ్యంతరాల కేంద్రం')}
        title={t('Submit & Track Farmer Objections', 'రైతు అభ్యంతరాలు నమోదు & ట్రాకింగ్')}
        subtitle={t(
          'Objections are grouped by concern type for transparent hearing agendas while preserving every individual record and evidence file.',
          'అభ్యంతరాలు సమస్య రకం ప్రకారం వర్గీకరించబడినా, ప్రతి రైతు పత్రం మరియు సాక్ష్యం పూర్తిగా భద్రపరచబడుతుంది.'
        )}
      />

      <DemoBanner message="AI must NOT automatically reject objections or make legal decisions. All submissions below are routed to human review." />

      {/* Issue Group Summary Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilterGroup('')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${!filterGroup ? 'bg-navy-800 text-white border-navy-800' : 'bg-white text-slate-700 border-slate-300'}`}
        >
          All Groups ({data.total_objections})
        </button>
        {data.issue_group_summary.map((g) => {
          const lbl = OBJECTION_GROUP_LABELS[g.issue_group] || { en: humanize(g.issue_group), te: g.issue_group };
          const active = filterGroup === g.issue_group;
          return (
            <button
              key={g.issue_group}
              onClick={() => setFilterGroup(active ? '' : g.issue_group)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${active ? 'bg-tealbrand-600 text-white border-tealbrand-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}
            >
              {t(lbl.en, lbl.te)} ({g.count})
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Submission Form */}
        <Card className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-navy-900 flex items-center gap-2">
              <Scale className="w-5 h-5 text-tealbrand-600" />
              {t('File New Objection', 'కొత్త అభ్యంతరం నమోదు')}
            </h2>
            <Button type="button" variant={listening ? 'danger' : 'outline'} size="sm" onClick={dictateDetails}>
              <Mic className="w-3.5 h-3.5" /> {listening ? 'Stop & Send' : 'Voice'}
            </Button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Project</label>
              <Select value={projectId} onChange={(e) => setProjectId(Number(e.target.value))}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{t(p.title_en, p.title_te)}</option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Survey No.</label>
                <Input value={surveyNumber} onChange={(e) => setSurveyNumber(e.target.value)} placeholder="e.g. 112/A" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Group</label>
                <Select value={issueGroup} onChange={(e) => setIssueGroup(e.target.value)}>
                  {Object.entries(OBJECTION_GROUP_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{t(lbl.en, lbl.te)}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Summary</label>
              <Input required value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Brief reason for objection" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Objection</label>
              <Textarea required rows={4} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Describe your concern in Telugu or English..." />
            </div>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-600 cursor-pointer">
              <Upload className="w-4 h-4 text-tealbrand-600" />
              <span>{file ? file.name : 'Attach supporting document / photo (optional)'}</span>
              <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
            {statusMsg && <div className="p-2.5 rounded-xl bg-tealbrand-50 border border-tealbrand-200 text-xs text-tealbrand-900">{statusMsg}</div>}
            <Button type="submit" variant="teal" className="w-full" disabled={submitting}>
              {submitting ? 'Submitting...' : t('Submit Objection for Human Review', 'సమీక్ష కోసం అభ్యంతరం నమోదు చేయండి')}
            </Button>
          </form>
        </Card>

        {/* Preserved Objections List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-100 px-3 py-2 rounded-xl">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{data.governance_note}</span>
          </div>
          {data.objections.map((o) => {
            const lbl = OBJECTION_GROUP_LABELS[o.issue_group] || { en: humanize(o.issue_group), te: o.issue_group };
            return (
              <Card key={o.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-800">{o.objection_code}</span>
                      <Badge className="bg-orange-50 text-orange-800 border-orange-200">{t(lbl.en, lbl.te)}</Badge>
                      {o.survey_number && <span className="text-xs font-mono text-slate-500">Sy: {o.survey_number}</span>}
                    </div>
                    <h3 className="text-sm font-bold text-navy-900 mt-1">{o.summary}</h3>
                  </div>
                  <Badge className="bg-blue-50 text-blue-800 border-blue-200">{humanize(o.status)}</Badge>
                </div>
                <p className="text-xs text-slate-600 telugu-text">{o.details}</p>
                {o.officer_notes && (
                  <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-700">
                    <strong>Officer Review Note:</strong> {o.officer_notes}
                  </p>
                )}
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>{o.project_title_en}</span>
                  <span>{formatDate(o.created_at)}</span>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
};
