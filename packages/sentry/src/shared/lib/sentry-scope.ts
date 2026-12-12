import { Context, Effect, Function, Option, type Schema, Struct } from 'effect';

import type { SentryLevel, SentryUser } from '#src/shared/lib/sentry-event.ts';

/**
 * An object of JSON values, as the extra data and the contexts of an event hold them.
 */
type JsonObject = (typeof Schema.JsonObject)['Type'];

/**
 * What every event captured in a region of a program carries: its tags, extra data, named contexts, user, level and
 * fingerprint, as the official SDK's current scope holds them.
 */
export interface SentryScope {
  readonly contexts: {
    readonly [name: string]: JsonObject;
  };
  readonly extra: JsonObject;
  readonly fingerprint: Option.Option<readonly string[]>;
  readonly level: Option.Option<SentryLevel>;
  readonly tags: {
    readonly [name: string]: string;
  };
  readonly user: Option.Option<SentryUser>;
}

/**
 * The scope outside every `with…` combinator.
 */
const EMPTY_SCOPE: SentryScope = {
  contexts: {},
  extra: {},
  fingerprint: Option.none(),
  level: Option.none(),
  tags: {},
  user: Option.none(),
};

/**
 * The scope of the running fiber, which a fiber it forks inherits.
 */
export const CurrentSentryScope = Context.Reference<SentryScope>('@microeinhundert/sentry/shared/lib/sentry-scope/CurrentSentryScope', {
  defaultValue: Function.constant(EMPTY_SCOPE),
});

/**
 * Runs an effect with the scope changed for it alone.
 */
const withScope = (update: (scope: SentryScope) => SentryScope) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.updateService(effect, CurrentSentryScope, update);
  };
};

/**
 * Adds tags to the events an effect captures, over any tag of the same name.
 */
export const withTags = (tags: { readonly [key: string]: string }) => {
  return withScope((scope) => {
    return {
      ...scope,
      tags: Struct.assign(scope.tags, tags),
    };
  });
};

/**
 * Adds extra data to the events an effect captures, over any entry of the same name.
 */
export const withExtra = (extra: JsonObject) => {
  return withScope((scope) => {
    return {
      ...scope,
      extra: Struct.assign(scope.extra, extra),
    };
  });
};

/**
 * Sets a named context of the events an effect captures.
 */
export const withContext = (name: string, context: JsonObject) => {
  return withScope((scope) => {
    return {
      ...scope,
      contexts: {
        ...scope.contexts,
        [name]: context,
      },
    };
  });
};

/**
 * Sets the user of the events an effect captures.
 */
export const withUser = (user: SentryUser) => {
  return withScope((scope) => {
    return {
      ...scope,
      user: Option.some(user),
    };
  });
};

/**
 * Sets the level of the events an effect captures, over the level each was captured with.
 */
export const withLevel = (level: SentryLevel) => {
  return withScope((scope) => {
    return {
      ...scope,
      level: Option.some(level),
    };
  });
};

/**
 * Sets the fingerprint Sentry groups the events an effect captures by.
 */
export const withFingerprint = (fingerprint: readonly string[]) => {
  return withScope((scope) => {
    return {
      ...scope,
      fingerprint: Option.some(fingerprint),
    };
  });
};
