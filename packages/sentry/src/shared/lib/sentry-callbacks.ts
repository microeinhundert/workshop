import { Effect, Option } from 'effect';

import { SENTRY_INTERNAL_ANNOTATION } from '#src/shared/lib/sentry-internal.ts';
import type { ResolvedSentryOptions } from '#src/shared/lib/sentry-options.ts';

/**
 * Logs that a callback of the program threw, naming the callback and never what it was given, marked so the package's
 * own logger does not send it on.
 */
export const logCallbackThrew = (callback: string) => {
  return Effect.logWarning('sentry_callback_threw').pipe(
    Effect.annotateLogs({
      callback,
      [SENTRY_INTERNAL_ANNOTATION]: true,
    }),
  );
};

/**
 * A callback that answers what it gave back, or the fallback when it throws, after telling which callback threw.
 */
const guarded = <Input extends readonly unknown[], Output>(callback: (...input: Input) => Output, fallback: Output, onThrow: () => void) => {
  const lifted = Option.liftThrowable(callback);

  return (...input: Input): Output => {
    return Option.getOrElse(lifted(...input), () => {
      onThrow();

      return fallback;
    });
  };
};

/**
 * The options with every callback of the program guarded, so that one that throws never fails a capture: a
 * `before*` callback that throws drops what it was given, a `tracesSampler` that throws samples nothing, and
 * `onThrow` is told which one threw, never what it was given.
 */
export const guardCallbacks = (options: ResolvedSentryOptions, onThrow: (callback: string) => void): ResolvedSentryOptions => {
  return {
    ...options,
    beforeBreadcrumb: guarded(options.beforeBreadcrumb, Option.none(), () => {
      onThrow('before_breadcrumb');
    }),
    beforeSend: guarded(options.beforeSend, Option.none(), () => {
      onThrow('before_send');
    }),
    beforeSendLog: guarded(options.beforeSendLog, Option.none(), () => {
      onThrow('before_send_log');
    }),
    beforeSendTransaction: guarded(options.beforeSendTransaction, Option.none(), () => {
      onThrow('before_send_transaction');
    }),
    tracesSampler: guarded(options.tracesSampler, 0, () => {
      onThrow('traces_sampler');
    }),
  };
};
