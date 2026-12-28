import { preferEffectDelay } from '#src/app/lint/prefer-effect-delay.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'delay',
};

ruleTester.run('house/prefer-effect-delay', preferEffectDelay, {
  invalid: [
    {
      code: 'const late = Effect.sleep(pause).pipe(Effect.andThen(work));',
      errors: [ERROR],
      name: 'an effect after the sleep in the method pipe',
    },
    {
      code: 'const late = Effect.sleep(pause).pipe(Effect.andThen(work), Effect.as(answer));',
      errors: [ERROR],
      name: 'an effect after the sleep, with a step behind it',
    },
    {
      code: "import { pipe } from 'effect'; const late = pipe(Effect.sleep(pause), Effect.andThen(work));",
      errors: [ERROR],
      name: 'an effect after the sleep in the pipe function',
    },
    {
      code: 'const late = Effect.andThen(Effect.sleep(pause), work);',
      errors: [ERROR],
      name: 'the sleep as the first argument',
    },
    {
      code: 'const late = Effect.andThen(Effect.sleep(pause), Effect.never);',
      errors: [ERROR],
      name: 'an effect that never ends',
    },
    {
      code: 'const late = pause.pipe(Effect.sleep, Effect.andThen(work));',
      errors: [ERROR],
      name: 'the sleep as a step of the pipe',
    },
    {
      code: 'const run = first.pipe(Effect.andThen(Effect.sleep(pause)), Effect.andThen(work));',
      errors: [ERROR],
      name: 'the sleep in the middle of a chain',
    },
    {
      code: 'const run = Effect.sleep(pause).pipe(Effect.andThen(work), Effect.andThen(Effect.sleep(pause)), Effect.andThen(rest));',
      errors: [ERROR, ERROR],
      name: 'two sleeps in one chain, one report each',
    },
    {
      code: 'const run = Effect.sleep(pause).pipe(Effect.andThen(Effect.sleep(pause)));',
      errors: [ERROR],
      name: 'a sleep after a sleep',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const late = Fx.andThen(Fx.sleep(pause), work);",
      errors: [ERROR],
      name: 'an aliased import',
    },
  ],
  valid: [
    'const late = Effect.delay(work, pause);',
    'const late = work.pipe(Effect.delay(pause));',
    'const wait = Effect.sleep(pause);',
    'const answered = Effect.sleep(pause).pipe(Effect.as(answer));',
    'const idle = Effect.sleep(pause).pipe(Effect.forever);',
    'const run = work.pipe(Effect.andThen(Effect.sleep(pause)));',
    'const run = work.pipe(Effect.andThen(Effect.sleep(pause)), Effect.as(answer));',
    'const run = Effect.andThen(work, Effect.sleep(pause));',
    'const run = work.pipe(Effect.tap(Effect.sleep(pause)), Effect.andThen(rest));',
    // The sleep alone runs on the live clock.
    "import { TestClock } from 'effect/testing'; const turn = Effect.sleep(pause).pipe(TestClock.withLive, Effect.andThen(TestClock.adjust(step)));",
    // A function builds its effect once the sleep has ended.
    'const late = Effect.sleep(pause).pipe(Effect.andThen(() => { return load(id); }));',
    'const load = () => { return work; }; const late = Effect.andThen(Effect.sleep(pause), load);',
    "const load = Effect.fn('load')(function* () { return yield* work; }); const late = Effect.sleep(pause).pipe(Effect.andThen(load));",
    'const load = Effect.fnUntraced(function* () { return yield* work; }); const late = Effect.andThen(Effect.sleep(pause), load);',
    'const late = Effect.sleep(pause).pipe(Effect.andThen(Function.constant(work)));',
    'const late = Effect.gen(function* () { yield* Effect.sleep(pause); return yield* work; });',
    "import { Effect } from 'other'; const late = Effect.andThen(Effect.sleep(pause), work);",
  ],
});
