import {
  isValidAdSenseClientId,
  type AdCompletionOutcome,
} from '../game/feedbackPolicy';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
    adConfig?: (config: Record<string, unknown>) => void;
    adBreak?: (placement: Record<string, unknown>) => void;
  }
}

export interface AdSenseRuntimeConfig {
  enabled: boolean;
  clientId: string | null;
  adChannel: string | null;
  testMode: boolean;
}

const ADSENSE_SCRIPT_ID = 'muted-google-adsense-sdk';
let loadedClientId: string | null = null;
let loadPromise: Promise<void> | null = null;

function ensureAdBreakStubs(): void {
  if (typeof window === 'undefined') return;
  window.adsbygoogle = window.adsbygoogle || [];
  if (typeof window.adConfig !== 'function') {
    window.adConfig = function adConfig(o: Record<string, unknown>) {
      window.adsbygoogle?.push(o);
    };
  }
  if (typeof window.adBreak !== 'function') {
    window.adBreak = function adBreak(o: Record<string, unknown>) {
      window.adsbygoogle?.push(o);
    };
  }
}

/**
 * Lazily loads the official Google AdSense H5 Games Ads SDK using the
 * public publisher client ID provided by the server. Never uses any secret key.
 */
export async function loadAdSenseSdk(config: AdSenseRuntimeConfig): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  if (!config.enabled || !isValidAdSenseClientId(config.clientId)) {
    return false;
  }
  const clientId = config.clientId!.trim();

  if (loadedClientId === clientId) {
    return true;
  }
  if (loadPromise) {
    await loadPromise;
    return loadedClientId === clientId;
  }

  ensureAdBreakStubs();

  loadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(ADSENSE_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      loadedClientId = clientId;
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.id = ADSENSE_SCRIPT_ID;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      clientId
    )}`;
    if (config.testMode) {
      script.setAttribute('data-adbreak-test', 'on');
    }
    if (config.adChannel) {
      script.setAttribute('data-ad-channel', config.adChannel);
    }

    const timeout = window.setTimeout(() => {
      reject(new Error('AdSense script timed out.'));
    }, 10000);

    script.onload = () => {
      window.clearTimeout(timeout);
      loadedClientId = clientId;
      try {
        window.adConfig?.({
          preloadAdBreaks: 'on',
          sound: 'on',
        });
      } catch {
        // AdSense adConfig may ignore calls before activation
      }
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error('Unable to load Google AdSense.'));
    };

    document.head.appendChild(script);
  });

  try {
    await loadPromise;
    return true;
  } catch {
    loadPromise = null;
    return false;
  }
}

export interface RewardedAdResult {
  outcome: AdCompletionOutcome;
  reason?: string;
}

/**
 * Triggers a Google AdSense H5 Games rewarded ad placement (`type: 'reward'`).
 * Resolves with `outcome: 'viewed'` ONLY when Google invokes `adViewed`.
 * Dismissals, no-fill, ad-blockers, and timeouts NEVER resolve as `'viewed'`.
 */
export async function showGoogleRewardedAd(
  config: AdSenseRuntimeConfig,
  options?: { signal?: AbortSignal }
): Promise<RewardedAdResult> {
  const ready = await loadAdSenseSdk(config);
  if (!ready || typeof window.adBreak !== 'function') {
    return {
      outcome: 'unavailable',
      reason: 'Google AdSense could not be loaded right now.',
    };
  }

  return new Promise<RewardedAdResult>((resolve) => {
    let settled = false;
    const finish = (result: RewardedAdResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimeout);
      options?.signal?.removeEventListener('abort', onAbort);
      resolve(result);
    };

    const onAbort = () => {
      finish({ outcome: 'dismissed', reason: 'You opted out before finishing the ad.' });
    };

    if (options?.signal?.aborted) {
      onAbort();
      return;
    }
    options?.signal?.addEventListener('abort', onAbort, { once: true });

    const safetyTimeout = window.setTimeout(() => {
      finish({
        outcome: 'unavailable',
        reason: 'The ad timed out before completing. Please try again later.',
      });
    }, 60000);

    try {
      window.adBreak?.({
        type: 'reward',
        name: 'muted-feedback-submit',
        beforeReward: (showAdFn: () => void) => {
          if (settled) return;
          try {
            showAdFn();
          } catch {
            finish({ outcome: 'error', reason: 'Unable to display the ad.' });
          }
        },
        adDismissed: () => {
          finish({
            outcome: 'dismissed',
            reason: 'Ad closed early — your feedback was not posted.',
          });
        },
        adViewed: () => {
          finish({ outcome: 'viewed' });
        },
        adBreakDone: (placementInfo?: { breakStatus?: string }) => {
          if (settled) return;
          const status = placementInfo?.breakStatus ?? 'other';
          if (status === 'dismissed') {
            finish({
              outcome: 'dismissed',
              reason: 'Ad closed early — your feedback was not posted.',
            });
            return;
          }
          if (status === 'viewed') {
            finish({ outcome: 'viewed' });
            return;
          }
          finish({
            outcome: 'unavailable',
            reason: 'No ad was available right now. Please try again shortly.',
          });
        },
      });
    } catch {
      finish({ outcome: 'error', reason: 'Ad playback encountered an unexpected error.' });
    }
  });
}
