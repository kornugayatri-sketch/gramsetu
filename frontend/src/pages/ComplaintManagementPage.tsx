import React, { useEffect, useState } from 'react';
import { Layers, UserPlus } from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { CATEGORY_META, humanize, STATUS_BADGE } from '../lib/utils';
import { Badge, Button, Card, Input, PageHeader, Select, Textarea } from '../components/ui';

export const ComplaintManagementPage: React.FC = () => {
  const { t } = useLang();
  const [tab, setTab] = useState<'clusters' | 'individual'>('clusters');
  const [clusters, setClusters] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState<any>(null);
  const [newStatus, setNewStatus] = useState('in_progress');
  const [staffName, setStaffName] = useState('M. Krishna (Lineman)');
  const [department, setDepartment] = useState('Rural Water Supply');
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const load = async () => {
    const [clRes, cRes] = await Promise.all([
      api.get('/issue-clusters'),
      api.get('/complaints', { params: { status: statusFilter || undefined, limit: 150 } }),
    ]);
    setClusters(clRes.data);
    setComplaints(cRes.data);
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setMsg('');
    setErrMsg('');
    try {
      await api.put(`/complaints/${editing.id}/status`, {
        status: newStatus,
        assign_staff_name: staffName || undefined,
        assign_department: department || undefined,
        remark: remark || `Updated to ${newStatus}`,
      });
      setMsg(
        newStatus === 'resolved_pending_verification'
          ? `Marked ${editing.tracking_id} as Resolved (Awaiting Citizen Verification). Citizen notification sent!`
          : `Updated ${editing.tracking_id} to ${humanize(newStatus)}.`
      );
      setEditing(null);
      setRemark('');
      await load();
    } catch (err: any) {
      setErrMsg(err.response?.data?.detail || 'Update failed. Officer or Admin role required.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Officer Workspace"
        title={t('Complaint Management & Clusters', 'ఫిర్యాదుల నిర్వహణ & క్లస్టర్లు')}
        subtitle="Officers cannot mark a complaint as citizen-confirmed directly; use 'Request Citizen Verification' to close the loop honestly."
      />

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-900">{msg}</div>}
      {errMsg && <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-900">{errMsg}</div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex bg-slate-200/70 p-1 rounded-xl">
          <button
            onClick={() => setTab('clusters')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${tab === 'clusters' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}
          >
            <Layers className="w-3.5 h-3.5 inline mr-1" /> Issue Clusters ({clusters.length})
          </button>
          <button
            onClick={() => setTab('individual')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition ${tab === 'individual' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}
          >
            Individual Records ({complaints.length})
          </button>
        </div>
        {tab === 'individual' && (
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-56">
            <option value="">All Statuses</option>
            {Object.entries(STATUS_BADGE).map(([k, v]) => (
              <option key={k} value={k}>{v.en}</option>
            ))}
          </Select>
        )}
      </div>

      {tab === 'clusters' ? (
        <div className="grid md:grid-cols-2 gap-4">
          {clusters.map((cl) => {
            const cat = CATEGORY_META[cl.category] || CATEGORY_META.other;
            return (
              <Card key={cl.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-navy-800">{cl.cluster_code}</span>
                      <Badge className={cat.bg}>{t(cat.en, cat.te)}</Badge>
                    </div>
                    <h3 className="text-base font-bold text-navy-900 mt-1">{t(cl.title_en, cl.title_te)}</h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-2xl font-extrabold text-tealbrand-700">{cl.complaint_count}</div>
                    <div className="text-[10px] font-semibold uppercase text-slate-500">citizens</div>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{t(cl.summary_en, cl.summary_te)}</p>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <Badge className="bg-slate-100 text-slate-700">Ward {cl.ward_number}</Badge>
                  <Badge className="bg-amber-50 text-amber-800 border-amber-200">Priority {cl.priority_score}</Badge>
                  <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">{cl.citizen_confirmed_count} confirmed</Badge>
                  <Badge className="bg-purple-50 text-purple-800 border-purple-200">{cl.awaiting_verification_count} awaiting</Badge>
                  {cl.disputed_count > 0 && <Badge className="bg-rose-50 text-rose-800 border-rose-200">{cl.disputed_count} disputed</Badge>}
                </div>
                <Button variant="outline" size="sm" onClick={() => { setTab('individual'); }}>
                  View Preserved Individual Complaints
                </Button>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-8 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="p-3">Tracking ID</th>
                  <th className="p-3">Title & Ward</th>
                  <th className="p-3">Cluster</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.map((c) => {
                  const st = STATUS_BADGE[c.status] || { en: c.status, cls: 'bg-slate-100 text-slate-700' };
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="p-3 font-mono font-semibold text-navy-900 whitespace-nowrap">{c.tracking_id}</td>
                      <td className="p-3">
                        <p className="font-semibold text-navy-900">{c.title}</p>
                        <p className="text-[11px] text-slate-500">Ward {c.ward_number} • {c.landmark || '—'} {c.citizen_name ? `• ${c.citizen_name}` : ''}</p>
                      </td>
                      <td className="p-3 font-mono text-[11px]">{c.cluster_code} ({c.cluster_count})</td>
                      <td className="p-3"><Badge className={st.cls}>{st.en}</Badge></td>
                      <td className="p-3">
                        <Button variant="teal" size="sm" onClick={() => { setEditing(c); setNewStatus(c.status === 'resolved_pending_verification' ? 'in_progress' : 'resolved_pending_verification'); }}>
                          Update
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <Card className="lg:col-span-4 p-5 sticky top-20">
            {!editing ? (
              <p className="text-sm text-slate-500 text-center py-8">Select a complaint row to assign staff, update status, or request citizen verification.</p>
            ) : (
              <form onSubmit={handleUpdate} className="space-y-3.5">
                <div>
                  <p className="font-mono text-xs font-bold text-tealbrand-700">{editing.tracking_id}</p>
                  <h3 className="font-bold text-navy-900 text-sm">{editing.title}</h3>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Next Status</label>
                  <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved_pending_verification">Resolved — Request Citizen Verification</option>
                    <option value="reopened">Reopened</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1"><UserPlus className="w-3.5 h-3.5" /> Assign Staff</label>
                  <Input value={staffName} onChange={(e) => setStaffName(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <Input value={department} onChange={(e) => setDepartment(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Officer Remark</label>
                  <Textarea rows={3} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Describe field work completed..." />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" className="flex-1" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Update'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}

      {/* Always-visible Edit Modal on mobile/scrolled screens */}
      {editing && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-4">
          <Card className="w-full max-w-md p-5 bg-white space-y-3.5">
            <div>
              <p className="font-mono text-xs font-bold text-tealbrand-700">{editing.tracking_id}</p>
              <h3 className="font-bold text-navy-900 text-sm">{editing.title}</h3>
            </div>
            <form onSubmit={handleUpdate} className="space-y-3">
              <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved_pending_verification">Resolved — Request Citizen Verification</option>
                <option value="reopened">Reopened</option>
              </Select>
              <Input value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Assign Staff" />
              <Input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Department" />
              <Textarea rows={2} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Officer remark..." />
              <div className="flex gap-2">
                <Button type="submit" variant="primary" className="flex-1" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Update'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
};
