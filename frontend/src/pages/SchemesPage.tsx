import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, FileCheck2, Search, Volume2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { humanize, speakBrowserTTS } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, Input, PageHeader } from '../components/ui';

export const SchemesPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useLang();
  const [schemes, setSchemes] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('');

  const dashboardPath = user
    ? user.role === 'admin'
      ? '/admin'
      : user.role === 'officer'
      ? '/officer'
      : '/citizen'
    : '/login';

  useEffect(() => {
    api.get('/schemes', { params: { category: cat || undefined, search: search || undefined } }).then((r) => setSchemes(r.data));
  }, [cat, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Verified Information Centre', 'ధృవీకరించబడిన పథకాల కేంద్రం')}
        title={t('Government Schemes', 'ప్రభుత్వ పథకాలు')}
        subtitle={t(
          'Official scheme references, required documents, and application steps. Always verify individual eligibility on the official portal.',
          'అధికారిక పథకాల వివరాలు, అవసరమైన పత్రాలు మరియు దరఖాస్తు విధానం.'
        )}
        actions={
          <Link to={dashboardPath}>
            <Button variant="primary" size="sm">
              <ArrowLeft className="w-4 h-4" />
              {user ? t('Back to My Dashboard', 'నా డ్యాష్‌బోర్డ్‌కు వెళ్లండి') : t('Sign In', 'లాగిన్')}
            </Button>
          </Link>
        }
      />

      <DemoBanner message="Information Disclaimer: Summary cards link to official government portals. GRAM SETU does not fabricate benefits or guarantee individual eligibility." />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search schemes (e.g. PM-KISAN, water, housing)...', 'పథకాలను వెతకండి...')}
            className="pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {['', 'agriculture', 'welfare', 'water', 'livelihood', 'housing'].map((c) => (
            <Button key={c || 'all'} variant={cat === c ? 'teal' : 'outline'} size="sm" onClick={() => setCat(c)}>
              {c ? humanize(c) : t('All', 'అన్నీ')}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {schemes.map((s) => (
          <Card key={s.id} className="p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex gap-2 mb-1">
                    <Badge className="bg-tealbrand-50 text-tealbrand-800 border-tealbrand-200">{humanize(s.category)}</Badge>
                    <Badge className="bg-navy-50 text-navy-800 border-navy-200">{s.level}</Badge>
                    {!s.is_demo_data && (
                      <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">Verified AP Portal</Badge>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-navy-900">{t(s.name_en, s.name_te)}</h2>
                </div>
                <button
                  onClick={() =>
                    speakBrowserTTS(
                      t(`${s.name_en}. ${s.summary_en}. Eligibility: ${s.eligibility_en}`, `${s.name_te}. ${s.summary_te}. అర్హత: ${s.eligibility_te}`),
                      lang
                    )
                  }
                  className="p-2 rounded-xl bg-tealbrand-50 text-tealbrand-700 hover:bg-tealbrand-100 shrink-0"
                  title="Listen"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 telugu-text">{t(s.summary_en, s.summary_te)}</p>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5">
                <p><strong>{t('Eligibility:', 'అర్హత:')}</strong> {t(s.eligibility_en, s.eligibility_te)}</p>
                <p><strong>{t('Process:', 'దరఖాస్తు:')}</strong> {t(s.application_process_en, s.application_process_te)}</p>
                <p><strong>{t('Deadline:', 'గడువు:')}</strong> {s.deadline_note}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase text-slate-500 mb-1.5 flex items-center gap-1">
                  <FileCheck2 className="w-3.5 h-3.5" /> {t('Required Documents', 'అవసరమైన పత్రాలు')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(s.required_documents || []).map((doc: string) => (
                    <Badge key={doc} className="bg-white text-slate-700 border-slate-200 text-[11px]">{doc}</Badge>
                  ))}
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <a
                href={s.official_source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white text-sm font-medium transition"
              >
                {t(`Visit ${s.official_source_name} (New Tab)`, `${s.official_source_name} (కొత్త ట్యాబ్‌లో తెరుచును)`)}
                <ExternalLink className="w-4 h-4" />
              </a>
              <p className="text-[11px] text-center text-slate-400">
                {t('Opens external govt portal in a new tab — keep this GRAM SETU tab to return to your dashboard.', 'కొత్త ట్యాబ్‌లో తెరుచుకుంటుంది — మీ డ్యాష్‌బోర్డ్‌కు తిరిగి రావడానికి ఈ ట్యాబ్‌ను అలాగే ఉంచండి.')}
              </p>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};
