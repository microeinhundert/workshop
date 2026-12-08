import { preferFromOptionOnNone } from '#src/app/lint/prefer-from-option-on-none.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'fromOptionOnNone',
};

/**
 * The diagnostic each rejected `Option.match` reports.
 */
const MATCH_ERROR = {
  messageId: 'fromOptionOverMatch',
};

ruleTester.run('house/prefer-from-option-on-none', preferFromOptionOnNone, {
  invalid: [
    {
      code: 'const found = Effect.fromOption(option).pipe(Effect.mapError(() => Missing.make({ name })));',
      errors: [ERROR],
      name: 'the pipe method of a converted option',
    },
    {
      code: 'const found = Effect.mapError(Effect.fromOption(option), () => Missing.make({ name }));',
      errors: [ERROR],
      name: 'the data-first map of a converted option',
    },
    {
      code: 'const found = pipe(Effect.fromOption(option), Effect.mapError(() => Missing.make({ name })));',
      errors: [ERROR],
      name: 'the pipe function starting from a converted option',
    },
    {
      code: 'const found = option.pipe(Effect.fromOption, Effect.mapError(() => Missing.make({ name })), Effect.flatMap(read));',
      errors: [ERROR],
      name: 'a pipe step converting the option, then mapping its failure',
    },
    {
      code: 'const found = Effect.fromOption(option).pipe(Effect.mapErrorEager(() => missing));',
      errors: [ERROR],
      name: 'the eager map',
    },
    {
      code: "import { Effect as Fx, pipe as flow } from 'effect'; const found = flow(option, Fx.fromOption, Fx.mapError(function () { return missing; }));",
      errors: [ERROR],
      name: 'aliased imports with a function expression',
    },
    {
      code: 'const found = Option.match(option, { onNone: () => Effect.fail(Missing.make({ name })), onSome: Effect.succeed });',
      errors: [MATCH_ERROR],
      name: 'a data-first match that fails on none and succeeds with the value',
    },
    {
      code: 'const found = option.pipe(Option.match({ onNone: () => { return Effect.fail(missing); }, onSome: (value) => { return Effect.succeed(value); } }));',
      errors: [MATCH_ERROR],
      name: 'a data-last match with block bodies',
    },
    {
      code: "import { Effect as Fx, Option as O } from 'effect'; const found = O.match(option, { onNone: function () { return Fx.fail(missing); }, onSome: (value) => Fx.succeed(value) });",
      errors: [MATCH_ERROR],
      name: 'a match under aliased imports with a function expression',
    },
  ],
  valid: [
    // A mapping by name or by a call may read the `NoSuchElementError`, which `Effect.fromOption`'s failure never gets.
    'const found = Effect.fromOption(option).pipe(Effect.mapErrorEager(missing));',
    "import { Effect as Fx, pipe as flow } from 'effect'; const found = flow(option, Fx.fromOption, Fx.mapError(missing));",
    'const found = Effect.mapError(Effect.fromOption(option), failure);',
    "const found = option.pipe(Effect.fromOption, Effect.mapError(notFound('gh', 'pr_get')));",
    'const found = Effect.fromOption(option, () => Missing.make({ name }));',
    'const found = option.pipe(Effect.fromOption(() => Missing.make({ name })));',
    'const found = option.pipe(Effect.fromOption(missing), Effect.mapError(widen));',
    'const found = Effect.fromOption(option).pipe(Effect.flatMap(read), Effect.mapError(widen));',
    'const found = Effect.fromOption(option, missing).pipe(Effect.mapError(widen));',
    'const found = Effect.fromNullishOr(value).pipe(Effect.mapError(missing));',
    'const found = option.pipe(Effect.fromOption, Effect.mapError((cause) => Missing.make({ cause })));',
    'const found = Effect.mapError(Effect.fromOption(option), (cause) => Missing.make({ cause }));',
    'const found = Effect.mapError(read(option), missing);',
    "import { Effect } from 'other'; const found = Effect.fromOption(option).pipe(Effect.mapError(missing));",
    'const found = Option.match(option, { onNone: () => Effect.fail(missing), onSome: (value) => Effect.succeed(value.name) });',
    'const found = Option.match(option, { onNone: () => Effect.succeed(fallback), onSome: Effect.succeed });',
    'const found = Option.match(option, { onNone: missing, onSome: Effect.succeed });',
    'const found = Option.match(option, { onNone: () => { log(); return Effect.fail(missing); }, onSome: Effect.succeed });',
    'const found = Option.match(option, { onNone: () => Effect.fail(missing), onSome: read });',
  ],
});
