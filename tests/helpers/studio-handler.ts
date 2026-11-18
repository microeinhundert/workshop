import { Duration, Effect, Option } from 'effect';

import type { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import type { Environment } from '@/app/r2-storage';
import { createApplication, type Overrides } from '@/app/worker';
import { POLL_CHECK_INTERVAL } from '@/features/generations/model/polling-policy';
import type { PreviewRenderer } from '@/features/results/model/ports';

import { testClock } from './clock.ts';
import type { Handler } from './transport.ts';

/**
 * Controllable clock for polling tests; sleeping advances or awaits test-owned time.
 */
export interface PollingClock {
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
}

/**
 * Port replacements a test may request instead of the deployed defaults.
 */
export interface HandlerOptions {
  readonly pollingClock?: PollingClock;
  readonly previewRenderer?: PreviewRenderer;
}

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = 'ab'.repeat(32);

/**
 * Sleeps on the test-owned polling clock once the pending work has settled, like a virtual clock that advances
 * only when nothing else can run. A timer interrupted before then, such as the deadline of a provider call that
 * already answered, never reaches the clock; deadlines longer than the polling interval never elapse at all.
 */
const pollingSleep = (clock: PollingClock) => {
  return (duration: Duration.Duration) => {
    if (Duration.isGreaterThan(duration, POLL_CHECK_INTERVAL)) {
      return Effect.never;
    }

    return Effect.callback<void>((resume) => {
      const timer = setTimeout(() => {
        resume(
          Effect.promise(async () => {
            await clock.sleep(Duration.toMillis(duration));
          }),
        );
      }, 0);

      return Effect.sync(() => {
        clearTimeout(timer);
      });
    });
  };
};

/**
 * Effect clock driven by a test-owned polling clock.
 */
const pollingTime = (clock: PollingClock) => {
  return testClock({ now: Effect.sync(clock.now), nowUnsafe: clock.now, sleep: pollingSleep(clock) });
};

/**
 * Reads the global `fetch` on every call, so a test's stub is used even after the application captured its client.
 */
const currentFetch: typeof globalThis.fetch = (input, init) => {
  return globalThis.fetch(input, init);
};

/**
 * Port overrides for the options a test set; outbound HTTP always goes through the test's current `fetch`.
 */
const createOverrides = (options: HandlerOptions): Overrides => {
  const clock = Option.map(Option.fromUndefinedOr(options.pollingClock), pollingTime);

  return { clock: Option.getOrUndefined(clock), fetch: currentFetch, previewRenderer: options.previewRenderer };
};

/**
 * The deployed application over a test bucket, with the requested port overrides.
 */
export const createHandler = (bucket: MemoryBucket, options: HandlerOptions): Handler => {
  const environment: Environment = { BUCKET: bucket, CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY };
  const application = createApplication(createOverrides(options));

  return (incoming) => {
    return application(incoming, environment);
  };
};
