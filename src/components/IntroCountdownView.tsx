import React, { useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import {
  CASUAL_COUNTDOWN_ARTWORK_SRC,
  CASUAL_COUNTDOWN_BORDER_INSET,
  CASUAL_COUNTDOWN_BORDER_SRC,
  CASUAL_INTRO_COUNTDOWN_SECONDS,
  DAILY_COUNTDOWN_ARTWORKS,
  DAILY_COUNTDOWN_BORDER_INSET,
  DAILY_COUNTDOWN_BORDER_SRC,
  DAILY_INTRO_COUNTDOWN_SECONDS,
} from '../game/constants';
import type { ArchetypeDefinition, GameMode } from '../game/types';
import { PAGE_THEMES } from '../theme/tokens';
import { FramedCollectibleCard } from './ui/FramedCollectibleCard';
import { GlassPanel, GlossyButton } from './ui/Primitives';
import { VaporwaveBackground } from './ui/VaporwaveBackground';

interface IntroCountdownViewProps {
  mode: GameMode;
  archetype: ArchetypeDefinition | null;
  dailyAlreadyCompleted: boolean;
  isLoadingBatch: boolean;
  hasComments: boolean;
  batchError: string | null;
  onRetryBatch: () => void;
  onBackHome: () => void;
  onReadyToPlay: () => void;
}

export function IntroCountdownView({
  mode,
  archetype,
  isLoadingBatch,
  hasComments,
  batchError,
  onRetryBatch,
  onBackHome,
  onReadyToPlay,
}: IntroCountdownViewProps) {
  const initialSeconds =
    mode === 'casual' ? CASUAL_INTRO_COUNTDOWN_SECONDS : DAILY_INTRO_COUNTDOWN_SECONDS;
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const theme = mode === 'daily' ? PAGE_THEMES.daily : PAGE_THEMES.casual;

  useEffect(() => {
    setSecondsLeft(initialSeconds);
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [mode, archetype?.id, initialSeconds]);

  useEffect(() => {
    if (secondsLeft === 0 && !isLoadingBatch && !batchError && hasComments) {
      onReadyToPlay();
    }
  }, [secondsLeft, isLoadingBatch, batchError, hasComments, onReadyToPlay]);

  if (mode === 'casual') {
    return (
      <div className="min-h-screen relative flex flex-col justify-between px-4 sm:px-8 py-6 overflow-hidden select-none">
        <VaporwaveBackground variant="cyberpunkCyan" />

        {/* Top-left Exit button ONLY */}
        <header className="relative z-20 max-w-6xl w-full mx-auto flex items-center justify-start">
          <button
            type="button"
            onClick={onBackHome}
            data-testid="countdown-exit-btn"
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl backdrop-blur-md text-sm font-semibold text-[#ECFEFF] transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
            style={{
              background:
                'linear-gradient(145deg, rgba(8, 74, 108, 0.84) 0%, rgba(3, 38, 62, 0.92) 100%)',
              border: '1.5px solid #9BF8FF',
              boxShadow:
                '0 10px 24px -8px rgba(0, 26, 48, 0.65), 0 0 18px rgba(0, 245, 255, 0.55), inset 0 1px 0 rgba(255,255,255,0.45)',
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Exit</span>
          </button>
        </header>

        {/* Center Framed Harp Player + 5-to-1 Countdown + Luxurious Cyan-Blue Goal Tab */}
        <main className="relative z-20 max-w-2xl w-full mx-auto my-auto py-4 sm:py-6 flex flex-col items-center text-center gap-5 sm:gap-6">
          {CASUAL_COUNTDOWN_ARTWORK_SRC && CASUAL_COUNTDOWN_BORDER_SRC && (
            <div className="w-44 sm:w-52 md:w-56 mx-auto">
              <FramedCollectibleCard
                testId="casual-countdown-featured-card"
                imageSrc={CASUAL_COUNTDOWN_ARTWORK_SRC}
                borderImageSrc={CASUAL_COUNTDOWN_BORDER_SRC}
                borderInset={CASUAL_COUNTDOWN_BORDER_INSET}
                alt="Harp player framed by metallic cyber-circuit border"
                loading="eager"
                fetchPriority="high"
                className="w-full"
              />
            </div>
          )}

          <div
            data-testid="casual-countdown-number"
            className="font-display text-7xl sm:text-8xl font-bold tabular-nums leading-none text-[#F4FEFF]"
            style={{
              textShadow:
                '0 4px 0 #054A70, 0 14px 36px rgba(0, 28, 52, 0.62), 0 0 34px rgba(224, 255, 255, 0.9)',
            }}
            aria-live="polite"
          >
            {secondsLeft > 0 ? secondsLeft : '0'}
          </div>

          <div
            data-testid="casual-goal-tab"
            className="group relative w-full rounded-3xl p-6 sm:p-8 backdrop-blur-md animate-ambient-gradient transition-all duration-300 hover:-translate-y-1"
            style={{
              backgroundImage:
                'linear-gradient(135deg, rgba(10, 114, 152, 0.86) 0%, rgba(6, 78, 118, 0.9) 45%, rgba(12, 138, 178, 0.88) 78%, rgba(4, 56, 88, 0.92) 100%)',
              border: '1.5px solid #A8FAFF',
              boxShadow:
                '0 22px 44px -14px rgba(0, 28, 52, 0.68), 0 0 30px rgba(0, 245, 255, 0.62), inset 0 1.5px 0 rgba(255, 255, 255, 0.58), inset 0 -6px 14px rgba(2, 30, 52, 0.5)',
            }}
          >
            {/* Glossy top highlight sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-1.5 h-10 rounded-t-[20px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.04) 80%, transparent 100%)',
              }}
            />
            {/* Gentle hover glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-[26px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              style={{
                boxShadow: '0 0 36px 4px rgba(155, 248, 255, 0.72)',
              }}
            />

            <p className="relative z-10 font-display text-lg sm:text-2xl font-semibold text-[#F4FEFF] leading-relaxed">
              Your goal is to choose the best response to as many of the incoming social media
              comments as possible within 75 seconds!
            </p>
          </div>

          {batchError && (
            <GlassPanel className="p-5 w-full border-red-400/40 space-y-3 bg-[#04243D]/90">
              <p className="text-sm text-red-200">{batchError}</p>
              <div className="flex items-center justify-center gap-3">
                <GlossyButton theme={theme} variant="primary" onClick={onRetryBatch}>
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry</span>
                </GlossyButton>
                <GlossyButton theme={theme} variant="secondary" onClick={onBackHome}>
                  <span>Return Home</span>
                </GlossyButton>
              </div>
            </GlassPanel>
          )}
        </main>

        <div className="h-6" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="min-h-screen relative flex flex-col justify-between px-4 sm:px-8 py-6 overflow-hidden select-none">
      <VaporwaveBackground variant="cyberpunkMagenta" />

      {/* Top-left Exit button ONLY */}
      <header className="relative z-20 max-w-6xl w-full mx-auto flex items-center justify-start">
        <button
          type="button"
          onClick={onBackHome}
          data-testid="countdown-exit-btn"
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl backdrop-blur-md text-sm font-semibold text-[#FFF0FA] transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
          style={{
            background:
              'linear-gradient(145deg, rgba(126, 10, 82, 0.86) 0%, rgba(56, 3, 38, 0.94) 100%)',
            border: '1.5px solid #FFACE6',
            boxShadow:
              '0 10px 24px -8px rgba(48, 0, 32, 0.68), 0 0 18px rgba(255, 56, 184, 0.58), inset 0 1px 0 rgba(255,255,255,0.45)',
          }}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Exit</span>
        </button>
      </header>

      {/* Center Archetype Artwork + 5-to-1 Countdown + Luxurious Vaporwave Magenta Goal & Archetype Tab */}
      <main className="relative z-20 max-w-2xl w-full mx-auto my-auto py-4 sm:py-5 flex flex-col items-center text-center gap-4 sm:gap-5">
        {archetype && DAILY_COUNTDOWN_ARTWORKS[archetype.id] && (
          <div className="w-44 sm:w-52 md:w-56 mx-auto">
            <FramedCollectibleCard
              testId="daily-countdown-featured-card"
              imageSrc={DAILY_COUNTDOWN_ARTWORKS[archetype.id]!.imageSrc}
              borderImageSrc={DAILY_COUNTDOWN_BORDER_SRC}
              borderInset={DAILY_COUNTDOWN_BORDER_INSET}
              alt={DAILY_COUNTDOWN_ARTWORKS[archetype.id]!.alt}
              loading="eager"
              fetchPriority="high"
              className="w-full"
            />
          </div>
        )}

        <div
          data-testid="daily-countdown-number"
          className="font-display text-7xl sm:text-8xl font-bold tabular-nums leading-none text-[#FFF4FC]"
          style={{
            textShadow:
              '0 4px 0 #700548, 0 14px 36px rgba(48, 0, 32, 0.64), 0 0 34px rgba(255, 224, 248, 0.92)',
          }}
          aria-live="polite"
        >
          {secondsLeft > 0 ? secondsLeft : '0'}
        </div>

        <div
          data-testid="daily-goal-tab"
          className="group relative w-full rounded-3xl p-5 sm:p-6 backdrop-blur-md animate-ambient-gradient transition-all duration-300 hover:-translate-y-1 space-y-3"
          style={{
            backgroundImage:
              'linear-gradient(135deg, rgba(142, 14, 96, 0.88) 0%, rgba(92, 6, 64, 0.92) 45%, rgba(168, 22, 118, 0.88) 78%, rgba(64, 3, 44, 0.94) 100%)',
            border: '1.5px solid #FFB3EA',
            boxShadow:
              '0 22px 44px -14px rgba(48, 0, 32, 0.7), 0 0 32px rgba(255, 56, 184, 0.64), inset 0 1.5px 0 rgba(255, 255, 255, 0.58), inset 0 -6px 14px rgba(44, 0, 28, 0.52)',
          }}
        >
          {/* Glossy top highlight sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-1.5 h-10 rounded-t-[20px]"
            style={{
              background:
                'linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.04) 80%, transparent 100%)',
            }}
          />
          {/* Gentle hover glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-[26px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            style={{
              boxShadow: '0 0 36px 4px rgba(255, 172, 230, 0.76)',
            }}
          />

          <p className="relative z-10 font-display text-base sm:text-xl font-semibold text-[#FFF4FC] leading-relaxed">
            Your goal is to choose the best response to as many of the incoming social media
            comments as possible within 75 seconds from today&apos;s troll archetype!
          </p>

          {archetype && (
            <div className="relative z-10 pt-3 border-t border-white/20 space-y-2">
              <h1
                data-testid="daily-archetype-title"
                className="font-display text-2xl sm:text-4xl font-black uppercase tracking-wider leading-tight animate-muted-sheen bg-clip-text text-transparent"
                style={{
                  backgroundImage:
                    'linear-gradient(120deg, #FFFFFF 0%, #FFE47A 18%, #7DF9FF 40%, #FF96E3 64%, #FFE47A 84%, #FFFFFF 100%)',
                  filter: 'drop-shadow(0 3px 10px rgba(36, 0, 24, 0.72))',
                }}
              >
                {archetype.name}
              </h1>
              <p
                data-testid="daily-archetype-description"
                className="text-sm sm:text-base font-medium text-[#FFE6F6] leading-relaxed"
              >
                {archetype.description}
              </p>
            </div>
          )}
        </div>

        {batchError && (
          <GlassPanel className="p-5 w-full border-red-400/40 space-y-3 bg-[#3D0428]/90">
            <p className="text-sm text-red-200">{batchError}</p>
            <div className="flex items-center justify-center gap-3">
              <GlossyButton theme={theme} variant="primary" onClick={onRetryBatch}>
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </GlossyButton>
              <GlossyButton theme={theme} variant="secondary" onClick={onBackHome}>
                <span>Return Home</span>
              </GlossyButton>
            </div>
          </GlassPanel>
        )}
      </main>

      <div className="h-6" aria-hidden="true" />
    </div>
  );
}
