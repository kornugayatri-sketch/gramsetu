import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CloudOff, HelpCircle, RefreshCw, Search, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { useOffline } from '../contexts/OfflineContext';
import { api } from '../lib/api';
import { CATEGORY_META, formatDate, STATUS_BADGE } from '../lib/utils';
import { Badge, Button, Card, Input, PageHeader, Textarea } from '../components/ui';

export const ComplaintTrackingPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLang();
  const { drafts, syncNow, effectiveOnline, isSyncing } = useOffline();

  const [complaints, setComplaints] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [mineOnly, setMineOnly] = useState(Boolean(user && user.role === 'citizen'));
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/complaints', {
        params: { mine_only: mineOnly && Boolean(user), search: search || undefined, limit: 100 },
      });
      setComplaints(data);
    } catch {
      setComplaints([]);
    }
  };

  useEffect(() => {
    load();
  }, [mineOnly, user]);

  const openDetail = async (id: number) => {
    setMsg('');
    const { data } = await api.get(`/complaints/${id}`);
    setSelected(data);
  };

  const submitVerify = async (response: 'yes_resolved' | 'no_unresolved' | 'need_help') => {
    if (!selected) return;
    setVerifying(true);
    setMsg('');
    try {
      await api.post(`/complaints/${selected.id}/verify`, {
        response,
        feedback,
        channel: 'web',
      });
      setFeedback('');
      await openDetail(selected.id);
      await load();
      setMsg('Thank you! Your verification response has been permanently recorded.');
    } catch (err: any) {
      setMsg(err.response?.data?.detail || 'Verification failed. Ensure you own this complaint.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Transparent Lifecycle', 'పారదర్శక ట్రాకింగ్')}
        title={t('Track & Verify Complaints', 'ఫిర్యాదుల ట్రాకింగ్ & ధృవీకరణ')}
        subtitle={t(
          'Every individual complaint is preserved even when clustered. Confirm whether resolved work was actually completed.',
          'క్లస్టర్ చేసినా ప్రతి ఫిర్యాదు భద్రపరచబడుతుంది. పని నిజంగా పూర్తయిందో లేదో ఇక్కడ ధృవీకరించండి.'
        )}
        actions={
          <Link to="/complaints/new">
            <Button variant="teal" size="sm">+ {t('New Complaint', 'కొత్త ఫిర్యాదు')}</Button>
          </Link>
        }
      />

      {/* Offline Draft Queue */}
      {drafts.length > 0 && (
        <Card className="p-4 border-l-4 border-l-amber-500 bg-amber-50/70">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 font-bold text-amber-950 text-sm">
              <CloudOff className="w-4 h-4" />
              {t('Local Offline Drafts', 'ఆఫ్‌లైన్ డ్రాఫ్ట్‌లు')} ({drafts.length})
            </div>
            <Button variant="outline" size="sm" onClick={() => syncNow()} disabled={!effectiveOnline || isSyncing}>
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {t('Sync Now', 'ఇప్పుడే సింక్ చేయండి')}
            </Button>
          </div>
          <div className="space-y-2">
            {drafts.map((d) => (
              <div key={d.offline_client_id} className="bg-white rounded-xl p-3 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-navy-900">{d.title}</p>
                  <p className="text-slate-500">Ward {d.ward_number} • {d.tracking_id ? `Registered ID: ${d.tracking_id}` : 'Tracking ID assigned after registration'}</p>
                </div>
                <Badge
                  className={
                    d.sync_state === 'registered'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : d.sync_state === 'submitted'
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }
                >
                  {d.sync_state === 'pending_sync' ? 'Pending Sync' : d.sync_state === 'submitted' ? 'Submitted' : d.sync_state === 'registered' ? 'Registered' : 'Retry Needed'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder={t('Search by tracking ID, landmark, or keyword...', 'ట్రాకింగ్ ఐడి లేదా సమస్య పేరుతో వెతకండి...')}
            className="pl-10"
          />
        </div>
        <Button variant="primary" onClick={load}>{t('Search', 'వెతకండి')}</Button>
        {user && (
          <Button variant={mineOnly ? 'teal' : 'outline'} onClick={() => setMineOnly(!mineOnly)}>
            {mineOnly ? t('Showing Mine', 'నావి మాత్రమే') : t('Showing Village', 'గ్రామం మొత్తం')}
          </Button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* List */}
        <div className="lg:col-span-7 space-y-3">
          {complaints.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">{t('No complaints found matching your filter.', 'ఫిర్యాదులు కనిపించలేదు.')}</Card>
          ) : (
            complaints.map((c) => {
              const st = STATUS_BADGE[c.status] || { en: c.status, te: c.status, cls: 'bg-slate-100 text-slate-700' };
              const cat = CATEGORY_META[c.category] || CATEGORY_META.other;
              const isSelected = selected?.id === c.id;
              return (
                <Card
                  key={c.id}
                  onClick={() => openDetail(c.id)}
                  className={`p-4 cursor-pointer transition hover:shadow-card ${isSelected ? 'ring-2 ring-tealbrand-500' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-xs font-bold text-navy-800">{c.tracking_id}</span>
                        <Badge className={cat.bg}>{t(cat.en, cat.te)}</Badge>
                        <span className="text-[11px] text-slate-500">Ward {c.ward_number}</span>
                      </div>
                      <h3 className="text-sm font-bold text-navy-900">{c.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5 telugu-text">{c.description}</p>
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Cluster: <strong className="font-mono">{c.cluster_code}</strong> ({c.cluster_count} reports) • {formatDate(c.created_at)}
                      </p>
                    </div>
                    <Badge className={st.cls}>{t(st.en, st.te)}</Badge>
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Detail & Citizen Verification Loop */}
        <Card className="lg:col-span-5 p-5 sticky top-20">
          {!selected ? (
            <p className="text-sm text-slate-500 text-center py-10">
              {t('Select a complaint to inspect its timeline and submit citizen verification.', 'వివరాలు మరియు ధృవీకరణ కోసం ఒక ఫిర్యాదును ఎంచుకోండి.')}
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="font-mono text-xs font-bold text-tealbrand-700">{selected.tracking_id}</p>
                <h2 className="text-lg font-bold text-navy-900 mt-0.5">{selected.title}</h2>
                <p className="text-sm text-slate-600 mt-1 telugu-text">{selected.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div><span className="text-slate-500">Ward:</span> <strong>{selected.ward_number}</strong></div>
                <div><span className="text-slate-500">Priority:</span> <strong className="capitalize">{selected.priority}</strong></div>
                <div><span className="text-slate-500">Cluster:</span> <strong className="font-mono">{selected.cluster_code}</strong></div>
                <div><span className="text-slate-500">Staff:</span> <strong>{selected.assigned_staff || 'Unassigned'}</strong></div>
              </div>

              {/* Citizen Verification Action Box */}
              {selected.status === 'resolved_pending_verification' && (
                <div className="p-4 rounded-xl bg-purple-50 border-2 border-purple-300 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-purple-900">
                    {t('Citizen Voice Verification Loop', 'పౌర ధృవీకరణ')}
                  </p>
                  <p className="text-xs text-purple-900">
                    {t(
                      'An officer marked this complaint as resolved. Was the problem actually fixed on ground?',
                      'అధికారి ఈ సమస్య పరిష్కారమైనట్లు నమోదు చేశారు. నిజంగా పని పూర్తయిందా?'
                    )}
                  </p>
                  <Textarea
                    rows={2}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder={t('Optional feedback...', 'మీ అభిప్రాయం (ఐచ్ఛికం)...')}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Button variant="success" size="sm" disabled={verifying} onClick={() => submitVerify('yes_resolved')}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('Yes, Resolved', 'అవును')}
                    </Button>
                    <Button variant="danger" size="sm" disabled={verifying} onClick={() => submitVerify('no_unresolved')}>
                      <XCircle className="w-3.5 h-3.5" /> {t('No, Still Open', 'కాలేదు')}
                    </Button>
                    <Button variant="outline" size="sm" disabled={verifying} onClick={() => submitVerify('need_help')}>
                      <HelpCircle className="w-3.5 h-3.5" /> {t('Need Help', 'సహాయం')}
                    </Button>
                  </div>
                </div>
              )}

              {msg && <div className="text-xs rounded-xl bg-tealbrand-50 border border-tealbrand-200 px-3 py-2 text-tealbrand-900">{msg}</div>}

              {/* Timeline */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">{t('Audit Timeline', 'స్థితి చరిత్ర')}</h4>
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {(selected.updates || []).map((u: any) => (
                    <div key={u.id} className="pl-3 border-l-2 border-tealbrand-400 text-xs">
                      <p className="font-semibold text-navy-900 capitalize">{u.new_status.replace(/_/g, ' ')}</p>
                      <p className="text-slate-600">{u.remark}</p>
                      <p className="text-[10px] text-slate-400">{u.actor_role} • {formatDate(u.created_at)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
