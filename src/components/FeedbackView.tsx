import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MessageSquarePlus,
  Play,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AD_PREVIEW_DURATION_MS,
  DAILY_FEEDBACK_LIMIT,
  canSubmitFeedbackToday,
  getNextUtcResetLabel,
  getRemainingFeedbackQuota,
  validateFeedbackDraft,
  type FeedbackAdStep,
  type FeedbackConfigResponse,
} from '../game/feedbackPolicy';
import { sortFeedbackNewestFirst } from '../game/rules';
import type { FeedbackEntry } from '../game/types';
import { showGoogleRewardedAd } from '../services/adsense';
import {
  fetchFeedbackConfig,
  fetchServerFeedback,
  notifyFeedbackAdDismissed,
  postServerFeedback,
  startFeedbackAdSession,
} from '../services/storage';
import { PAGE_THEMES } from '../theme/tokens';
import { GlassPanel, GlossyButton } from './ui/Primitives';

interface FeedbackViewProps {
  username: string;
  onBackHome: () => void;
}

const DEFAULT_CONFIG: FeedbackConfigResponse = {
  dailyLimit: DAILY_FEEDBACK_LIMIT,
  usedToday: 0,
  remainingToday: DAILY_FEEDBACK_LIMIT,
  dateKey: '',
  accountType: 'anonymous',
  adsense: {
    enabled: false,
    clientId: null,
    adChannel: null,
    testMode: true,
    previewDurationMs: AD_PREVIEW_DURATION_MS,
  },
};

