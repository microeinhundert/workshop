import { preferStreamFromEffectDrain } from '#src/app/lint/prefer-stream-from-effect-drain.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'fromEffectDrain',
};

ruleTester.run('house/prefer-stream-from-effect-drain', preferStreamFromEffectDrain, {
  invalid: [
    {
      code: 'const run = Stream.fromEffect(work).pipe(Stream.drain);',
      errors: [ERROR],
      name: 'drain as the only step of the method pipe',
    },
    {
      code: 'const run = Stream.fromEffect(work).pipe(Stream.drain, Stream.runDrain);',
      errors: [ERROR],
      name: 'drain as the first of several steps of the method pipe',
    },
    {
      code: "import { pipe } from 'effect'; const run = pipe(Stream.fromEffect(work), Stream.drain);",
      errors: [ERROR],
      name: 'drain as the step after the source in the pipe function',
    },
    {
      code: "import { pipe } from 'effect'; const run = pipe(Stream.fromEffect(work), Stream.drain, Stream.runDrain);",
      errors: [ERROR],
      name: 'drain as the first of several steps of the pipe function',
    },
    {
      code: "import { Function } from 'effect'; const run = Function.pipe(Stream.fromEffect(work), Stream.drain);",
      errors: [ERROR],
      name: 'drain as the step after the source in Function.pipe',
    },
    {
      code: 'const run = Stream.drain(Stream.fromEffect(work));',
      errors: [ERROR],
      name: 'drain called on the source',
    },
    {
      code: "import { Stream as S } from 'effect'; const run = S.fromEffect(work).pipe(S.drain);",
      errors: [ERROR],
      name: 'an aliased import',
    },
  ],
  valid: [
    'const run = Stream.fromEffectDrain(work);',
    'const run = Stream.fromEffect(work).pipe(Stream.map(f), Stream.drain);',
    'const run = Stream.fromEffect(work).pipe(Stream.take(1));',
    'const run = Stream.fromEffect(work);',
    'const run = Stream.make(work).pipe(Stream.drain);',
    "import { pipe } from 'effect'; const run = pipe(Stream.fromEffect(work), Stream.map(f), Stream.drain);",
    "import { pipe } from 'effect'; const run = pipe(Stream.make(1), Stream.drain);",
    'const run = Stream.drain(Stream.make(1));',
    'const run = Stream.drain(source);',
    "import { Stream } from 'other'; const run = Stream.drain(Stream.fromEffect(work));",
  ],
});
