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
  'const notFound = (root) => Failed.make({ reason: root }); const read = (root) => effect.pipe(Effect.catch(() => notFound(root)));',
  'const notFound = (root) => { const reason = describe(root); return new Failed({ reason }); }; effect.pipe(Effect.mapError(() => notFound(root)));',
  'const notFound = (root) => Effect.fail(Failed.make({ reason: root })); effect.pipe(Effect.catchTag("NotFound", () => notFound(root)));',
  'const notFound = (root) => Failed.make({ reason: root }); effect.pipe(Effect.catch(() => Effect.fail(notFound(root))));',
  'effect.pipe(Effect.catch(() => { if (isOptional) { return Effect.void; } else { return Failed.make({ reason }); } }));',
  'const refusal = () => { return Failed.make({ reason }); }; effect.pipe(Effect.mapError(refusal));',
  'const refusal = () => Failed.make({ reason }); Effect.tryPromise({ try: () => fetch(url), catch: refusal });',
  'effect.pipe(Effect.mapError(Function.constant(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchTags({ NotFound: Function.constant(Effect.fail(Failed.make({ reason }))) }));',
  'effect.pipe(Effect.mapError((_error) => Failed.make({ reason })));',
  'effect.pipe(Effect.mapError(({ message }) => Failed.make({ reason })));',
  'effect.pipe(Effect.catchReason("Refused", "NotFound", () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchReason("Refused", "NotFound", (cause) => Effect.fail(Failed.make({ cause })), () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchReasons("Refused", { NotFound: () => Effect.fail(Failed.make({ reason })) }));',
  'effect.pipe(Effect.catchReasons("Refused", { NotFound: (cause) => Effect.fail(Failed.make({ cause })) }, () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.matchEffect({ onFailure: () => Effect.fail(Failed.make({ reason })), onSuccess: Effect.succeed }));',
  'Effect.matchCauseEffect(effect, { onFailure: () => Effect.fail(Failed.make({ reason })), onSuccess: Effect.succeed });',
  'effect.pipe(Effect.catchCause(() => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catch(() => Effect.failSync(() => Failed.make({ reason }))));',
  'const refusal = () => Failed.make({ reason }); effect.pipe(Effect.catch(() => Effect.failSync(refusal)));',
  'function notFound(root) { return Failed.make({ reason: root }); } effect.pipe(Effect.catch(() => notFound(root)));',
  'effect.pipe(Effect.catchTag(["NotFound", "Refused"], () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchTag(["NoSuchElementError", "NotFound"], () => Effect.fail(Failed.make({ reason }))));',
  "import { Refused } from './refusal-failures.ts'; effect.pipe(Effect.catch(() => Refused.make({ reason })));",
  "import { PlatformError } from 'effect'; effect.pipe(Effect.catch(() => PlatformError.PlatformError.make({ reason })));",
  'effect.pipe(Effect.mapError(() => (isKnown ? known : Failed.make({ reason }))));',
  'effect.pipe(Effect.catch(() => Effect.fail(isKnown ? Known.make({ reason }) : Failed.make({ reason }))));',
  "effect.pipe(Effect.mapError(() => PlatformError.systemError({ _tag: 'NotFound', method: 'read', module: 'Site' })));",
  "effect.pipe(Effect.catch(() => Effect.fail(PlatformError.badArgument({ method: 'read', module: 'Site' }))));",
  "import { Report } from './report.ts'; effect.pipe(Effect.mapError(() => Report.make({ reason })));",
];

/**
 * Handlers that return an effect that fails with a new failure, one report each.
 */
const FAILING_HANDLERS = [
  'effect.pipe(Effect.catch(() => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catch(() => Effect.fail(new Failed({ reason }))));',
  'effect.pipe(Effect.catch(() => Effect.failSync(() => Failed.make({ reason }))));',
  'effect.pipe(Effect.catchTag("NotFound", () => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.catchTags({ NotFound: () => Effect.fail(Failed.make({ reason })) }));',
  'effect.pipe(Effect.catchCause(() => Effect.fail(Failed.make({ reason }))));',
  'effect.pipe(Effect.matchEffect({ onFailure: () => Effect.fail(Failed.make({ reason })), onSuccess: Effect.succeed }));',
  'const refuse = () => Effect.fail(Failed.make({ reason })); effect.pipe(Effect.catch(refuse));',
  'effect.pipe(Effect.catch(() => Effect.fail(Report.make({ reason }))));',
];

/**
 * Those handlers in a file, once for each way it may import `Effect`, with the imports of the names they build.
 */
const IMPORTED_HANDLERS = Array.cartesianWith(["import { Effect } from 'effect';", "import * as Effect from 'effect/Effect';"], FAILING_HANDLERS, (imported, code) => {
  return `${imported} import { Failed } from './refusal-failures.ts'; import { Report } from './report.ts'; ${code}`;
});

/**
 * The code that drops what `Result.try` caught in a match of its result, one report each.
 */
const DROPPED_THROWS = [
  'const folders = Result.match(Result.try(walk), { onFailure: () => { mark(); return [Option.none()]; }, onSuccess: foldersOf });',
  'const folders = Result.try(walk).pipe(Result.match({ onFailure: () => [], onSuccess: foldersOf }));',
  'const folders = pipe(walk, Result.try, Result.match({ onFailure: () => [], onSuccess: foldersOf }));',
  'const walked = Result.try(walk); const folders = Result.match(walked, { onFailure: () => [], onSuccess: foldersOf });',
  'const folders = Result.match(Result.try(walk), { onFailure: Function.constant([]), onSuccess: foldersOf });',
  'const folders = Result.match(Result.try(walk), { onFailure: (_thrown) => [], onSuccess: foldersOf });',
];

