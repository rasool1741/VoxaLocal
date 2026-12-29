import React from 'react';

/**
 * VoxaLocal brand mark — "Shamseh & Wave":
 * a Persian eight-point tile star (two concentric squares, one rotated 45°)
 * with a four-bar sound wave in its core. Monochrome, uses currentColor.
 */
export const BrandMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
    <rect x="10" y="10" width="28" height="28" rx="2" stroke="currentColor" strokeWidth="2" />
    <rect
      x="10"
      y="10"
      width="28"
      height="28"
      rx="2"
      transform="rotate(45 24 24)"
      stroke="currentColor"
      strokeWidth="2"
    />
    <path
      d="M18 21v6M22 18v12M26 20v8M30 22v4"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

export const BrandLockup: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center gap-2 min-w-0">
    <span
      className={`font-display font-extrabold tracking-tight text-cream-50 ${
        compact ? 'text-[13px]' : 'text-[15px]'
      }`}
      dir="ltr"
    >
      Voxa<span className="text-saffron-400">Local</span>
    </span>
  </div>
);
