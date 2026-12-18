/**
 * Autoplay-safe playback for remote room media.
 *
 * Browsers and Android WebViews block unmuted playback that was not started
 * by a user gesture. Remote streams arrive asynchronously, so `autoPlay`
 * alone is not enough: when `play()` rejects with NotAllowedError the element
 * is queued here and retried on the next pointer/click/tap/key gesture (or
 * when the room's "Tap to enable audio" button is pressed).
 */
const pending = new Set<HTMLMediaElement>();
const listeners = new Set<(count: number) => void>();

function notify(): void {
  const count = pending.size;
  listeners.forEach((cb) => cb(count));
}

function isAutoplayBlock(err: unknown): boolean {
  const name =
    err instanceof DOMException
      ? err.name
      : (err as { name?: string } | null | undefined)?.name;
  return name === 'NotAllowedError';
}

/** Try to play an unmuted media element, queueing it when autoplay is blocked. */
export function attemptMediaPlay(el: HTMLMediaElement | null | undefined): void {
  if (!el || el.muted) return;
  const result = el.play();
  if (!result || typeof result.catch !== 'function') return;
  result
    .then(() => {
      if (pending.delete(el)) notify();
    })
    .catch((err: unknown) => {
      if (isAutoplayBlock(err)) {
        pending.add(el);
        notify();
      }
    });
}

/** Retry every queued element. Must be called from a user gesture to succeed. */
export function retryPendingAudio(): void {
  pending.forEach((el) => {
    if (!el.isConnected) {
      pending.delete(el);
      return;
    }
    el.play()
      .then(() => {
        pending.delete(el);
      })
      .catch(() => {
        /* still blocked — keep it queued */
      });
  });
  notify();
}

/** Blocked elements are stale once their component unmounts. */
export function releaseMediaElement(el: HTMLMediaElement | null | undefined): void {
  if (el && pending.delete(el)) notify();
}

let gestureBound = false;

function bindGestureRetry(): void {
  if (gestureBound || typeof document === 'undefined') return;
  gestureBound = true;
  const handler = () => retryPendingAudio();
  ['pointerdown', 'click', 'touchstart', 'keydown'].forEach((name) =>
    document.addEventListener(name, handler, true)
  );
}

/** Subscribe to the number of elements waiting for a gesture to start. */
export function subscribeAudioBlocked(cb: (count: number) => void): () => void {
  bindGestureRetry();
  listeners.add(cb);
  cb(pending.size);
  return () => {
    listeners.delete(cb);
  };
}
