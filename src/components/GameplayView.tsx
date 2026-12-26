import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  CORNER_EFFECT_MS,
  GAME_DURATION_SECONDS,
} from '../game/constants';
import { roundPoints, scoreClassification, shouldTriggerRefill } from '../game/rules';
import type {
  ArchetypeDefinition,
  ClassifiedMistake,
  GameMode,
  GeneratedComment,
  ResponseCategory,
} from '../game/types';
import type { CornerEffectState } from './CornerEffects';
import { EmojiReactionOverlay } from './EmojiReactionOverlay';
import { GeneralPlayWheel } from './GeneralPlayWheel';
import { VaporwaveBackground } from './ui/VaporwaveBackground';

interface GameplayViewProps {
  mode: GameMode;
  archetype: ArchetypeDefinition | null;
  comments: GeneratedComment[];
  isRefilling: boolean;
  onRequestRefill: () => void;
  onExitHome: () => void;
  onFinishRound: (result: {
    totalPoints: number;
    classifiedCount: number;
    correctCount: number;
    mistakes: ClassifiedMistake[];
  }) => void;
}

export function GameplayView({
  mode,
  comments,
  isRefilling,
  onRequestRefill,
  onExitHome,
  onFinishRound,
}: GameplayViewProps) {
  const isDaily = mode === 'daily';

  const [secondsLeft, setSecondsLeft] = useState(GAME_DURATION_SECONDS);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cornerEffect, setCornerEffect] = useState<CornerEffectState | null>(null);

  const totalPointsRef = useRef(0);
  const classifiedCountRef = useRef(0);
  const correctCountRef = useRef(0);
  const mistakesRef = useRef<ClassifiedMistake[]>([]);
  const finishedRef = useRef(false);
  const effectTimeoutRef = useRef<number | null>(null);

  const completeRound = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (effectTimeoutRef.current !== null) {
      window.clearTimeout(effectTimeoutRef.current);
    }
    onFinishRound({
      totalPoints: roundPoints(totalPointsRef.current),
      classifiedCount: classifiedCountRef.current,
      correctCount: correctCountRef.current,
      mistakes: mistakesRef.current,
    });
  }, [onFinishRound]);

  // 75-second round countdown timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (secondsLeft === 0) {
      completeRound();
    }
  }, [secondsLeft, completeRound]);

  // Trigger refill batch of 40 comments once player reaches 35 classified comments
  useEffect(() => {
    if (shouldTriggerRefill(currentIndex, comments.length, isRefilling)) {
      onRequestRefill();
    }
  }, [currentIndex, comments.length, isRefilling, onRequestRefill]);

  useEffect(() => {
    return () => {
      if (effectTimeoutRef.current !== null) {
        window.clearTimeout(effectTimeoutRef.current);
      }
    };
  }, []);

  const currentComment: GeneratedComment | undefined = comments[currentIndex];

  const triggerCornerFeedback = useCallback((isCorrect: boolean) => {
    if (effectTimeoutRef.current !== null) {
      window.clearTimeout(effectTimeoutRef.current);
    }
    setCornerEffect({
      type: isCorrect ? 'correct' : 'wrong',
      key: Date.now() + Math.random(),
    });
    effectTimeoutRef.current = window.setTimeout(() => {
      setCornerEffect(null);
      effectTimeoutRef.current = null;
    }, CORNER_EFFECT_MS);
  }, []);

  const classifyCurrent = useCallback(
    (chosen: ResponseCategory) => {
      if (finishedRef.current || !currentComment) return;

      const { isCorrect, pointsAwarded } = scoreClassification(chosen, currentComment.category);
      totalPointsRef.current = roundPoints(totalPointsRef.current + pointsAwarded);
      classifiedCountRef.current += 1;

      if (isCorrect) {
        correctCountRef.current += 1;
      } else {
        mistakesRef.current = [
          ...mistakesRef.current,
          {
            id: currentComment.id,
            comment: currentComment.comment,
            chosenCategory: chosen,
            correctCategory: currentComment.category,
            why: currentComment.explanation || currentComment.why || '',
            similarExample: currentComment.similarExample ?? '',
            pointsAwarded,
            negativity_type: currentComment.negativity_type,
            target: currentComment.target,
            primary_tactic: currentComment.primary_tactic,
            archetype: currentComment.archetype,
            context: currentComment.context,
            evidence: currentComment.evidence,
          },
        ];
      }

      triggerCornerFeedback(isCorrect);
      setCurrentIndex((prev) => prev + 1);
    },
    [currentComment, triggerCornerFeedback]
  );

  return (
    <div className="min-h-screen relative flex flex-col justify-between overflow-x-hidden select-none">
      {/* Luminous bright cyberpunk neon cyan (General Play) or hot magenta (Daily Challenge) background */}
      <VaporwaveBackground variant={isDaily ? 'cyberpunkMagenta' : 'cyberpunkCyan'} />

      {/* Non-stacking 2-second behind-the-wheel emoji reaction overlay (z-10) */}
      <EmojiReactionOverlay effect={cornerEffect} />

      {/* Top HUD (z-50): ONLY Exit button and 75-second countdown */}
      <header className="relative z-50 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-5 pb-2 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExitHome}
          data-testid="gameplay-exit-btn"
          aria-label="Exit to home"
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl backdrop-blur-md text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer ${
            isDaily ? 'text-[#FFF0FA]' : 'text-[#ECFEFF]'
          }`}
          style={
            isDaily
              ? {
                  background:
                    'linear-gradient(145deg, rgba(126, 10, 82, 0.88) 0%, rgba(56, 3, 38, 0.95) 100%)',
                  border: '1.5px solid #FFACE6',
                  boxShadow:
                    '0 10px 24px -8px rgba(48, 0, 32, 0.68), 0 0 18px rgba(255, 56, 184, 0.58), inset 0 1px 0 rgba(255,255,255,0.45)',
                }
              : {
                  background:
                    'linear-gradient(145deg, rgba(8, 74, 108, 0.86) 0%, rgba(3, 38, 62, 0.94) 100%)',
                  border: '1.5px solid #9BF8FF',
                  boxShadow:
                    '0 10px 24px -8px rgba(0, 26, 48, 0.65), 0 0 18px rgba(0, 245, 255, 0.55), inset 0 1px 0 rgba(255,255,255,0.45)',
                }
          }
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Exit</span>
        </button>

        <div
          className="px-4 sm:px-5 py-2 rounded-2xl backdrop-blur-md flex items-center justify-center shrink-0"
          style={
            isDaily
              ? {
                  background:
                    'linear-gradient(145deg, rgba(126, 10, 82, 0.9) 0%, rgba(56, 3, 38, 0.96) 100%)',
                  border: `1.5px solid ${secondsLeft <= 10 ? '#FFE27A' : '#FFACE6'}`,
                  boxShadow:
                    secondsLeft <= 10
                      ? '0 10px 24px -8px rgba(48, 0, 32, 0.7), 0 0 22px rgba(255, 214, 102, 0.75)'
                      : '0 10px 24px -8px rgba(48, 0, 32, 0.68), 0 0 18px rgba(255, 56, 184, 0.58)',
                }
              : {
                  background:
                    'linear-gradient(145deg, rgba(8, 74, 108, 0.88) 0%, rgba(3, 38, 62, 0.95) 100%)',
                  border: `1.5px solid ${secondsLeft <= 10 ? '#FF7AC6' : '#9BF8FF'}`,
                  boxShadow:
                    secondsLeft <= 10
                      ? '0 10px 24px -8px rgba(0, 26, 48, 0.65), 0 0 22px rgba(240, 79, 175, 0.7)'
                      : '0 10px 24px -8px rgba(0, 26, 48, 0.65), 0 0 18px rgba(0, 245, 255, 0.55)',
                }
          }
          aria-label={`Time remaining ${secondsLeft} seconds`}
        >
          <span
            data-testid="gameplay-timer"
            className="font-display text-2xl sm:text-3xl font-bold tabular-nums leading-none"
            style={{
              color: isDaily
                ? secondsLeft <= 10
                  ? '#FFE27A'
                  : '#FFF0FA'
                : secondsLeft <= 10
                  ? '#FFB8E2'
                  : '#F0FDFF',
            }}
          >
            {secondsLeft}s
          </span>
        </div>
      </header>

      {/* Main Center Stage (z-20): Rotatable 4-Category Wheel + Center Comment Speech Bubble ONLY */}
      <main className="relative z-20 flex-1 w-full max-w-6xl mx-auto px-2 sm:px-8 py-4 flex items-center justify-center">
        <GeneralPlayWheel
          currentComment={currentComment}
          onSubmitCategory={classifyCurrent}
          themeVariant={isDaily ? 'magenta' : 'cyan'}
        />
      </main>
    </div>
  );
}
