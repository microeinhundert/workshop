import { preferEffectFindFirstFilter } from '#src/app/lint/prefer-effect-find-first-filter.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'findFirstFilter',
};

ruleTester.run('house/prefer-effect-find-first-filter', preferEffectFindFirstFilter, {
  invalid: [
    {
      code: `
        const rule = Effect.fn(function* (commands) {
          const judged = yield* Effect.forEach(commands, judge);
          return Array.findFirst(judged, Function.identity);
        });
      `,
      errors: [ERROR],
      name: 'the results of a forEach searched with identity',
    },
    {
      code: `
        const rule = Effect.fnUntraced(function* (commands) {
          const judged = yield* Effect.forEach(commands, judge);
          return Array.findFirst(judged, Option.isSome);
        });
      `,
      errors: [ERROR],
      name: 'the results of a forEach searched with Option.isSome',
    },
    {
      code: `
        const rule = Effect.fn(function* (commands) {
          const judged = yield* Effect.forEach(commands, judge);
          return pipe(judged, Array.findFirst(Function.identity));
        });
      `,
      errors: [ERROR],
      name: 'the pipe step form',
    },
    {
      code: `
        const rule = Effect.fn(function* (commands) {
          const judged = yield* Effect.forEach(commands, judge);
          return judged.pipe(Array.findFirst(Option.isSome));
        });
      `,
      errors: [ERROR],
      name: 'the method pipe step form',
    },
    {
      code: `
        const rule = Effect.all(sources).pipe(Effect.map(Array.findFirst(Option.isSome)));
      `,
      errors: [ERROR],
      name: 'a search mapped over the result of an effect',
    },
    {
      code: `
        const rule = Effect.map(Effect.all(sources), Array.findFirst(Function.identity));
      `,
      errors: [ERROR],
      name: 'a search as the mapper of Effect.map',
    },
    {
      code: `
        import { Array as Arr, Effect as Fx, Function as Fn } from 'effect';
        const rule = Fx.fn(function* (commands) {
          const judged = yield* Fx.forEach(commands, judge);
          return Arr.findFirst(judged, Fn.identity);
        });
      `,
      errors: [ERROR],
      name: 'aliased imports',
    },
  ],
  valid: [
    `
      const rule = Effect.fn(function* (commands) {
        const judged = yield* Effect.forEach(commands, judge);
        return Array.findFirst(judged, isRefusal);
      });
    `,
    `
      const rule = Effect.fn(function* (commands) {
        const judged = yield* Effect.forEach(commands, judge);
        return yield* Effect.findFirstFilter(judged, check);
      });
    `,
    'const first = Array.findFirst(names, Option.isSome);',
    `
      const rule = Effect.fn(function* (commands) {
        const judged = commands.map(judge);
        return Array.findFirst(judged, Function.identity);
      });
    `,
    `
      const rule = Effect.fn(function* (commands) {
        const judged = yield* Effect.forEach(commands, judge);
        const inner = () => Array.findFirst(judged, Function.identity);
        return inner;
      });
    `,
    'const rule = Effect.map(Effect.all(sources), Array.findFirst(isRefusal));',
    `
      import { Array } from 'other';
      const rule = Effect.fn(function* (commands) {
        const judged = yield* Effect.forEach(commands, judge);
        return Array.findFirst(judged, Function.identity);
      });
    `,
  ],
});
