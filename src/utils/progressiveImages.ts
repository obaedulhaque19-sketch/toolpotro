type ImageEntry = {
  id: number;
  src: string;
  referrerPolicy?: ReferrerPolicy;
  visible: boolean;
  boosted: boolean;
  triggered: boolean;
  onReady: () => void;
};

type IdleCallbackHandle = number;
type RequestIdleFn = (cb: () => void, opts?: { timeout: number }) => IdleCallbackHandle;
type CancelIdleFn = (handle: IdleCallbackHandle) => void;

const loadedUrls = new Set<string>();
const failedUrls = new Set<string>();
const entries = new Map<number, ImageEntry>();
const activeVisibleLoads = new Set<number>();

let nextId = 1;
let backgroundPreloadInFlight: string | null = null;
let idleHandle: number | null = null;
let isTimeoutHandle = false;

function cancelScheduledBackground(): void {
  if (idleHandle === null) return;
  const win = window as Window & { cancelIdleCallback?: CancelIdleFn };
  if (!isTimeoutHandle && typeof win.cancelIdleCallback === 'function') {
    win.cancelIdleCallback(idleHandle);
  } else {
    window.clearTimeout(idleHandle);
  }
  idleHandle = null;
}

function scheduleBackgroundStep(delayMs = 160): void {
  if (typeof window === 'undefined') return;
  if (backgroundPreloadInFlight !== null) return;
  if (activeVisibleLoads.size > 0) return;
  if (idleHandle !== null) return;

  const hasPendingOffscreen = Array.from(entries.values()).some(
    (entry) => !entry.triggered && !loadedUrls.has(entry.src) && !failedUrls.has(entry.src)
  );
  if (!hasPendingOffscreen) return;

  const run = () => {
    idleHandle = null;
    if (backgroundPreloadInFlight !== null || activeVisibleLoads.size > 0) return;

    const nextEntry = Array.from(entries.values()).find(
      (entry) => !entry.triggered && !loadedUrls.has(entry.src) && !failedUrls.has(entry.src)
    );
    if (!nextEntry) return;

    const targetSrc = nextEntry.src;
    backgroundPreloadInFlight = targetSrc;

    const img = new Image();
    img.decoding = 'async';
    if (nextEntry.referrerPolicy) {
      img.referrerPolicy = nextEntry.referrerPolicy;
    }

    const finalize = (succeeded: boolean) => {
      if (backgroundPreloadInFlight === targetSrc) {
        backgroundPreloadInFlight = null;
      }
      if (succeeded) {
        loadedUrls.add(targetSrc);
      } else {
        failedUrls.add(targetSrc);
      }

      entries.forEach((entry) => {
        if (entry.src === targetSrc && !entry.triggered) {
          entry.triggered = true;
          entry.onReady();
        }
      });

      scheduleBackgroundStep(140);
    };

    img.onload = () => finalize(true);
    img.onerror = () => finalize(false);
    img.src = targetSrc;
  };

  const win = window as Window & { requestIdleCallback?: RequestIdleFn };
  if (typeof win.requestIdleCallback === 'function') {
    isTimeoutHandle = false;
    idleHandle = win.requestIdleCallback(run, { timeout: Math.max(delayMs, 450) });
  } else {
    isTimeoutHandle = true;
    idleHandle = window.setTimeout(run, delayMs);
  }
}

export function isImageAlreadyLoaded(src: string): boolean {
  return loadedUrls.has(src);
}

export function markImageLoaded(id: number, src: string): void {
  if (src) loadedUrls.add(src);
  activeVisibleLoads.delete(id);
  scheduleBackgroundStep(120);
}

export function markImageFailed(id: number, src: string): void {
  if (src) failedUrls.add(src);
  activeVisibleLoads.delete(id);
  scheduleBackgroundStep(120);
}

export function registerSmartImage(
  src: string,
  referrerPolicy: ReferrerPolicy | undefined,
  onReady: () => void
): number {
  const id = nextId++;
  const alreadyReady = loadedUrls.has(src) || failedUrls.has(src);
  const entry: ImageEntry = {
    id,
    src,
    referrerPolicy,
    visible: false,
    boosted: false,
    triggered: alreadyReady,
    onReady,
  };
  entries.set(id, entry);

  if (alreadyReady) {
    onReady();
  } else {
    scheduleBackgroundStep(260);
  }
  return id;
}

export function markSmartImageVisible(id: number): void {
  const entry = entries.get(id);
  if (!entry) return;
  entry.visible = true;

  if (!entry.triggered) {
    entry.triggered = true;
    if (!loadedUrls.has(entry.src) && !failedUrls.has(entry.src)) {
      cancelScheduledBackground();
      activeVisibleLoads.add(id);
    }
    entry.onReady();
  }
}

export function prioritizeImageUrls(urls: string[]): void {
  const urlSet = new Set(urls.filter(Boolean));
  if (urlSet.size === 0) return;

  let promotedAny = false;
  entries.forEach((entry) => {
    if (!urlSet.has(entry.src)) return;
    entry.boosted = true;
    if (!entry.triggered) {
      entry.triggered = true;
      if (!loadedUrls.has(entry.src) && !failedUrls.has(entry.src)) {
        activeVisibleLoads.add(entry.id);
        promotedAny = true;
      }
      entry.onReady();
    }
  });

  if (promotedAny) {
    cancelScheduledBackground();
  }
}

export function unregisterSmartImage(id: number): void {
  entries.delete(id);
  activeVisibleLoads.delete(id);
  scheduleBackgroundStep(120);
}
