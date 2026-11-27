// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { Deferred, Effect, Exit, Fiber, MutableRef } from 'effect';

import { watchPageLifecycle } from '#src/app/ui/page-lifecycle.ts';

/**
 * The `pageshow` event of a page, restored from the back-forward cache or loaded afresh; happy-dom has no
 * `PageTransitionEvent`, so this one carries `persisted` itself.
 */
class PageShowEvent extends Event {
  readonly persisted: boolean;

  /**
   * A `pageshow` event, restored from the back-forward cache when `persisted`.
   */
  constructor(persisted: boolean) {
    super('pageshow');
    this.persisted = persisted;
  }
}

/**
 * A running app standing in for the hydrated Studio: it holds its root until it is interrupted, and records whether
 * the root was released.
 */
const runningApp = Effect.gen(function* () {
  const released = MutableRef.make(false);
  const started = yield* Deferred.make<void>();

  const root = Effect.acquireRelease(Deferred.succeed(started, undefined), () => {
    return Effect.sync(() => {
      MutableRef.set(released, true);
    });
  });

  const app = yield* root.pipe(Effect.andThen(Effect.never), Effect.scoped, Effect.forkScoped);
  yield* Deferred.await(started);

  return {
    app,
    released,
  };
});

/**
 * A reload that records how often it was called.
 */
const countedReload = () => {
  const reloads = MutableRef.make(0);

  return {
    reload: () => {
      MutableRef.increment(reloads);
    },
    reloads,
  };
};

describe('page lifecycle', () => {
  it.effect('interrupts the app as the page is left, which releases its root', () => {
    return Effect.gen(function* () {
      const { app, released } = yield* runningApp;
      watchPageLifecycle(app, countedReload().reload);

      globalThis.dispatchEvent(new Event('pagehide'));

      const exit = yield* Fiber.await(app);
      assert.isTrue(Exit.hasInterrupts(exit));
      assert.isTrue(MutableRef.get(released));
    });
  });

  it.effect('reloads a page the back-forward cache restores', () => {
    return Effect.gen(function* () {
      const { app } = yield* runningApp;
      const { reload, reloads } = countedReload();
      watchPageLifecycle(app, reload);

      globalThis.dispatchEvent(new PageShowEvent(true));

      assert.strictEqual(MutableRef.get(reloads), 1);
    });
  });

  it.effect('keeps a freshly loaded page as it is', () => {
    return Effect.gen(function* () {
      const { app } = yield* runningApp;
      const { reload, reloads } = countedReload();
      watchPageLifecycle(app, reload);

      globalThis.dispatchEvent(new PageShowEvent(false));

      assert.strictEqual(MutableRef.get(reloads), 0);
    });
  });
});
