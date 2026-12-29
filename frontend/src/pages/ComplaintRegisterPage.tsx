import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, CloudOff, MapPin, Mic, Upload } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { useOffline } from '../contexts/OfflineContext';
import { api } from '../lib/api';
import { WavMicRecorder } from '../lib/micRecorder';
import { CATEGORY_META } from '../lib/utils';
import { Badge, Button, Card, Input, PageHeader, Select, Textarea } from '../components/ui';

export const ComplaintRegisterPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useLang();
  const { effectiveOnline, queueDraft } = useOffline();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [ward, setWard] = useState(user?.ward_number || 3);
  const [landmark, setLandmark] = useState('');
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: 17.1384, lng: 79.6261 });
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const recorderRef = useRef<WavMicRecorder | null>(null);

  const handleVoiceDictate = async () => {
    setError('');
    if (listening && recorderRef.current) {
      setListening(false);
      try {
        const res = await recorderRef.current.stopAndTranscribe(lang);
        if (res.text) {
          setDescription((prev) => (prev ? `${prev} ${res.text}` : res.text));
          if (!title) setTitle(res.text.slice(0, 60));
        }
      } catch (err: any) {
        setError(err.response?.data?.detail || err.message || 'Voice transcription failed.');
      }
      return;
    }
    try {
      const rec = new WavMicRecorder();
      await rec.start();
      recorderRef.current = rec;
      setListening(true);
    } catch (err: any) {
      setError(err.message || 'Could not access microphone.');
    }
  };

  const captureGPS = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) }),
      () => setError('Location permission denied — using default village center coordinates.')
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);

    if (!effectiveOnline) {
      const draft = queueDraft({
        title,
        description,
        category,
        ward_number: ward,
        landmark,
        language: lang,
        latitude: coords.lat,
        longitude: coords.lng,
        source_channel: 'offline_sync',
      });
      setResult({ offline: true, draft });
      return;
    }

    if (!user) {
      setError('Please sign in first to register a complaint.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await api.post('/complaints', {
        title,
        description,
        category: category || undefined,
        ward_number: ward,
        landmark,
        language: lang,
        latitude: coords.lat,
        longitude: coords.lng,
        source_channel: 'web',
      });

      if (file && data.id) {
        const fd = new FormData();
        fd.append('entity_type', 'complaint');
        fd.append('entity_id', String(data.id));
        fd.append('file_type', file.type.startsWith('image/') ? 'image' : file.type.startsWith('audio/') ? 'audio' : 'document');
        fd.append('file', file);
        await api.post('/evidence', fd).catch(() => {});
      }

      setResult({ offline: false, complaint: data });
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to register complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        badge={effectiveOnline ? t('Online Registration', 'ఆన్‌లైన్ నమోదు') : t('Offline Draft Mode', 'ఆఫ్‌లైన్ డ్రాఫ్ట్ మోడ్')}
        title={t('Register a Grievance', 'ఫిర్యాదు నమోదు చేయండి')}
        subtitle={t(
          'Leave category blank to let AI auto-classify your Telugu or English complaint and cluster it with similar village reports.',
          'వర్గాన్ని ఖాళీగా ఉంచితే AI మీ ఫిర్యాదును ఆటోమేటిక్‌గా గుర్తించి సారూప్య ఫిర్యాదులతో జత చేస్తుంది.'
        )}
      />

      {result ? (
        <Card className="p-6 sm:p-8 text-center space-y-4">
          {result.offline ? (
            <>
              <div className="mx-auto w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
                <CloudOff className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-navy-900">{t('Saved Locally — Pending Sync', 'ఫోన్‌లోనే సేవ్ అయింది — సింక్ పెండింగ్')}</h2>
              <p className="text-sm text-slate-600">
                {t(
                  'A complaint tracking ID will be generated ONLY after successful backend registration when internet returns.',
                  'ఇంటర్నెట్ తిరిగి వచ్చి బ్యాకెండ్‌లో నమోదైన తర్వాతే ఫిర్యాదు ట్రాకింగ్ ఐడి వస్తుంది.'
                )}
              </p>
              <Badge className="bg-amber-50 text-amber-800 border-amber-200">Status: Pending Sync</Badge>
            </>
          ) : (
            <>
              <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-navy-900">{t('Complaint Registered Successfully!', 'ఫిర్యాదు విజయవంతంగా నమోదైంది!')}</h2>
              <div className="inline-block px-4 py-2 rounded-xl bg-navy-50 border border-navy-200 font-mono text-lg font-bold text-navy-900">
                {result.complaint.tracking_id}
              </div>
              <p className="text-sm text-slate-600">
                Category: <strong>{result.complaint.category}</strong> • Linked to Cluster{' '}
                <strong className="font-mono">{result.complaint.cluster_code}</strong> ({result.complaint.cluster_count} affected citizen reports preserved)
              </p>
              <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200">
                AI Mode: {result.complaint.ai_mode} • Confidence: {Math.round((result.complaint.ai_category_confidence || 0.8) * 100)}%
              </Badge>
            </>
          )}
          <div className="flex justify-center gap-3 pt-2">
            <Button variant="teal" onClick={() => navigate('/complaints')}>{t('Track Complaints', 'ఫిర్యాదులను ట్రాక్ చేయండి')}</Button>
            <Button variant="outline" onClick={() => { setResult(null); setTitle(''); setDescription(''); setFile(null); }}>
              {t('Register Another', 'మరొక ఫిర్యాదు నమోదు')}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-tealbrand-50 border border-tealbrand-200">
              <span className="text-xs font-medium text-tealbrand-900">
                {t('Speak your complaint to auto-fill description:', 'మాట్లాడి ఫిర్యాదును పూరించండి:')}
              </span>
              <Button type="button" variant={listening ? 'danger' : 'teal'} size="sm" onClick={handleVoiceDictate}>
                <Mic className="w-4 h-4" />
                {listening ? t('Listening...', 'వింటున్నాను...') : t('Dictate', 'మాట్లాడండి')}
              </Button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Short Issue Title', 'సమస్య శీర్షిక')}</label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('e.g. No drinking water near Main Tank', 'ఉదా: మెయిన్ ట్యాంక్ వద్ద నీళ్లు రావడం లేదు')}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Describe the Problem (Telugu / English / Mixed)', 'సమస్య వివరాలు')}</label>
              <Textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('Explain what happened and for how many days...', 'ఏమి జరిగింది, ఎన్ని రోజులుగా ఈ సమస్య ఉంది...')}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Category (Optional — AI auto-detects)', 'వర్గం (ఐచ్ఛికం — AI గుర్తిస్తుంది)')}</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">✨ {t('Auto-classify with AI', 'AI ఆటో-వర్గీకరణ')}</option>
                  {Object.entries(CATEGORY_META).map(([key, meta]) => (
                    <option key={key} value={key}>{t(meta.en, meta.te)}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Ward Number', 'వార్డు నంబర్')}</label>
                <Input type="number" min={1} max={12} required value={ward} onChange={(e) => setWard(Number(e.target.value))} />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Landmark / Street', 'గుర్తు / వీధి')}</label>
                <Input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="e.g. Near Anganwadi Center" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t('Location Tag', 'లొకేషన్ ట్యాగ్')}</label>
                <Button type="button" variant="outline" className="w-full" onClick={captureGPS}>
                  <MapPin className="w-4 h-4 text-tealbrand-600" />
                  {coords.lat ? `${coords.lat}, ${coords.lng}` : t('Use Current GPS', 'GPS లొకేషన్ తీసుకోండి')}
                </Button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {t('Attach Evidence (Photo, Voice Audio, or Document — Evidence Vault)', 'సాక్ష్యం జత చేయండి (ఫోటో / ఆడియో / పత్రం)')}
              </label>
              <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 hover:border-tealbrand-400 bg-slate-50 px-4 py-4 cursor-pointer text-sm text-slate-600">
                <Upload className="w-4 h-4 text-tealbrand-600" />
                <span>{file ? file.name : t('Choose file (PNG, JPG, PDF, MP3, WAV up to 10MB)', 'ఫైల్ ఎంచుకోండి')}</span>
                <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </label>
            </div>

            {error && <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">{error}</div>}

            <Button type="submit" variant={effectiveOnline ? 'teal' : 'primary'} size="lg" className="w-full" disabled={submitting}>
              {submitting
                ? t('Submitting...', 'నమోదు అవుతోంది...')
                : effectiveOnline
                ? t('Submit Complaint', 'ఫిర్యాదు నమోదు చేయండి')
                : t('Save Offline Draft (Pending Sync)', 'ఆఫ్‌లైన్ డ్రాఫ్ట్ సేవ్ చేయండి')}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
};
