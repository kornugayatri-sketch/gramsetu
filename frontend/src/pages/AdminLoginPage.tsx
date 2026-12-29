import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { Button, Card, Input } from '../components/ui';

export const AdminLoginPage: React.FC = () => {
  const { login, logout } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoPanel, setShowDemoPanel] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const adminDemoAccounts = [
    {
      role: 'admin',
      phone: '9000000003',
      titleEn: 'Panchayat / Village Administrator',
      titleTe: 'పంచాయతీ / గ్రామ పరిపాలనాధికారి',
      name: 'Padma Kumari',
      icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
    },
    {
      role: 'officer',
      phone: '9000000002',
      titleEn: 'Panchayat Officer',
      titleTe: 'పంచాయతీ అధికారి',
      name: 'Srinivas Rao',
      icon: <UserCheck className="w-4 h-4 text-navy-700" />,
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(identifier.trim(), password);
      if (user.role !== 'admin' && user.role !== 'officer') {
        await logout();
        setError(
          t(
            'Access denied: Citizen accounts cannot sign in via the Panchayat Admin portal. Please use Citizen Login.',
            'ప్రవేశం నిరాకరించబడింది: పౌర ఖాతాలు పంచాయతీ అడ్మిన్ పోర్టల్‌లో లాగిన్ కాలేవు. దయచేసి సిటిజన్ లాగిన్ ఉపయోగించండి.'
          )
        );
        return;
      }
      navigate(user.role === 'admin' ? '/admin' : '/officer', { replace: true });
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
          t('Admin authentication failed. Please check your credentials.', 'అడ్మిన్ లాగిన్ విఫలమైంది. దయచేసి వివరాలు సరిచూసుకోండి.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const prefill = (phone: string) => {
    setIdentifier(phone);
    setPassword('demo1234');
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-[#0f294a] to-[#083840] flex flex-col text-white">
      <div className="p-4 sm:p-6 max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link to="/login" className="inline-flex items-center gap-2 text-sm font-medium text-slate-200 hover:text-white">
          <ArrowLeft className="w-4 h-4" />
          {t('Citizen Login', 'సిటిజన్ లాగిన్')}
        </Link>
        <button
          onClick={toggleLang}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-white hover:bg-white/20"
        >
          <Globe className="w-3.5 h-3.5 text-tealbrand-300" />
          {lang === 'en' ? 'తెలుగు' : 'English'}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 pb-12">
        <div className="w-full max-w-md space-y-4">
          <div className="text-center space-y-1.5">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-tealbrand-500 text-navy-900 font-bold flex items-center justify-center shadow-xl">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-200 text-[11px] font-semibold uppercase tracking-wider">
              {t('Authorized Governance Portal', 'అధికారిక పరిపాలన పోర్టల్')}
            </span>
            <h1 className="text-2xl font-bold text-white pt-1">
              {t('Panchayat Admin Login', 'పంచాయతీ అడ్మిన్ లాగిన్')}
            </h1>
            <p className="text-xs text-slate-300">
              {t(
                'Sign in with Village Administrator or Panchayat Officer credentials',
                'గ్రామ పరిపాలనాధికారి లేదా పంచాయతీ అధికారి వివరాలతో లాగిన్ అవ్వండి'
              )}
            </p>
          </div>

          <Card className="p-6 sm:p-7 text-slate-900">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('Official Mobile Number or Email', 'అధికారిక మొబైల్ నంబర్ లేదా ఇమెయిల్')}
                </label>
                <Input
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. 9000000003 or admin.demo@gramsetu.local"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Password', 'పాస్‌వర్డ్')}</label>
                <div className="relative">
                  <Input
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">{error}</div>
              )}

              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                {submitting ? t('Verifying Role...', 'పాత్రను తనిఖీ చేస్తోంది...') : t('Sign In to Admin Dashboard', 'అడ్మిన్ డ్యాష్‌బోర్డ్‌లోకి ప్రవేశించండి')}
              </Button>
            </form>
          </Card>

          <Card className="p-4 bg-white/10 backdrop-blur border-white/15 text-white">
            <button
              type="button"
              onClick={() => setShowDemoPanel(!showDemoPanel)}
              className="w-full flex items-center justify-between text-xs font-semibold text-tealbrand-100"
            >
              <span>{t('Demo Admin / Officer Credentials (Prefill)', 'డెమో అడ్మిన్ / అధికారి ఖాతాలు')}</span>
              {showDemoPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showDemoPanel && (
              <div className="mt-3 space-y-2">
                {adminDemoAccounts.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => prefill(acc.phone)}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white text-slate-900 hover:bg-tealbrand-50 text-left text-xs transition"
                  >
                    <div className="flex items-center gap-2.5">
                      {acc.icon}
                      <div>
                        <div className="font-bold text-navy-900">{t(acc.titleEn, acc.titleTe)}</div>
                        <div className="text-[11px] text-slate-500">{acc.name} • {acc.phone}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-tealbrand-700">Prefill</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
