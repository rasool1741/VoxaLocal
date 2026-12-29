import React, { useState } from 'react';
import {
  Home,
  BookA,
  Sparkles,
  AlignLeft,
  Mic,
  Keyboard,
  Cpu,
  ArrowUpDown,
  Info,
  ChevronDown,
  FileText,
  Bug,
  RefreshCw,
  Globe,
  FileAudio,
  History,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { useLanguage } from '../../i18n/LanguageContext';
import { BrandMark } from '../BrandMark';

export type DashboardTab =
  | 'home'
  | 'dictionary'
  | 'rules'
  | 'llm'
  | 'voice_mode'
  | 'shortcuts'
  | 'system'
  | 'import_export'
  | 'file_transcribe'
  | 'full_history'
  | 'about';

interface SidebarProps {
  activeTab: DashboardTab;
  setActiveTab: (tab: DashboardTab) => void;
}

type NavItem = {
  tab: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab }) => {
  const { t, language, setLanguage } = useLanguage();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [customOpen, setCustomOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(true);

  const handleOpenGitHub = async () => {
    try {
      await openUrl('https://github.com/amirrezamortazavifard/VoxaLocal');
    } catch (err) {
      console.error('Failed to open link:', err);
    }
  };

  const handleOpenIssues = async () => {
    try {
      await openUrl('https://github.com/amirrezamortazavifard/VoxaLocal/issues');
    } catch (err) {
      console.error('Failed to open link:', err);
    }
  };

  const workspaceItems: NavItem[] = [
    { tab: 'home', label: t('tabHome'), icon: Home },
    { tab: 'file_transcribe', label: t('tabFileTranscription'), icon: FileAudio },
    { tab: 'full_history', label: t('tabFullHistory'), icon: History },
  ];

  const customItems: NavItem[] = [
    { tab: 'dictionary', label: t('tabDictionary'), icon: BookA },
    { tab: 'rules', label: t('tabFormattingRules'), icon: AlignLeft },
    { tab: 'llm', label: t('tabLlmConnection'), icon: Sparkles },
    { tab: 'voice_mode', label: t('tabVoiceMode'), icon: Mic },
  ];

  const systemItems: NavItem[] = [
    { tab: 'shortcuts', label: t('tabShortcuts'), icon: Keyboard },
    { tab: 'system', label: t('tabSystem'), icon: Cpu },
    { tab: 'import_export', label: t('tabImportExport'), icon: ArrowUpDown },
  ];

  const renderItem = (item: NavItem, compact = false) => {
    const Icon = item.icon;
    const isActive = activeTab === item.tab;
    if (compact) {
      return (
        <button
          key={item.tab}
          onClick={() => setActiveTab(item.tab)}
          title={item.label}
          className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
            isActive
              ? 'bg-saffron-500/15 text-saffron-300 shadow-[inset_0_0_0_1px_rgb(var(--c-saffron-400)/0.25)]'
              : 'text-cream-400 hover:text-cream-100 hover:bg-cream-100/[0.06]'
          }`}
        >
          <Icon className="w-[17px] h-[17px]" />
        </button>
      );
    }
    return (
      <button
        key={item.tab}
        onClick={() => setActiveTab(item.tab)}
        className={`group relative w-full flex items-center gap-2.5 ps-3 pe-2.5 py-2 rounded-xl text-[12.5px] transition-all duration-150 cursor-pointer ${
          isActive
            ? 'bg-saffron-500/[0.11] text-cream-50 font-semibold shadow-[inset_0_0_0_1px_rgb(var(--c-saffron-400)/0.18)]'
            : 'text-cream-400 font-medium hover:text-cream-100 hover:bg-cream-100/[0.05]'
        }`}
      >
        <span
          className={`absolute start-0 top-1/2 -translate-y-1/2 w-[3px] rounded-full bg-saffron-400 transition-all duration-200 ${
            isActive ? 'h-4 opacity-100' : 'h-0 opacity-0'
          }`}
        />
        <Icon
          className={`w-4 h-4 shrink-0 transition-colors ${
            isActive ? 'text-saffron-400' : 'text-cream-500 group-hover:text-tile-300'
          }`}
        />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const renderGroup = (
    title: string,
    items: NavItem[],
    open: boolean,
    toggle: () => void
  ) => {
    const isOpen = isCollapsed ? true : open;
    return (
      <div className="pt-1.5">
        {!isCollapsed && (
          <button
            onClick={toggle}
            className="w-full flex items-center justify-between px-3 py-1.5 mb-0.5 text-[10px] font-bold text-cream-500 hover:text-cream-300 tracking-[0.12em] uppercase transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span className="w-1 h-1 rounded-full bg-tile-400/80" />
              <span>{title}</span>
            </span>
            <ChevronDown
              className={`w-3 h-3 transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`}
            />
          </button>
        )}
        {isOpen && (
          <div className={isCollapsed ? 'flex flex-col items-center gap-1' : 'space-y-0.5'}>
            {items.map((item) => renderItem(item, isCollapsed))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className={`${
        isCollapsed ? 'w-[56px]' : 'w-[208px]'
      } hidden md:flex bg-ink-900 border-e border-cream-100/[0.07] flex-col justify-between h-full select-none text-cream-300 font-sans shrink-0 transition-all duration-200`}
    >
      <div className="flex flex-col flex-1 min-h-0">
        {/* Brand header */}
        {isCollapsed ? (
          <div className="h-14 flex flex-col items-center justify-center border-b border-cream-100/[0.06] shrink-0 gap-1">
            <button
              onClick={() => setIsCollapsed(false)}
              className="w-8 h-8 rounded-xl bg-saffron-500/10 border border-saffron-400/30 flex items-center justify-center text-saffron-400 hover:bg-saffron-500/20 transition-colors cursor-pointer"
              title={language === 'fa' ? 'گسترش منوی سایدبار' : 'Expand Sidebar'}
            >
              <BrandMark className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="h-14 px-3.5 flex items-center justify-between border-b border-cream-100/[0.06] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-saffron-500/10 border border-saffron-400/30 flex items-center justify-center text-saffron-400 shrink-0 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]">
                <BrandMark className="w-[18px] h-[18px]" />
              </div>
              <div className="truncate">
                <h1 className="font-display text-[14px] font-extrabold text-cream-50 tracking-tight leading-tight" dir="ltr">
                  Voxa<span className="text-saffron-400">Local</span>
                </h1>
                <p className="text-[10px] text-cream-500 font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-tile-400 shadow-[0_0_6px_rgb(var(--c-tile-400)/0.8)]" />
                  {language === 'fa' ? 'آفلاین و محلی' : 'Offline & local'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsCollapsed(true)}
              className="p-1.5 rounded-lg text-cream-500 hover:text-cream-100 hover:bg-cream-100/[0.06] transition-colors cursor-pointer shrink-0"
              title={language === 'fa' ? 'جمع کردن منو' : 'Collapse Sidebar'}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation */}
        <nav className={`py-2 flex-1 overflow-y-auto ${isCollapsed ? 'px-1.5 space-y-1 flex flex-col items-center' : 'px-2.5'}`}>
          {renderGroup(
            language === 'fa' ? 'فضای کار' : 'Workspace',
            workspaceItems,
            true,
            () => {}
          )}
          {renderGroup(
            language === 'fa' ? 'شخصی‌سازی' : 'Personalize',
            customItems,
            customOpen,
            () => setCustomOpen((v) => !v)
          )}
          {renderGroup(
            language === 'fa' ? 'سیستم' : 'System',
            systemItems,
            settingsOpen,
            () => setSettingsOpen((v) => !v)
          )}
          {!isCollapsed && (
            <div className="pt-2 mt-1 border-t border-cream-100/[0.06]">
              {renderItem({ tab: 'about', label: t('tabAbout'), icon: Info }, false)}
            </div>
          )}
          {isCollapsed && (
            <>
              <div className="w-6 h-px bg-cream-100/10 my-1" />
              {renderItem({ tab: 'about', label: t('tabAbout'), icon: Info }, true)}
            </>
          )}
        </nav>
      </div>

      {/* Footer */}
      {isCollapsed ? (
        <div className="p-2 border-t border-cream-100/[0.06] flex flex-col items-center gap-2">
          <button
            onClick={() => setLanguage(language === 'fa' ? 'en' : 'fa')}
            className="w-8 h-8 rounded-lg bg-tile-400/10 hover:bg-tile-400/20 text-tile-300 font-bold text-[11px] flex items-center justify-center border border-tile-400/25 transition-all cursor-pointer"
            title={language === 'fa' ? 'تغییر به English' : 'Switch to Persian'}
          >
            {language === 'fa' ? 'فا' : 'EN'}
          </button>
          <button
            onClick={() => setIsCollapsed(false)}
            className="p-1 rounded-md text-cream-500 hover:text-cream-100 transition-colors cursor-pointer"
            title={language === 'fa' ? 'گسترش منو' : 'Expand Menu'}
          >
            <PanelLeftOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="p-2.5 border-t border-cream-100/[0.06] space-y-1.5">
          <div className="flex items-center justify-between px-1.5">
            <div className="flex items-center gap-2 text-[10px] font-semibold text-cream-500 tracking-wide">
              <span className="w-1 h-1 rounded-full bg-tile-400/80" />
              <span>{language === 'fa' ? 'نسخهٔ ۲٫۰٫۱' : 'Version 2.0.1'}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={handleOpenGitHub}
                className="p-1.5 rounded-lg text-cream-500 hover:text-cream-100 hover:bg-cream-100/[0.06] transition-colors cursor-pointer"
                title={t('releaseNotes')}
              >
                <FileText className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleOpenIssues}
                className="p-1.5 rounded-lg text-cream-500 hover:text-cream-100 hover:bg-cream-100/[0.06] transition-colors cursor-pointer"
                title={t('reportBug')}
              >
                <Bug className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setActiveTab('system')}
                className="p-1.5 rounded-lg text-cream-500 hover:text-tile-300 hover:bg-cream-100/[0.06] transition-colors cursor-pointer"
                title={t('checkUpdates')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-cream-100/[0.035] border border-cream-100/[0.07] px-2 py-1.5">
            <div className="flex items-center gap-1.5 text-[11px] text-cream-400 min-w-0">
              <Globe className="w-3.5 h-3.5 text-tile-300 shrink-0" />
              <span className="truncate">{language === 'fa' ? 'فارسی' : 'English'}</span>
            </div>
            <div className="flex bg-ink-950/60 rounded-lg p-0.5 border border-cream-100/[0.06] shrink-0">
              <button
                onClick={() => setLanguage('fa')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                  language === 'fa'
                    ? 'bg-saffron-500 text-slate-950 shadow-sm'
                    : 'text-cream-400 hover:text-cream-100'
                }`}
              >
                فا
              </button>
              <button
                onClick={() => setLanguage('en')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                  language === 'en'
                    ? 'bg-saffron-500 text-slate-950 shadow-sm'
                    : 'text-cream-400 hover:text-cream-100'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
