import React from 'react';
import { MessageSquare, Sparkles, User, Zap } from 'lucide-react';
import {
  CASUAL_COUNTDOWN_ARTWORK_SRC,
  CASUAL_COUNTDOWN_BORDER_SRC,
  DAILY_COUNTDOWN_ARTWORKS,
  DAILY_COUNTDOWN_BORDER_SRC,
  FEATURED_SCOREBOARD_ARTWORK_SRC,
  FEATURED_SCOREBOARD_BORDER_SRC,
} from '../game/constants';
import { getDailyArchetype } from '../game/rules';
import { preloadImages } from '../utils/imagePreload';
import { VaporwaveBackground } from './ui/VaporwaveBackground';

interface HomeViewProps {
  onStartCasual: () => void;
  onStartDaily: () => void;
  onOpenProfile: () => void;
  onOpenFeedback: () => void;
}

const EXTRUSION_DEPTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function HomeView({
  onStartCasual,
  onStartDaily,
  onOpenProfile,
  onOpenFeedback,
}: HomeViewProps) {
  return (
    <div className="min-h-screen relative overflow-x-hidden flex flex-col bg-[#4C14BC]">
      {/* Vaporwave Electric Violet Background & 5 Uniform 3D Glossy Speech Bubbles */}
      <VaporwaveBackground />

      {/* Top Navigation Bar with Golden Player Profile Button */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenFeedback}
          aria-label="Feedback"
          className="inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#1A1038]/75 backdrop-blur-md border border-[#C16BFF]/40 text-xs sm:text-sm font-medium text-[#F4F5FF] whitespace-nowrap transition-all duration-200 hover:border-[#C16BFF] hover:bg-[#23154A]/85 hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C16BFF] cursor-pointer"
          style={{
            boxShadow:
              '0 8px 20px -8px rgba(193, 107, 255, 0.45), inset 0 1px 0 rgba(255,255,255,0.18)',
          }}
        >
          <MessageSquare className="w-4 h-4 text-[#C16BFF] shrink-0" />
          <span>Feedback</span>
        </button>

        {/* Golden Player Profile Button */}
        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Player Profile"
          className="group relative inline-flex items-center gap-2.5 px-3.5 sm:px-4 py-2 min-h-[46px] rounded-2xl backdrop-blur-md border-[1.5px] border-[#F2BD62]/90 whitespace-nowrap transition-all duration-200 hover:border-[#FFE59E] hover:-translate-y-0.5 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F2BD62] cursor-pointer"
          style={{
            background:
              'linear-gradient(135deg, rgba(242, 189, 98, 0.34) 0%, rgba(122, 82, 16, 0.72) 52%, rgba(255, 214, 122, 0.34) 100%)',
            boxShadow:
              '0 0 28px -4px rgba(242, 189, 98, 0.65), inset 0 1px 0 rgba(255, 243, 200, 0.58)',
          }}
        >
          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
            style={{
              background: 'linear-gradient(135deg, #FFF0BA 0%, #F2BD62 55%, #C9881E 100%)',
              boxShadow: '0 0 14px rgba(242, 189, 98, 0.75), inset 0 1px 0 rgba(255,255,255,0.72)',
            }}
          >
            <User className="w-4 h-4 text-[#1A1104]" strokeWidth={2.5} />
          </span>
          <span className="text-xs sm:text-sm font-semibold tracking-wide text-[#FFF1C7]">
            Player Profile
          </span>
        </button>
      </header>

      {/* Main Stage: 3D Extruded Tilted 'MUTED' Title + Two Luxury Vaporwave Tabs */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-12 flex flex-col items-center justify-center gap-10 sm:gap-14">
        {/* 3D Extruded Perspective 'MUTED' Wordmark (slightly tilted up, facing player, 5-color diagonal gradient + shimmer) */}
        <section aria-label="Muted game title" className="w-full flex flex-col items-center text-center pt-2">
          <div
            className="relative inline-block"
            style={{
              perspective: '680px',
              perspectiveOrigin: '50% 45%',
            }}
          >
            <div
              className="relative select-none"
              style={{
                transform: 'rotateX(16deg)',
                transformStyle: 'preserve-3d',
              }}
            >
              {/* Soft neon ambient halo behind extruded letters */}
              <div
                aria-hidden="true"
                className="absolute -inset-x-10 -inset-y-4 blur-3xl opacity-55 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(25,213,232,0.4) 0%, rgba(128,86,255,0.45) 28%, rgba(240,79,175,0.45) 54%, rgba(57,219,167,0.38) 78%, rgba(242,189,98,0.42) 100%)',
                }}
              />

              {/* Multi-layer 3D extrusion depth stack */}
              {EXTRUSION_DEPTHS.map((depth) => (
                <span
                  key={depth}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 font-display font-bold tracking-[0.06em] text-[3.5rem] sm:text-[6.25rem] md:text-[7.5rem] leading-none"
                  style={{
                    transform: `translate3d(0px, ${depth * 1.8}px, -${depth * 3}px)`,
                    color: depth < 4 ? '#35177A' : depth < 7 ? '#240E56' : '#120630',
                    WebkitTextStroke: depth === 9 ? '1px rgba(193,107,255,0.35)' : undefined,
                  }}
                >
                  MUTED
                </span>
              ))}

              {/* Main 5-color diagonal linear gradient front face */}
              <h1
                className="relative font-display font-bold tracking-[0.06em] text-[3.5rem] sm:text-[6.25rem] md:text-[7.5rem] leading-none bg-clip-text text-transparent"
                style={{
                  backgroundImage:
                    'linear-gradient(135deg, #19D5E8 0%, #8056FF 25%, #F04FAF 50%, #39DBA7 75%, #F2BD62 100%)',
                  filter: 'drop-shadow(0 14px 28px rgba(8, 4, 24, 0.88))',
                }}
              >
                MUTED
              </h1>

              {/* Diagonal shimmer / sheen sweep across the 5-color face */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 font-display font-bold tracking-[0.06em] text-[3.5rem] sm:text-[6.25rem] md:text-[7.5rem] leading-none bg-clip-text text-transparent animate-muted-sheen mix-blend-screen"
                style={{
                  backgroundImage:
                    'linear-gradient(115deg, transparent 28%, rgba(255,255,255,0.92) 45%, rgba(255,255,255,0.28) 54%, transparent 66%)',
                }}
              >
                MUTED
              </span>
            </div>
          </div>
        </section>

        {/* Two Luxurious Glossy Vaporwave Tabs with Vivid Electric Cyan & Hot Magenta Fills */}
        <section
          aria-label="Game play modes"
          className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8"
        >
          {/* Tab 1: General Play (Vaporwave Electric Cyan Hue) */}
          <button
            type="button"
            data-start="true"
            onClick={onStartCasual}
            onPointerEnter={() =>
              void preloadImages(
                [
                  CASUAL_COUNTDOWN_ARTWORK_SRC,
                  CASUAL_COUNTDOWN_BORDER_SRC,
                  FEATURED_SCOREBOARD_ARTWORK_SRC,
                  FEATURED_SCOREBOARD_BORDER_SRC,
                ],
                'high'
              )
            }
            onFocus={() =>
              void preloadImages(
                [CASUAL_COUNTDOWN_ARTWORK_SRC, CASUAL_COUNTDOWN_BORDER_SRC],
                'high'
              )
            }
            className="group relative text-left rounded-[26px] p-7 sm:p-8 backdrop-blur-md border-[1.5px] border-[#5DF4FF] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#A8FAFF] active:translate-y-0 active:scale-[0.975] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#19D5E8] overflow-hidden cursor-pointer animate-ambient-gradient"
            style={{
              backgroundImage:
                'linear-gradient(135deg, rgba(18, 224, 245, 0.62) 0%, rgba(12, 140, 186, 0.68) 46%, rgba(56, 232, 242, 0.58) 100%)',
              boxShadow:
                '0 22px 48px -12px rgba(25, 213, 232, 0.58), 0 0 32px -4px rgba(25, 213, 232, 0.62), inset 0 1.5px 0 rgba(226, 253, 255, 0.72), inset 0 -14px 28px rgba(4, 48, 74, 0.55)',
            }}
          >
            {/* Glossy top specular glass sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-1.5 h-16 rounded-t-[20px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.32) 0%, rgba(255, 255, 255, 0.05) 70%, transparent 100%)',
              }}
            />
            {/* Hover ambient glow boost */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              style={{
                background:
                  'radial-gradient(circle at 50% 0%, rgba(145, 248, 255, 0.38), transparent 72%)',
              }}
            />

            <div className="relative z-10 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-3">
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white"
                  style={{ textShadow: '0 2px 10px rgba(4, 34, 56, 0.55)' }}
                >
                  General Play
                </h2>
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/60"
                  style={{
                    background: 'linear-gradient(135deg, #B8FBFF 0%, #19D5E8 100%)',
                    boxShadow: '0 0 18px rgba(135, 248, 255, 0.7)',
                  }}
                >
                  <Zap className="w-5 h-5 text-[#052333]" />
                </span>
              </div>

              <p
                className="text-sm sm:text-base text-white/95 font-medium leading-relaxed"
                style={{ textShadow: '0 1px 6px rgba(4, 34, 56, 0.5)' }}
              >
                Tap here to classify a variety of random comments you could encounter online
              </p>
            </div>
          </button>

          {/* Tab 2: Daily Challenge (Vaporwave Hot Magenta Hue) */}
          <button
            type="button"
            onClick={onStartDaily}
            onPointerEnter={() => {
              const todayArch = getDailyArchetype();
              void preloadImages(
                [
                  DAILY_COUNTDOWN_ARTWORKS[todayArch.id]?.imageSrc,
                  DAILY_COUNTDOWN_BORDER_SRC,
                  FEATURED_SCOREBOARD_ARTWORK_SRC,
                  FEATURED_SCOREBOARD_BORDER_SRC,
                ],
                'high'
              );
            }}
            onFocus={() => {
              const todayArch = getDailyArchetype();
              void preloadImages(
                [DAILY_COUNTDOWN_ARTWORKS[todayArch.id]?.imageSrc, DAILY_COUNTDOWN_BORDER_SRC],
                'high'
              );
            }}
            className="group relative text-left rounded-[26px] p-7 sm:p-8 backdrop-blur-md border-[1.5px] border-[#FF7AD0] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#FFB2E4] active:translate-y-0 active:scale-[0.975] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F04FAF] overflow-hidden cursor-pointer animate-ambient-gradient"
            style={{
              backgroundImage:
                'linear-gradient(135deg, rgba(245, 68, 178, 0.64) 0%, rgba(176, 28, 128, 0.68) 46%, rgba(255, 102, 200, 0.58) 100%)',
              boxShadow:
                '0 22px 48px -12px rgba(240, 79, 175, 0.58), 0 0 32px -4px rgba(240, 79, 175, 0.62), inset 0 1.5px 0 rgba(255, 224, 244, 0.7), inset 0 -14px 28px rgba(68, 8, 48, 0.55)',
            }}
          >
            {/* Glossy top specular glass sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 top-1.5 h-16 rounded-t-[20px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.32) 0%, rgba(255, 255, 255, 0.05) 70%, transparent 100%)',
              }}
            />
            {/* Hover ambient glow boost */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              style={{
                background:
                  'radial-gradient(circle at 50% 0%, rgba(255, 170, 226, 0.38), transparent 72%)',
              }}
            />

            <div className="relative z-10 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-3">
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white"
                  style={{ textShadow: '0 2px 10px rgba(56, 6, 40, 0.55)' }}
                >
                  Daily Challenge
                </h2>
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/60"
                  style={{
                    background: 'linear-gradient(135deg, #FFD2F0 0%, #F04FAF 100%)',
                    boxShadow: '0 0 18px rgba(255, 148, 218, 0.7)',
                  }}
                >
                  <Sparkles className="w-5 h-5 text-[#300422]" />
                </span>
              </div>

              <p
                className="text-sm sm:text-base text-white/95 font-medium leading-relaxed"
                style={{ textShadow: '0 1px 6px rgba(56, 6, 40, 0.5)' }}
              >
                Tap here to categorize different comments from different trolls you may find online
              </p>
            </div>
          </button>
        </section>
      </main>
    </div>
  );
}
