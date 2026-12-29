import React, { useState, useEffect, useRef, useMemo } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Copy,
  Check,
  ClipboardPaste,
  X,
  Mic,
  Pause,
  AlertCircle,
  RotateCcw,
  Sparkles,
  Undo2,
  Loader2,
} from 'lucide-react';
import {
  AudioLevelPayload,
  CommitEventPayload,
  ExecutionMode,
  ExecutionModePayload,
  PartialEventPayload,
  QuickDictationSettings,
  WordItem,
} from '../../types/asr';
import { wordsToPlainString } from '../../utils/exportFormats';
import { formatPersianTranscript } from '../../utils/persianTypography';
import {
  mergeCommittedWords,
  filterUncommittedWords,
  deduplicateConsecutiveSentences,
} from '../../utils/wordDeduplication';
import { useLanguage } from '../../i18n/LanguageContext';
import { BrandMark } from '../BrandMark';

export const QuickDictationOverlay: React.FC = () => {
  const { language, t } = useLanguage();

  const [isRecording, setIsRecording] = useState<boolean>(true);
  const [overlayState, setOverlayState] = useState<'recording' | 'result' | 'pasted' | 'error'>('recording');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcriptText, setTranscriptText] = useState<string>('');
  const [isUserEditing, setIsUserEditing] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<AudioLevelPayload>({
    rms: 0,
    peak: 0,
    db: -96,
    isSpeech: false,
  });

  const [committedWords, setCommittedWords] = useState<WordItem[]>([]);
  const [openWords, setOpenWords] = useState<WordItem[]>([]);
  const [tailWords, setTailWords] = useState<WordItem[]>([]);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState(false);
  const [waveTick, setWaveTick] = useState(0);
  const [execMode, setExecMode] = useState<ExecutionMode>('offline');
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [isRefiningGemini, setIsRefiningGemini] = useState(false);
  const [isTranscribingOnline, setIsTranscribingOnline] = useState(false);
  const [rawTranscriptBeforeAi, setRawTranscriptBeforeAi] = useState<string | null>(null);

  const committedWordsRef = useRef<WordItem[]>([]);
  const openWordsRef = useRef<WordItem[]>([]);
  const tailWordsRef = useRef<WordItem[]>([]);
  const isUserEditingRef = useRef<boolean>(false);
  const startTimeRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    committedWordsRef.current = committedWords;
  }, [committedWords]);

  useEffect(() => {
    openWordsRef.current = openWords;
  }, [openWords]);

  useEffect(() => {
    tailWordsRef.current = tailWords;
  }, [tailWords]);

  useEffect(() => {
    isUserEditingRef.current = isUserEditing;
  }, [isUserEditing]);

  const refreshExecutionMode = async () => {
    try {
      const modePayload = await invoke<ExecutionModePayload>('get_execution_mode');
      setExecMode(modePayload.mode);
      setHasGeminiKey(modePayload.hasApiKey);
    } catch {
      // Keep default offline mode when backend state is unavailable
    }
  };

  // Check state on mount
  useEffect(() => {
    startTimeRef.current = Date.now();
    refreshExecutionMode();
    invoke<string>('get_quick_dictation_state')
      .then((st) => {
        if (st === 'result') {
          setIsRecording(false);
          setOverlayState('result');
        } else if (st === 'error') {
          setIsRecording(false);
          setOverlayState('error');
        } else {
          setIsRecording(true);
          setOverlayState('recording');
        }
      })
      .catch(() => {
        setIsRecording(true);
        setOverlayState('recording');
      });
  }, []);

  // Keyboard shortcut listener (Escape to close, Ctrl+Enter to paste)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handlePaste();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [transcriptText]);

  // Smooth 30fps waveform animation ticker while recording
  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      setWaveTick((prev) => (prev + 1) % 100000);
    }, 33);
    return () => clearInterval(interval);
  }, [isRecording]);

  // Auto-scroll textarea as text arrives if user is not manually editing
  useEffect(() => {
    if (textareaRef.current && !isUserEditing) {
      textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
    }
  }, [transcriptText, isUserEditing]);

  const handleRefineWithGemini = async (sourceText?: string) => {
    const targetText = (sourceText ?? transcriptText ?? textareaRef.current?.value ?? '').trim();
    if (!targetText || isRefiningGemini) return;

    setIsRefiningGemini(true);
    setRawTranscriptBeforeAi((prev) => prev ?? targetText);
    try {
      const refined = await invoke<string>('enhance_transcript_with_gemini', {
        text: targetText,
        preset: null,
      });
      if (refined && refined.trim()) {
        setTranscriptText(refined.trim());
      }
    } catch (err) {
      console.error('Gemini refinement failed:', err);
    } finally {
      setIsRefiningGemini(false);
    }
  };

  const handleUndoGemini = () => {
    if (rawTranscriptBeforeAi !== null) {
      setTranscriptText(rawTranscriptBeforeAi);
      setRawTranscriptBeforeAi(null);
    }
  };

  // Listen to IPC events from Rust core
  useEffect(() => {
    const unlistens: Array<() => void> = [];

    async function initListeners() {
      const uStarted = await listen<string>('quick-dictation://started', () => {
        setCommittedWords([]);
        committedWordsRef.current = [];
        setOpenWords([]);
        openWordsRef.current = [];
        setTailWords([]);
        tailWordsRef.current = [];
        setTranscriptText('');
        setRawTranscriptBeforeAi(null);
        setIsRefiningGemini(false);
        setIsTranscribingOnline(false);
        setIsUserEditing(false);
        isUserEditingRef.current = false;
        setErrorMessage(null);
        setIsRecording(true);
        setOverlayState('recording');
        setRecordingSeconds(0);
        setPasted(false);
        setCopied(false);
        startTimeRef.current = Date.now();
        refreshExecutionMode();
      });
      unlistens.push(uStarted);

      const uModeChanged = await listen<ExecutionModePayload>('execution-mode://changed', (event) => {
        setExecMode(event.payload.mode);
        setHasGeminiKey(event.payload.hasApiKey);
      });
      unlistens.push(uModeChanged);

      const uWakeChime = await listen('quick-dictation://wake-chime', () => {
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const now = ctx.currentTime;
          const playTone = (freq: number, startOffset: number, dur: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + startOffset);
            gain.gain.setValueAtTime(0.0001, now + startOffset);
            gain.gain.exponentialRampToValueAtTime(0.06, now + startOffset + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + startOffset);
            osc.stop(now + startOffset + dur + 0.01);
          };
          playTone(587.33, 0, 0.08);
          playTone(880.0, 0.085, 0.11);
          setTimeout(() => { ctx.close().catch(() => {}); }, 350);
        } catch {
          // Ignore audio context autoplay errors safely
        }
      });
      unlistens.push(uWakeChime);

      const uStatus = await listen<{ status: string; message?: string | null }>('asr://status', (event) => {
        if (event.payload.status === 'recording') {
          setIsRecording(true);
          setIsTranscribingOnline(false);
          setOverlayState('recording');
          if (!startTimeRef.current) startTimeRef.current = Date.now();
        } else if (
          event.payload.status === 'processing' &&
          event.payload.message === 'transcribing_online'
        ) {
          setIsRecording(false);
          setIsTranscribingOnline(true);
          setOverlayState('result');
        }
      });
      unlistens.push(uStatus);

      const uPartial = await listen<PartialEventPayload>('asr://partial', (event) => {
        const rawOpen = event.payload.open || [];
        const rawTail = event.payload.tail || [];

        const cleanOpen = filterUncommittedWords(rawOpen, committedWordsRef.current);
        const cleanTail = filterUncommittedWords(rawTail, committedWordsRef.current, cleanOpen);

        setOpenWords(cleanOpen);
        openWordsRef.current = cleanOpen;
        setTailWords(cleanTail);
        tailWordsRef.current = cleanTail;

        if (!isUserEditingRef.current) {
          const all = [...committedWordsRef.current, ...cleanOpen, ...cleanTail];
          const raw = wordsToPlainString(all);
          const formatted = formatPersianTranscript(raw);
          const cleanFormatted = deduplicateConsecutiveSentences(formatted);
          setTranscriptText(cleanFormatted);
        }
      });
      unlistens.push(uPartial);

      const uCommit = await listen<CommitEventPayload>('asr://commit', (event) => {
        if (event.payload.words && event.payload.words.length > 0) {
          const merged = mergeCommittedWords(committedWordsRef.current, event.payload.words);
          committedWordsRef.current = merged;
          setCommittedWords(merged);

          const cleanOpen = filterUncommittedWords(openWordsRef.current, merged);
          const cleanTail = filterUncommittedWords(tailWordsRef.current, merged, cleanOpen);
          setOpenWords(cleanOpen);
          openWordsRef.current = cleanOpen;
          setTailWords(cleanTail);
          tailWordsRef.current = cleanTail;

          if (!isUserEditingRef.current) {
            const all = [...merged, ...cleanOpen, ...cleanTail];
            const raw = wordsToPlainString(all);
            const formatted = formatPersianTranscript(raw);
            const cleanFormatted = deduplicateConsecutiveSentences(formatted);
            setTranscriptText(cleanFormatted);
          }
        }
      });
      unlistens.push(uCommit);

      const uFinalized = await listen('quick-dictation://finalized', async () => {
        setIsRecording(false);
        setIsTranscribingOnline(false);
        setOverlayState('result');

        let finalFormatted = '';
        if (!isUserEditingRef.current) {
          const cleanOpen = filterUncommittedWords(openWordsRef.current, committedWordsRef.current);
          const cleanTail = filterUncommittedWords(tailWordsRef.current, committedWordsRef.current, cleanOpen);
          const all = [
            ...committedWordsRef.current,
            ...cleanOpen,
            ...cleanTail,
          ];
          const raw = wordsToPlainString(all);
          const formatted = formatPersianTranscript(raw);
          finalFormatted = deduplicateConsecutiveSentences(formatted);
          setTranscriptText(finalFormatted);
        }

        setOpenWords([]);
        openWordsRef.current = [];
        setTailWords([]);
        tailWordsRef.current = [];

        const textToSave = finalFormatted || textareaRef.current?.value || '';
        if (textToSave.trim().length > 0) {
          const duration = startTimeRef.current ? (Date.now() - startTimeRef.current) / 1000 : 1.0;
          const locale = language === 'fa' ? 'fa-IR' : 'en-US';
          invoke('save_transcript', {
            record: {
              id: crypto.randomUUID(),
              title: `Quick Dictation - ${new Date().toLocaleTimeString(locale)}`,
              text: textToSave,
              srtContent: null,
              language: 'fa',
              durationSecs: duration,
              wordCount: textToSave.trim().split(/\s+/).length,
              createdAt: new Date().toLocaleDateString(locale, {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }),
            },
          }).catch(console.error);

          // Auto-paste into the app that was focused before dictation started.
          try {
            const qdSettings = await invoke<QuickDictationSettings>('get_quick_dictation_settings');
            if (qdSettings.autoPaste) {
              setPasted(true);
              await invoke('trigger_quick_dictation_paste', { text: textToSave });
            }
          } catch (err) {
            console.error('Auto-paste failed:', err);
          }
        }
      });
      unlistens.push(uFinalized);

      const uDismissed = await listen('quick-dictation://dismissed', () => {
        setCommittedWords([]);
        committedWordsRef.current = [];
        setOpenWords([]);
        openWordsRef.current = [];
        setTailWords([]);
        tailWordsRef.current = [];
        setRawTranscriptBeforeAi(null);
        setIsRefiningGemini(false);
        setIsTranscribingOnline(false);
      });
      unlistens.push(uDismissed);

      const uError = await listen<string>('quick-dictation://error', (event) => {
        setErrorMessage(event.payload);
        setIsRecording(false);
        setIsTranscribingOnline(false);
        setOverlayState('error');
      });
      unlistens.push(uError);

      const uLevel = await listen<AudioLevelPayload>('audio://level', (event) => {
        setAudioLevel(event.payload);
      });
      unlistens.push(uLevel);
    }

    initListeners();

    return () => {
      unlistens.forEach((fn) => fn());
    };
  }, [language]);

  // Duration timer
  useEffect(() => {
    if (isRecording) {
      if (!startTimeRef.current) startTimeRef.current = Date.now();
      timerRef.current = window.setInterval(() => {
        if (startTimeRef.current) {
          setRecordingSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
        }
      }, 500);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  const handleStop = async () => {
    try {
      setIsRecording(false);
      setOverlayState('result');
      await invoke('stop_quick_dictation_session');
    } catch (err) {
      console.error('Failed to stop dictation:', err);
    }
  };

  const handleCancel = async () => {
    try {
      await invoke('cancel_quick_dictation_session');
    } catch (err) {
      console.error('Failed to cancel dictation:', err);
    }
  };

  const handleRecordAgain = async () => {
    try {
      setIsUserEditing(false);
      isUserEditingRef.current = false;
      setIsRecording(true);
      setOverlayState('recording');
      await invoke('start_quick_dictation_session');
    } catch (err) {
      console.error('Failed to record again:', err);
    }
  };

  const handleCopy = async () => {
    const text = transcriptText || textareaRef.current?.value || '';
    if (!text.trim()) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePaste = async () => {
    const text = transcriptText || textareaRef.current?.value || '';
    if (!text.trim()) return;
    try {
      setPasted(true);
      await invoke('trigger_quick_dictation_paste', { text });
    } catch (err) {
      console.error('Failed to paste:', err);
    }
  };

  // Compute smooth dual SVG sine wave paths reactive to live microphone audio level
  const { primaryWavePath, secondaryWavePath } = useMemo(() => {
    const width = 460;
    const midY = 34;
    const steps = 92;

    const dbEnergy = Math.max(0, Math.min(1, (audioLevel.db + 58.0) / 42.0));
    const rmsEnergy = Math.min(1, audioLevel.rms * 32.0);
    const speechEnergy = isRecording
      ? Math.max(0.14, Math.max(dbEnergy, rmsEnergy))
      : 0.04;

    const phase = waveTick * 0.22;
    const pts1: string[] = [];
    const pts2: string[] = [];

    for (let i = 0; i <= steps; i++) {
      const ratio = i / steps;
      const x = (ratio * width).toFixed(1);
      const dist = (ratio - 0.5) * 2.0;
      const envelope = Math.exp(-dist * dist * 4.5);

      const carrier1 =
        Math.sin(ratio * Math.PI * 14 - phase) * 0.65 +
        Math.sin(ratio * Math.PI * 24 + phase * 1.4) * 0.35;
      const carrier2 =
        Math.sin(ratio * Math.PI * 10 + phase * 0.8) * 0.6 +
        Math.cos(ratio * Math.PI * 18 - phase * 1.1) * 0.4;

      const amp1 = 26 * speechEnergy * envelope;
      const amp2 = 16 * speechEnergy * envelope;

      const y1 = (midY + carrier1 * amp1).toFixed(1);
      const y2 = (midY + carrier2 * amp2).toFixed(1);

      pts1.push(`${i === 0 ? 'M' : 'L'}${x},${y1}`);
      pts2.push(`${i === 0 ? 'M' : 'L'}${x},${y2}`);
    }

    return {
      primaryWavePath: pts1.join(' '),
      secondaryWavePath: pts2.join(' '),
    };
  }, [audioLevel.db, audioLevel.rms, isRecording, waveTick]);

  return (
    <div
      className="w-screen h-screen p-1.5 select-none overflow-hidden flex items-stretch justify-stretch bg-transparent"
      dir={language === 'fa' ? 'rtl' : 'ltr'}
    >
      {/* Matte "kashi" tile panel - opaque, 1px mortar line, no glow or blur */}
      <div className="w-full min-w-0 h-full bg-ink-850 border border-ink-600 rounded-2xl shadow-[0_22px_54px_-10px_rgba(0,0,0,0.7)] flex flex-col justify-between relative overflow-hidden text-cream-100 font-sans">
        {/* 1. Slim draggable top strip */}
        <div
          data-tauri-drag-region
          dir="ltr"
          className="h-8 px-3 bg-ink-900 border-b border-cream-100/[0.07] flex items-center justify-between shrink-0"
        >
          <div data-tauri-drag-region className="flex items-center gap-2">
            <BrandMark className="w-3.5 h-3.5 text-saffron-400 pointer-events-none" />
            <span data-tauri-drag-region className="text-[11.5px] font-semibold text-cream-200 tracking-tight">
              VoxaLocal Dictate
            </span>
            <span
              className={`inline-flex items-center h-[18px] px-2 rounded-md text-[10px] font-semibold border pointer-events-none ${
                execMode === 'online'
                  ? 'bg-mint-500/15 border-mint-400/35 text-mint-300'
                  : 'bg-saffron-500/10 border-saffron-400/30 text-saffron-300'
              }`}
            >
              {execMode === 'online' ? 'Gemini' : 'Offline'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] text-cream-400 bg-cream-100/[0.05] px-2 py-0.5 rounded-md tabular-nums">
              {formatDuration(recordingSeconds)}
            </span>
            <button
              onClick={handleCancel}
              className="w-6 h-6 rounded-md flex items-center justify-center text-cream-400 hover:text-cream-100 hover:bg-cream-100/[0.08] transition-colors cursor-pointer"
              title="Esc"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {overlayState === 'error' ? (
          /* ================= ERROR VIEW ================= */
          <div className="flex flex-col flex-1 justify-between p-4">
            <div className="flex items-center gap-2 text-pom-400 text-[13px] font-bold">
              <AlertCircle className="w-4 h-4" />
              <span>{language === 'fa' ? 'خطای دیکته صوتی' : 'Dictation Error'}</span>
            </div>
            <div className="flex-1 my-2 p-2.5 bg-pom-500/10 border border-pom-400/25 rounded-xl text-xs text-pom-300 font-mono overflow-y-auto select-text" dir="auto">
              {errorMessage || (language === 'fa' ? 'خطایی در ضبط صدا رخ داد.' : 'Recording error occurred.')}
            </div>
            <div className="flex justify-end">
              <button
                onClick={handleCancel}
                className="h-8 px-4 rounded-lg bg-ink-800 hover:bg-cream-100/[0.10] border border-cream-100/10 text-cream-100 text-xs font-medium cursor-pointer transition-colors"
              >
                {language === 'fa' ? 'بستن' : 'Close'}
              </button>
            </div>
          </div>
        ) : overlayState === 'pasted' ? (
          /* ================= PASTED VIEW ================= */
          <div className="flex flex-col flex-1 items-center justify-center text-center p-4">
            <div className="w-11 h-11 rounded-full bg-mint-500/10 border border-mint-400/50 flex items-center justify-center mb-2.5">
              <Check className="w-5 h-5 text-mint-400" />
            </div>
            <p className="text-sm font-bold text-cream-50">
              {language === 'fa' ? 'متن در برنامه درج شد' : 'Pasted into active app'}
            </p>
          </div>
        ) : (
          /* ================= MAIN INTERACTIVE VIEW ================= */
          <div className="flex flex-col flex-1 min-h-0 min-w-0 w-full px-3 pt-2 pb-2 justify-between">
            {/* 2. Status line + single-colour live waveform */}
            <div className="flex flex-col items-center shrink-0">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium mb-1">
                <span className="relative flex h-2 w-2 items-center justify-center">
                  {isRecording && (
                    <span className="animate-soft-pulse absolute inline-flex h-full w-full rounded-full bg-tile-400 opacity-50" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isRecording ? 'bg-tile-400' : 'bg-mint-400'
                    }`}
                  />
                </span>
                <span className={isRecording ? 'text-cream-100' : 'text-mint-300'}>
                  {isRecording
                    ? language === 'fa'
                      ? 'در حال شنیدن...'
                      : 'Listening...'
                    : language === 'fa'
                      ? 'آماده ویرایش و کپی'
                      : 'Ready to edit & copy'}
                </span>
              </div>

              <div className="relative w-full h-[42px] flex items-center justify-center overflow-hidden">
                <svg
                  viewBox="0 0 460 68"
                  className="w-full h-full relative z-10 overflow-visible"
                  preserveAspectRatio="none"
                >
                  <path
                    d={secondaryWavePath}
                    fill="none"
                    stroke="rgb(var(--c-tile-500))"
                    strokeOpacity="0.45"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                  <path
                    d={primaryWavePath}
                    fill="none"
                    stroke="rgb(var(--c-tile-400))"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            {/* 3. Editable transcript area */}
            <div className="relative flex-1 min-h-0 my-0.5 flex flex-col">
              {(isTranscribingOnline || isRefiningGemini) && (
                <div className="mb-1 flex items-center justify-center gap-1.5 text-[11px] font-medium text-mint-300 bg-mint-500/10 border border-mint-400/25 rounded-lg py-0.5 px-2 shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>
                    {isTranscribingOnline
                      ? language === 'fa'
                        ? 'در حال تبدیل صدا به متن با Gemini...'
                        : 'Transcribing audio with Gemini...'
                      : t('geminiRefining')}
                  </span>
                </div>
              )}
              <textarea
                ref={textareaRef}
                value={transcriptText}
                onChange={(e) => {
                  setIsUserEditing(true);
                  setTranscriptText(e.target.value);
                }}
                onFocus={() => setIsUserEditing(true)}
                dir="auto"
                className="w-full min-w-0 flex-1 px-2.5 py-1.5 rounded-xl bg-ink-950/40 border border-cream-100/[0.06] hover:border-cream-100/[0.12] focus:border-tile-400/60 text-cream-100 text-[13px] leading-[1.75] resize-none font-sans select-text focus:outline-none transition-colors placeholder:text-cream-500"
                placeholder={
                  execMode === 'online'
                    ? language === 'fa'
                      ? 'صحبت کنید؛ پس از توقف، صدا با Gemini به متن تبدیل می‌شود...'
                      : 'Speak now; audio will be transcribed by Gemini when you stop...'
                    : language === 'fa'
                      ? 'صحبت کنید؛ متن به صورت زنده اینجا ظاهر می‌شود و قابل ویرایش است...'
                      : 'Speak now; your live transcription appears here and can be edited directly...'
                }
              />
            </div>

            {/* 4. Bottom control capsule */}
            <div className="flex items-center justify-center pt-0.5 shrink-0 relative min-w-0 max-w-full">
              <div className="flex items-center gap-1 px-1.5 py-1 rounded-full bg-ink-900 border border-cream-100/[0.10] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.6)] max-w-full overflow-hidden">
                {/* Record / record again toggle */}
                <button
                  onClick={isRecording ? handleStop : handleRecordAgain}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isRecording
                      ? 'bg-saffron-500 hover:bg-saffron-400 text-[#1B1917]'
                      : 'bg-tile-400/15 hover:bg-tile-400/25 text-tile-300 border border-tile-400/35'
                  }`}
                  title={
                    isRecording
                      ? language === 'fa'
                        ? 'توقف و بازبینی'
                        : 'Stop & Review'
                      : language === 'fa'
                        ? 'ضبط مجدد'
                        : 'Record Again'
                  }
                >
                  {isRecording ? <Mic className="w-3.5 h-3.5" strokeWidth={2.2} /> : <RotateCcw className="w-3.5 h-3.5" />}
                </button>

                {/* Pause / Stop */}
                {isRecording && (
                  <button
                    onClick={handleStop}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-cream-300 hover:text-cream-50 hover:bg-cream-100/[0.08] transition-colors cursor-pointer"
                    title={language === 'fa' ? 'توقف ضبط' : 'Pause / Stop'}
                  >
                    <Pause className="w-3 h-3 fill-current" />
                  </button>
                )}

                <div className="w-px h-4 bg-cream-100/10 mx-0.5" />

                {/* Language indicator */}
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold text-cream-400 tracking-wider">
                  {language === 'fa' ? 'FA/EN' : 'EN/FA'}
                </span>

                {/* Gemini refine / undo */}
                {!isRecording && hasGeminiKey && (
                  rawTranscriptBeforeAi !== null && !isRefiningGemini ? (
                    <button
                      onClick={handleUndoGemini}
                      className="flex items-center gap-1 h-7 px-2 rounded-full bg-saffron-500/15 hover:bg-saffron-500/25 border border-saffron-400/30 text-saffron-200 text-[10.5px] font-semibold transition-colors cursor-pointer"
                      title={t('geminiUndoRaw')}
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>{t('geminiUndoRaw')}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleRefineWithGemini()}
                      disabled={!transcriptText.trim() || isRefiningGemini}
                      className="flex items-center gap-1 h-7 px-2 rounded-full bg-mint-500/15 hover:bg-mint-500/25 border border-mint-400/30 text-mint-300 text-[10.5px] font-semibold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      title={t('geminiRefineAction')}
                    >
                      {isRefiningGemini ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                    </button>
                  )
                )}

                {/* Copy */}
                <button
                  onClick={handleCopy}
                  disabled={!transcriptText.trim()}
                  className={`flex items-center gap-1 h-7 px-2 rounded-full text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    copied
                      ? 'bg-mint-500/20 text-mint-300 border border-mint-400/40'
                      : 'bg-cream-100/[0.06] hover:bg-cream-100/[0.12] text-cream-200 border border-transparent disabled:opacity-35 disabled:cursor-not-allowed'
                  }`}
                  title={language === 'fa' ? 'کپی متن' : 'Copy Text'}
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>
                    {copied ? (language === 'fa' ? 'کپی شد' : 'Copied') : language === 'fa' ? 'کپی' : 'Copy'}
                  </span>
                </button>

                {/* Paste into active app */}
                {!isRecording && (
                  <button
                    onClick={handlePaste}
                    disabled={!transcriptText.trim()}
                    className="flex items-center gap-1 h-7 px-2.5 rounded-full bg-saffron-500 hover:bg-saffron-400 text-[#1B1917] text-[10.5px] font-bold transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                    title="Ctrl+Enter"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    <span>{pasted ? (language === 'fa' ? 'درج شد' : 'Pasted') : language === 'fa' ? 'درج' : 'Paste'}</span>
                  </button>
                )}

                {/* Close Esc */}
                <button
                  onClick={handleCancel}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-cream-400 hover:text-pom-300 hover:bg-pom-500/15 transition-colors cursor-pointer"
                  title="Esc"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
