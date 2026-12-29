import { Array, Context, Effect, MutableRef, Option, pipe } from 'effect';

import type { SentryBreadcrumb } from '#src/shared/lib/sentry-event.ts';
import type { SentryTraceId } from '#src/shared/lib/sentry-ids.ts';

/**
 * A breadcrumb as the program records it: without a timestamp it is
 * stamped with the time it is recorded, as the official SDK does.
 */
export type SentryBreadcrumbInput = Omit<SentryBreadcrumb, 'timestamp'> & {
  readonly timestamp?: number;
};

/**
 * What one client recorded so far, oldest first. The client is named by the trace it sends
 * its own logs in, which no other client shares, so another client reads none of it.
 */
interface RecordedBreadcrumbs {
  readonly breadcrumbs: readonly SentryBreadcrumb[];
  readonly client: Option.Option<SentryTraceId>;
}

/**
 * A buffer of the breadcrumbs of one client at a time.
 */
export type SentryBreadcrumbBuffer = MutableRef.MutableRef<RecordedBreadcrumbs>;

/**
 * An empty buffer of breadcrumbs.
 */
export const makeBreadcrumbBuffer = (): SentryBreadcrumbBuffer => {
  return MutableRef.make<RecordedBreadcrumbs>({
    breadcrumbs: [],
    client: Option.none(),
  });
};

/**
 * The breadcrumbs a client recorded into a buffer, oldest first; none of another client's.
 */
export const breadcrumbsIn = (buffer: SentryBreadcrumbBuffer, client: SentryTraceId) => {
  const recorded = MutableRef.get(buffer);

  if (Option.contains(recorded.client, client)) {
    return recorded.breadcrumbs;
  }

  return [];
};

/**
 * The breadcrumbs of the isolation scope the running fiber is in, as the official
 * SDK keeps one per request; outside one, the client's own buffer holds them.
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
 * Who records a breadcrumb, and how many it keeps.
 */
interface BreadcrumbRecorder {
  readonly client: SentryTraceId;
  readonly maxBreadcrumbs: number;
}

/**
 * Records a breadcrumb of a client, keeping the latest `maxBreadcrumbs` of its own and none of another client's.
 */
export const recordBreadcrumb = (buffer: SentryBreadcrumbBuffer, breadcrumb: SentryBreadcrumb, { client, maxBreadcrumbs }: BreadcrumbRecorder) => {
  MutableRef.set(buffer, {
    breadcrumbs: pipe(breadcrumbsIn(buffer, client), Array.append(breadcrumb), Array.takeRight(maxBreadcrumbs)),
    client: Option.some(client),
  });
};
