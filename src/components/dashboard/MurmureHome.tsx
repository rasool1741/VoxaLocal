import React, { useState, useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  TrendingUp,
  FileText,
  Keyboard,
  FileAudio,
  Sliders,
  Mic,
  Copy,
  Check,
  Trash2,
  ExternalLink,
  WifiOff,
  Globe,
  KeyRound,
  Volume2,
  ArrowLeft,
  Radio,
  Clock3,
} from 'lucide-react';
import {
  AudioLevelPayload,
  TranscriptRecord,
  QuickDictationSettings,
  ExecutionMode,
  ExecutionModePayload,
} from '../../types/asr';
import { AudioMatrixVisualizer } from './AudioMatrixVisualizer';
import { BrandMark } from '../BrandMark';
import { useLanguage } from '../../i18n/LanguageContext';

interface MurmureHomeProps {
  audioLevel: AudioLevelPayload;
  quickDictationSettings: QuickDictationSettings;
  isAndroid?: boolean;
  onStartMobileDictation?: () => void;
  onOpenHistoryTab: () => void;
  onOpenFileTranscribeTab: () => void;
  onOpenShortcutsTab: () => void;
  onOpenSettingsTab: () => void;
  onOpenLlmTab?: () => void;
}

export const MurmureHome: React.FC<MurmureHomeProps> = ({
  audioLevel,
  quickDictationSettings,
  isAndroid = false,
  onStartMobileDictation,
  onOpenHistoryTab,
  onOpenFileTranscribeTab,
  onOpenShortcutsTab,
  onOpenSettingsTab,
  onOpenLlmTab,
}) => {
  const { t, language } = useLanguage();
  const [recentRecords, setRecentRecords] = useState<TranscriptRecord[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [totalWords, setTotalWords] = useState<number>(0);
  const [isMicTesting, setIsMicTesting] = useState(false);
  const [execMode, setExecMode] = useState<ExecutionMode>('offline');
  const [hasGeminiKey, setHasGeminiKey] = useState<boolean>(false);
  const [modeError, setModeError] = useState<string | null>(null);
  const [isModalActive, setIsModalActive] = useState<boolean>(false);
  const [isSystemAudio, setIsSystemAudio] = useState<boolean>(false);

  // Fetch recent dictations from local SQLite
  const loadRecentHistory = async () => {
    try {
      const records = await invoke<TranscriptRecord[]>('get_history');
      setRecentRecords(records.slice(0, 4));
      const wordsSum = records.reduce((acc, r) => acc + (r.wordCount || r.text.split(/\s+/).length), 0);
      setTotalWords(wordsSum);
    } catch (err) {
      console.error('Failed to load recent history:', err);
    }
  };

  useEffect(() => {
    loadRecentHistory();
    invoke<ExecutionModePayload>('get_execution_mode')
      .then((res) => {
        setExecMode(res.mode);
        setHasGeminiKey(res.hasApiKey);
      })
      .catch(console.error);

    invoke<string>('get_quick_dictation_state')
      .then((st) => {
        setIsModalActive(st === 'starting' || st === 'recording' || st === 'finalizing' || st === 'result');
      })
      .catch(() => {});

    invoke<string | null>('get_audio_device_config')
      .then((dev) => {
        setIsSystemAudio(dev === '__loopback_default__' || Boolean(dev && dev.startsWith('loopback::')));
      })
      .catch(() => {});

    const unlistenPromise = listen<ExecutionModePayload>('execution-mode://changed', (event) => {
      setExecMode(event.payload.mode);
      setHasGeminiKey(event.payload.hasApiKey);
      if (event.payload.hasApiKey) setModeError(null);
    });
    const unlistenStarted = listen('quick-dictation://started', () => setIsModalActive(true));
    const unlistenDismissed = listen('quick-dictation://dismissed', () => setIsModalActive(false));
    const unlistenError = listen('quick-dictation://error', () => setIsModalActive(false));

    return () => {
      unlistenPromise.then((fn) => fn()).catch(() => {});
      unlistenStarted.then((fn) => fn()).catch(() => {});
      unlistenDismissed.then((fn) => fn()).catch(() => {});
      unlistenError.then((fn) => fn()).catch(() => {});
    };
  }, []);

  const handleToggleAudioSource = async () => {
    const nextSystem = !isSystemAudio;
    try {
      await invoke('select_input_device', {
        deviceName: nextSystem ? '__loopback_default__' : null,
      });
      setIsSystemAudio(nextSystem);
    } catch (err) {
      console.error('Failed to toggle audio source:', err);
    }
  };

  const handleSwitchMode = async (nextMode: ExecutionMode) => {
    setModeError(null);
    if (nextMode === execMode) return;
    try {
      const updated = await invoke<ExecutionModePayload>('set_execution_mode', { mode: nextMode });
      setExecMode(updated.mode);
      setHasGeminiKey(updated.hasApiKey);
    } catch (err) {
      const msg = String(err);
      if (msg.includes('GEMINI_KEY_REQUIRED')) {
        setModeError(t('geminiNeedKeyPrompt'));
      } else {
        setModeError(msg);
      }
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteItem = async (id: string) => {
    try {
      await invoke('delete_history_item', { id });
      setRecentRecords((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      console.error('Failed to delete item:', err);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm(t('confirmClearHistory'))) return;
    try {
      await invoke('clear_history');
      setRecentRecords([]);
      setTotalWords(0);
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  };

  const handleTestModal = async () => {
    if (isModalActive) return;
    if (isAndroid && onStartMobileDictation) {
      onStartMobileDictation();
      return;
    }
    try {
      await invoke('start_quick_dictation_session');
    } catch (err) {
      console.error('Failed to launch dictation modal:', err);
    }
  };

  const formatWordCount = (count: number): string => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}K`;
    }
    return `${count}`;
  };

  const formatDuration = (secs: number): string => {
    const m = Math.floor(secs / 60);
    const s = Math.round(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const fa = language === 'fa';

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 w-full max-w-full space-y-4 font-sans select-none min-w-0">
      {/* ================= HERO: VOICE CONSOLE ================= */}
      <section className="relative overflow-hidden rounded-3xl border border-saffron-400/20 bg-gradient-to-br from-ink-850 via-ink-850 to-ink-800 shadow-card animate-fade-up">
        {/* Single watermark: the eight-point tile star, barely visible */}
        <BrandMark className="absolute -bottom-10 -start-10 w-60 h-60 text-saffron-400 opacity-[0.06] pointer-events-none" />

        <div className="relative p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-[1.12fr_0.88fr] gap-5 items-center">
          {/* Copy & status */}
          <div className="space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-cream-100/10 bg-ink-950/50 px-3 py-1 text-[11px] font-semibold text-cream-200">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    execMode === 'online'
                      ? 'bg-saffron-400 shadow-[0_0_8px_rgb(var(--c-saffron-400)/0.9)]'
                      : 'bg-mint-400 shadow-[0_0_8px_rgb(var(--c-mint-400)/0.9)]'
                  }`}
                />
                {execMode === 'online' ? t('homeEngineOnline') : t('homeEngineOffline')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cream-100/10 bg-ink-950/40 px-2.5 py-1 text-[10.5px] font-medium text-cream-300">
                <TrendingUp className="w-3 h-3 text-mint-400" />
                <span dir="ltr">191.4 {fa ? 'کلمه/دقیقه' : 'wpm'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cream-100/10 bg-ink-950/40 px-2.5 py-1 text-[10.5px] font-medium text-cream-300">
                <FileText className="w-3 h-3 text-saffron-400" />
                <span dir="ltr">
                  {formatWordCount(totalWords > 0 ? totalWords : 45900)} {fa ? 'کلمه' : 'words'}
                </span>
              </span>
            </div>

            <h2 className="font-display text-[24px] sm:text-[27px] leading-[1.45] font-extrabold tracking-tight text-cream-50 text-balance">
              {fa ? (
                <>
                  حرف بزن،
                  <span className="text-saffron-400"> متنش آماده است.</span>
                </>
              ) : (
                <>
                  Speak.
                  <span className="text-saffron-400"> It&apos;s already written.</span>
                </>
              )}
            </h2>

            <p className="text-[12.5px] leading-relaxed text-cream-400 max-w-xl">
              {t('globalDictationHeroDesc')}
            </p>

            {/* Offline / online switch */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div
                className="inline-flex items-center p-0.5 rounded-xl bg-ink-950/60 border border-cream-100/10"
                role="group"
                aria-label="Execution mode"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchMode('offline')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    execMode === 'offline'
                      ? 'bg-tile-400/15 text-tile-300 shadow-[inset_0_0_0_1px_rgb(var(--c-tile-400)/0.3)]'
                      : 'text-cream-500 hover:text-cream-200'
                  }`}
                >
                  <WifiOff className="w-3 h-3 shrink-0" />
                  <span>{t('modeOfflineShort')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('online')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    execMode === 'online'
                      ? 'bg-saffron-500/15 text-saffron-300 shadow-[inset_0_0_0_1px_rgb(var(--c-saffron-400)/0.3)]'
                      : 'text-cream-500 hover:text-cream-200'
                  }`}
                >
                  <Globe className="w-3 h-3 shrink-0" />
                  <span>{t('modeOnlineShort')}</span>
                </button>
              </div>
              {execMode === 'offline' && !hasGeminiKey && onOpenLlmTab && (
                <button
                  onClick={onOpenLlmTab}
                  className="text-[11px] font-medium text-tile-300 hover:text-tile-200 underline decoration-dotted underline-offset-4 cursor-pointer"
                >
                  {fa ? 'اتصال به هوش مصنوعی' : 'Connect AI'}
                </button>
              )}
            </div>
          </div>

          {/* Microphone console */}
          <div className="relative rounded-2xl bg-ink-950/55 border border-cream-100/[0.08] p-3.5 sm:p-4 flex flex-col items-center gap-2.5 backdrop-blur-sm">
            <div className="relative w-[92px] h-[92px] flex items-center justify-center">
              <span className="absolute inset-1 rounded-full bg-saffron-500/20 blur-xl pointer-events-none" />
              <span className="absolute inset-0 rounded-full border border-dashed border-saffron-400/30 pointer-events-none" />
              <span className="absolute inset-[9px] rounded-full border border-tile-400/25 pointer-events-none" />
              <button
                onClick={handleTestModal}
                disabled={isModalActive}
                className="relative w-[62px] h-[62px] rounded-full bg-gradient-to-br from-saffron-400 to-saffron-600 text-slate-950 flex items-center justify-center shadow-[0_14px_30px_-10px_rgb(var(--c-saffron-500)/0.8),inset_0_1px_0_rgb(255_255_255/0.45)] transition-transform duration-150 hover:scale-[1.04] active:scale-95 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                title={t('testDictationModal')}
              >
                {isModalActive ? (
                  <Radio className="w-6 h-6 animate-pulse" />
                ) : (
                  <Mic className="w-6 h-6" strokeWidth={2.2} />
                )}
              </button>
            </div>

            <div className="text-center space-y-0.5">
              <p className="text-[12px] font-bold text-cream-100">
                {isModalActive
                  ? fa
                    ? 'دیکته فعال است…'
                    : 'Dictation is live…'
                  : fa
                    ? 'شروع دیکته زنده'
                    : 'Start live dictation'}
              </p>
              <p className="text-[10.5px] text-cream-500">
                {t('globalDictationHeroTitle')}
              </p>
            </div>

            {!isAndroid && (
              <div className="flex items-center justify-center gap-1.5 flex-wrap" dir="ltr">
                {quickDictationSettings.shortcut.split('+').map((keyPart, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="text-cream-600 text-[10px]">+</span>}
                    <kbd className="vox-kbd">{keyPart.trim()}</kbd>
                  </React.Fragment>
                ))}
              </div>
            )}

            <div className="flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
              {!isAndroid && (
                <button
                  onClick={handleToggleAudioSource}
                  disabled={isModalActive}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    isSystemAudio
                      ? 'bg-mint-500/15 border-mint-400/35 text-mint-300'
                      : 'bg-cream-100/[0.04] hover:bg-cream-100/[0.08] border-cream-100/10 text-cream-200'
                  }`}
                  title={
                    fa
                      ? 'تغییر منبع صدا بین میکروفون و صدای سیستم (مرورگر / کلاس آنلاین / ویدیو)'
                      : 'Switch audio source between Microphone and System Audio (Browser / Online Class / Media)'
                  }
                >
                  {isSystemAudio ? (
                    <Volume2 className="w-3 h-3 text-mint-300" />
                  ) : (
                    <Mic className="w-3 h-3 text-tile-300" />
                  )}
                  <span>
                    {isSystemAudio
                      ? fa
                        ? 'صدای سیستم'
                        : 'System audio'
                      : fa
                        ? 'میکروفون'
                        : 'Microphone'}
                  </span>
                </button>
              )}
              {!isAndroid && (
                <button
                  onClick={onOpenShortcutsTab}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cream-100/10 bg-cream-100/[0.04] hover:bg-saffron-500/10 hover:border-saffron-400/30 hover:text-saffron-300 text-cream-200 text-[10.5px] font-semibold transition-all cursor-pointer"
                  title="Change global hotkey"
                >
                  <Keyboard className="w-3 h-3" />
                  <span>{fa ? 'تغییر کلید' : 'Change key'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {modeError && (
        <div className="p-2.5 rounded-xl bg-saffron-500/10 border border-saffron-500/30 text-saffron-200 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-saffron-400 shrink-0" />
            <span className="truncate">{modeError}</span>
          </div>
          {onOpenLlmTab && (
            <button
              type="button"
              onClick={onOpenLlmTab}
              className="px-3 py-1 rounded-lg bg-saffron-500 hover:bg-saffron-400 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer shrink-0"
            >
              {t('geminiOpenSettings')}
            </button>
          )}
        </div>
      )}

      {/* ================= QUICK ACTIONS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={onOpenFileTranscribeTab}
          className="group text-start vox-card vox-card-hover p-4 flex items-center gap-3.5 cursor-pointer relative overflow-hidden"
        >
          <span className="absolute inset-y-0 start-0 w-1 bg-tile-400/70 opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="w-11 h-11 rounded-2xl bg-tile-400/10 border border-tile-400/25 flex items-center justify-center text-tile-300 shrink-0 group-hover:scale-105 transition-transform">
            <FileAudio className="w-5 h-5" />
          </span>
          <span className="flex-1 min-w-0 space-y-0.5">
            <span className="block text-[13px] font-bold text-cream-50">{t('fileTranscribeCardTitle')}</span>
            <span className="block text-[11px] text-cream-400 leading-relaxed line-clamp-2">{t('fileTranscribeCardDesc')}</span>
          </span>
          <ArrowLeft className="w-4 h-4 text-cream-500 group-hover:text-tile-300 group-hover:-translate-x-0.5 transition-all shrink-0 rtl:rotate-180" />
        </button>

        <button
          onClick={onOpenSettingsTab}
          className="group text-start vox-card vox-card-hover p-4 flex items-center gap-3.5 cursor-pointer relative overflow-hidden"
        >
          <span className="absolute inset-y-0 start-0 w-1 bg-saffron-400/80 opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="w-11 h-11 rounded-2xl bg-saffron-500/10 border border-saffron-400/25 flex items-center justify-center text-saffron-400 shrink-0 group-hover:scale-105 transition-transform">
            <Sliders className="w-5 h-5" />
          </span>
          <span className="flex-1 min-w-0 space-y-0.5">
            <span className="block text-[13px] font-bold text-cream-50">{t('settingsCardTitle')}</span>
            <span className="block text-[11px] text-cream-400 leading-relaxed line-clamp-2">{t('settingsCardDesc')}</span>
          </span>
          <ArrowLeft className="w-4 h-4 text-cream-500 group-hover:text-saffron-300 group-hover:-translate-x-0.5 transition-all shrink-0 rtl:rotate-180" />
        </button>
      </div>

      {/* ================= ACTIVITY + MIC HEALTH ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_0.7fr] gap-4 items-start">
        {/* Recent activity */}
        <section className="space-y-2.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-saffron-400" />
              <h3 className="text-[13px] font-bold text-cream-50 tracking-wide">
                {t('recentActivityTitle')}
              </h3>
              <span className="text-[10px] font-mono text-cream-400 bg-cream-100/[0.05] px-2 py-0.5 rounded-full border border-cream-100/[0.07]">
                {recentRecords.length}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {recentRecords.length > 0 && (
                <button
                  onClick={handleClearAll}
                  className="text-[11px] text-cream-500 hover:text-pom-400 flex items-center gap-1 transition-colors cursor-pointer px-2 py-1 rounded-lg hover:bg-pom-500/10"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{t('clearAllHistory')}</span>
                </button>
              )}
            </div>
          </div>

          {recentRecords.length === 0 ? (
            <div className="vox-card border-dashed p-7 text-center text-cream-500 text-xs space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-saffron-500/10 border border-saffron-400/20 flex items-center justify-center text-saffron-400">
                <FileText className="w-5 h-5" />
              </div>
              <p className="max-w-sm mx-auto leading-relaxed text-cream-400">
                {fa
                  ? 'هنوز رونویسی انجام نشده است. کلید میانبر را فشار دهید تا اولین رونویسی شما آغاز شود.'
                  : 'No recent transcripts yet. Press the global shortcut to start your first dictation.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentRecords.map((item, index) => (
                <div
                  key={item.id}
                  className="group vox-card vox-card-hover p-3 flex items-center gap-3 animate-fade-up"
                  style={{ animationDelay: `${index * 45}ms` }}
                >
                  <span className="w-9 h-9 rounded-xl bg-ink-950/60 border border-cream-100/[0.07] flex items-center justify-center text-saffron-400 shrink-0">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-[11px] min-w-0">
                      <span className="text-cream-100 font-semibold truncate">{item.title}</span>
                      <span className="text-cream-600 hidden sm:inline">•</span>
                      <span className="text-cream-500 text-[10px] hidden sm:inline truncate">{item.createdAt}</span>
                    </div>
                    <p className="text-[11.5px] text-cream-400 truncate leading-relaxed" dir="auto">
                      {item.text}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] text-cream-500">
                      <span className="inline-flex items-center gap-1 text-tile-300">
                        <Clock3 className="w-2.5 h-2.5" />
                        <span dir="ltr">{formatDuration(item.durationSecs || 0)}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleCopy(item.id, item.text)}
                      className="vox-icon-btn w-7 h-7"
                      title="Copy transcript text"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-mint-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => handleDeleteItem(item.id)}
                      className="vox-icon-btn w-7 h-7 hover:!text-pom-300 hover:!border-pom-500/30 hover:!bg-pom-500/15"
                      title="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-0.5">
            <button
              onClick={onOpenHistoryTab}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11.5px] font-semibold text-saffron-300 hover:text-saffron-200 bg-saffron-500/[0.08] hover:bg-saffron-500/[0.14] border border-saffron-400/20 hover:border-saffron-400/40 transition-all cursor-pointer"
            >
              <span>{t('viewAllHistory')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Mic health */}
        <section className="vox-card p-4 space-y-3 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-tile-400/50 to-transparent" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-tile-400/10 border border-tile-400/25 flex items-center justify-center text-tile-300">
                <Mic className="w-3.5 h-3.5" />
              </span>
              <h3 className="text-[12px] font-bold text-cream-100">
                {t('micHealthCheck')}
              </h3>
            </div>
          </div>

          <AudioMatrixVisualizer level={audioLevel} isTesting={isMicTesting} isRecording={false} />

          <p className="text-[10.5px] text-cream-400 text-center leading-relaxed">
            {t('micTestingDesc')}
          </p>

          <button
            onClick={() => setIsMicTesting(!isMicTesting)}
            className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
              isMicTesting
                ? 'bg-tile-400/15 border-tile-400/40 text-tile-300'
                : 'bg-cream-100/[0.04] border-cream-100/10 text-cream-300 hover:text-cream-100 hover:border-tile-400/30'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isMicTesting ? 'bg-tile-300 animate-pulse' : 'bg-cream-600'}`} />
            <span>
              {isMicTesting
                ? fa
                  ? 'در حال پایش سیگنال'
                  : 'Testing Active'
                : fa
                  ? 'شروع تست'
                  : 'Start Test'}
            </span>
          </button>
        </section>
      </div>
    </div>
  );
};
