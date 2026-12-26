import React from 'react';
import type { ThemeTokens } from '../../theme/tokens';

interface GlossyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  theme: ThemeTokens;
  variant?: 'primary' | 'secondary' | 'tertiary';
  children: React.ReactNode;
}

export function GlossyButton({
  theme,
  variant = 'primary',
  className = '',
  children,
  style,
  ...rest
}: GlossyButtonProps) {
  if (variant === 'primary') {
    return (
      <button
        type="button"
        {...rest}
        style={{
          background: theme.buttonGradient,
          boxShadow: `${theme.glowShadow}, inset 0 1px 0 rgba(255,255,255,0.28)`,
          ...style,
        }}
        className={`relative inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl text-sm font-semibold text-[#0B0D18] whitespace-nowrap shrink-0 transition-all duration-200 hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${className}`}
      >
        {children}
      </button>
    );
  }

  if (variant === 'secondary') {
    return (
      <button
        type="button"
        {...rest}
        style={{
          borderColor: theme.borderAccent,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
          ...style,
        }}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1D2340]/75 backdrop-blur-md border text-sm font-medium text-[#F4F5FF] whitespace-nowrap shrink-0 transition-all duration-200 hover:bg-[#1D2340] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${className}`}
      >
        {children}
      </button>
    );
  }

  return (
    <button
      type="button"
      {...rest}
      style={style}
      className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[44px] rounded-xl text-sm font-medium text-[#B7BAD0] hover:text-[#F4F5FF] hover:bg-white/5 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export function GlassPanel({
  children,
  className = '',
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 16px 40px -18px rgba(0,0,0,0.65)',
        ...style,
      }}
      className={`rounded-2xl bg-[#14182A]/82 backdrop-blur-md border border-white/10 ${className}`}
    >
      {children}
    </div>
  );
}
