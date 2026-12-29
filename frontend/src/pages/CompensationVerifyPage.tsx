import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { formatDate, formatINR, humanize } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, Input, PageHeader, Textarea } from '../components/ui';

export const CompensationVerifyPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLang();

  const [records, setRecords] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [claimedAmount, setClaimedAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    if (!user) return;
    api.get('/compensation').then((r) => setRecords(r.data)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [user]);

  const submitVerify = async (compId: number, response: 'confirmed_received' | 'disputed_amount' | 'not_received') => {
    setMsg('');
    try {
      await api.post(`/compensation/${compId}/verify`, {
        response,
        claimed_amount_inr: claimedAmount ? Number(claimedAmount) : undefined,
        notes,
        channel: 'web',
      });
      setActiveId(null);
      setClaimedAmount('');
      setNotes('');
      setMsg('Compensation verification recorded. Disputed payments are flagged for immediate review.');
      load();
    } catch (err: any) {
      setMsg(err.response?.data?.detail || 'Could not record verification.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Two-Way Payment Accountability', 'రెండు వైపుల చెల్లింపు పారదర్శకత')}
        title={t('Compensation Verification', 'పరిహార చెల్లింపు ధృవీకరణ')}
        subtitle={t(
          'Officer-reported payments are NEVER labeled citizen-confirmed until the beneficiary confirms receipt.',
          'అధికారి నమోదు చేసిన చెల్లింపును రైతు నిర్ధారించే వరకు ధృవీకరించబడినట్లు చూపించదు.'
        )}
      />

      <DemoBanner />

      {!user && (
        <Card className="p-6 text-center text-sm text-slate-600">
          Please sign in as a Citizen/Farmer (or Officer/Admin) to view and verify compensation records.
        </Card>
      )}

      {msg && <div className="rounded-xl bg-tealbrand-50 border border-tealbrand-200 px-4 py-3 text-sm text-tealbrand-900">{msg}</div>}

      <div className="grid gap-4">
        {records.map((r) => {
          const isConfirmed = r.citizen_verification_status === 'citizen_confirmed';
          const isDisputed = r.citizen_verification_status === 'disputed';
          return (
            <Card key={r.id} className="p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-navy-900">{r.compensation_code}</span>
                    <span className="text-xs text-slate-500">Survey: {r.survey_number} ({r.area_acres} ac)</span>
                  </div>
                  <h3 className="text-base font-bold text-navy-900 mt-1">{t(r.project_title_en, r.project_title_te)}</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge className="bg-slate-100 text-slate-700 border-slate-300">
                    Officer: {humanize(r.officer_status)}
                  </Badge>
                  <Badge
                    className={
                      isConfirmed
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : isDisputed
                        ? 'bg-rose-50 text-rose-800 border-rose-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }
                  >
                    {isConfirmed ? <CheckCircle2 className="w-3.5 h-3.5" /> : isDisputed ? <ShieldAlert className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    Citizen: {humanize(r.citizen_verification_status)}
                  </Badge>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500">Assessed Amount</p>
                  <p className="font-bold text-navy-900">{formatINR(r.assessed_amount_inr)}</p>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-100">
                  <p className="text-xs text-blue-700">Officer-Recorded Paid</p>
                  <p className="font-bold text-blue-950">{formatINR(r.recorded_paid_amount_inr)}</p>
                  <p className="text-[10px] text-blue-700">{r.payment_reference || 'No ref'} • {formatDate(r.payment_date)}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500">Verification Note</p>
                  <p className="text-xs text-slate-700 mt-0.5">{r.rate_source_note}</p>
                </div>
              </div>

              {user?.role === 'citizen' && (
                <div>
                  {activeId === r.id ? (
                    <div className="p-4 rounded-xl bg-tealbrand-50/70 border border-tealbrand-200 space-y-3">
                      <p className="text-xs font-bold text-navy-900">
                        Did you receive {formatINR(r.recorded_paid_amount_inr)} in your bank account?
                      </p>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <Input
                          type="number"
                          value={claimedAmount}
                          onChange={(e) => setClaimedAmount(e.target.value)}
                          placeholder="Actual amount received (₹, if different)"
                        />
                        <Textarea
                          rows={1}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Notes / bank reference mismatch..."
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="success" size="sm" onClick={() => submitVerify(r.id, 'confirmed_received')}>
                          <CheckCircle2 className="w-4 h-4" /> Confirm Received
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => submitVerify(r.id, 'disputed_amount')}>
                          <XCircle className="w-4 h-4" /> Dispute Amount
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => submitVerify(r.id, 'not_received')}>
                          Not Received
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setActiveId(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <Button variant={isConfirmed ? 'outline' : 'teal'} size="sm" onClick={() => setActiveId(r.id)}>
                      {isConfirmed ? 'Update Verification' : 'Confirm or Dispute Payment'}
                    </Button>
                  )}
                </div>
              )}

              {(r.verifications || []).length > 0 && (
                <div className="border-t border-slate-100 pt-3 space-y-1.5">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Citizen Verification History</p>
                  {r.verifications.map((v: any) => (
                    <div key={v.id} className="text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2 flex flex-wrap justify-between gap-2">
                      <span><strong>{humanize(v.response)}</strong> {v.claimed_amount_inr ? `(Reported: ${formatINR(v.claimed_amount_inr)})` : ''} — {v.notes}</span>
                      <span className="text-slate-400">{formatDate(v.verified_at)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
};
