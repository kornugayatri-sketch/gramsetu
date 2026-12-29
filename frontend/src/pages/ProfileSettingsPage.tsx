import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Database, KeyRound, RefreshCw, Shield, Upload, WifiOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { useOffline } from '../contexts/OfflineContext';
import { api } from '../lib/api';
import { Badge, Button, Card, DemoBanner, Input, PageHeader } from '../components/ui';

export const ProfileSettingsPage: React.FC = () => {
  const { user, refreshUser, logout } = useAuth();
  const { lang, setLang, t } = useLang();
  const { simulateOffline, setSimulateOffline, drafts, syncNow, isSyncing } = useOffline();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [ward, setWard] = useState(user?.ward_number || 1);
  const [voiceConsent, setVoiceConsent] = useState(user?.voice_call_consent ?? true);
  const [smsConsent, setSmsConsent] = useState(user?.sms_consent ?? true);
  const [waConsent, setWaConsent] = useState(user?.whatsapp_consent ?? false);
  const [msg, setMsg] = useState('');

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  // AP Dataset & CSV Importer state (Officer/Admin)
  const [csvTarget, setCsvTarget] = useState<'villages' | 'schemes' | 'land_records'>('villages');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [datasetMsg, setDatasetMsg] = useState('');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      await api.put('/auth/me', {
        full_name: fullName,
        ward_number: ward,
        preferred_language: lang,
        voice_call_consent: voiceConsent,
        sms_consent: smsConsent,
        whatsapp_consent: waConsent,
      });
      await refreshUser();
      setMsg('Profile & consent preferences updated.');
    } catch (err: any) {
      setMsg(err.response?.data?.detail || 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr('');
    setPwMsg('');
    if (newPassword !== confirmNewPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    try {
      const { data } = await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPwMsg(data.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(async () => {
        await logout();
        navigate('/login');
      }, 1500);
    } catch (err: any) {
      setPwErr(err.response?.data?.detail || 'Could not update password.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        badge="Preferences, Security & Offline Mode"
        title={t('Profile & Settings', 'ప్రొఫైల్ & సెట్టింగ్స్')}
        subtitle={t(
          'Manage language, notification consent, account password, and offline sync.',
          'భాష, నోటిఫికేషన్ అంగీకారం, పాస్‌వర్డ్ మరియు ఆఫ్‌లైన్ సింక్ సెట్టింగ్స్.'
        )}
      />

      <DemoBanner />

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-navy-900 flex items-center gap-2"><Shield className="w-5 h-5 text-tealbrand-600" /> Profile & Consent</h2>
          {!user ? (
            <p className="text-sm text-slate-500">Please sign in to edit profile and consent preferences.</p>
          ) : (
            <form onSubmit={saveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <Input value={user.phone} disabled className="bg-slate-100" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ward</label>
                  <Input type="number" min={1} max={12} value={ward} onChange={(e) => setWard(Number(e.target.value))} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Language</label>
                <div className="flex gap-2">
                  <Button type="button" variant={lang === 'te' ? 'teal' : 'outline'} size="sm" onClick={() => setLang('te')}>తెలుగు (Telugu)</Button>
                  <Button type="button" variant={lang === 'en' ? 'teal' : 'outline'} size="sm" onClick={() => setLang('en')}>English</Button>
                </div>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1"><Bell className="w-3.5 h-3.5" /> Notification & Voice Consent</p>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={voiceConsent} onChange={(e) => setVoiceConsent(e.target.checked)} />
                  Allow verification & village alert voice calls
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={smsConsent} onChange={(e) => setSmsConsent(e.target.checked)} />
                  Allow SMS notifications
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input type="checkbox" checked={waConsent} onChange={(e) => setWaConsent(e.target.checked)} />
                  Allow WhatsApp notifications (when provider enabled)
                </label>
              </div>
              {msg && <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{msg}</p>}
              <Button type="submit" variant="primary" className="w-full">Save Preferences</Button>
            </form>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="font-bold text-navy-900 flex items-center gap-2"><KeyRound className="w-5 h-5 text-navy-700" /> Change Password</h2>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
                <Input required type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 8 chars, letters + digits)</label>
                <Input required type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <Input required type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} />
              </div>
              {pwErr && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{pwErr}</p>}
              {pwMsg && <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{pwMsg}</p>}
              <Button type="submit" variant="outline" className="w-full">Update Password & Revoke Old Sessions</Button>
            </form>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="font-bold text-navy-900 flex items-center gap-2"><WifiOff className="w-5 h-5 text-amber-600" /> Offline-First Demo Controls</h2>
            <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <p className="text-sm font-bold text-navy-900">Simulate Offline Mode</p>
                <p className="text-xs text-slate-500">Queue new complaints locally as Pending Sync</p>
              </div>
              <input
                type="checkbox"
                checked={simulateOffline}
                onChange={(e) => setSimulateOffline(e.target.checked)}
                className="w-5 h-5 accent-tealbrand-600"
              />
            </div>
            <div className="p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Local Draft Queue</span>
                <Badge className="bg-amber-50 text-amber-800 border-amber-200">{drafts.length} stored</Badge>
              </div>
              <Button variant="teal" size="sm" className="w-full" onClick={() => syncNow()} disabled={isSyncing || simulateOffline}>
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                Sync Pending Drafts Now
              </Button>
            </div>
          </Card>

          {user && (user.role === 'admin' || user.role === 'officer') && (
            <Card className="p-6 space-y-4">
              <h2 className="font-bold text-navy-900 flex items-center gap-2">
                <Database className="w-5 h-5 text-tealbrand-600" /> AP Public Dataset & CSV Importer
              </h2>
              <p className="text-xs text-slate-600">
                Load verified Andhra Pradesh Gram Panchayats & AP State Schemes, or import UTF-8 CSV files (e.g. from LGD / data.gov.in).
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={async () => {
                  try {
                    const { data } = await api.post('/dataset/load-ap-real');
                    setDatasetMsg(data.message);
                  } catch (err: any) {
                    setDatasetMsg(err.response?.data?.detail || 'Could not load AP dataset.');
                  }
                }}
              >
                Sync Verified AP Districts & Schemes
              </Button>
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <select
                  value={csvTarget}
                  onChange={(e) => setCsvTarget(e.target.value as 'villages' | 'schemes' | 'land_records')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="villages">Target: Villages / Gram Panchayats (CSV)</option>
                  <option value="schemes">Target: Government Schemes (CSV)</option>
                  <option value="land_records">Target: Land Records (CSV)</option>
                </select>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 cursor-pointer">
                  <Upload className="w-4 h-4 text-tealbrand-600" />
                  <span>{csvFile ? csvFile.name : 'Choose UTF-8 CSV file'}</span>
                  <input type="file" accept=".csv" className="hidden" onChange={(e) => setCsvFile(e.target.files?.[0] || null)} />
                </label>
                <Button
                  type="button"
                  variant="teal"
                  size="sm"
                  className="w-full"
                  disabled={!csvFile}
                  onClick={async () => {
                    if (!csvFile) return;
                    const fd = new FormData();
                    fd.append('target', csvTarget);
                    fd.append('file', csvFile);
                    try {
                      const { data } = await api.post('/dataset/import-csv', fd);
                      setDatasetMsg(`Imported ${data.inserted} row(s) into ${data.target} (${data.skipped} skipped).`);
                      setCsvFile(null);
                    } catch (err: any) {
                      setDatasetMsg(err.response?.data?.detail || 'CSV import failed.');
                    }
                  }}
                >
                  Import CSV Dataset
                </Button>
              </div>
              {datasetMsg && <p className="text-xs text-tealbrand-900 bg-tealbrand-50 border border-tealbrand-200 rounded-lg px-3 py-2">{datasetMsg}</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
