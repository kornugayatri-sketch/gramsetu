import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Globe,
  Landmark,
  Layers,
  MapPin,
  Mic,
  ShieldCheck,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { Button, Card, DemoBanner } from '../components/ui';

export const LandingPage: React.FC = () => {
  const { lang, toggleLang, t } = useLang();

  const innovations = [
    {
      icon: <Mic className="w-6 h-6 text-tealbrand-600" />,
      titleEn: 'Telugu-English Voice Agent',
      titleTe: 'తెలుగు–ఇంగ్లీష్ వాయిస్ ఏజెంట్',
      descEn: 'Speak naturally in Telugu, English, or mixed speech to report issues, check status, or hear notices aloud.',
      descTe: 'తెలుగు, ఇంగ్లీష్ లేదా మిశ్రమ భాషలో సహజంగా మాట్లాడి సమస్యలు నమోదు చేయండి.',
    },
    {
      icon: <CheckCircle2 className="w-6 h-6 text-emerald-600" />,
      titleEn: 'Citizen Verification Loop',
      titleTe: 'పౌర ధృవీకరణ వ్యవస్థ',
      descEn: 'No officer-marked closure or payout is treated as confirmed until the citizen verifies it.',
      descTe: 'పౌరుడు నిర్ధారించే వరకు ఏ ఫిర్యాదు లేదా పరిహారం పూర్తయినట్లు పరిగణించబడదు.',
    },
    {
      icon: <Layers className="w-6 h-6 text-sky-600" />,
      titleEn: 'Issue Intelligence Clustering',
      titleTe: 'సమస్యల క్లస్టరింగ్ ఇంజిన్',
      descEn: '35 water complaints in Ward 3 appear as 1 high-priority cluster while preserving every individual record.',
      descTe: 'వార్డు 3 లోని 35 నీటి ఫిర్యాదులను ఒక్క క్లస్టర్‌గా చూపి, ప్రతి ఫిర్యాదును భద్రపరుస్తుంది.',
    },
    {
      icon: <Landmark className="w-6 h-6 text-amber-600" />,
      titleEn: 'Land Rights & Impact Simulator',
      titleTe: 'భూ హక్కులు & పరిహార అంచనా',
      descEn: 'Plain-language notices, public hearings, farmer objection tracking, and indicative valuation breakdown.',
      descTe: 'భూ సేకరణ నోటీసులు, ప్రజా విచారణలు, రైతు అభ్యంతరాలు మరియు అంచనా పరిహారం.',
    },
    {
      icon: <MapPin className="w-6 h-6 text-violet-600" />,
      titleEn: 'Geo-Tagged Village Map',
      titleTe: 'గ్రామ సమస్యల మ్యాప్',
      descEn: 'Interactive OpenStreetMap view showing complaint clusters, civic works, and verified land zones.',
      descTe: 'ఫిర్యాదు క్లస్టర్లు మరియు భూ సేకరణ ప్రాంతాలను చూపే లైవ్ మ్యాప్.',
    },
    {
      icon: <WifiOff className="w-6 h-6 text-rose-600" />,
      titleEn: 'Offline-First Experience',
      titleTe: 'ఆఫ్‌లైన్ సపోర్ట్',
      descEn: 'Save drafts locally during poor connectivity and automatically sync when internet returns.',
      descTe: 'ఇంటర్నెట్ లేకపోయినా ఫిర్యాదు సేవ్ చేసి, నెట్‌వర్క్ రాగానే సింక్ చేస్తుంది.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#f4f7fb]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-navy-800 to-tealbrand-600 flex items-center justify-center text-white font-bold shadow">
              GS
            </div>
            <div>
              <div className="font-bold text-navy-900 leading-tight">GRAM SETU</div>
              <div className="text-xs text-tealbrand-700 telugu-text font-medium">గ్రామ సేతు</div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/scorecard" className="hidden md:inline-block text-sm font-medium text-slate-700 hover:text-navy-800">
              {t('Public Scorecard', 'పబ్లిక్ స్కోర్‌కార్డ్')}
            </Link>
            <Link to="/land-acquisition" className="hidden md:inline-block text-sm font-medium text-slate-700 hover:text-navy-800">
              {t('Land Rights', 'భూ హక్కులు')}
            </Link>
            <Link to="/schemes" className="hidden md:inline-block text-sm font-medium text-slate-700 hover:text-navy-800">
              {t('Schemes', 'పథకాలు')}
            </Link>
            <button
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-300 text-xs font-semibold text-navy-800 hover:bg-slate-50"
            >
              <Globe className="w-3.5 h-3.5 text-tealbrand-600" />
              {lang === 'en' ? 'తెలుగు' : 'English'}
            </button>
            <Link to="/login">
              <Button variant="teal" size="sm">
                {t('Enter Platform', 'ప్రవేశించండి')}
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-tealbrand-800 text-white">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_25%_20%,#9fe5e5,transparent_40%),radial-gradient(circle_at_80%_75%,#ffffff,transparent_35%)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 relative z-10 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-tealbrand-100 text-xs font-semibold">
              <Volume2 className="w-3.5 h-3.5" />
              {t('Voice-First Rural Governance Ecosystem', 'వాయిస్-ఫస్ట్ గ్రామీణ పరిపాలన వేదిక')}
            </span>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
              {t('Your Voice. Your Village.', 'మీ గొంతుక. మీ గ్రామం.')}{' '}
              <span className="text-tealbrand-200">{t('Your Rights.', 'మీ హక్కులు.')}</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
              {t(
                'GRAM SETU (Grievance Resolution, AI Mediation & Smart Transparency for Empowering Villages) connects citizens, farmers, and Panchayat officials through Telugu–English voice AI, complaint clustering, citizen-verified closures, and transparent land acquisition tracking.',
                'గ్రామ సేతు తెలుగు–ఇంగ్లీష్ వాయిస్ AI, సమస్యల క్లస్టరింగ్, పౌర ధృవీకరణ, మరియు పారదర్శక భూ సేకరణ సమాచారంతో గ్రామీణ పౌరులు, రైతులు మరియు పంచాయతీ అధికారులను అనుసంధానిస్తుంది.'
              )}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/voice">
                <Button variant="teal" size="lg" className="bg-tealbrand-500 hover:bg-tealbrand-400">
                  <Mic className="w-5 h-5" />
                  {t('Start Voice Assistant', 'వాయిస్ అసిస్టెంట్ ప్రారంభించండి')}
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="outline" size="lg" className="bg-white/10 border-white/30 text-white hover:bg-white/20">
                  {t('Select Demo Role', 'డెమో రోల్ ఎంచుకోండి')}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-4 text-xs text-tealbrand-100">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> {t('No Unverified Closures', 'ధృవీకరణ లేని ముగింపులు లేవు')}
              </span>
              <span className="flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4" /> {t('Data-Backed Gram Sabha Reports', 'గ్రామ సభ నివేదికలు')}
              </span>
            </div>
          </div>

          {/* Interactive Voice Sample Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white/10 backdrop-blur border border-white/20 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-tealbrand-200">
                  {t('Sample Conversation', 'ఉదాహరణ సంభాషణ')}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[11px] font-medium">
                  Telugu + English
                </span>
              </div>
              <div className="space-y-3">
                <div className="rounded-2xl bg-white text-slate-900 p-4 shadow-sm">
                  <p className="text-[11px] font-semibold text-slate-500 mb-1">Citizen / పౌరుడు</p>
                  <p className="text-sm font-medium telugu-text">"మా వీధిలో మూడు రోజులుగా నీళ్లు రావడం లేదు."</p>
                  <p className="text-xs text-slate-500 mt-1">(No drinking water in our street for three days.)</p>
                </div>
                <div className="rounded-2xl bg-tealbrand-600/90 text-white p-4 border border-tealbrand-400/40">
                  <p className="text-[11px] font-semibold text-tealbrand-100 mb-1">GRAM SETU AI</p>
                  <p className="text-sm font-medium telugu-text">
                    "మీ సమస్య అర్థమైంది. వార్డు 3 లో ఇప్పటికే 35 సారూప్య ఫిర్యాదులు ఉన్నాయి. నమోదు చేయమంటారా?"
                  </p>
                </div>
              </div>
              <div className="pt-2 flex items-center justify-center">
                <Link
                  to="/voice"
                  className="relative mic-pulse inline-flex items-center justify-center w-16 h-16 rounded-full bg-tealbrand-500 hover:bg-tealbrand-400 text-white shadow-xl transition"
                >
                  <Mic className="w-7 h-7" />
                </Link>
              </div>
              <p className="text-center text-xs text-tealbrand-100">
                {t('Tap to talk in Telugu or English', 'తెలుగు లేదా ఇంగ్లీష్‌లో మాట్లాడటానికి నొక్కండి')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-14">
        <DemoBanner />

        {/* Key Innovations Grid */}
        <section>
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-navy-900">
              {t('Beyond a Basic Complaint Portal', 'సాధారణ ఫిర్యాదు పోర్టల్ కంటే మిన్న')}
            </h2>
            <p className="mt-2 text-slate-600 text-sm sm:text-base">
              {t(
                'Six core innovations turning rural voices into transparent action and Gram Sabha intelligence.',
                'గ్రామీణ సమస్యలను పారదర్శక చర్యలుగా మరియు గ్రామ సభ ప్రాధాన్యతలుగా మార్చే ఆరు ఆవిష్కరణలు.'
              )}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {innovations.map((item) => (
              <Card key={item.titleEn} className="p-6 hover:shadow-card transition-all">
                <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center mb-4">
                  {item.icon}
                </div>
                <h3 className="text-lg font-bold text-navy-900">{t(item.titleEn, item.titleTe)}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{t(item.descEn, item.descTe)}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Three Role-Based Experiences */}
        <section className="grid md:grid-cols-3 gap-6">
          <Card className="p-6 border-t-4 border-t-tealbrand-600 flex flex-col justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-tealbrand-700">Role 01</span>
              <h3 className="mt-1 text-xl font-bold text-navy-900">{t('Citizen / Farmer', 'పౌరుడు / రైతు')}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>• {t('Voice & offline complaint registration', 'వాయిస్ & ఆఫ్‌లైన్ ఫిర్యాదు నమోదు')}</li>
                <li>• {t('Land notices & objection submission', 'భూ సేకరణ నోటీసులు & అభ్యంతరాలు')}</li>
                <li>• {t('Verify real resolutions & payouts', 'పరిష్కారం & పరిహారం ధృవీకరణ')}</li>
              </ul>
            </div>
            <Link to="/login" className="mt-5">
              <Button variant="teal" className="w-full">{t('Explore Citizen Portal', 'పౌర పోర్టల్ చూడండి')}</Button>
            </Link>
          </Card>

          <Card className="p-6 border-t-4 border-t-navy-700 flex flex-col justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-navy-700">Role 02</span>
              <h3 className="mt-1 text-xl font-bold text-navy-900">{t('Panchayat Officer', 'పంచాయతీ అధికారి')}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>• {t('Manage duplicate issue clusters', 'సారూప్య ఫిర్యాదు క్లస్టర్ల నిర్వహణ')}</li>
                <li>• {t('Assign field staff & update status', 'సిబ్బందికి కేటాయింపు & స్థితి నవీకరణ')}</li>
                <li>• {t('Trigger citizen verification checks', 'పౌర ధృవీకరణ అభ్యర్థనలు')}</li>
              </ul>
            </div>
            <Link to="/login" className="mt-5">
              <Button variant="primary" className="w-full">{t('Explore Officer Desk', 'అధికారి డెస్క్ చూడండి')}</Button>
            </Link>
          </Card>

          <Card className="p-6 border-t-4 border-t-amber-500 flex flex-col justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700">Role 03</span>
              <h3 className="mt-1 text-xl font-bold text-navy-900">{t('Village Administrator', 'గ్రామ పరిపాలనాధికారి')}</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600">
                <li>• {t('Village analytics & recurring predictions', 'గ్రామ విశ్లేషణ & ముందస్తు అంచనాలు')}</li>
                <li>• {t('Public accountability scorecard', 'పబ్లిక్ అకౌంటబిలిటీ స్కోర్‌కార్డ్')}</li>
                <li>• {t('AI Gram Sabha PDF priority reports', 'గ్రామ సభ PDF నివేదికలు')}</li>
              </ul>
            </div>
            <Link to="/scorecard" className="mt-5">
              <Button variant="outline" className="w-full">{t('View Public Scorecard', 'పబ్లిక్ స్కోర్‌కార్డ్ చూడండి')}</Button>
            </Link>
          </Card>
        </section>
      </main>

      <footer className="bg-navy-900 text-slate-300 py-8 px-4 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div>
            <span className="font-bold text-white">GRAM SETU (గ్రామ సేతు)</span> — Bridging Villages. Empowering Voices.
          </div>
          <div>Your Voice. Your Village. Your Rights. • Hackathon Demo Build</div>
        </div>
      </footer>
    </div>
  );
};
