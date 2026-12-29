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
        className={`relative w-14 h-14 rounded-full flex items-center justify-center cursor-pointer touch-none outline-none transition-colors duration-150 ${
          isRecording
            ? 'bg-saffron-500 border-[1.5px] border-saffron-400'
            : 'bg-ink-850 border-[1.5px] border-saffron-400 hover:border-saffron-300'
        } shadow-[0_12px_28px_-8px_rgba(0,0,0,0.65)] ${isBusy ? 'opacity-70' : ''}`}
      >
        {isRecording && (
          <span className="absolute -inset-[3px] rounded-full border border-saffron-400/50 animate-soft-pulse pointer-events-none" />
        )}
        {isRecording ? (
          <span className="w-4 h-4 rounded-[4px] bg-[#1B1917]" />
        ) : (
          <Mic className="w-6 h-6 text-saffron-400" strokeWidth={1.9} />
        )}
      </button>
    </div>
  );
};
