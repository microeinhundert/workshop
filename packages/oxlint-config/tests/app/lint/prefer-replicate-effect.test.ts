import { preferReplicateEffect } from '#src/app/lint/prefer-replicate-effect.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'replicateEffect',
};

ruleTester.run('house/prefer-replicate-effect', preferReplicateEffect, {
  invalid: [
    {
      code: 'const runs = Effect.forEach(Array.from({ length: count }), () => measure(project));',
      errors: [ERROR],
      name: 'data-first, with a callback that takes nothing',
    },
    {
      code: "import { Array } from 'effect'; const runs = Effect.forEach(Array.Array.from({ length: count }), () => measure(project));",
      errors: [ERROR],
      name: "the global Array.from through Effect's Array module",
    },
    {
      code: 'const runs = Effect.forEach(Array.from({ length: 3 }), () => { return measure(project); }, { concurrency: 2 });',
      errors: [ERROR],
      name: 'a block body and options',
    },
    {
      code: 'const runs = Effect.forEach(Array.from({ length: count }), (_) => measure(project));',
      errors: [ERROR],
      name: 'an element the callback never reads',
    },
    {
      code: 'const runs = pipe(Array.from({ length: count }), Effect.forEach(() => measure(project)));',
      errors: [ERROR],
      name: 'data-last, in a pipe',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const runs = Fx.forEach(Array.from({ length: count }), function () { return measure(project); });",
      errors: [ERROR],
      name: 'an aliased import and a function expression',
    },
    {
      code: 'const runs = Effect.forEach(Array.range(1, rounds), () => measure(project), { concurrency: 1, discard: true });',
      errors: [ERROR],
      name: 'a range of numbers made only to be counted',
    },
    {
      code: 'const runs = pipe(Array.range(1, rounds), Effect.forEach(() => measure(project)));',
      errors: [ERROR],
      name: 'a range of numbers in a pipe',
    },
    {
      code: 'const runs = Effect.forEach(Array.makeBy(count, () => 0), () => measure(project));',
      errors: [ERROR],
      name: 'an array built by a callback that reads no argument',
    },
    {
      code: 'const runs = pipe(Array.makeBy(count, () => 0), Effect.forEach(() => measure(project)));',
      errors: [ERROR],
      name: 'an array built by a callback that reads no argument, in a pipe',
    },
  ],
  valid: [
    'const runs = Effect.forEach(Array.range(1, rounds), (round) => measure(project, round));',
    'const runs = Effect.forEach(Array.range(0, rounds), () => measure(project));',
    'const runs = Effect.forEach(Array.range(2, rounds), () => measure(project));',
    'const runs = Effect.forEach(Array.makeBy(count, (index) => index), () => measure(project));',
    'const runs = Effect.forEach(Array.makeBy(count, () => 0), (value) => measure(project, value));',
    'const runs = pipe(Array.range(1, rounds), Array.take(limit), Effect.forEach(() => measure(project)));',
    "import { Array } from 'other'; const runs = Effect.forEach(Array.range(1, rounds), () => measure(project));",
    'const runs = Effect.replicateEffect(measure(project), count);',
    'const runs = Effect.forEach(Array.from({ length: count }), (index) => measure(project, index));',
    'const runs = Effect.forEach(Array.from({ length: count }, (_, index) => index), () => measure(project));',
    'const runs = Effect.forEach(names, () => measure(project));',
    'const runs = Effect.forEach(Array.from(names), () => measure(project));',
    'const runs = Effect.forEach(Array.from({ length: count }), measure);',
    'const runs = Effect.forEach(Array.from({ length: count }));',
    'const runs = pipe(names, Effect.forEach(() => measure(project)));',
    'const runs = pipe(Array.from({ length: count }), Array.take(limit), Effect.forEach(() => measure(project)));',
    "import { Effect } from 'other'; const runs = Effect.forEach(Array.from({ length: count }), () => measure(project));",
  ],
});
