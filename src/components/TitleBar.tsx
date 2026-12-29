import React from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Moon, Sun, X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { useTheme } from '../theme/ThemeContext';
import { BrandLockup, BrandMark } from './BrandMark';

interface TitleBarProps {
  isMobile?: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({ isMobile = false }) => {
  const { language } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch (err) {
      console.error('Failed to minimize window:', err);
    }
  };

  const handleClose = async () => {
    try {
      await getCurrentWindow().close();
    } catch (err) {
      console.error('Failed to close window:', err);
    }
  };

  return (
    <header
      data-tauri-drag-region
      dir="ltr"
      className="h-9 bg-ink-900 border-b border-cream-100/[0.07] px-3 flex items-center justify-between select-none shrink-0 relative z-20"
    >
      {/* Left: brand */}
      <div data-tauri-drag-region className="flex items-center gap-2.5 pointer-events-none min-w-0">
        <BrandMark className="w-5 h-5 text-saffron-400 shrink-0" />
        <BrandLockup compact />
        <span className="hidden md:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-cream-100/[0.05] text-cream-500 border border-cream-100/[0.07] tabular-nums">
          v2.0.1
        </span>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-cream-500 truncate">
          <span className="w-1 h-1 rounded-full bg-tile-400 shrink-0" />
          {language === 'fa' ? 'استودیوی گفتار آفلاین' : 'Offline Speech Studio'}
        </span>
      </div>

      {/* Right: theme toggle & window controls */}
      {!isMobile && (
        <div className="flex items-center gap-1">
          <button
            onClick={toggleTheme}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-cream-400 hover:text-saffron-300 hover:bg-cream-100/[0.07] transition-colors cursor-pointer"
            title={
              theme === 'dark'
                ? language === 'fa'
                  ? 'حالت روشن'
                  : 'Switch to Light Mode'
                : language === 'fa'
                  ? 'حالت تاریک'
                  : 'Switch to Dark Mode'
            }
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <span className="w-px h-3.5 bg-cream-100/10 mx-1" />

          <button
            onClick={handleMinimize}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-cream-400 hover:text-cream-100 hover:bg-cream-100/[0.07] transition-colors cursor-pointer"
            title={language === 'fa' ? 'کوچک کردن (Minimize)' : 'Minimize'}
            aria-label="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-cream-400 hover:text-[#FFFBF2] hover:bg-pom-500 transition-colors cursor-pointer"
            title={language === 'fa' ? 'بستن (پنهان در سینی سیستم)' : 'Close (Hide to System Tray)'}
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </header>
  );
};
