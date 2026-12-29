import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { History, Search, Trash2, Copy, Download, Clock, Calendar, Check, FileText } from 'lucide-react';
import { TranscriptRecord } from '../types/asr';
import { exportAsFile } from '../utils/exportFormats';
import { useLanguage } from '../i18n/LanguageContext';

export const HistoryView: React.FC = () => {
  const { t, language } = useLanguage();
  const [records, setRecords] = useState<TranscriptRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<TranscriptRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchHistory = async () => {
    try {
      const data = await invoke<TranscriptRecord[]>('get_history');
      setRecords(data);
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await invoke('delete_history_item', { id });
      setRecords((prev) => prev.filter((r) => r.id !== id));
      if (selectedRecord?.id === id) {
        setSelectedRecord(null);
      }
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm(t('confirmClearHistory'))) return;
    try {
      await invoke('clear_history');
      setRecords([]);
      setSelectedRecord(null);
    } catch (err) {
      console.error('Clear failed:', err);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filtered = records.filter(
    (r) =>
      r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.text.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="max-w-5xl mx-auto space-y-4 animate-fade-up">
      {/* Header */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-saffron-500/10 border border-saffron-400/25 flex items-center justify-center text-saffron-400 shrink-0">
            <History className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 className="vox-page-title text-xl truncate">{t('historyTitle')}</h2>
            <p className="text-[11.5px] text-cream-400 truncate mt-0.5">{t('historySubtitle')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-cream-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="vox-input !ps-9 !py-2.5"
            />
          </div>

          {records.length > 0 && (
            <button
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-pom-500/10 hover:bg-pom-500/20 text-pom-300 border border-pom-500/25 text-[11.5px] font-semibold transition-colors shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t('clearAllHistory')}</span>
            </button>
          )}
        </div>
      </header>

      {/* List + detail */}
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4 items-start">
        {/* Records list */}
        <div className="space-y-2 md:max-h-[600px] overflow-y-auto pe-1">
          {filtered.length === 0 ? (
            <div className="vox-card border-dashed p-7 text-center text-cream-500 text-xs space-y-2">
              <FileText className="w-6 h-6 mx-auto text-cream-600" />
              <p>{t('noHistory')}</p>
            </div>
          ) : (
            filtered.map((record) => {
              const isSelected = selectedRecord?.id === record.id;
              return (
                <button
                  key={record.id}
                  onClick={() => setSelectedRecord(record)}
                  className={`relative w-full text-start p-3.5 rounded-2xl border transition-all cursor-pointer overflow-hidden ${
                    isSelected
                      ? 'bg-saffron-500/[0.10] border-saffron-400/40 shadow-card'
                      : 'bg-ink-850/70 border-cream-100/[0.07] hover:border-cream-100/20 hover:bg-ink-850'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute start-0 top-1/2 -translate-y-1/2 w-[3px] h-8 rounded-full bg-saffron-400" />
                  )}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <h3 className="text-[12px] font-bold text-cream-100 truncate flex-1 min-w-0">
                      {record.title}
                    </h3>
                    <span
                      className="text-[9.5px] font-mono uppercase text-tile-300 bg-tile-400/10 border border-tile-400/20 px-1.5 py-0.5 rounded-md shrink-0"
                      dir="ltr"
                    >
                      {record.language}
                    </span>
                  </div>

                  <p className="text-[11px] text-cream-400 line-clamp-2 leading-relaxed mb-2.5">
                    {record.text}
                  </p>

                  <div className="flex items-center justify-between text-[10px] text-cream-500 font-mono">
                    <span>
                      {record.wordCount} {t('wordsCount')}
                    </span>
                    <span dir="ltr" className="text-saffron-400/90">{record.durationSecs.toFixed(0)}s</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Detail */}
        <div className="min-w-0">
          {selectedRecord ? (
            <div className="vox-card p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between pb-3.5 border-b border-cream-100/[0.07] flex-wrap gap-2">
                <div className="min-w-0">
                  <h3 className="text-[14px] font-bold text-cream-50 truncate">{selectedRecord.title}</h3>
                  <div className="flex items-center gap-3 text-[10.5px] text-cream-500 mt-1">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-tile-300" />
                      <span>{selectedRecord.createdAt}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-tile-300" />
                      <span dir="ltr">{selectedRecord.durationSecs.toFixed(1)}s</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleCopy(selectedRecord.id, selectedRecord.text)}
                    className="vox-btn-primary !py-1.5 !px-3 !text-[11px]"
                  >
                    {copiedId === selectedRecord.id ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === selectedRecord.id ? t('copied') : t('copyText')}</span>
                  </button>

                  {selectedRecord.srtContent && (
                    <button
                      onClick={() =>
                        exportAsFile(selectedRecord.srtContent!, `${selectedRecord.title}.srt`)
                      }
                      className="vox-icon-btn w-8 h-8"
                      title="Download SRT"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => handleDelete(selectedRecord.id)}
                    className="vox-icon-btn w-8 h-8 hover:!text-pom-300 hover:!border-pom-500/30 hover:!bg-pom-500/15"
                    title={t('deleteItem')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Transcript text */}
              <div className="bg-ink-950/60 border border-cream-100/[0.06] p-4 rounded-2xl text-cream-100 text-[13px] leading-loose max-h-96 overflow-y-auto select-text font-sans">
                {selectedRecord.text}
              </div>

              {/* SRT preview */}
              {selectedRecord.srtContent && (
                <div className="space-y-1.5">
                  <span className="vox-section-title block">{t('srtPreview')}</span>
                  <pre className="bg-ink-950/70 border border-cream-100/[0.06] p-3 rounded-xl text-[11px] text-tile-300/90 font-mono max-h-40 overflow-y-auto" dir="ltr">
                    {selectedRecord.srtContent}
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <div className="vox-card border-dashed p-10 text-center text-cream-500 text-xs min-h-[220px] flex flex-col items-center justify-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-cream-100/[0.04] border border-cream-100/[0.07] flex items-center justify-center text-cream-500">
                <FileText className="w-4 h-4" />
              </span>
              <span>
                {language === 'fa'
                  ? t('selectHistoryItem')
                  : t('selectHistoryItem')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
