import { preferFromOptionOnNone } from '#src/app/lint/prefer-from-option-on-none.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'fromOptionOnNone',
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
      code: 'const found = Effect.fromOption(option).pipe(Effect.mapErrorEager(missing));',
      errors: [ERROR],
      name: 'the eager map with a named function',
    },
    {
      code: "import { Effect as Fx, pipe as flow } from 'effect'; const found = flow(option, Fx.fromOption, Fx.mapError(missing));",
      errors: [ERROR],
      name: 'aliased imports',
    },
  ],
  valid: [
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
  ],
});
