const loadedSrcs = new Set<string>();
const inFlightPreloads = new Map<string, Promise<void>>();
const retainedImages = new Map<string, HTMLImageElement>();

/**
 * Returns true once an image has finished downloading and decoding in this session.
 */
export function isImageReady(src?: string): boolean {
  return Boolean(src && loadedSrcs.has(src));
}

export function markImageReady(src?: string): void {
  if (src) {
    loadedSrcs.add(src);
  }
}

/**
 * Preloads and decodes an image into memory so it paints instantaneously and
 * uniformly with its paired frame when its page opens.
 */
export function preloadImage(
  src: string,
  priority: 'high' | 'low' | 'auto' = 'auto'
): Promise<void> {
  if (!src || loadedSrcs.has(src)) return Promise.resolve();
  const existing = inFlightPreloads.get(src);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if ('fetchPriority' in img) {
      (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = priority;
    }

    const finalize = () => {
      loadedSrcs.add(src);
      retainedImages.set(src, img);
      inFlightPreloads.delete(src);
      resolve();
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finalize, finalize);
      } else {
        finalize();
      }
    };
    img.onerror = () => {
      inFlightPreloads.delete(src);
      resolve();
    };
    img.src = src;
  });

  inFlightPreloads.set(src, promise);
  return promise;
}

export function preloadImages(
  srcs: (string | undefined)[],
  priority: 'high' | 'low' | 'auto' = 'auto'
): Promise<void[]> {
  const unique = [...new Set(srcs.filter((s): s is string => Boolean(s)))];
  return Promise.all(unique.map((src) => preloadImage(src, priority)));
}

/**
 * Schedules low-priority background preloading during browser idle time.
 */
export function scheduleIdlePreload(srcs: (string | undefined)[]): () => void {
  const filtered = srcs.filter((s): s is string => Boolean(s));
  if (filtered.length === 0) return () => {};

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    const idleId = window.requestIdleCallback(
      () => {
        void preloadImages(filtered, 'low');
      },
      { timeout: 1500 }
    );
    return () => window.cancelIdleCallback(idleId);
  }

  const timer = globalThis.setTimeout(() => {
    void preloadImages(filtered, 'low');
  }, 400);
  return () => globalThis.clearTimeout(timer);
}
