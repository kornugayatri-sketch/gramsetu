import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { Button, Card, Input } from '../components/ui';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const { lang, toggleLang, t } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [ward, setWard] = useState(1);
  const [voiceConsent, setVoiceConsent] = useState(true);

  const [showDemoPanel, setShowDemoPanel] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const demoAccounts = [
    {
      role: 'citizen',
      phone: '9000000001',
      titleEn: 'Citizen / Farmer',
      titleTe: 'పౌరుడు / రైతు',
      name: 'Ramesh Naik (Ward 3)',
      icon: <Users className="w-4 h-4 text-tealbrand-600" />,
    },
    {
      role: 'officer',
      phone: '9000000002',
      titleEn: 'Panchayat Officer',
      titleTe: 'పంచాయతీ అధికారి',
      name: 'Srinivas Rao',
      icon: <UserCheck className="w-4 h-4 text-navy-700" />,
    },
    {
      role: 'admin',
      phone: '9000000003',
      titleEn: 'Village Administrator',
      titleTe: 'గ్రామ పరిపాలనాధికారి',
      name: 'Padma Kumari',
      icon: <ShieldCheck className="w-4 h-4 text-amber-600" />,
    },
  ];

  const getLandingRoute = (role: string) => {
    if (redirectTarget) return redirectTarget;
    if (role === 'admin') return '/admin';
    if (role === 'officer') return '/officer';
    return '/citizen';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (!/^\d{10}$/.test(phone.replace(/[\s\-()]/g, ''))) {
        setError(t('Please enter a valid 10-digit mobile number.', 'దయచేసి సరైన 10-అంకెల మొబైల్ నంబర్ నమోదు చేయండి.'));
        return;
      }
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError(t('Password must be at least 8 characters and include both letters and numbers.', 'పాస్‌వర్డ్ కనీసం 8 అక్షరాలు ఉండి, అక్షరాలు మరియు అంకెలు కలిగి ఉండాలి.'));
        return;
      }
      if (password !== confirmPassword) {
        setError(t('Passwords do not match.', 'పాస్‌వర్డ్‌లు సరిపోలడం లేదు.'));
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(identifier.trim(), password);
        navigate(getLandingRoute(u.role), { replace: true });
      } else {
        const u = await register({
          full_name: fullName.trim(),
          phone: phone.replace(/[\s\-()]/g, ''),
          email: email.trim() || undefined,
          password,
          ward_number: ward,
          preferred_language: lang,
          voice_call_consent: voiceConsent,
          sms_consent: true,
        });
        navigate(getLandingRoute(u.role), { replace: true });
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || t('Authentication failed. Please check your credentials.', 'లాగిన్ విఫలమైంది. దయచేసి వివరాలు సరిచూసుకోండి.'));
    } finally {
      setSubmitting(false);
    }
  };

  const prefillDemo = (demoPhone: string) => {
    setMode('login');
    setIdentifier(demoPhone);
    setPassword('demo1234');
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] flex flex-col">
      <div className="p-4 sm:p-6 max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-navy-900">
          <ArrowLeft className="w-4 h-4" />
          {t('Back to Home', 'హోమ్‌కు తిరిగి వెళ్లండి')}
        </Link>
        <button
          onClick={toggleLang}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-300 text-xs font-semibold text-navy-800"
        >
          <Globe className="w-3.5 h-3.5 text-tealbrand-600" />
          {lang === 'en' ? 'తెలుగు' : 'English'}
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 pb-12">
        <div className="w-full max-w-md space-y-4">
          <div className="text-center space-y-1">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-navy-800 to-tealbrand-600 text-white font-bold flex items-center justify-center shadow-md">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-navy-900 pt-1">
              {mode === 'login' ? t('Sign in to GRAM SETU', 'గ్రామ సేతులో లాగిన్ అవ్వండి') : t('Create Citizen Account', 'పౌర ఖాతా సృష్టించండి')}
            </h1>
            <p className="text-xs text-slate-500">
              {t('Secure role-based authentication with session refresh & lockout protection', 'సురక్షితమైన రోల్-ఆధారిత ప్రామాణీకరణ')}
            </p>
          </div>

          <Card className="p-6 sm:p-7">
            <div className="flex rounded-xl bg-slate-100 p-1 mb-5">
              <button
                type="button"
                onClick={() => { setMode('login'); setError(''); }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${mode === 'login' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}
              >
                {t('Sign In', 'లాగిన్')}
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setError(''); }}
                className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${mode === 'register' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}
              >
                {t('Register', 'నమోదు')}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'login' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('Mobile Number or Email', 'మొబైల్ నంబర్ లేదా ఇమెయిల్')}
                  </label>
                  <Input
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. 9000000001 or email@example.com"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Full Name', 'పూర్తి పేరు')}</label>
                    <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Suresh Reddy" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('10-Digit Mobile', '10-అంకెల మొబైల్')}</label>
                      <Input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9876543210" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Ward', 'వార్డు')}</label>
                      <Input type="number" min={1} max={12} required value={ward} onChange={(e) => setWard(Number(e.target.value))} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Email (Optional)', 'ఇమెయిల్ (ఐచ్ఛికం)')}</label>
                    <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Password', 'పాస్‌వర్డ్')}</label>
                <div className="relative">
                  <Input
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Min 8 chars, letters + numbers' : '••••••••'}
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

              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Confirm Password', 'పాస్‌వర్డ్ నిర్ధారించండి')}</label>
                    <Input
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={voiceConsent}
                      onChange={(e) => setVoiceConsent(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>
                      {t(
                        'I consent to receive verification & village notice alerts in my preferred language.',
                        'నాకు ఇష్టమైన భాషలో ధృవీకరణ మరియు గ్రామ ప్రకటన అలర్ట్స్ పొందటానికి అంగీకరిస్తున్నాను.'
                      )}
                    </span>
                  </label>
                </>
              )}

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">{error}</div>
              )}

              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                {submitting
                  ? t('Authenticating...', 'ధృవీకరిస్తోంది...')
                  : mode === 'login'
                  ? t('Sign In', 'లాగిన్ అవ్వండి')
                  : t('Create Account', 'ఖాతా సృష్టించండి')}
              </Button>
            </form>
            <div className="mt-4 pt-3 border-t border-slate-100 text-center">
              <Link to="/admin/login" className="text-xs font-semibold text-tealbrand-700 hover:underline">
                {t('Panchayat Admin / Officer Login →', 'పంచాయతీ అడ్మిన్ / అధికారి లాగిన్ →')}
              </Link>
            </div>
          </Card>

          {/* Collapsible Demo Credentials Helper */}
          <Card className="p-4 bg-slate-50/90 border-slate-200">
            <button
              type="button"
              onClick={() => setShowDemoPanel(!showDemoPanel)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-700"
            >
              <span>{t('Demo / Judge Credentials (Click to Prefill)', 'డెమో ఖాతాలు (ఫారమ్‌లో నింపడానికి)')}</span>
              {showDemoPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showDemoPanel && (
              <div className="mt-3 space-y-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => prefillDemo(acc.phone)}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200 hover:border-tealbrand-400 text-left text-xs transition"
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
                <p className="text-[11px] text-slate-500 text-center pt-1">
                  Prefills mobile & demo password; click <strong>Sign In</strong> to authenticate.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
