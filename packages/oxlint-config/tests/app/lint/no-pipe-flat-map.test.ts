import { noPipeFlatMap } from '#src/app/lint/no-pipe-flat-map.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-pipe-flat-map', noPipeFlatMap, {
  invalid: [
    {
      code: "import { Effect as Fx } from 'effect'; const program = load.pipe(Fx.flatMap((value) => { return show(value); }));",
      errors: [
        {
          messageId: 'pipeFlatMap',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: 'const program = load.pipe(Effect.flatMap((value) => { return show(value); }));',
      errors: [
        {
          messageId: 'pipeFlatMap',
        },
      ],
    },
    {
      code: 'const program = pipe(load, Effect.flatMap(Effect.fromOption), Effect.map(show));',
      errors: [
        {
          messageId: 'pipeFlatMap',
        },
      ],
    },
    {
      code: 'const program = Effect.gen(function* () { yield* run(); }).pipe(Effect.tap(log), Effect.flatMap((value) => { return show(value); }));',
      errors: [
        {
          messageId: 'pipeFlatMap',
        },
      ],
    },
  ],
  valid: [
    'const program = Effect.flatMap(load, (value) => { return show(value); });',
    'const program = load.pipe(Effect.map(show), Effect.tap(log));',
    'const program = load.pipe(Option.flatMap(show));',
    'const program = Effect.gen(function* () { const value = yield* load; return yield* show(value); });',
  ],
});
