import { requireCatchHandlerFunction } from '#src/app/lint/require-catch-handler-function.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'effectHandler',
};

ruleTester.run('studio/require-catch-handler-function', requireCatchHandlerFunction, {
  invalid: [
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.catchReason('PlatformError', 'NotFound', Effect.succeedNone));",
      errors: [ERROR],
      name: 'an Effect constant as the reason handler',
    },
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.catchTag('Gone', Effect.succeed(0)));",
      errors: [ERROR],
      name: 'a constructor call as the tag handler',
    },
    {
      code: "import { Effect } from 'effect'; const read = Effect.catchTag(file, 'Gone', Effect.void);",
      errors: [ERROR],
      name: 'data-first',
    },
    {
      code: 'const read = file.pipe(Effect.catch(Effect.void));',
      errors: [ERROR],
      name: 'the one-handler form, with the globals of a snippet',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const read = Fx.catchDefect(file, Fx.logError('read_died'));",
      errors: [ERROR],
      name: 'an aliased import, data-first',
    },
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.catchTags({ Busy: Effect.never, Gone: () => { return Effect.void; } }));",
      errors: [ERROR],
      name: 'a member of a handler map',
    },
    {
      code: "import { Effect } from 'effect'; const read = Effect.catchTags(file, { Gone: Effect.succeed(0) });",
      errors: [ERROR],
      name: 'a member of a handler map, data-first',
    },
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.catchReason('PlatformError', 'NotFound', () => { return Effect.void; }, Effect.void));",
      errors: [ERROR],
      name: 'the fallback for the other reasons',
    },
  ],
  valid: [
    {
      code: "import { Effect, Function } from 'effect'; const read = file.pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));",
      name: 'a constant function',
    },
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.catchTag('Gone', () => { return Effect.void; }));",
      name: 'an arrow',
    },
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.catch(Effect.die), Effect.catchTag('Gone', Effect.fail));",
      name: 'a reference to a function',
    },
    {
      code: "import { Effect } from 'effect'; const read = Effect.catch(Effect.fail('gone'), recover);",
      name: 'data-first, whose effect is the first argument',
    },
    {
      code: "import { Effect } from 'effect'; const read = Effect.catchTag(Effect.fail(gone), 'Gone', recover);",
      name: 'data-first with a tag',
    },
    {
      code: "import { Effect } from 'other'; const read = file.pipe(Effect.catch(Effect.void));",
      name: 'an Effect of another package',
    },
    {
      code: "import { Effect } from 'effect'; const read = file.pipe(Effect.orElse(Effect.void));",
      name: 'a combinator that is not a recovery handler',
    },
  ],
});
