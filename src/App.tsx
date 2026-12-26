import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ARCHETYPES,
  CASUAL_COUNTDOWN_ARTWORK_SRC,
  CASUAL_COUNTDOWN_BORDER_SRC,
  DAILY_COUNTDOWN_ARTWORKS,
  DAILY_COUNTDOWN_BORDER_SRC,
  FEATURED_SCOREBOARD_ARTWORK_SRC,
  FEATURED_SCOREBOARD_BORDER_SRC,
  INITIAL_BATCH_SIZE,
  MIN_READY_BATCH_SIZE,
  REFILL_BATCH_SIZE,
} from './game/constants';
import { preloadImages, scheduleIdlePreload } from './utils/imagePreload';
import { appendUniqueToBatch, getPoolKey } from './game/commentPool';
import {
  applyRoundResult,
  canEarnDailyProgress,
  getDailyArchetype,
  getTodayDateKey,
  mergeProfiles,
} from './game/rules';
import type {
  AppScreen,
  ArchetypeDefinition,
  ClassifiedMistake,
  GameMode,
  GeneratedComment,
  PlayerProfile,
  RoundSummary,
} from './game/types';
import {
  ensurePlayerSession,
  persistCollectibleUnlock,
  recordMatchCompletion,
  saveProfileCustomization,
} from './services/firebase';
import { diffNewlyUnlockedCollectibles } from './game/playerSync';
import {
  explainMistakes,
  fetchCommentBatch,
  loadCachedCommentBatch,
  loadLocalProfile,
  saveCachedCommentBatch,
  saveLocalProfile,
} from './services/storage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedbackView } from './components/FeedbackView';
import { GameplayView } from './components/GameplayView';
import { HomeView } from './components/HomeView';
import { IntroCountdownView } from './components/IntroCountdownView';
import { ProfileArmouryView } from './components/ProfileArmouryView';
import { ScoreboardView } from './components/ScoreboardView';

