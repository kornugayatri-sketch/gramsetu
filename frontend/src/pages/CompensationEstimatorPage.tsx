import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Calculator } from 'lucide-react';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { formatINR } from '../lib/utils';
import { Badge, Button, Card, DemoBanner, Input, PageHeader, Select } from '../components/ui';

export const CompensationEstimatorPage: React.FC = () => {
  const { t } = useLang();
  const [params] = useSearchParams();

  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState<string>(params.get('project') || '1');
  const [surveyNumber, setSurveyNumber] = useState('');
  const [areaAcres, setAreaAcres] = useState('1.5');
  const [landCategory, setLandCategory] = useState('agricultural_wet');
  const [customRate, setCustomRate] = useState('');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/land-acquisition/notices').then((r) => setProjects(r.data));
  }, []);

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/land-acquisition/estimate', {
        project_id: projectId ? Number(projectId) : undefined,
        survey_number: surveyNumber || undefined,
        area_acres: Number(areaAcres),
        land_category: landCategory,
        custom_verified_rate_per_acre: customRate ? Number(customRate) : undefined,
      });
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        badge={t('Farmer Land Impact Simulator', 'రైతు భూమి ప్రభావ సిమ్యులేటర్')}
        title={t('Indicative Compensation Estimator', 'అంచనా పరిహార కాలిక్యులేటర్')}
        subtitle={t(
          'Transparent breakdown using only available documented rates. GRAM SETU never invents official land valuation rates.',
          'అందుబాటులో ఉన్న ఆధార రేట్ల ద్వారా మాత్రమే అంచనా లెక్కింపు. ఊహాజనిత ప్రభుత్వ రేట్లు ఉపయోగించబడవు.'
        )}
      />

      <DemoBanner message="STRICT DISCLAIMER: Estimates shown here are INDICATIVE ONLY — NOT guaranteed legal entitlements or final Land Acquisition awards." />

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 p-6">
          <form onSubmit={handleCalculate} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Acquisition Project</label>
              <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} — {p.official_base_rate_per_acre ? 'Has Demo Rate' : 'No Rate Loaded'}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Land Area (Acres)</label>
                <Input required type="number" step="0.01" min="0.01" value={areaAcres} onChange={(e) => setAreaAcres(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Survey No. (Optional)</label>
                <Input value={surveyNumber} onChange={(e) => setSurveyNumber(e.target.value)} placeholder="e.g. 112/A (DEMO)" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Land Category</label>
              <Select value={landCategory} onChange={(e) => setLandCategory(e.target.value)}>
                <option value="agricultural_wet">Wet / Irrigated Agricultural</option>
                <option value="agricultural_dry">Dry Agricultural</option>
                <option value="residential">Residential / Settlement</option>
                <option value="commercial">Commercial</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Custom SRO / Gazette Rate per Acre (₹, Optional)
              </label>
              <Input
                type="number"
                min="1"
                value={customRate}
                onChange={(e) => setCustomRate(e.target.value)}
                placeholder="Enter only if verified on notice/SRO"
              />
            </div>
            <Button type="submit" variant="teal" className="w-full" disabled={loading}>
              <Calculator className="w-4 h-4" />
              {loading ? 'Calculating...' : t('Estimate Indicative Impact', 'అంచనా లెక్కించండి')}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7 p-6">
          {!result ? (
            <div className="text-center py-12 text-slate-500 space-y-2">
              <Calculator className="w-10 h-10 mx-auto text-slate-300" />
              <p className="text-sm">Enter your land details to view an indicative compensation breakdown.</p>
            </div>
          ) : !result.can_calculate ? (
            <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-amber-950">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                No Verified Rate Available — Refusing to Fabricate
              </div>
              <p className="text-sm">{result.message}</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-navy-900">Indicative Estimate Breakdown</h2>
                <Badge className="bg-amber-50 text-amber-800 border-amber-200">INDICATIVE • NOT LEGAL AWARD</Badge>
              </div>
              <div className="p-5 rounded-2xl bg-gradient-to-br from-navy-900 to-tealbrand-700 text-white">
                <p className="text-xs uppercase tracking-wider text-tealbrand-200">Total Indicative Estimate</p>
                <p className="text-3xl sm:text-4xl font-extrabold mt-1">
                  {formatINR(result.breakdown.total_indicative_estimate_inr)}
                </p>
                <p className="text-xs text-tealbrand-100 mt-1">
                  {result.area_acres} acre(s) • {result.land_category} @ {formatINR(result.rate_per_acre_inr)}/acre
                </p>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Base Land Value</span>
                  <span className="font-semibold text-navy-900">{formatINR(result.breakdown.base_land_value_inr)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-600">Illustrative Solatium Component</span>
                  <span className="font-semibold text-navy-900">{formatINR(result.breakdown.solatium_illustrative_inr)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-600">Rate Source</span>
                  <span className="text-xs text-right max-w-xs text-slate-700">{result.rate_source}</span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {result.disclaimer}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
