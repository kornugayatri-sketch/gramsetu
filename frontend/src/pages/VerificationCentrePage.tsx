import React, { useEffect, useState } from 'react';
import { CheckCircle2, PhoneCall, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api';
import { formatINR, humanize, STATUS_BADGE } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, PageHeader } from '../components/ui';

export const VerificationCentrePage: React.FC = () => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [compensations, setCompensations] = useState<any[]>([]);
  const [toast, setToast] = useState('');

  const load = () => {
    api.get('/complaints', { params: { limit: 150 } }).then((r) => setComplaints(r.data)).catch(() => {});
    api.get('/compensation').then((r) => setCompensations(r.data)).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const awaitingComplaints = complaints.filter((c) => c.status === 'resolved_pending_verification');
  const disputedComplaints = complaints.filter((c) => c.status === 'disputed' || c.status === 'reopened');
  const flaggedComp = compensations.filter((r) => r.citizen_verification_status !== 'citizen_confirmed');

  const reopenComplaint = async (c: any) => {
    try {
      await api.put(`/complaints/${c.id}/status`, {
        status: 'reopened',
        remark: 'Reopened from Verification Centre after citizen dispute.',
      });
      setToast(`Complaint ${c.tracking_id} reopened for field revisit.`);
      load();
    } catch (err: any) {
      setToast(err.response?.data?.detail || 'Action requires officer/admin login.');
    }
  };

  const triggerSimulatedCall = (label: string) => {
    setToast(`Demo Voice Verification Call queued for ${label}. (Connect ElevenLabs + telephony provider in backend/.env for live outbound calling.)`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Accountability Verification Loop"
        title="Citizen Verification Centre"
        subtitle="Track pending confirmations and disputed closures or compensation payouts before marking work complete."
      />

      <DemoBanner />

      {toast && <div className="rounded-xl bg-tealbrand-50 border border-tealbrand-200 px-4 py-3 text-sm text-tealbrand-900">{toast}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Disputed Complaints */}
        <Card className="p-5 space-y-3 border-t-4 border-t-rose-500">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-600" />
            Disputed / Unresolved Closures ({disputedComplaints.length})
          </h2>
          {disputedComplaints.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No disputed closures right now.</p>
          ) : (
            disputedComplaints.map((c) => (
              <div key={c.id} className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-rose-900">{c.tracking_id}</span>
                    <p className="text-sm font-bold text-navy-900">{c.title}</p>
                    <p className="text-xs text-slate-600">Ward {c.ward_number} • {c.landmark}</p>
                  </div>
                  <Badge className={STATUS_BADGE[c.status]?.cls || ''}>{humanize(c.status)}</Badge>
                </div>
                <div className="flex gap-2">
                  <Button variant="danger" size="sm" onClick={() => reopenComplaint(c)}>Reopen Task</Button>
                  <Button variant="outline" size="sm" onClick={() => triggerSimulatedCall(c.tracking_id)}>
                    <PhoneCall className="w-3.5 h-3.5" /> Follow-up Call (Demo)
                  </Button>
                </div>
              </div>
            ))
          )}
        </Card>

        {/* Awaiting Citizen Verification */}
        <Card className="p-5 space-y-3 border-t-4 border-t-purple-500">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-purple-600" />
            Awaiting Citizen Verification ({awaitingComplaints.length})
          </h2>
          {awaitingComplaints.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">All marked-resolved items are verified.</p>
          ) : (
            awaitingComplaints.map((c) => (
              <div key={c.id} className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200 flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-purple-900">{c.tracking_id}</span>
                  <p className="text-sm font-bold text-navy-900">{c.title}</p>
                  <p className="text-xs text-slate-600">Ward {c.ward_number}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => triggerSimulatedCall(c.tracking_id)}>
                  <PhoneCall className="w-3.5 h-3.5" /> Queue Voice Call
                </Button>
              </div>
            ))
          )}
        </Card>
      </div>

      {/* Compensation Payout Verification */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-navy-900">Compensation Payouts Pending / Disputed ({flaggedComp.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Survey</th>
                <th className="py-2 pr-3">Assessed</th>
                <th className="py-2 pr-3">Officer Paid</th>
                <th className="py-2 pr-3">Officer Status</th>
                <th className="py-2 pr-3">Citizen Verification</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flaggedComp.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 pr-3 font-mono font-semibold text-navy-900">{r.compensation_code}</td>
                  <td className="py-3 pr-3">{r.survey_number}</td>
                  <td className="py-3 pr-3">{formatINR(r.assessed_amount_inr)}</td>
                  <td className="py-3 pr-3 font-semibold">{formatINR(r.recorded_paid_amount_inr)}</td>
                  <td className="py-3 pr-3"><Badge className="bg-slate-100 text-slate-700">{humanize(r.officer_status)}</Badge></td>
                  <td className="py-3 pr-3">
                    <Badge className={r.citizen_verification_status === 'disputed' ? 'bg-rose-50 text-rose-800 border-rose-300' : 'bg-amber-50 text-amber-800 border-amber-300'}>
                      {humanize(r.citizen_verification_status)}
                    </Badge>
                  </td>
                  <td className="py-3">
                    <Button variant="outline" size="sm" onClick={() => triggerSimulatedCall(r.compensation_code)}>
                      <PhoneCall className="w-3.5 h-3.5" /> Verify Call
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
