import { Clock, Duration, Effect, Option, String } from 'effect';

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
  readonly sleep: (ms: number) => Effect.Effect<void>;
}

/**
 * Port replacements a test may request instead of the deployed defaults.
 */
export interface HandlerOptions {
  readonly pollingClock?: PollingClock;
  readonly previewRenderer?: PreviewRenderer;
  readonly random?: Overrides['random'];
}

/**
 * Credential encryption key of the fixture environment.
 */
const ENCRYPTION_KEY = String.repeat(32)('ab');

/**
 * Waits on the real clock until the pending work has settled, as a timer callback runs only after every
 * already scheduled continuation.
 */
const SETTLED = Clock.Clock.defaultValue().sleep(Duration.millis(1));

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

    return Effect.andThen(SETTLED, () => {
      return clock.sleep(Duration.toMillis(duration));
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
 * Port overrides for the options a test set; outbound HTTP always goes through the test's `fetch` stub.
 */
const createOverrides = (fetch: typeof globalThis.fetch, options: HandlerOptions): Overrides => {
  const clock = Option.map(Option.fromUndefinedOr(options.pollingClock), pollingTime);

  return { clock: Option.getOrUndefined(clock), fetch, previewRenderer: options.previewRenderer, random: options.random };
};

/**
 * The deployed application over a test bucket and `fetch` stub, with the requested port overrides.
 */
export const createHandler = (bucket: MemoryBucket, fetch: typeof globalThis.fetch, options: HandlerOptions): Handler => {
  const environment: Environment = { BUCKET: bucket, CREDENTIAL_ENCRYPTION_KEY: ENCRYPTION_KEY };
  const application = createApplication(createOverrides(fetch, options));

  return (incoming) => {
    return application(incoming, environment);
  };
};
