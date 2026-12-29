import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { api } from '../lib/api';
import { CATEGORY_META, humanize, STATUS_BADGE } from '../lib/utils';
import { useLang } from '../contexts/LanguageContext';
import { Badge, Card, DemoBanner, PageHeader, Select } from '../components/ui';

export const VillageMapPage: React.FC = () => {
  const { t } = useLang();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [complaints, setComplaints] = useState<any[]>([]);
  const [clusters, setClusters] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);

  const [catFilter, setCatFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showClusters, setShowClusters] = useState(true);
  const [showLand, setShowLand] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/complaints', { params: { limit: 200 } }),
      api.get('/issue-clusters'),
      api.get('/land-acquisition/notices'),
    ]).then(([c, cl, p]) => {
      setComplaints(c.data);
      setClusters(cl.data);
      setProjects(p.data);
    });
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current).setView([17.1372, 79.6252], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Land Acquisition Polygons
    if (showLand) {
      projects.forEach((p) => {
        if (p.boundary_coords && p.boundary_coords.length >= 3) {
          const poly = L.polygon(p.boundary_coords, {
            color: '#b45309',
            weight: 2,
            fillColor: '#f59e0b',
            fillOpacity: 0.22,
            dashArray: '6 4',
          });
          poly.bindPopup(
            `<div style="font-size:12px;">
              <strong>${p.title_en}</strong><br/>
              <span style="color:#b45309;">Demo Affected Land Zone</span><br/>
              Area: ${p.total_area_acres} acres<br/>
              Hearing: ${p.public_hearing_date || 'TBA'}
            </div>`
          );
          poly.addTo(group);
        }
      });
    }

    // Filtered complaints
    const filtered = complaints.filter((c) => {
      if (catFilter && c.category !== catFilter) return false;
      if (wardFilter && String(c.ward_number) !== wardFilter) return false;
      if (statusFilter && c.status !== statusFilter) return false;
      return c.latitude && c.longitude;
    });

    filtered.forEach((c) => {
      const color = CATEGORY_META[c.category]?.color || '#475569';
      const marker = L.circleMarker([c.latitude, c.longitude], {
        radius: 5.5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });
      marker.bindPopup(
        `<div style="font-size:12px;max-width:220px;">
          <strong>${c.tracking_id}</strong><br/>
          ${c.title}<br/>
          <span>Ward ${c.ward_number} • ${humanize(c.category)}</span><br/>
          <span>Status: <b>${humanize(c.status)}</b></span>
        </div>`
      );
      marker.addTo(group);
    });

    // Sized cluster circles
    if (showClusters) {
      clusters
        .filter((cl) => (!catFilter || cl.category === catFilter) && (!wardFilter || String(cl.ward_number) === wardFilter))
        .forEach((cl) => {
          if (!cl.latitude || !cl.longitude) return;
          const color = CATEGORY_META[cl.category]?.color || '#0d7a7b';
          const circle = L.circle([cl.latitude, cl.longitude], {
            radius: Math.min(180, 35 + cl.complaint_count * 4),
            color,
            weight: 2,
            fillColor: color,
            fillOpacity: 0.16,
          });
          circle.bindPopup(
            `<div style="font-size:12px;">
              <strong>Cluster: ${cl.cluster_code}</strong><br/>
              ${cl.title_en}<br/>
              <b>${cl.complaint_count} citizens affected</b><br/>
              Severity: ${humanize(cl.severity)} • Score: ${cl.priority_score}
            </div>`
          );
          circle.addTo(group);
        });
    }
  }, [complaints, clusters, projects, catFilter, wardFilter, statusFilter, showClusters, showLand]);

  const visibleCount = complaints.filter(
    (c) => (!catFilter || c.category === catFilter) && (!wardFilter || String(c.ward_number) === wardFilter) && (!statusFilter || c.status === statusFilter)
  ).length;

  return (
    <div className="space-y-5">
      <PageHeader
        badge="Leaflet + OpenStreetMap"
        title={t('Geo-Tagged Village Intelligence Map', 'గ్రామ సమస్యల ఇంటెలిజెన్స్ మ్యాప్')}
        subtitle={t(
          'Explore complaint pins, sized issue clusters (e.g. 35 water complaints in Ward 3), and demo land acquisition zones.',
          'ఫిర్యాదులు, క్లస్టర్లు మరియు భూ సేకరణ ప్రాంతాలను మ్యాప్‌లో పరిశీలించండి.'
        )}
      />

      <DemoBanner />

      {/* Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-44">
          <option value="">All Categories</option>
          {Object.entries(CATEGORY_META).map(([k, v]) => (
            <option key={k} value={k}>{v.en}</option>
          ))}
        </Select>
        <Select value={wardFilter} onChange={(e) => setWardFilter(e.target.value)} className="w-36">
          <option value="">All Wards</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((w) => (
            <option key={w} value={String(w)}>Ward {w}</option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
          <option value="">All Statuses</option>
          {Object.entries(STATUS_BADGE).map(([k, v]) => (
            <option key={k} value={k}>{v.en}</option>
          ))}
        </Select>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
          <input type="checkbox" checked={showClusters} onChange={(e) => setShowClusters(e.target.checked)} />
          Clusters
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
          <input type="checkbox" checked={showLand} onChange={(e) => setShowLand(e.target.checked)} />
          Land Zones
        </label>
        <Badge className="ml-auto bg-navy-50 text-navy-800 border-navy-200">{visibleCount} pins shown</Badge>
      </Card>

      {/* Map Container */}
      <Card className="p-2 overflow-hidden">
        <div ref={mapContainerRef} className="w-full h-[520px] rounded-xl" />
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs">
        {Object.entries(CATEGORY_META).slice(0, 6).map(([k, m]) => (
          <span key={k} className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-full px-3 py-1">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }} />
            {m.en}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-300 rounded-full px-3 py-1 text-amber-900">
          <span className="w-3 h-2.5 border border-dashed border-amber-700 bg-amber-300/60" />
          Demo Land Acquisition Zone
        </span>
      </div>
    </div>
  );
};
