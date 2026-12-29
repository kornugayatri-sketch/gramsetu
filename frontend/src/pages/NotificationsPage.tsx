import React, { useEffect, useState } from 'react';
import { Bell, Check, Megaphone, Volume2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { formatDate, humanize, speakBrowserTTS } from '../lib/utils';
import { Badge, Button, Card, PageHeader } from '../components/ui';

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useLang();
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  const load = () => {
    api.get('/announcements').then((r) => setAnnouncements(r.data));
    if (user) {
      api.get('/notifications').then((r) => setNotifications(r.data)).catch(() => {});
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const markRead = async (id: number) => {
    await api.put(`/notifications/${id}/read`);
    load();
  };

  const deliveryBadge = (status: string) => {
    if (status === 'provider_confirmed') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (status === 'in_app_ready') return 'bg-sky-50 text-sky-800 border-sky-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge={t('Proactive Voice Notifications', 'ముందస్తు వాయిస్ ప్రకటనలు')}
        title={t('Public Notices & Personal Alerts', 'గ్రామ ప్రకటనలు & వ్యక్తిగత అలర్ట్స్')}
        subtitle={t(
          'Listen in Telugu or English. External SMS/voice deliveries are marked honestly until confirmed by the gateway provider.',
          'తెలుగు లేదా ఇంగ్లీష్‌లో వినండి. SMS/వాయిస్ కాల్స్ ప్రొవైడర్ నిర్ధారించే వరకు డెలివరీ స్థితిని స్పష్టంగా చూపుతాము.'
        )}
      />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Announcements */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-tealbrand-600" />
            {t('Village Announcements', 'గ్రామ ప్రకటనలు')}
          </h2>
          {announcements.map((a) => (
            <Card key={a.id} className="p-5 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap gap-2 mb-1">
                    <Badge className="bg-navy-50 text-navy-800 border-navy-200">{humanize(a.category)}</Badge>
                    {a.priority === 'urgent' && <Badge className="bg-rose-50 text-rose-800 border-rose-200">Urgent</Badge>}
                    {a.event_date && <span className="text-xs text-slate-500">Date: {formatDate(a.event_date)}</span>}
                  </div>
                  <h3 className="text-base font-bold text-navy-900">{t(a.title_en, a.title_te)}</h3>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => speakBrowserTTS(t(`${a.title_en}. ${a.body_en}`, `${a.title_te}. ${a.body_te}`), lang)}
                >
                  <Volume2 className="w-4 h-4 text-tealbrand-600" />
                  {t('Play', 'వినండి')}
                </Button>
              </div>
              <p className="text-sm text-slate-600 telugu-text">{t(a.body_en, a.body_te)}</p>
            </Card>
          ))}
        </div>

        {/* Personal Notifications */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-bold text-navy-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-navy-700" />
            {t('My Notification Log', 'నా అలర్ట్ లాగ్')}
          </h2>
          {!user ? (
            <Card className="p-5 text-xs text-slate-500">Sign in to view personal verification and status notifications.</Card>
          ) : notifications.length === 0 ? (
            <Card className="p-5 text-xs text-slate-500">No personal notifications yet.</Card>
          ) : (
            notifications.map((n) => (
              <Card key={n.id} className={`p-4 space-y-2 ${n.is_read ? 'opacity-80' : 'border-l-4 border-l-tealbrand-500'}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-navy-900">{t(n.title_en, n.title_te)}</p>
                  <button
                    onClick={() => speakBrowserTTS(t(n.message_en, n.message_te), lang)}
                    className="p-1 text-tealbrand-600 hover:bg-tealbrand-50 rounded"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-600 telugu-text">{t(n.message_en, n.message_te)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex gap-1.5">
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px]">{humanize(n.channel)}</Badge>
                    <Badge className={`${deliveryBadge(n.delivery_status)} text-[10px]`}>{humanize(n.delivery_status)}</Badge>
                  </div>
                  {!n.is_read && (
                    <button onClick={() => markRead(n.id)} className="text-[11px] font-semibold text-tealbrand-700 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Mark Read
                    </button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
