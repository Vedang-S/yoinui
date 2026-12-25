import { createElement, lazy } from 'react';

function runWithTimeout(importer, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(`Sheet took too long to load (${timeoutMs}ms).`));
    }, timeoutMs);

    Promise.resolve()
      .then(() => importer())
      .then(
        (value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(err);
        },
      );
  });
}

function waitMs(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Loads a dynamic module importer with timeout protection and linear-backoff
 * retries so stalled or transient chunk failures never hang Suspense forever.
 */
export async function loadWithRetry(
  importer,
  { retries = 2, retryDelayMs = 350, timeoutMs = 8000 } = {},
) {
  let lastError = null;
  const maxAttempts = Math.max(0, Math.floor(retries)) + 1;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await runWithTimeout(importer, timeoutMs);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts - 1 && retryDelayMs > 0) {
        await waitMs(retryDelayMs * (attempt + 1));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Could not load this sheet right now.');
}

/**
 * Wraps `React.lazy` with timeout + retry semantics, a `.reset()` method to
 * discard a cached rejected promise, and a quiet `.preload()` warmer.
 */
export function createRetryableLazy(importer, options) {
  let currentLazy = lazy(() => loadWithRetry(importer, options));
  let preloadPromise = null;

  function RetryableLazyComponent(props) {
    return createElement(currentLazy, props);
  }

  RetryableLazyComponent.reset = () => {
    preloadPromise = null;
    currentLazy = lazy(() => loadWithRetry(importer, options));
  };

  RetryableLazyComponent.preload = () => {
    if (!preloadPromise) {
      preloadPromise = loadWithRetry(importer, {
        retries: 0,
        timeoutMs: options?.timeoutMs ?? 8000,
      }).catch(() => {
        preloadPromise = null;
      });
    }
    return preloadPromise;
  };

  return RetryableLazyComponent;
}
