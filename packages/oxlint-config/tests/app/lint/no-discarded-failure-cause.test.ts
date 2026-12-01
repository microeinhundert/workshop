import { Array } from 'effect';

import { noDiscardedFailureCause } from '#src/app/lint/no-discarded-failure-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The code the rule rejects, one report each.
 */
const INVALID_CODE = [
  'effect.pipe(Effect.mapError(() => Failed.make({ reason })));',
  'effect.pipe(Effect.mapError(() => new Failed({ reason })));',
  'effect.pipe(Effect.mapError(function () { return Failed.make({ reason }); }));',
  'effect.pipe(Effect.mapError(() => { return Failed.make({ reason }); }));',
  'effect.pipe(Effect.catch(() => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchTag("NotFound", () => Effect.fail(new Failed({ reason }))));',
  'effect.pipe(Effect.catchTags({ NotFound: () => Effect.fail(Failed.make({ reason })) }));',
  'effect.pipe(Effect.mapBoth({ onFailure: () => Failed.make({ reason }), onSuccess: (value) => value }));',
  'Effect.mapError(effect, () => Failed.make({ reason }));',
  'effect.pipe(Effect.catchEager(() => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchIf(isNotFound, () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchFilter(filter, () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.mapErrorEager(() => Failed.make({ reason })));',
  'stream.pipe(Stream.mapError(() => Failed.make({ reason })));',
  'effect.pipe(Effect.catchTag("NotFound", () => Effect.fail(Failed.make({ reason }))));',
  'Effect.fromNullishOr(value).pipe(Effect.orElseSucceed(() => 1), Effect.mapError(() => Failed.make({ reason })));',
  'option.pipe(Effect.fromOption, Effect.orElseSucceed(() => 1), Effect.mapError(() => Failed.make({ reason })));',
  'option.pipe(Effect.mapError(() => Failed.make({ reason })), Effect.fromOption);',
  'pipe(option, Effect.fromOption, Effect.flatMap(load), Effect.mapError(() => Failed.make({ reason })));',
  "import { Effect as Fx } from 'effect'; effect.pipe(Fx.mapError(() => Failed.make({ reason })));",
  'Effect.tryPromise({ try: () => fetch(url), catch: () => Failed.make({ reason }) });',
  'Effect.try({ try: () => parse(text), catch: () => new Failed({ reason }) });',
  'Effect.tryPromise({ try: () => fetch(url), catch: function () { return Failed.make({ reason }); } });',
  'Result.try({ try: () => parse(text), catch: () => Failed.make({ reason }) });',
  'Stream.fromReadableStream({ evaluate: () => body, onError: () => Failed.make({ reason }) });',
  'Stream.fromAsyncIterable(iterable, () => new Failed({ reason }));',
];

ruleTester.run('no-discarded-failure-cause', noDiscardedFailureCause, {
  invalid: Array.map(INVALID_CODE, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'discardedCause',
        },
      ],
    };
  }),
  valid: [
    'Effect.tryPromise({ try: () => fetch(url), catch: (cause) => Failed.make({ cause }) });',
    'Effect.try({ try: () => parse(text), catch: (cause) => new Failed({ cause }) });',
    'Effect.tryPromise({ try: () => fetch(url), catch: () => failure });',
    'Result.try({ try: () => parse(text), catch: (cause) => Failed.make({ cause }) });',
    'Result.try({ try: () => Failed.make({ reason }), catch: (cause) => Failed.make({ cause }) });',
    'Stream.fromReadableStream({ evaluate: () => body, onError: (cause) => Failed.make({ cause }) });',
    'Stream.fromReadableStream({ evaluate: () => Failed.make({ reason }), onError: (cause) => Failed.make({ cause }) });',
    'Stream.fromAsyncIterable(iterable, (cause) => Failed.make({ cause }));',
    'Effect.tryPromise({ try: () => Failed.make({ reason }), catch: (cause) => Failed.make({ cause }) });',
    'effect.pipe(Effect.catchTag("NoSuchElementError", () => Effect.fail(Failed.make({ reason }))));',
    'effect.pipe(Effect.catchTag("TimeoutError", () => Effect.fail(Failed.make({ reason }))));',
    'Effect.catchTag(effect, "TimeoutError", () => Effect.fail(Failed.make({ reason })));',
    'effect.pipe(Effect.catchTags({ NoSuchElementError: () => Effect.fail(Failed.make({ reason })), TimeoutError: () => Effect.fail(Failed.make({ reason })) }));',
    'Effect.fromNullishOr(value).pipe(Effect.mapError(() => Failed.make({ reason })));',
    'Effect.fromNullOr(value).pipe(Effect.mapError(() => Failed.make({ reason })));',
    'Effect.fromUndefinedOr(value).pipe(Effect.mapError(() => Failed.make({ reason })));',
    'Effect.fromOption(option).pipe(Effect.mapError(() => Failed.make({ reason })));',
    'option.pipe(Effect.fromOption, Effect.mapError(() => Failed.make({ reason })));',
    'value.pipe(Effect.fromNullishOr, Effect.mapErrorEager(() => Failed.make({ reason })));',
    'pipe(option, Effect.fromOption, Effect.mapError(() => Failed.make({ reason })));',
    'pipe(Effect.fromOption(option), Effect.mapError(() => Failed.make({ reason })));',
    "import { Effect as Fx, pipe as flow } from 'effect'; flow(option, Fx.fromOption, Fx.mapError(() => Failed.make({ reason })));",
    'Effect.mapError(Effect.fromNullishOr(value), () => Failed.make({ reason }));',
    'Effect.fromNullishOr(value).pipe(Effect.mapErrorEager(() => Failed.make({ reason })));',
    'effect.pipe(Effect.catchEager((cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.catchIf(isNotFound, (cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.catchFilter(filter, (cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.mapErrorEager((cause) => Failed.make({ cause })));',
    'stream.pipe(Stream.mapError((cause) => Failed.make({ cause })));',
    'effect.pipe(Effect.mapError((cause) => Failed.make({ cause })));',
    'effect.pipe(Effect.mapError((cause) => new Failed({ cause })));',
    'effect.pipe(Effect.catch((cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.catchTag("NotFound", () => Effect.succeed(Fallback.make({ value }))));',
    'effect.pipe(Effect.catch(() => Effect.succeed(Option.none())));',
    'effect.pipe(Effect.mapError(() => failure));',
    'effect.pipe(Effect.mapError(() => Failed.make(reason)));',
    'effect.pipe(Effect.mapError(() => build(() => Failed.make({ reason }))));',
    'effect.pipe(Effect.mapBoth({ onFailure: (cause) => Failed.make({ cause }), onSuccess: () => Done.make({ value }) }));',
    'effect.pipe(Effect.catchTags({ NotFound: (cause) => Effect.fail(Failed.make({ cause })) }));',
    'effect.pipe(Effect.map(() => Done.make({ value })));',
    'effect.pipe(Effect.flatMap(() => Effect.fail(Failed.make({ reason }))));',
    "import { Effect } from './local'; effect.pipe(Effect.mapError(() => Failed.make({ reason })));",
  ],
});
