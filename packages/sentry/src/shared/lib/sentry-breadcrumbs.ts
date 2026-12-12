import { Array, Context, Effect, MutableRef, Option, pipe } from 'effect';

import type { SentryBreadcrumb } from '#src/shared/lib/sentry-event.ts';

/**
 * The breadcrumbs recorded so far, the oldest first; a logger writes it while it runs, outside any effect.
 */
/**
 * A breadcrumb as the program records it: without a timestamp it is stamped with the time it is recorded, as the
 * official SDK does.
 */
export type SentryBreadcrumbInput = Omit<SentryBreadcrumb, 'timestamp'> & {
  readonly timestamp?: number;
};

/**
 * The breadcrumbs recorded so far, oldest first.
 */
export type SentryBreadcrumbBuffer = MutableRef.MutableRef<readonly SentryBreadcrumb[]>;

/**
 * An empty buffer of breadcrumbs.
 */
export const makeBreadcrumbBuffer = (): SentryBreadcrumbBuffer => {
  return MutableRef.make<readonly SentryBreadcrumb[]>([]);
};

/**
 * The breadcrumbs of the isolation scope the running fiber is in, as the official SDK keeps one per request; outside
 * one, the client's own buffer holds them.
 */
export const CurrentIsolationBreadcrumbs = Context.Reference<Option.Option<SentryBreadcrumbBuffer>>('@microeinhundert/sentry/shared/lib/sentry-breadcrumbs/CurrentIsolationBreadcrumbs', {
  defaultValue: Option.none,
});

/**
 * Runs an effect in a scope of its own, whose breadcrumbs no other run sees: wrap each request in it.
 */
export const withIsolationScope = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.suspend(() => {
    return Effect.provideService(effect, CurrentIsolationBreadcrumbs, Option.some(makeBreadcrumbBuffer()));
  });
};

/**
 * Records a breadcrumb, keeping the latest `maxBreadcrumbs` of them.
 */
export const recordBreadcrumb = (buffer: SentryBreadcrumbBuffer, breadcrumb: SentryBreadcrumb, maxBreadcrumbs: number) => {
  MutableRef.update(buffer, (breadcrumbs) => {
    return pipe(breadcrumbs, Array.append(breadcrumb), Array.takeRight(maxBreadcrumbs));
  });
};
