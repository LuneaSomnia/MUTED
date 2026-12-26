import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Home } from 'lucide-react';
import {
  FEATURED_SCOREBOARD_ARTWORK_SRC,
  FEATURED_SCOREBOARD_BORDER_INSET,
  FEATURED_SCOREBOARD_BORDER_SRC,
  SCOREBOARD_HOLD_SECONDS,
  SCOREBOARD_SERENITY_HEADING,
  SCOREBOARD_SERENITY_MESSAGE,
} from '../game/constants';
import { getScoreAssignmentInfo } from '../game/rules';
import type { RoundSummary } from '../game/types';
import { FramedCollectibleCard } from './ui/FramedCollectibleCard';

interface ScoreboardViewProps {
  summary: RoundSummary;
  onReturnHome: () => void;
}

export function ScoreboardView({ summary, onReturnHome }: ScoreboardViewProps) {
  const [actionsVisible, setActionsVisible] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const reviewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActionsVisible(false);
    setShowReview(false);
    const timer = window.setTimeout(() => {
      setActionsVisible(true);
    }, SCOREBOARD_HOLD_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [summary]);

  // Subtle GPU parallax offset on scroll while aurora background remains fixed in place
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        setScrollY(window.scrollY || 0);
        rafId = null;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const assignment = getScoreAssignmentInfo({
    mode: summary.mode,
    archetypeId: summary.archetypeId,
    countedForDaily: summary.countedForDaily,
    totalPoints: summary.totalPoints,
  });

  const handleToggleReview = () => {
    setShowReview((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 90);
      }
      return next;
    });
  };

  return (
    <div className="min-h-screen relative overflow-x-clip flex flex-col bg-[#02261C]">
      {/* Fixed Stationary Aurora Backdrop (Shimmering Emerald Green & Sleek Rich Mint) */}
      <div
        data-testid="scoreboard-aurora-bg"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      >
        {/* Base sleek rich emerald & deep mint depth */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(152deg, #02261C 0%, #064E3B 34%, #096E52 68%, #022B20 100%)',
          }}
        />

        {/* Seamless slow-moving shimmering emerald & rich mint aurora linear-gradient curtain */}
        <div
          className="absolute -top-10 -bottom-10 inset-x-0 animate-aurora-sweep opacity-95"
          style={{
            backgroundImage:
              'linear-gradient(122deg, rgba(16, 185, 129, 0.45) 0%, rgba(110, 231, 183, 0.44) 24%, rgba(5, 150, 105, 0.22) 48%, rgba(167, 243, 208, 0.5) 72%, rgba(52, 211, 153, 0.36) 88%, rgba(4, 120, 87, 0.42) 100%)',
            transform: `translate3d(0, ${-Math.min(scrollY * 0.06, 28)}px, 0)`,
          }}
        />
      </div>

      {/* Parallax Foreground Scrolling Layer */}
      <main className="relative z-10 w-full max-w-3xl mx-auto px-4 sm:px-8 pt-6 sm:pt-9 pb-20 flex flex-col items-center text-center gap-6 sm:gap-7">
        {/* Featured Combined Collectible Artwork Atop the Results */}
        {FEATURED_SCOREBOARD_ARTWORK_SRC && FEATURED_SCOREBOARD_BORDER_SRC && (
          <div className="w-48 sm:w-56 md:w-64 mx-auto">
            <FramedCollectibleCard
              testId="scoreboard-featured-card"
              imageSrc={FEATURED_SCOREBOARD_ARTWORK_SRC}
              borderImageSrc={FEATURED_SCOREBOARD_BORDER_SRC}
              borderInset={FEATURED_SCOREBOARD_BORDER_INSET}
              alt="Archer framed by botanical vines"
              loading="eager"
              fetchPriority="high"
              className="w-full"
            />
          </div>
        )}

        {/* Score Header: ONLY Score (+ Troll Archetype below score for Daily Challenge) & Profile Assignment */}
        <section aria-label="Round score summary" className="w-full space-y-2.5">
          <div
            data-testid="scoreboard-points"
            className="font-display text-6xl sm:text-7xl font-bold tabular-nums leading-none text-[#F4FFF9]"
            style={{
              textShadow:
                '0 4px 18px rgba(1, 24, 18, 0.72), 0 0 28px rgba(110, 231, 183, 0.5)',
            }}
          >
            {summary.totalPoints}
          </div>

          <p className="text-sm sm:text-base font-semibold tracking-wide text-[#A7F3D0]">
            Points Scored
          </p>

          {summary.mode === 'daily' && assignment.archetypeName && (
            <p
              data-testid="scoreboard-archetype"
              className="font-display text-xl sm:text-2xl font-bold text-[#ECFDF5] pt-0.5"
              style={{ textShadow: '0 2px 10px rgba(1, 24, 18, 0.65)' }}
            >
              {assignment.archetypeName}
            </p>
          )}

          <p
            data-testid="scoreboard-assignment"
            className="max-w-xl mx-auto text-sm sm:text-base font-medium text-[#D1FAE5] leading-relaxed"
          >
            {assignment.assignmentLabel}
          </p>
        </section>

        {/* Shiny, Glossy Bright Emerald Tab with Light Green Laser Borders (Lengthens on Expand) */}
        <section
          data-testid="scoreboard-emerald-tab"
          aria-label="Composure reflection"
          className="relative w-full rounded-[28px] p-6 sm:p-9 backdrop-blur-sm text-center transition-all duration-300 overflow-hidden"
          style={{
            backgroundImage:
              'linear-gradient(142deg, rgba(6, 134, 96, 0.92) 0%, rgba(16, 185, 129, 0.88) 46%, rgba(4, 114, 80, 0.94) 100%)',
            border: '2px solid #86EFAC',
            boxShadow:
              '0 24px 52px -14px rgba(1, 24, 18, 0.78), 0 0 32px rgba(134, 239, 172, 0.62), inset 0 2px 0 rgba(220, 252, 231, 0.74), inset 0 -10px 24px rgba(2, 64, 46, 0.52)',
          }}
        >
          {/* Upper glossy specular highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-1.5 h-14 rounded-t-[22px]"
            style={{
              background:
                'linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(220, 252, 231, 0.08) 72%, transparent 100%)',
            }}
          />

          {/* Constant Uniform Serenity Message across Both Daily Challenge & General Play */}
          <div className="relative z-10 space-y-3 max-w-2xl mx-auto">
            <h1
              className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF]"
              style={{ textShadow: '0 2px 10px rgba(2, 44, 34, 0.55)' }}
            >
              {SCOREBOARD_SERENITY_HEADING}
            </h1>
            <p
              data-testid="scoreboard-serenity-message"
              className="text-base sm:text-lg font-medium text-[#F0FFF8] leading-relaxed"
              style={{ textShadow: '0 1px 6px rgba(2, 44, 34, 0.48)' }}
            >
              {SCOREBOARD_SERENITY_MESSAGE}
            </p>
          </div>

          {/* After 5s Duration: 2 Ultra-Realistic Glossy Cyberpunk Bright Emerald Green Buttons */}
          <div
            data-testid="scoreboard-actions"
            aria-hidden={!actionsVisible}
            className={`relative z-10 mt-7 flex flex-wrap items-center justify-center gap-4 transition-all duration-300 ${
              actionsVisible
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-3 pointer-events-none'
            }`}
          >
            <button
              type="button"
              data-testid="scoreboard-home-btn"
              disabled={!actionsVisible}
              onClick={onReturnHome}
              className="group relative inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[48px] rounded-2xl font-display text-sm sm:text-base font-bold text-[#022217] whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer overflow-hidden"
              style={{
                backgroundImage:
                  'linear-gradient(145deg, #6EE7B7 0%, #34D399 30%, #10B981 72%, #059669 100%)',
                border: '2px solid #BBF7D0',
                boxShadow:
                  '0 14px 28px -10px rgba(2, 36, 26, 0.85), 0 0 24px rgba(74, 222, 128, 0.72), inset 0 2px 0 rgba(255, 255, 255, 0.85), inset 0 -5px 10px rgba(4, 92, 66, 0.45)',
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 top-1 h-4 rounded-t-xl opacity-80"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.68) 0%, transparent 100%)',
                }}
              />
              <Home className="relative z-10 w-4 h-4 shrink-0" />
              <span className="relative z-10">Return to Homepage</span>
            </button>

            <button
              type="button"
              data-testid="scoreboard-expand-btn"
              disabled={!actionsVisible}
              aria-expanded={showReview}
              onClick={handleToggleReview}
              className="group relative inline-flex items-center justify-center gap-2.5 px-6 py-3 min-h-[48px] rounded-2xl font-display text-sm sm:text-base font-bold text-[#022217] whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer overflow-hidden"
              style={{
                backgroundImage:
                  'linear-gradient(145deg, #6EE7B7 0%, #34D399 30%, #10B981 72%, #059669 100%)',
                border: '2px solid #BBF7D0',
                boxShadow:
                  '0 14px 28px -10px rgba(2, 36, 26, 0.85), 0 0 24px rgba(74, 222, 128, 0.72), inset 0 2px 0 rgba(255, 255, 255, 0.85), inset 0 -5px 10px rgba(4, 92, 66, 0.45)',
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 top-1 h-4 rounded-t-xl opacity-80"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.68) 0%, transparent 100%)',
                }}
              />
              {showReview ? (
                <ChevronUp className="relative z-10 w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="relative z-10 w-4 h-4 shrink-0" />
              )}
              <span className="relative z-10">
                {showReview
                  ? 'Hide Miscategorized Comments'
                  : 'View Miscategorized Comments'}
              </span>
            </button>
          </div>

          {/* Lengthened Portion of the Same Glossy Emerald Tab Displaying Miscategorized Comments */}
          {showReview && (
            <div
              ref={reviewRef}
              data-testid="scoreboard-miscategorized-list"
              className="relative z-10 mt-8 pt-7 border-t border-[#A7F3D0]/35 text-left space-y-6"
            >
              <div className="space-y-1 text-center sm:text-left">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FFFFFF]">
                  Miscategorized Comments
                </h2>
                <p className="text-sm text-[#D1FAE5]">
                  Review these moments at your own pace, then scroll up to return to the homepage.
                </p>
              </div>

              {summary.mistakes.length === 0 ? (
                <div className="py-5 border-t border-[#A7F3D0]/25 text-center sm:text-left space-y-1.5">
                  <h3 className="font-display text-lg font-semibold text-[#ECFDF5]">
                    Zero Miscategorized Comments
                  </h3>
                  <p className="text-sm text-[#D1FAE5] leading-relaxed">
                    Every comment in this round matched its healthiest response.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#A7F3D0]/25">
                  {summary.mistakes.map((item) => (
                    <article
                      key={item.id}
                      data-testid="miscategorized-item"
                      className="py-5 first:pt-2 last:pb-1 space-y-2.5"
                    >
                      <p className="text-base sm:text-lg font-semibold text-[#FFFFFF] leading-snug">
                        &ldquo;{item.comment}&rdquo;
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-[#D1FAE5]">
                        <span>
                          Your choice:{' '}
                          <strong className="text-[#FFFFFF]">{item.chosenCategory}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Best response:{' '}
                          <strong className="text-[#BBF7D0]">{item.correctCategory}</strong>
                        </span>
                      </div>

                      <p className="text-sm text-[#ECFDF5]/95 leading-relaxed">
                        {item.why ||
                          `You don't have to absorb negativity or match hostility. Choosing ${item.correctCategory} protects your peace and keeps your focus yours.`}
                      </p>

                      {item.similarExample && (
                        <p className="text-xs sm:text-sm text-[#D1FAE5]/95 italic pt-1">
                          Similar comment ({item.correctCategory}): &ldquo;{item.similarExample}&rdquo;
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
