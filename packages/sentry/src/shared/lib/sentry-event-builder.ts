import { Array, Function, Option, pipe, Struct, type Tracer } from 'effect';

import { nonEmptyField, optionalField } from '#src/shared/lib/optional-field.ts';
import type { OwnWords } from '#src/shared/lib/own-words.ts';
import type { SentryBreadcrumb, SentryEvent, SentryLevel } from '#src/shared/lib/sentry-event.ts';
import type { SentryEventId } from '#src/shared/lib/sentry-ids.ts';
import type { SentryScope } from '#src/shared/lib/sentry-scope.ts';
import { eventSdkOf, type SentrySdk } from '#src/shared/lib/sentry-sdk.ts';
import { traceContextOf } from '#src/shared/lib/sentry-trace-context.ts';

/**
 * What a capture describes: the exceptions or the message of the event, and the level it was captured at.
 */
export type SentryEventDraft = Partial<Pick<SentryEvent, 'exception' | 'message'>> & {
  readonly level: SentryLevel;
};

/**
 * What an event takes from the client: its id, when it was captured, in seconds, and who sent it from where.
 */
interface SentryEventBase {
  readonly environment: Option.Option<string>;
  readonly eventId: SentryEventId;
  readonly release: Option.Option<string>;
  readonly sdk: SentrySdk;
  readonly serverName: Option.Option<string>;
  readonly tags: OwnWords;
  readonly timestamp: number;
}

/**
 * What an event takes from the fiber that captured it: the breadcrumbs recorded before it, its scope, the span it ran
 * in and its string log annotations, as tags.
 */
interface SentryEventSurroundings {
  readonly breadcrumbs: readonly SentryBreadcrumb[];
  readonly scope: SentryScope;
  readonly span: Option.Option<Tracer.AnySpan>;
  readonly tags: {
    readonly [key: string]: string;
  };
}

/**
 * The breadcrumbs of an event, when there are any.
 */
const breadcrumbsOf = (breadcrumbs: readonly SentryBreadcrumb[]) => {
  return pipe(
    Option.some(breadcrumbs),
    Option.filter(Array.isReadonlyArrayNonEmpty),
    Option.map((values) => {
      return {
        values,
      };
    }),
  );
};

/**
 * An error or message event: the draft with the client's fields, the string log annotations and the scope's tags as
 * tags (the scope's winning over them, and the client's over both), the scope's extra data, contexts, user, level and
 * fingerprint, the breadcrumbs, and the trace context of the span it was captured in.
 */
export const buildEvent = (draft: SentryEventDraft, base: SentryEventBase, surroundings: SentryEventSurroundings): SentryEvent => {
  const { scope } = surroundings;

  const contexts = Struct.assign(scope.contexts, optionalField('trace', Option.map(surroundings.span, traceContextOf)));

  return {
    ...draft,
    ...optionalField('environment', base.environment),
    ...optionalField('release', base.release),
    ...optionalField('serverName', base.serverName),
    ...optionalField('user', scope.user),
    ...optionalField('fingerprint', scope.fingerprint),
    ...nonEmptyField('tags', pipe(surroundings.tags, Struct.assign(scope.tags), Struct.assign(base.tags))),
    ...nonEmptyField('extra', scope.extra),
    ...nonEmptyField('contexts', contexts),
    ...optionalField('breadcrumbs', breadcrumbsOf(surroundings.breadcrumbs)),
    eventId: base.eventId,
    level: Option.getOrElse(scope.level, Function.constant(draft.level)),
    platform: 'javascript',
    sdk: eventSdkOf(base.sdk),
    timestamp: base.timestamp,
  };
};
