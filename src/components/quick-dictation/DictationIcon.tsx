import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window';
import { Mic } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';

const ICON_POSITION_KEY = 'voxalocal_dictation_icon_position';

const isActiveState = (state: string) =>
  state === 'starting' || state === 'recording' || state === 'finalizing';

/**
 * Always-on-top circular desktop button.
 * - Click: start dictation.
 * - Click again while recording: stop dictation.
 * - Drag: move the button anywhere on the desktop (position is remembered).
 */
export const DictationIcon: React.FC = () => {
  const { language } = useLanguage();
  const [isRecording, setIsRecording] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const dragRef = useRef({ down: false, startX: 0, startY: 0, moved: false });
  const suppressClickRef = useRef(false);

  // Restore the last dragged position and remember future moves.
  useEffect(() => {
    let unlistenMoved: (() => void) | undefined;
    let disposed = false;
    const appWindow = getCurrentWindow();

    const restore = async () => {
      try {
        const raw = localStorage.getItem(ICON_POSITION_KEY);
        if (raw) {
          const pos = JSON.parse(raw) as { x?: number; y?: number };
          if (typeof pos.x === 'number' && typeof pos.y === 'number') {
            await appWindow.setPosition(new PhysicalPosition(Math.round(pos.x), Math.round(pos.y)));
          }
        }
      } catch (err) {
        console.warn('Could not restore dictation icon position:', err);
      }
    };

    restore();

    appWindow
      .onMoved(({ payload }) => {
        try {
          localStorage.setItem(ICON_POSITION_KEY, JSON.stringify({ x: payload.x, y: payload.y }));
        } catch {
          // Ignore storage failures
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenMoved = fn;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (unlistenMoved) unlistenMoved();
    };
  }, []);

  // Stay in sync with dictation started from the global shortcut, wake word or overlay.
  useEffect(() => {
    let disposed = false;
    const unlistens: Array<() => void> = [];

    invoke<string>('get_quick_dictation_state')
      .then((state) => {
        if (!disposed) setIsRecording(isActiveState(state));
      })
      .catch(() => {});

    const register = async () => {
      const handlers: Array<[string, () => void]> = [
        ['quick-dictation://started', () => setIsRecording(true)],
        [
          'quick-dictation://finalized',
          () => {
            setIsRecording(false);
            setIsBusy(false);
          },
        ],
        [
          'quick-dictation://error',
          () => {
            setIsRecording(false);
            setIsBusy(false);
          },
        ],
        [
          'quick-dictation://dismissed',
          () => {
            setIsRecording(false);
            setIsBusy(false);
          },
        ],
      ];
      for (const [eventName, handler] of handlers) {
        const unlisten = await listen(eventName, handler);
        if (disposed) unlisten();
        else unlistens.push(unlisten);
      }
    };
    register();

    return () => {
      disposed = true;
      unlistens.forEach((fn) => fn());
    };
  }, []);

  const handleToggle = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const state = await invoke<string>('toggle_dictation_from_icon');
      setIsRecording(isActiveState(state));
    } catch (err) {
      console.error('Failed to toggle dictation from icon:', err);
    } finally {
      setIsBusy(false);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { down: true, startX: e.screenX, startY: e.screenY, moved: false };
    suppressClickRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture failures
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag.down || drag.moved) return;
    const dx = e.screenX - drag.startX;
    const dy = e.screenY - drag.startY;
    if (Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    suppressClickRef.current = true;
    getCurrentWindow().startDragging().catch(() => {
      drag.moved = false;
      suppressClickRef.current = false;
    });
  };

  const onPointerUp = () => {
    dragRef.current.down = false;
  };

  const onClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (dragRef.current.moved) return;
    void handleToggle();
  };

  const title = isRecording
    ? language === 'fa'
      ? 'برای قطع ضبط کلیک کنید'
      : 'Click to stop recording'
    : language === 'fa'
      ? 'برای شروع ضبط کلیک کنید (قابل جابه‌جایی با کشیدن)'
      : 'Click to start dictation (drag to move)';

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-transparent overflow-hidden select-none">
      <button
        type="button"
        title={title}
        aria-label={title}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        onDragStart={(e) => e.preventDefault()}
        className={`relative w-[60px] h-[60px] rounded-full flex items-center justify-center cursor-pointer touch-none outline-none transition-all duration-200 ${
          isRecording
            ? 'bg-gradient-to-tr from-rose-600 via-rose-500 to-cyan-400 border border-rose-200/50 shadow-[0_8px_24px_rgba(244,63,94,0.5),inset_0_1px_0_rgba(255,255,255,0.25)]'
            : 'bg-[#111217]/95 border border-cyan-400/50 shadow-[0_8px_24px_rgba(0,0,0,0.65),0_0_18px_rgba(6,182,212,0.28),inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-cyan-300/80 hover:shadow-[0_8px_24px_rgba(0,0,0,0.65),0_0_24px_rgba(6,182,212,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]'
        } ${isBusy ? 'opacity-80' : ''}`}
      >
        {isRecording && (
          <>
            <span className="absolute inset-0 rounded-full border-2 border-rose-300/60 animate-ping pointer-events-none" />
            <span className="absolute -inset-[3px] rounded-full border border-cyan-300/35 pointer-events-none" />
          </>
        )}
        {isRecording ? (
          <span className="w-[18px] h-[18px] rounded-[4px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)]" />
        ) : (
          <Mic className="w-[26px] h-[26px] text-cyan-200" strokeWidth={2.1} />
        )}
      </button>
    </div>
  );
};
