import { beforeEach } from 'vitest';

/**
 * Must not import project modules here: config.ts snapshots the environment at
 * import time, and the adapter test needs to set provider env vars first.
 */
beforeEach(async () => {
  const { resetRateLimiters } = await import('../routes/api.ts');
  resetRateLimiters();
});