function MutedApp() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [profile, setProfile] = useState<PlayerProfile>(() => loadLocalProfile());
  const [cloudConnected, setCloudConnected] = useState(false);

  const [activeMode, setActiveMode] = useState<GameMode>('casual');
  const [activeArchetype, setActiveArchetype] = useState<ArchetypeDefinition | null>(null);

  const [comments, setComments] = useState<GeneratedComment[]>([]);
  const [isLoadingBatch, setIsLoadingBatch] = useState(false);
  const [isRefilling, setIsRefilling] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null);

  const batchCacheRef = useRef<Map<string, GeneratedComment[]>>(new Map());
  const batchInFlightRef = useRef<Map<string, Promise<GeneratedComment[]>>>(new Map());
  const activePoolKeyRef = useRef<string>('casual');
  const activeCommentsRef = useRef<GeneratedComment[]>([]);

  useEffect(() => {
    activeCommentsRef.current = comments;
  }, [comments]);

  // Sync body dataset state for testability and accessibility
  useEffect(() => {
    const stateMap: Record<AppScreen, string> = {
      home: 'title',
      intro: 'intro',
      playing: 'playing',
      scoreboard: 'gameover',
      profile: 'profile',
      feedback: 'feedback',
    };
    document.body.dataset.state = stateMap[screen];
  }, [screen]);

  // Initialize device-bound anonymous Firebase session & restore progression on returning visits
  useEffect(() => {
    let active = true;
    const LAST_UID_KEY = 'muted_last_uid_v1';
    void ensurePlayerSession().then((session) => {
      if (!active) return;
      if (session.mode === 'firebase' && session.uid && session.profile) {
        setCloudConnected(true);
        const remoteProfile = session.profile;
        let previousUid: string | null = null;
        try {
          previousUid = window.localStorage.getItem(LAST_UID_KEY);
          window.localStorage.setItem(LAST_UID_KEY, session.uid);
        } catch {
          // Ignore storage restrictions
        }

        // Same device returning: keep highest points in case of brief offline play.
        // New anonymous identity / first visit: start cleanly from the remote profile.
        if (!session.isNewPlayer && previousUid === session.uid) {
          setProfile((prev) => {
            const merged = mergeProfiles(prev, remoteProfile);
            saveLocalProfile(merged);
            return merged;
          });
        } else {
          setProfile(remoteProfile);
          saveLocalProfile(remoteProfile);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const warmPool = useCallback(
    (
      mode: GameMode,
      archetypeId?: ArchetypeDefinition['id'],
      options?: { excludeIds?: string[]; excludeTexts?: string[]; force?: boolean }
    ): Promise<GeneratedComment[]> => {
      const poolKey = getPoolKey(mode, archetypeId);
      const existingPromise = batchInFlightRef.current.get(poolKey);
      if (existingPromise && !options?.force) {
        return existingPromise;
      }

      const promise = fetchCommentBatch({
        mode,
        archetypeId,
        count: INITIAL_BATCH_SIZE,
        excludeIds: options?.excludeIds,
        excludeTexts: options?.excludeTexts,
      })
        .then((items) => {
          if (items.length > 0) {
            batchCacheRef.current.set(poolKey, items);
            saveCachedCommentBatch(poolKey, items);
          }
          return items;
        })
        .finally(() => {
          batchInFlightRef.current.delete(poolKey);
        });

      batchInFlightRef.current.set(poolKey, promise);
      return promise;
    },
    []
  );

  // Immediately hydrate BOTH General Play AND Daily Challenge caches from localStorage,
  // then silently refresh both from the instant server pool on mount.
  useEffect(() => {
    const todayArch = getDailyArchetype();
    const casualCached = loadCachedCommentBatch(getPoolKey('casual'));
    if (casualCached.length > 0) {
      batchCacheRef.current.set(getPoolKey('casual'), casualCached);
    }
    const dailyKey = getPoolKey('daily', todayArch.id);
    const dailyCached = loadCachedCommentBatch(dailyKey);
    if (dailyCached.length > 0) {
      batchCacheRef.current.set(dailyKey, dailyCached);
    }

    void warmPool('casual').catch(() => []);
    void warmPool('daily', todayArch.id).catch(() => []);

    // Preload and decode active countdown artwork + frames immediately so they appear uniformly and instantly
    void preloadImages(
      [
        CASUAL_COUNTDOWN_ARTWORK_SRC,
        CASUAL_COUNTDOWN_BORDER_SRC,
        DAILY_COUNTDOWN_ARTWORKS[todayArch.id]?.imageSrc,
        DAILY_COUNTDOWN_BORDER_SRC,
      ],
      'high'
    );

    // Preload Scoreboard artwork + frame during idle time so end-of-round reveal is instant
    return scheduleIdlePreload([
      FEATURED_SCOREBOARD_ARTWORK_SRC,
      FEATURED_SCOREBOARD_BORDER_SRC,
    ]);
  }, [warmPool]);

  // Guarantee Scoreboard artwork + frame are high-priority preloaded while playing a round
  useEffect(() => {
    if (screen === 'playing') {
      void preloadImages(
        [FEATURED_SCOREBOARD_ARTWORK_SRC, FEATURED_SCOREBOARD_BORDER_SRC],
        'high'
      );
    } else if (screen === 'intro' && activeMode === 'daily' && activeArchetype) {
      void preloadImages(
        [DAILY_COUNTDOWN_ARTWORKS[activeArchetype.id]?.imageSrc, DAILY_COUNTDOWN_BORDER_SRC],
        'high'
      );
    }
  }, [screen, activeMode, activeArchetype]);

  const persistProfile = useCallback(
    (next: PlayerProfile) => {
      setProfile(next);
      saveLocalProfile(next);
      if (cloudConnected) {
        void saveProfileCustomization({
          username: next.username,
          selectedAvatarId: next.selectedAvatarId,
          selectedMarginId: next.selectedMarginId,
        }).then((resp) => {
          if (resp?.profile) {
            setProfile(resp.profile);
            saveLocalProfile(resp.profile);
          }
        });
      }
    },
    [cloudConnected]
  );

  const startBatchLoad = useCallback(
    async (mode: GameMode, archetype: ArchetypeDefinition | null) => {
      const poolKey = getPoolKey(mode, archetype?.id);
      activePoolKeyRef.current = poolKey;
      setBatchError(null);

      // 1. INSTANT ZERO-DELAY PATH: use in-memory cache or localStorage cache immediately
      let cached = batchCacheRef.current.get(poolKey);
      if (!cached || cached.length < MIN_READY_BATCH_SIZE) {
        const stored = loadCachedCommentBatch(poolKey);
        if (stored.length >= MIN_READY_BATCH_SIZE) {
          cached = stored;
          batchCacheRef.current.set(poolKey, stored);
        }
      }

      if (cached && cached.length >= MIN_READY_BATCH_SIZE) {
        setComments(cached);
        setIsLoadingBatch(false);

        // Silently fetch a fresh rotated batch for the next round (or top up if < 40)
        const needsTopUp = cached.length < INITIAL_BATCH_SIZE;
        void warmPool(mode, archetype?.id, {
          excludeIds: cached.map((c) => c.id),
          excludeTexts: cached.map((c) => c.comment),
        })
          .then((fresh) => {
            if (needsTopUp && fresh.length > 0 && activePoolKeyRef.current === poolKey) {
              setComments((prev) => appendUniqueToBatch(prev, fresh, 120));
            }
          })
          .catch(() => {});
        return;
      }

      // 2. No local cache yet: await in-flight prefetch or fetch instantly from server pool (< 20ms)
      setIsLoadingBatch(true);
      try {
        const items = await warmPool(mode, archetype?.id);
        if (activePoolKeyRef.current !== poolKey) return;
        if (items.length === 0) {
          throw new Error('Could not load comments right now. Please tap Retry.');
        }
        setComments(items);
        setIsLoadingBatch(false);

        // Immediately pre-warm a fresh batch for the next round
        void warmPool(mode, archetype?.id, {
          excludeIds: items.map((c) => c.id),
          excludeTexts: items.map((c) => c.comment),
        }).catch(() => {});
      } catch (err) {
        if (activePoolKeyRef.current !== poolKey) return;
        setIsLoadingBatch(false);
        setBatchError(err instanceof Error ? err.message : 'Failed to load comments.');
      }
    },
    [warmPool]
  );

  const handleStartCasual = useCallback(() => {
    setActiveMode('casual');
    setActiveArchetype(null);
    setRoundSummary(null);
    setScreen('intro');
    void startBatchLoad('casual', null);
  }, [startBatchLoad]);

  const handleStartDaily = useCallback(() => {
    const todayArch = getDailyArchetype();
    setActiveMode('daily');
    setActiveArchetype(todayArch);
    setRoundSummary(null);
    setScreen('intro');
    void startBatchLoad('daily', todayArch);
  }, [startBatchLoad]);

  // Support ?autostart=1, ?dailyArchetype=<id>, and ?scoreboard=casual|daily for automated testability
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dailyArchParam = params.get('dailyArchetype');
    if (dailyArchParam) {
      const matchedArch = ARCHETYPES.find((a) => a.id === dailyArchParam);
      if (matchedArch) {
        setActiveMode('daily');
        setActiveArchetype(matchedArch);
        setRoundSummary(null);
        setScreen('intro');
        void startBatchLoad('daily', matchedArch);
        return;
      }
    }

    const profileParam = params.get('profile');
    if (profileParam === '1' || profileParam === 'unlocked') {
      if (profileParam === 'unlocked') {
        setProfile((prev) => ({
          ...prev,
          username: 'Golden Sovereign',
          casualPoints: 220,
          dailyPoints: 415,
          archetypePoints: {
            ...prev.archetypePoints,
            dismissive: 205,
            provocateur: 210,
            personal_attacker: 205,
          },
          selectedAvatarId: 'unapologetic',
          selectedMarginId: 'margin_sovereign',
        }));
      }
      setScreen('profile');
      return;
    }

    const scoreboardParam = params.get('scoreboard');
    if (scoreboardParam === 'casual' || scoreboardParam === 'daily') {
      const todayArch = getDailyArchetype();
      const sampleMistakes: ClassifiedMistake[] = [
        {
          id: 'sb-m1',
          comment: 'Anyone still liking that series clearly has zero taste.',
          chosenCategory: 'Counter',
          correctCategory: 'Deflect',
          why: 'Dismissive taste attacks are not factual debates. Redirecting without defending your preferences preserves calm.',
          similarExample: 'Imagine still playing that game in this decade.',
          pointsAwarded: 0.1,
        },
        {
          id: 'sb-m2',
          comment: 'You only disagree because you clearly cannot read basic charts.',
          chosenCategory: 'Humor',
          correctCategory: 'Disengage',
          why: 'When someone shifts into personal insults, stepping away denies the bait any fuel.',
          similarExample: 'No surprise someone with your profile missed the whole point.',
          pointsAwarded: 0.1,
        },
        {
          id: 'sb-m3',
          comment: 'Studies actually proved 99% of people who disagree with me lied.',
          chosenCategory: 'Deflect',
          correctCategory: 'Counter',
          why: 'Brief, calm factual correction addresses fabricated claims without taking the emotional hook.',
          similarExample: 'Every real economist agrees my number is the only valid one.',
          pointsAwarded: 0.1,
        },
        {
          id: 'sb-m4',
          comment: 'Nice essay, still completely irrelevant to anyone serious.',
          chosenCategory: 'Counter',
          correctCategory: 'Disengage',
          why: 'Empty condescension invites an endless loop. Protecting your attention ends the exchange instantly.',
          similarExample: 'Cute opinion, wake me up when you have something real.',
          pointsAwarded: 0.1,
        },
      ];
      setActiveMode(scoreboardParam);
      setActiveArchetype(scoreboardParam === 'daily' ? todayArch : null);
      setRoundSummary({
        mode: scoreboardParam,
        archetypeId: scoreboardParam === 'daily' ? todayArch.id : null,
        totalPoints: 18.4,
        classifiedCount: 22,
        correctCount: 18,
        mistakes: sampleMistakes,
        countedForDaily: scoreboardParam === 'daily',
      });
      setScreen('scoreboard');
      return;
    }

    if (params.get('autostart') === '1') {
      setActiveMode('casual');
      setActiveArchetype(null);
      const casualKey = getPoolKey('casual');
      activePoolKeyRef.current = casualKey;
      const localCached =
        batchCacheRef.current.get(casualKey) ?? loadCachedCommentBatch(casualKey);
      if (localCached.length >= MIN_READY_BATCH_SIZE) {
        setComments(localCached);
        setIsLoadingBatch(false);
        setScreen('playing');
        return;
      }

      setIsLoadingBatch(true);
      warmPool('casual')
        .then((items) => {
          setComments(items);
          setIsLoadingBatch(false);
          setScreen('playing');
        })
        .catch((err) => {
          setIsLoadingBatch(false);
          setBatchError(err instanceof Error ? err.message : 'Failed to load comments.');
          setScreen('intro');
        });
    }
  }, [warmPool]);

  const handleRequestRefill = useCallback(async () => {
    if (isRefilling) return;
    setIsRefilling(true);
    try {
      const currentItems = activeCommentsRef.current;
      const more = await fetchCommentBatch({
        mode: activeMode,
        archetypeId: activeArchetype?.id,
        count: REFILL_BATCH_SIZE,
        excludeIds: currentItems.map((c) => c.id),
        excludeTexts: currentItems.map((c) => c.comment),
      });
      if (more.length > 0) {
        setComments((prev) => appendUniqueToBatch(prev, more, 200));
      }
    } catch {
      // Keep current stream running
    } finally {
      setIsRefilling(false);
    }
  }, [isRefilling, activeMode, activeArchetype]);

  const handleFinishRound = useCallback(
    (result: {
      totalPoints: number;
      classifiedCount: number;
      correctCount: number;
      mistakes: ClassifiedMistake[];
    }) => {
      const todayKey = getTodayDateKey();
      const { updatedProfile, countedForDaily } = applyRoundResult(profile, {
        mode: activeMode,
        archetypeId: activeArchetype?.id ?? null,
        roundPointsAwarded: result.totalPoints,
        todayKey,
      });

      const newlyUnlocked = diffNewlyUnlockedCollectibles(profile, updatedProfile);
      setProfile(updatedProfile);
      saveLocalProfile(updatedProfile);
      if (cloudConnected) {
        void recordMatchCompletion({
          mode: activeMode,
          archetypeId: activeArchetype?.id ?? null,
          totalPoints: result.totalPoints,
          classifiedCount: result.classifiedCount,
          correctCount: result.correctCount,
          todayKey,
        }).then((resp) => {
          if (resp?.profile) {
            setProfile(resp.profile);
            saveLocalProfile(resp.profile);
          }
          // Explicitly ensure any newly unlocked collectible is recorded
          for (const item of newlyUnlocked) {
            void persistCollectibleUnlock(item.itemId);
          }
        });
      }
      setRoundSummary({
        mode: activeMode,
        archetypeId: activeArchetype?.id ?? null,
        totalPoints: result.totalPoints,
        classifiedCount: result.classifiedCount,
        correctCount: result.correctCount,
        mistakes: result.mistakes,
        countedForDaily,
      });
      setScreen('scoreboard');

      if (result.mistakes.length > 0) {
        explainMistakes(
          result.mistakes.map((m) => ({
            id: m.id,
            comment: m.comment,
            chosenCategory: m.chosenCategory,
            correctCategory: m.correctCategory,
            negativity_type: m.negativity_type,
            target: m.target,
            primary_tactic: m.primary_tactic,
            archetype: m.archetype,
            context: m.context,
            evidence: m.evidence,
          }))
        )
          .then((explanations) => {
            if (explanations.length === 0) return;
            const byId = new Map(explanations.map((e) => [e.id, e]));
            setRoundSummary((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                mistakes: prev.mistakes.map((m) => {
                  const found = byId.get(m.id);
                  return found
                    ? { ...m, why: found.why, similarExample: found.similarExample }
                    : m;
                }),
              };
            });
          })
          .catch(() => {});
      }
    },
    [profile, activeMode, activeArchetype, cloudConnected]
  );

  const handleReturnHome = useCallback(() => {
    setScreen('home');
    const todayArch = getDailyArchetype();
    if (!batchCacheRef.current.has(getPoolKey('casual'))) {
      void warmPool('casual').catch(() => []);
    }
    if (!batchCacheRef.current.has(getPoolKey('daily', todayArch.id))) {
      void warmPool('daily', todayArch.id).catch(() => []);
    }
  }, [warmPool]);

  const dailyAlreadyCompleted = !canEarnDailyProgress(profile, getTodayDateKey());

  if (screen === 'intro') {
    return (
      <IntroCountdownView
        mode={activeMode}
        archetype={activeArchetype}
        dailyAlreadyCompleted={dailyAlreadyCompleted}
        isLoadingBatch={isLoadingBatch}
        hasComments={comments.length > 0}
        batchError={batchError}
        onRetryBatch={() => void startBatchLoad(activeMode, activeArchetype)}
        onBackHome={handleReturnHome}
        onReadyToPlay={() => setScreen('playing')}
      />
    );
  }

  if (screen === 'playing') {
    return (
      <GameplayView
        mode={activeMode}
        archetype={activeArchetype}
        comments={comments}
        isRefilling={isRefilling}
        onRequestRefill={() => void handleRequestRefill()}
        onExitHome={handleReturnHome}
        onFinishRound={handleFinishRound}
      />
    );
  }

  if (screen === 'scoreboard' && roundSummary) {
    return <ScoreboardView summary={roundSummary} onReturnHome={handleReturnHome} />;
  }

  if (screen === 'profile') {
    return (
      <ProfileArmouryView
        profile={profile}
        onUpdateProfile={persistProfile}
        onBackHome={handleReturnHome}
      />
    );
  }

  if (screen === 'feedback') {
    return (
      <FeedbackView
        username={profile.username}
        onBackHome={handleReturnHome}
      />
    );
  }

  return (
    <HomeView
      onStartCasual={handleStartCasual}
      onStartDaily={handleStartDaily}
      onOpenProfile={() => setScreen('profile')}
      onOpenFeedback={() => setScreen('feedback')}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MutedApp />
    </ErrorBoundary>
  );
}