export function FeedbackView({
  username,
  onBackHome,
}: FeedbackViewProps) {
  const theme = PAGE_THEMES.feedback;
  const [items, setItems] = useState<FeedbackEntry[]>([]);
  const [config, setConfig] = useState<FeedbackConfigResponse>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState('');

  // Rewarded ad gate & playback state
  const [adStep, setAdStep] = useState<FeedbackAdStep>('idle');
  const [adMode, setAdMode] = useState<'adsense' | 'preview'>('preview');
  const [activeAdToken, setActiveAdToken] = useState<string | null>(null);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [previewRemainingSec, setPreviewRemainingSec] = useState(
    Math.ceil(AD_PREVIEW_DURATION_MS / 1000)
  );
  const [startingAd, setStartingAd] = useState(false);

  const previewTimerRef = useRef<number | null>(null);
  const adAbortRef = useRef<AbortController | null>(null);
  const activeTokenRef = useRef<string | null>(null);
  const draftTextRef = useRef('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (previewTimerRef.current !== null) {
        window.clearInterval(previewTimerRef.current);
      }
      adAbortRef.current?.abort();
    };
  }, []);

  const clearTimers = useCallback(() => {
    if (previewTimerRef.current !== null) {
      window.clearInterval(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    adAbortRef.current?.abort();
    adAbortRef.current = null;
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await fetchFeedbackConfig();
      if (mountedRef.current) {
        setConfig(cfg);
      }
    } catch {
      // Keep previous config if temporarily offline
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [serverList, cfg] = await Promise.all([
        fetchServerFeedback(),
        fetchFeedbackConfig().catch(() => null),
      ]);
      const sorted = sortFeedbackNewestFirst(serverList);
      if (!mountedRef.current) return;
      setItems(sorted);
      if (cfg) {
        setConfig(cfg);
      }
      setComposerOpen(sorted.length === 0);
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to load feedback.');
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const remainingToday = getRemainingFeedbackQuota(config.usedToday, config.dailyLimit);
  const canPostToday = canSubmitFeedbackToday(config.usedToday, config.dailyLimit);
  const nextReviewNumber = Math.min(config.dailyLimit, config.usedToday + 1);
  const resetLabel = getNextUtcResetLabel();

  const finalizeVerifiedSubmission = useCallback(
    async (adToken: string, submittedText: string) => {
      if (!mountedRef.current) return;
      setAdStep('submitting');
      setError(null);
      try {
        const result = await postServerFeedback({
          authorName: username,
          message: submittedText,
          adToken,
          adCompletionStatus: 'viewed',
        });

        if (!mountedRef.current) return;
        activeTokenRef.current = null;
        setActiveAdToken(null);
        setItems((prev) => sortFeedbackNewestFirst([result.item, ...prev]));
        setConfig((prev) => ({
          ...prev,
          dailyLimit: result.quota.dailyLimit,
          usedToday: result.quota.usedToday,
          remainingToday: result.quota.remainingToday,
          dateKey: result.quota.dateKey,
        }));
        setDraft('');
        setComposerOpen(false);
        setAdStep('posted');
        setNotice('Thank you! Your feedback has been posted.');
      } catch (err) {
        if (!mountedRef.current) return;
        activeTokenRef.current = null;
        setActiveAdToken(null);
        setAdStep('idle');
        setError(err instanceof Error ? err.message : 'Could not post feedback.');
        void refreshConfig();
      }
    },
    [refreshConfig, username]
  );

  const handleOpenGate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!canPostToday) {
      setError(
        `You've reached today's limit of ${config.dailyLimit} feedback reviews. ${resetLabel}.`
      );
      return;
    }

    const validation = validateFeedbackDraft(draft);
    if (!validation.valid) {
      setError(validation.error || 'Please enter your feedback.');
      return;
    }

    draftTextRef.current = validation.trimmed;
    setAdStep('gate');
  };

  const handleOptOutFromGate = () => {
    clearTimers();
    setAdStep('idle');
    setActiveAdToken(null);
    activeTokenRef.current = null;
  };

  const handleOptOutDuringAd = useCallback(async () => {
    clearTimers();
    const token = activeTokenRef.current;
    activeTokenRef.current = null;
    setActiveAdToken(null);
    setAdStep('dismissed');
    setPreviewProgress(0);
    setError('Ad exited before finishing — your feedback was not posted. Your draft is saved below.');

    if (token) {
      await notifyFeedbackAdDismissed({ adToken: token });
    }
  }, [clearTimers]);

  const handleStartWatchingAd = async () => {
    const submittedText = draftTextRef.current || draft.trim();
    const validation = validateFeedbackDraft(submittedText);
    if (!validation.valid) {
      setError(validation.error || 'Please enter your feedback.');
      setAdStep('idle');
      return;
    }

    if (!canPostToday) {
      setError(
        `You've reached today's limit of ${config.dailyLimit} feedback reviews. ${resetLabel}.`
      );
      setAdStep('idle');
      return;
    }

    setStartingAd(true);
    setError(null);
    setNotice(null);
    clearTimers();

    try {
      const session = await startFeedbackAdSession({
        authorName: username,
        message: validation.trimmed,
      });

      if (!mountedRef.current) return;
      activeTokenRef.current = session.adToken;
      setActiveAdToken(session.adToken);
      setAdMode(session.mode);
      setConfig((prev) => ({
        ...prev,
        dailyLimit: session.dailyLimit,
        usedToday: session.usedToday,
        remainingToday: session.remainingToday,
        dateKey: session.dateKey,
      }));
      setStartingAd(false);
      setAdStep('watching');

      if (session.mode === 'adsense' && config.adsense.enabled) {
        const controller = new AbortController();
        adAbortRef.current = controller;
        const result = await showGoogleRewardedAd(config.adsense, {
          signal: controller.signal,
        });
        if (!mountedRef.current) return;
        adAbortRef.current = null;

        if (result.outcome === 'viewed') {
          await finalizeVerifiedSubmission(session.adToken, validation.trimmed);
          return;
        }

        const token = activeTokenRef.current;
        activeTokenRef.current = null;
        setActiveAdToken(null);
        setAdStep('dismissed');
        setError(
          result.reason || 'Ad could not be completed — your feedback was not posted.'
        );
        if (token && result.outcome === 'dismissed') {
          void notifyFeedbackAdDismissed({ adToken: token });
        }
        return;
      }

      // Preview countdown mode (used until ADSENSE_CLIENT_ID is configured on the server)
      const durationMs = Math.max(
        session.minViewMs + 400,
        config.adsense.previewDurationMs || AD_PREVIEW_DURATION_MS
      );
      const startedAt = Date.now();
      setPreviewProgress(0);
      setPreviewRemainingSec(Math.ceil(durationMs / 1000));

      previewTimerRef.current = window.setInterval(() => {
        if (!mountedRef.current) return;
        const elapsed = Date.now() - startedAt;
        const pct = Math.min(100, (elapsed / durationMs) * 100);
        const remSec = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
        setPreviewProgress(pct);
        setPreviewRemainingSec(remSec);

        if (elapsed >= durationMs) {
          if (previewTimerRef.current !== null) {
            window.clearInterval(previewTimerRef.current);
            previewTimerRef.current = null;
          }
          const completedToken = activeTokenRef.current;
          if (completedToken) {
            void finalizeVerifiedSubmission(completedToken, validation.trimmed);
          }
        }
      }, 100);
    } catch (err) {
      if (!mountedRef.current) return;
      setStartingAd(false);
      setAdStep('idle');
      setError(err instanceof Error ? err.message : 'Unable to start the ad right now.');
      void refreshConfig();
    }
  };


  const draftPreview = (draftTextRef.current || draft).trim();

  return (
    <div
      className="min-h-screen relative flex flex-col"
      style={{
        backgroundColor: theme.atmosphereBg,
        backgroundImage: `${theme.ambientRadial}, linear-gradient(180deg, #100D20 0%, #0B0D18 100%)`,
      }}
    >
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
        <GlossyButton theme={theme} variant="tertiary" onClick={onBackHome}>
          <ArrowLeft className="w-4 h-4" />
          <span>Home</span>
        </GlossyButton>
        <span className="text-xs font-medium text-[#B7BAD0]">Community Feedback</span>
      </header>

      <main className="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-4 pb-16 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F4F5FF]">
              Player Feedback
            </h1>
            <p className="text-sm sm:text-base text-[#B7BAD0]">
              Share how Muted is helping you navigate online negativity. Posting as{' '}
              <strong className="text-[#F4F5FF]">{username}</strong>.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <div
              data-testid="feedback-quota-badge"
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium tabular-nums ${
                canPostToday
                  ? 'border-[#8056FF]/40 bg-[#1B1633]/80 text-[#E5E7FF]'
                  : 'border-amber-400/40 bg-amber-950/35 text-amber-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {canPostToday
                  ? `${remainingToday} / ${config.dailyLimit} reviews left today`
                  : `Daily limit reached (5/5) · ${resetLabel}`}
              </span>
            </div>
          </div>
        </div>

        {notice && (
          <GlassPanel
            className="p-4 border-emerald-400/40 bg-emerald-950/25 text-sm text-emerald-200 flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
            <span data-testid="feedback-posted-banner">{notice}</span>
          </GlassPanel>
        )}

        {error && (
          <GlassPanel className="p-4 border-red-400/35 text-sm text-red-200">
            <span data-testid="feedback-error-banner">{error}</span>
          </GlassPanel>
        )}

        {/* When comments exist, show button above comments to reveal input field */}
        {!loading && items.length > 0 && !composerOpen && (
          <div>
            <GlossyButton
              theme={theme}
              variant="primary"
              disabled={!canPostToday}
              onClick={() => {
                setError(null);
                setNotice(null);
                setAdStep('idle');
                setComposerOpen(true);
              }}
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>{canPostToday ? 'Leave Feedback' : 'Daily Limit Reached (5/5)'}</span>
            </GlossyButton>
          </div>
        )}

        {/* Feedback Form */}
        {!loading && composerOpen && adStep !== 'gate' && adStep !== 'watching' && adStep !== 'submitting' && (
          <GlassPanel className="p-5 sm:p-6 border-[#8056FF]/35">
            {!canPostToday ? (
              <div data-testid="feedback-limit-reached" className="space-y-3">
                <h2 className="font-display text-lg font-semibold text-amber-200">
                  Daily Feedback Limit Reached
                </h2>
                <p className="text-sm text-[#C8CCE0] leading-relaxed">
                  To protect our community and keep ad experiences fair, each account can submit up
                  to <strong>{config.dailyLimit} reviews per day</strong>. You&apos;ve posted all{' '}
                  {config.dailyLimit} for today — {resetLabel.toLowerCase()} (UTC).
                </p>
              </div>
            ) : (
              <form onSubmit={handleOpenGate} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="feedback-input" className="block text-sm font-medium text-[#F4F5FF]">
                    Write your feedback on Muted
                  </label>
                  <span className="text-[11px] text-[#9EA4C2]">
                    Short ad required before posting
                  </span>
                </div>
                <textarea
                  id="feedback-input"
                  rows={3}
                  maxLength={500}
                  required
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (adStep === 'dismissed') setAdStep('idle');
                  }}
                  placeholder="Share your thoughts or experience..."
                  className="w-full rounded-xl bg-[#0B0D18]/90 border border-white/15 p-3.5 text-sm text-[#F4F5FF] placeholder:text-[#858BA6] focus:outline-none focus:border-[#C16BFF]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#858BA6] tabular-nums">
                    {draft.length} / 500 · {remainingToday} left today
                  </span>
                  <div className="flex items-center gap-2">
                    {items.length > 0 && (
                      <GlossyButton
                        theme={theme}
                        variant="tertiary"
                        onClick={() => {
                          setComposerOpen(false);
                          setAdStep('idle');
                          setError(null);
                        }}
                      >
                        <span>Cancel</span>
                      </GlossyButton>
                    )}
                    <GlossyButton
                      theme={theme}
                      variant="primary"
                      type="submit"
                      disabled={!draft.trim() || !canPostToday}
                    >
                      <Send className="w-4 h-4" />
                      <span>Submit Feedback</span>
                    </GlossyButton>
                  </div>
                </div>
              </form>
            )}
          </GlassPanel>
        )}

        {/* Confirmation Tab shown after pressing Submit Feedback */}
        {!loading && adStep === 'gate' && (
          <GlassPanel
            className="p-6 sm:p-7 border-[#C16BFF]/50 bg-[#15112B]/95 shadow-[0_16px_48px_rgba(72,42,160,0.35)]"
          >
            <div
              data-testid="feedback-ad-gate"
              role="dialog"
              aria-modal="true"
              aria-labelledby="feedback-ad-gate-title"
              className="space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#C8B7FF]">
                    One Quick Step · Review {nextReviewNumber} of {config.dailyLimit} Today
                  </p>
                  <h2
                    id="feedback-ad-gate-title"
                    className="font-display text-xl sm:text-2xl font-bold text-[#F4F5FF]"
                  >
                    Watch a Short Ad to Post Your Feedback
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleOptOutFromGate}
                  aria-label="Opt out and return to feedback form"
                  className="rounded-lg p-1.5 text-[#9EA4C2] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm sm:text-base text-[#D3D6EB] leading-relaxed">
                To post your review on Muted, you&apos;ll need to watch one short ad in full. Once
                the ad finishes playing, your feedback will be posted automatically. If you prefer
                not to watch an ad, you can opt out and return to your feedback form.
              </p>

              <div className="rounded-xl border border-white/10 bg-[#0B0D18]/75 p-4 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#858BA6]">
                  Your Feedback Preview
                </p>
                <p className="text-sm text-[#F4F5FF] leading-relaxed break-words line-clamp-3">
                  &ldquo;{draftPreview}&rdquo;
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-[#9EA4C2]">
                <ShieldCheck className="w-4 h-4 text-[#C16BFF] shrink-0" />
                <span>
                  {config.adsense.enabled
                    ? 'Powered by Google AdSense. Up to 5 ad-supported reviews allowed per day.'
                    : 'Preview mode active until Google AdSense is connected. Up to 5 reviews per day.'}
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-1">
                <GlossyButton
                  theme={theme}
                  variant="secondary"
                  data-testid="feedback-opt-out-btn"
                  onClick={handleOptOutFromGate}
                  disabled={startingAd}
                >
                  <span>Opt Out</span>
                </GlossyButton>
                <GlossyButton
                  theme={theme}
                  variant="primary"
                  data-testid="feedback-watch-ad-btn"
                  onClick={() => void handleStartWatchingAd()}
                  disabled={startingAd}
                >
                  <Play className="w-4 h-4" />
                  <span>{startingAd ? 'Starting Ad...' : 'Watch Ad & Post'}</span>
                </GlossyButton>
              </div>
            </div>
          </GlassPanel>
        )}

        {/* Active Ad Playback / Submission Overlay */}
        {(adStep === 'watching' || adStep === 'submitting') && (
          <div
            data-testid="feedback-ad-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Rewarded advertisement"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#06070F]/85 backdrop-blur-md p-4"
          >
            <GlassPanel className="w-full max-w-lg p-6 sm:p-7 border-[#C16BFF]/50 bg-[#120F24]/95 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.65)]">
              {adStep === 'submitting' ? (
                <div className="py-8 text-center space-y-3">
                  <div className="mx-auto h-10 w-10 rounded-full border-2 border-[#C16BFF]/30 border-t-[#C16BFF] animate-spin" />
                  <h2 className="font-display text-xl font-bold text-[#F4F5FF]">
                    Posting Your Feedback...
                  </h2>
                  <p className="text-sm text-[#B7BAD0]">
                    Thanks for watching! Publishing your review to the community wall.
                  </p>
                </div>
              ) : adMode === 'adsense' ? (
                <div data-testid="feedback-ad-live" className="space-y-5 text-center py-4">
                  <div className="mx-auto h-10 w-10 rounded-full border-2 border-[#C16BFF]/30 border-t-[#C16BFF] animate-spin" />
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl font-bold text-[#F4F5FF]">
                      Loading Google AdSense Ad
                    </h2>
                    <p className="text-sm text-[#B7BAD0]">
                      Watch the ad in full to automatically post your feedback. Closing it early
                      will return you to the feedback form.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <GlossyButton
                      theme={theme}
                      variant="secondary"
                      data-testid="feedback-ad-opt-out-btn"
                      onClick={() => void handleOptOutDuringAd()}
                    >
                      <span>Opt Out</span>
                    </GlossyButton>
                  </div>
                </div>
              ) : (
                <div data-testid="feedback-ad-preview" className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#C8B7FF]">
                      AdSense Preview Mode
                    </span>
                    <span
                      data-testid="feedback-ad-countdown"
                      className="text-xs font-medium text-[#F4F5FF] tabular-nums"
                    >
                      {previewRemainingSec}s remaining
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/15 bg-gradient-to-br from-[#23194B] via-[#171230] to-[#0D0A1D] p-7 text-center space-y-2.5">
                    <p className="font-display text-lg font-bold text-[#F4F5FF]">
                      Rewarded Ad Slot Preview
                    </p>
                    <p className="text-xs sm:text-sm text-[#B7BAD0] leading-relaxed">
                      Once your Google AdSense publisher ID is added on the server, live rewarded
                      ads play here. Finish this preview to post your feedback.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8056FF] to-[#C16BFF] transition-all duration-100 ease-linear"
                        style={{ width: `${previewProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#9EA4C2]">
                      Leaving early cancels posting and returns you to your feedback draft.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-[#858BA6] tabular-nums truncate">
                      {activeAdToken ? 'Verified ad session active' : 'Preparing session...'}
                    </span>
                    <GlossyButton
                      theme={theme}
                      variant="secondary"
                      data-testid="feedback-ad-opt-out-btn"
                      onClick={() => void handleOptOutDuringAd()}
                    >
                      <span>Opt Out</span>
                    </GlossyButton>
                  </div>
                </div>
              )}
            </GlassPanel>
          </div>
        )}

        {loading && (
          <GlassPanel className="p-6 text-sm text-[#B7BAD0]">Loading feedback...</GlassPanel>
        )}

        {/* Comments List — ONLY profile name and feedback text, newest first */}
        {!loading && items.length > 0 && (
          <section aria-label="Submitted feedback" className="space-y-3">
            {items.map((item) => (
              <GlassPanel key={item.id} className="p-5 space-y-1.5 border-white/10">
                <p className="font-display text-sm font-semibold text-[#C16BFF]">
                  {item.authorName}
                </p>
                <p className="text-sm sm:text-base text-[#F4F5FF] leading-relaxed break-words">
                  {item.message}
                </p>
              </GlassPanel>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
