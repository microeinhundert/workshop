import { Effect } from 'effect';

import type { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import worker, { createApplication, type Environment, type Overrides } from '@/app/worker';
import type { PreviewRenderer } from '@/features/results/model/ports';
import type { TimeSource } from '@/shared/model/ports';

import type { Handler } from './transport.ts';

/**
 * Controllable clock for polling tests; sleeping advances or awaits test-owned time.
 */
export interface PollingClock {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

/**
 * Port replacements a test may request instead of the deployed defaults.
 */
export interface HandlerOptions {
  pollingClock?: PollingClock;
  previewRenderer?: PreviewRenderer;
}

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = 'ab'.repeat(32);

/**
 * Time port driven by a test-owned polling clock.
 */
const pollingTime = (clock: PollingClock): TimeSource => {
  return {
    millis: Effect.sync(() => {
      return clock.now();
    }),
    sleep: (ms) => {
      return Effect.promise(async () => {
        await clock.sleep(ms);
      });
    },
    timestamp: Effect.sync(() => {
      return new Date().toISOString();
    }),
  };
};

/**
 * Port overrides for the options a test set.
 */
const createOverrides = (options: HandlerOptions): Overrides => {
  const overrides: Overrides = {};

  if (options.pollingClock !== undefined) {
    overrides.time = pollingTime(options.pollingClock);
  }

  if (options.previewRenderer !== undefined) {
    overrides.previewRenderer = options.previewRenderer;
  }

  return overrides;
};

/**
 * The deployed Worker handler over a test bucket, or an application with the requested port overrides.
 */
export const createHandler = (bucket: MemoryBucket, options: HandlerOptions): Handler => {
  const environment: Environment = { BUCKET: bucket.asR2Bucket(), CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY };

  if (options.pollingClock !== undefined || options.previewRenderer !== undefined) {
    return createApplication(environment, createOverrides(options));
  }

  return async (incoming) => {
    return await worker.fetch(incoming, environment);
  };
};
