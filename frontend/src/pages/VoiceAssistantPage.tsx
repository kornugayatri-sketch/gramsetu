import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  MessageSquareText,
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../contexts/LanguageContext';
import { api } from '../lib/api';
import { WavMicRecorder } from '../lib/micRecorder';
import { speakBrowserTTS, stopSpeaking, unlockAudioPlayback } from '../lib/utils';
import { Badge, Button, Card, Input, PageHeader } from '../components/ui';

interface ChatMsg {
  role: 'user' | 'assistant';
  textEn: string;
  textTe: string;
  toolCalled?: string | null;
  toolResult?: any;
  timestamp: string;
}

export const VoiceAssistantPage: React.FC = () => {
  const { user } = useAuth();
  const { lang, t } = useLang();

  const [voiceConfig, setVoiceConfig] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'orb' | 'chat'>('orb');
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      textEn: 'Namaste! I am the GRAM SETU Voice Agent. Tap the orb and ask me anything in Telugu or English — schemes, complaints, farming, land rights, or any general question.',
      textTe: 'నమస్తే! నేను గ్రామ సేతు వాయిస్ ఏజెంట్. ఆర్బ్‌ను నొక్కి తెలుగు లేదా ఇంగ్లీష్‌లో ఏ ప్రశ్న అయినా అడగండి — పథకాలు, ఫిర్యాదులు, వ్యవసాయం లేదా ఏదైనా సాధారణ ప్రశ్న.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [speechLang, setSpeechLang] = useState<'te' | 'en'>(lang);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [autoStopSilence, setAutoStopSilence] = useState(true);
  const [continuousVoice, setContinuousVoice] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<any>(null);
  const [speechError, setSpeechError] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);

  const recorderRef = useRef<WavMicRecorder | null>(null);
  const continuousRef = useRef<boolean>(true);
  const sessionActiveRef = useRef<boolean>(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    continuousRef.current = continuousVoice;
  }, [continuousVoice]);

  useEffect(() => {
    api.get('/voice-agent/config').then((r) => setVoiceConfig(r.data)).catch(() => {});
    return () => {
      sessionActiveRef.current = false;
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingAction]);

  const speakReply = async (text: string, replyLang: 'te' | 'en') => {
    await speakBrowserTTS(text, replyLang, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
    });
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    if (!user) {
      setMessages((prev) => [
        ...prev,
        { role: 'user', textEn: trimmed, textTe: trimmed, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        {
          role: 'assistant',
          textEn: 'Please sign in first on the Login page so I can securely register complaints and look up your records.',
          textTe: 'ఫిర్యాదు నమోదు చేయడానికి మరియు మీ వివరాల కోసం దయచేసి ముందుగా లాగిన్ అవ్వండి.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      setInputText('');
      return;
    }

    setBusy(true);
    setInputText('');

    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.role === 'assistant' ? (lang === 'te' ? m.textTe : m.textEn) : m.textEn,
    }));

    setMessages((prev) => [
      ...prev,
      { role: 'user', textEn: trimmed, textTe: trimmed, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
    ]);

    try {
      const { data } = await api.post('/voice-agent/chat', {
        message: trimmed,
        language: speechLang,
        conversation_history: historyPayload,
        pending_action: pendingAction,
      });
      setPendingAction(data.pending_action || null);
      const assistantMsg: ChatMsg = {
        role: 'assistant',
        textEn: data.reply_en,
        textTe: data.reply_te,
        toolCalled: data.tool_called,
        toolResult: data.tool_result,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      if (autoSpeak) {
        const replyLang: 'te' | 'en' = data.reply_language === 'te' ? 'te' : 'en';
        const spoken = replyLang === 'te' ? data.reply_te : data.reply_en;
        await speakReply(spoken, replyLang);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          textEn: err.response?.data?.detail || 'Sorry, could not connect to the voice backend.',
          textTe: 'క్షమించండి, సర్వర్‌తో కనెక్ట్ కాలేకపోయాను.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const startListening = async () => {
    if (recorderRef.current) return;
    try {
      const rec = new WavMicRecorder();
      recorderRef.current = rec;
      await rec.start({
        onLevel: (lvl) => setMicLevel(lvl),
        onSilence: autoStopSilence ? () => { stopAndProcessRecording(); } : undefined,
        silenceMs: 1600,
      });
      setListening(true);
    } catch (err: any) {
      recorderRef.current = null;
      sessionActiveRef.current = false;
      setListening(false);
      setSpeechError(
        err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow microphone access in your browser.'
          : err.message || 'Could not access microphone.'
      );
    }
  };

  const stopAndProcessRecording = async () => {
    if (!recorderRef.current) return;
    const rec = recorderRef.current;
    recorderRef.current = null;
    setListening(false);
    setMicLevel(0);
    setTranscribing(true);
    try {
      const res = await rec.stopAndTranscribe(speechLang);
      if (res.text) {
        await sendMessage(res.text);
        if (sessionActiveRef.current && continuousRef.current) {
          await new Promise((r) => setTimeout(r, 350));
          await startListening();
        }
      }
    } catch (err: any) {
      // If continuous loop caught only silence/background noise (422), keep listening smoothly
      if (err.response?.status === 422 && sessionActiveRef.current && continuousRef.current) {
        setSpeechError('');
        await new Promise((r) => setTimeout(r, 250));
        await startListening();
      } else {
        sessionActiveRef.current = false;
        setSpeechError(err.response?.data?.detail || err.message || 'Could not recognize speech. Please speak clearly.');
      }
    } finally {
      setTranscribing(false);
    }
  };

  const toggleMic = async () => {
    setSpeechError('');
    unlockAudioPlayback();

    // Tap-to-interrupt (barge-in) when agent is speaking
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      sessionActiveRef.current = true;
      await startListening();
      return;
    }

    if (listening && recorderRef.current) {
      sessionActiveRef.current = false;
      await stopAndProcessRecording();
      return;
    }

    sessionActiveRef.current = true;
    await startListening();
  };

  const endVoiceSession = () => {
    sessionActiveRef.current = false;
    stopSpeaking();
    setIsSpeaking(false);
    if (recorderRef.current) {
      recorderRef.current.stopAndEncodeWav();
      recorderRef.current = null;
    }
    setListening(false);
    setMicLevel(0);
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const latestUser = [...messages].reverse().find((m) => m.role === 'user');

  const orbStateLabel = listening
    ? t('Listening... Speak naturally', 'వింటున్నాను... సహజంగా మాట్లాడండి')
    : transcribing || busy
    ? t('Thinking...', 'ఆలోచిస్తోంది...')
    : isSpeaking
    ? t('Speaking... Tap orb to interrupt', 'మాట్లాడుతోంది... ఆపడానికి ఆర్బ్ నొక్కండి')
    : t('Tap the orb to start talking', 'మాట్లాడటానికి ఆర్బ్ నొక్కండి');

  const quickPrompts = [
    { label: 'మా వీధిలో మూడు రోజులుగా నీళ్లు రావడం లేదు.', langTag: 'TE Water' },
    { label: 'Tell me about Annadata Sukhibhava scheme', langTag: 'AP Scheme' },
    { label: 'What is the emergency helpline number in AP?', langTag: 'Helplines' },
    { label: 'How can farmers save water in summer?', langTag: 'AI Advice' },
    { label: 'భూ సేకరణ నోటీసు మరియు విచారణ వివరాలు చెప్పండి', langTag: 'TE Land' },
    { label: 'What is my compensation status?', langTag: 'Payout' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        badge={voiceConfig?.mode === 'elevenlabs_live' ? 'ElevenLabs Voice Agent' : 'ChatGPT-Style Voice Mode • Telugu & English'}
        title={t('AI Voice Agent', 'AI వాయిస్ ఏజెంట్')}
        subtitle={t(
          'Real-time continuous voice conversation — ask anything in Telugu or English and hear spoken answers.',
          'తెలుగు లేదా ఇంగ్లీష్‌లో ఏ ప్రశ్న అయినా అడగండి — ఏజెంట్ వాయిస్‌లోనే సమాధానం ఇస్తుంది.'
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-slate-200/70 p-1">
              <button
                onClick={() => setViewMode('orb')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  viewMode === 'orb' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Radio className="w-3.5 h-3.5 text-tealbrand-600" /> Voice Orb
              </button>
              <button
                onClick={() => setViewMode('chat')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                  viewMode === 'chat' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5 text-navy-700" /> Transcript
              </button>
            </div>
            <select
              value={speechLang}
              onChange={(e) => setSpeechLang(e.target.value as 'te' | 'en')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            >
              <option value="te">Voice: తెలుగు (te-IN)</option>
              <option value="en">Voice: English (en-IN)</option>
            </select>
            <Button variant={continuousVoice ? 'teal' : 'outline'} size="sm" onClick={() => setContinuousVoice(!continuousVoice)}>
              {continuousVoice ? 'Loop: On' : 'Loop: Off'}
            </Button>
            <Button
              variant={autoSpeak ? 'primary' : 'outline'}
              size="sm"
              onClick={() => {
                if (autoSpeak) {
                  stopSpeaking();
                  setIsSpeaking(false);
                }
                setAutoSpeak(!autoSpeak);
              }}
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {autoSpeak ? 'Audio On' : 'Muted'}
            </Button>
          </div>
        }
      />

      {viewMode === 'orb' ? (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Immersive ChatGPT-style Voice Orb */}
          <Card className="lg:col-span-8 bg-gradient-to-b from-navy-900 via-[#0d2444] to-[#083840] text-white border-0 p-6 sm:p-10 flex flex-col items-center justify-between min-h-[580px] relative overflow-hidden">
            <div className="w-full flex items-center justify-between text-xs text-tealbrand-200 z-10">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Sparkles className="w-4 h-4" /> GRAM SETU Conversational Voice
              </span>
              <button
                onClick={() => setAutoStopSilence(!autoStopSilence)}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px]"
              >
                {autoStopSilence ? 'Auto-Send on Pause: On' : 'Manual Tap Stop'}
              </button>
            </div>

            {/* Central Animated Voice Orb */}
            <div className="my-8 flex flex-col items-center gap-6 z-10">
              <button
                onClick={toggleMic}
                disabled={transcribing || busy}
                aria-label="Voice Agent Orb"
                style={{
                  transform: listening ? `scale(${1 + micLevel * 0.16})` : undefined,
                }}
                className={`relative w-44 h-44 sm:w-52 sm:h-52 rounded-full flex items-center justify-center transition-all duration-150 shadow-2xl focus:outline-none ${
                  listening
                    ? 'bg-gradient-to-br from-rose-500 via-tealbrand-500 to-cyan-400 ring-8 ring-rose-400/30'
                    : transcribing || busy
                    ? 'bg-gradient-to-br from-amber-400 via-tealbrand-500 to-navy-600 animate-pulse ring-8 ring-amber-300/25'
                    : isSpeaking
                    ? 'bg-gradient-to-br from-tealbrand-400 via-cyan-400 to-emerald-400 ring-8 ring-tealbrand-300/35 animate-pulse'
                    : 'bg-gradient-to-br from-tealbrand-500 via-sky-500 to-navy-700 hover:scale-105 ring-8 ring-white/10'
                }`}
              >
                <div className="w-20 h-20 rounded-full bg-white/15 backdrop-blur flex items-center justify-center">
                  {listening ? (
                    <MicOff className="w-9 h-9 text-white" />
                  ) : isSpeaking ? (
                    <Volume2 className="w-9 h-9 text-white animate-bounce" />
                  ) : (
                    <Mic className="w-9 h-9 text-white" />
                  )}
                </div>
              </button>

              <p className="text-sm font-semibold tracking-wide text-tealbrand-100">{orbStateLabel}</p>
              {speechError && (
                <p className="text-xs text-amber-200 bg-amber-950/60 border border-amber-400/40 rounded-xl px-4 py-2 max-w-md text-center">
                  {speechError}
                </p>
              )}
            </div>

            {/* Live Subtitle Caption + Controls */}
            <div className="w-full max-w-2xl space-y-3 z-10">
              {latestUser && (
                <p className="text-center text-xs text-slate-300 italic truncate">
                  You: “{latestUser.textEn}”
                </p>
              )}
              {latestAssistant && (
                <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 p-4 text-center space-y-1.5">
                  <p className="text-sm sm:text-base font-medium text-white telugu-text leading-relaxed">
                    {lang === 'te' ? latestAssistant.textTe : latestAssistant.textEn}
                  </p>
                  {latestAssistant.toolCalled && (
                    <Badge className="bg-tealbrand-500/20 text-tealbrand-100 border-tealbrand-300/30 text-[10px]">
                      <Cpu className="w-3 h-3" /> {latestAssistant.toolCalled}
                    </Badge>
                  )}
                </div>
              )}

              {pendingAction && (
                <div className="rounded-2xl bg-tealbrand-900/90 border border-tealbrand-400 p-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-tealbrand-100">
                    Confirm action: <span className="font-mono">{pendingAction.tool_name}</span>
                  </span>
                  <div className="flex gap-2">
                    <Button variant="success" size="sm" onClick={() => { unlockAudioPlayback(); sendMessage('Yes, confirm'); }}>
                      <CheckCircle2 className="w-4 h-4" /> Confirm (అవును)
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => { unlockAudioPlayback(); sendMessage('No, cancel'); }}>
                      <XCircle className="w-4 h-4" /> Cancel (వద్దు)
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-1">
                {(listening || isSpeaking) && (
                  <Button variant="danger" size="sm" onClick={endVoiceSession}>
                    End Voice Session
                  </Button>
                )}
                <form
                  className="flex-1 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    unlockAudioPlayback();
                    sendMessage(inputText);
                  }}
                >
                  <Input
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={t('Or type any question here...', 'లేదా ఏదైనా ప్రశ్న ఇక్కడ టైప్ చేయండి...')}
                    className="bg-white/10 border-white/20 text-white placeholder:text-slate-300"
                  />
                  <Button type="submit" variant="teal" disabled={busy || !inputText.trim()}>
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </div>
            </div>
          </Card>

          {/* Quick Prompts */}
          <div className="lg:col-span-4 space-y-5">
            <Card className="p-5">
              <h3 className="font-bold text-navy-900 mb-3">{t('Ask Any Question', 'ఏ ప్రశ్న అయినా అడగండి')}</h3>
              <div className="space-y-2">
                {quickPrompts.map((q) => (
                  <button
                    key={q.label}
                    onClick={() => {
                      unlockAudioPlayback();
                      sendMessage(q.label);
                    }}
                    className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-tealbrand-400 hover:bg-tealbrand-50/50 transition text-xs flex items-start justify-between gap-2"
                  >
                    <span className="telugu-text text-slate-800 font-medium">{q.label}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600 shrink-0">{q.langTag}</span>
                  </button>
                ))}
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="font-bold text-navy-900 mb-2">{t('Connected Tools (9)', 'బ్యాకెండ్ టూల్స్ (9)')}</h3>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {(voiceConfig?.tools || []).map((tool: any) => (
                  <div key={tool.name} className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-navy-800 truncate">{tool.name}</span>
                    {tool.requires_confirmation && (
                      <Badge className="bg-amber-50 text-amber-800 border-amber-200 text-[9px]">Confirm</Badge>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : (
        /* Transcript + Tools Mode */
        <div className="grid lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-8 flex flex-col h-[620px] overflow-hidden">
            <div className="px-5 py-3 bg-navy-900 text-white flex items-center justify-between text-xs">
              <span>{orbStateLabel}</span>
              {isSpeaking && (
                <button
                  onClick={() => { stopSpeaking(); setIsSpeaking(false); }}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-semibold"
                >
                  Stop Voice
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/70">
              {messages.map((m, idx) => (
                <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm ${
                      m.role === 'user' ? 'bg-navy-800 text-white' : 'bg-white border border-slate-200 text-slate-900'
                    }`}
                  >
                    <p className="text-sm leading-relaxed telugu-text">{m.role === 'assistant' ? (lang === 'te' ? m.textTe : m.textEn) : m.textEn}</p>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      {m.toolCalled && (
                        <Badge className="bg-tealbrand-50 text-tealbrand-800 border-tealbrand-200 text-[10px]">
                          <Cpu className="w-3 h-3" /> {m.toolCalled}
                        </Badge>
                      )}
                      <div className="flex items-center gap-2 ml-auto">
                        {m.role === 'assistant' && (
                          <button
                            onClick={() => {
                              unlockAudioPlayback();
                              speakReply(lang === 'te' ? m.textTe : m.textEn, lang);
                            }}
                            className="text-tealbrand-600 hover:text-tealbrand-800"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <span className={`text-[10px] ${m.role === 'user' ? 'text-slate-300' : 'text-slate-400'}`}>{m.timestamp}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
            <div className="p-4 bg-white border-t border-slate-200 flex items-center gap-3">
              <button
                onClick={toggleMic}
                disabled={transcribing || busy}
                className={`relative w-12 h-12 rounded-full flex items-center justify-center shrink-0 shadow-lg ${
                  listening ? 'bg-rose-600 text-white' : 'bg-tealbrand-600 text-white'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <form
                className="flex-1 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  unlockAudioPlayback();
                  sendMessage(inputText);
                }}
              >
                <Input
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={t('Ask anything in Telugu or English...', 'తెలుగు లేదా ఇంగ్లీష్‌లో ఏదైనా అడగండి...')}
                />
                <Button type="submit" variant="primary" disabled={busy || !inputText.trim()}>
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </Card>

          <Card className="lg:col-span-4 p-5">
            <h3 className="font-bold text-navy-900 mb-3">{t('Ask Any Question', 'ఈ ప్రశ్నలను ప్రయత్నించండి')}</h3>
            <div className="space-y-2">
              {quickPrompts.map((q) => (
                <button
                  key={q.label}
                  onClick={() => {
                    unlockAudioPlayback();
                    sendMessage(q.label);
                  }}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-tealbrand-400 text-xs flex items-start justify-between gap-2"
                >
                  <span className="telugu-text text-slate-800 font-medium">{q.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600 shrink-0">{q.langTag}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