ruleTester.run('house/no-discarded-failure-cause', noDiscardedFailureCause, {
  invalid: [
    ...Array.map([...INVALID_CODE, ...IMPORTED_HANDLERS], (code) => {
      return {
        code,
        errors: [
          {
            messageId: 'discardedCause',
          },
        ],
      };
    }),
    ...Array.map(DROPPED_THROWS, (code) => {
      return {
        code,
        errors: [
          {
            messageId: 'droppedThrow',
          },
        ],
      };
    }),
    {
      code: 'const text = Result.match(Result.try(read), { onFailure: () => "", onSuccess: trimmed });',
      errors: [
        {
          message:
            'This handler does not read what it is given, so whatever `Result.try` caught is dropped, a bug’s throw included. Take the thrown value as a parameter and act on it: name it in what the handler returns, or answer only the error it expects. Where every throw means that there is no value, `Option.liftThrowable` says so.',
        },
      ],
      name: 'the message names the two ways out',
    },
  ],
  valid: [
    'effect.pipe(Effect.catchReason("Refused", "NotFound", (cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.catchReasons("Refused", { NotFound: () => Effect.succeed(0) }, (cause) => Effect.fail(Failed.make({ cause }))));',
    'effect.pipe(Effect.matchEffect({ onFailure: Effect.fail, onSuccess: () => Effect.fail(Failed.make({ reason })) }));',
    'effect.pipe(Effect.catchTags({ NotFound: ({ path }) => Effect.fail(Failed.make({ path })) }));',
    'effect.pipe(Effect.mapError(function (failure) { log(failure); return Failed.make({ reason }); }));',
    {
      code: 'effect.pipe(Effect.catch(() => { const failure = Failed.make({ reason }); return Effect.fail(failure); }));',
      name: 'a gap on purpose: a new failure held by a name before it is returned',
    },
    {
      code: 'effect.pipe(Effect.catch(() => Effect.failCause(Cause.fail(Failed.make({ reason })))));',
      name: 'a gap on purpose: a new failure written as a cause',
    },
    {
      code: 'effect.pipe(Effect.catch(Effect.fnUntraced(function* () { return yield* Failed.make({ reason }); })));',
      name: 'a gap on purpose: a handler that is a generator, whose body the rule does not read',
    },
    {
      code: 'effect.pipe(Effect.mapError(() => build(() => Failed.make({ reason }))));',
      name: 'a gap on purpose: a new failure built in a nested function',
    },
    {
      code: "import { notFound } from './failures.ts'; effect.pipe(Effect.catch(() => notFound(root)));",
      name: 'a gap on purpose: a new failure built by an imported function',
    },
    {
      code: 'effect.pipe(Effect.catchTag(["NoSuchElementError"], () => Effect.fail(Failed.make({ reason })))); effect.pipe(Effect.catchTag(["NoSuchElementError", "TimeoutError"], () => Effect.fail(Failed.make({ reason }))));',
      name: 'a list of tags of failures that carry nothing',
    },
    {
      code: "import { Effect, PubSub } from 'effect'; effect.pipe(Effect.catch(() => PubSub.make({ capacity: 2 })));",
      name: 'an effect of Effect made from an object, which is no failure',
    },
    {
      code: "import { Jobs } from './jobs.ts'; class Pool { static make(options) { return Effect.succeed(options); } } effect.pipe(Effect.catch(() => Jobs.make({ size }))); effect.pipe(Effect.catch(() => Pool.make({ size })));",
      name: 'an effect made from an object by what is no failure class of the file and no import of a module of failures',
    },
    'const folders = Result.match(Result.try(walk), { onFailure: (thrown) => failed(thrown), onSuccess: foldersOf });',
    'const folders = Result.match(requireFolders(walk), { onFailure: () => [], onSuccess: foldersOf });',
    'const read = Option.liftThrowable(walk);',
    'const folders = Result.match(Result.try(walk), { onFailure: failed, onSuccess: () => [] });',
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
    'const refusal = (cause) => Failed.make({ cause }); effect.pipe(Effect.mapError(refusal));',
    'effect.pipe(Effect.catch(Function.constant(Effect.succeed(0))));',
    'effect.pipe(Effect.catchTag("TimeoutError", Function.constant(Effect.fail(Failed.make({ reason })))));',
    'effect.pipe(Effect.mapError(() => Failed.make(reason)));',
    'effect.pipe(Effect.mapBoth({ onFailure: (cause) => Failed.make({ cause }), onSuccess: () => Done.make({ value }) }));',
    'effect.pipe(Effect.catchTags({ NotFound: (cause) => Effect.fail(Failed.make({ cause })) }));',
    'const notFound = (cause) => Failed.make({ cause }); effect.pipe(Effect.catch((cause) => notFound(cause)));',
    'const fallback = (root) => Effect.succeed(root); effect.pipe(Effect.catch(() => fallback(root)));',
    'const fallback = (root) => { if (root.isHome) { return Effect.succeed(root); } return Failed.make({ root }); }; effect.pipe(Effect.catch(() => fallback(root)));',
    'const absent = (root) => Failed.make({ root }); effect.pipe(Effect.catchTag("NoSuchElementError", () => absent(root)));',
    'effect.pipe(Effect.map(() => Done.make({ value })));',
    'effect.pipe(Effect.flatMap(() => Effect.fail(Failed.make({ reason }))));',
    "import { Effect } from './local'; effect.pipe(Effect.mapError(() => Failed.make({ reason })));",
  ],
});
