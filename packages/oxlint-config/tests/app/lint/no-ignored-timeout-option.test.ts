import { noIgnoredTimeoutOption } from '#src/app/lint/no-ignored-timeout-option.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'ignoredTimeoutOption',
};

ruleTester.run('house/no-ignored-timeout-option', noIgnoredTimeoutOption, {
  invalid: [
    {
      code: "const run = poll.pipe(Effect.timeoutOption('5 seconds'), Effect.ignore);",
      errors: [ERROR],
      name: 'timeoutOption piped into ignore',
    },
    {
      code: 'const run = pipe(poll, Effect.timeoutOption(limit), Effect.ignoreCause);',
      errors: [ERROR],
      name: 'timeoutOption piped into ignoreCause by pipe()',
    },
    {
      code: 'const run = poll.pipe(Effect.timeoutOption(limit), Effect.ignore({ log: true }));',
      errors: [ERROR],
      name: 'ignore called with options',
    },
    {
      code: "const run = poll.pipe(Effect.timeoutOption(limit), ignoreLogged(Effect.logWarning('poll_failed')));",
      errors: [ERROR],
      name: 'a call named ignoreLogged',
    },
    {
      code: "const run = poll.pipe(Effect.timeoutOption(limit), logged.ignoreCauseLogged(Effect.logWarning('poll_failed')));",
      errors: [ERROR],
      name: 'a member call named ignoreCauseLogged',
    },
    {
      code: 'const run = Effect.ignore(Effect.timeoutOption(poll, limit));',
      errors: [ERROR],
      name: 'data-first ignore of timeoutOption',
    },
    {
      code: 'const run = Effect.timeoutOption(poll, limit).pipe(Effect.ignore);',
      errors: [ERROR],
      name: 'a data-first timeoutOption as the piped value',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const run = poll.pipe(Fx.timeoutOption(limit), Fx.ignore);",
      errors: [ERROR],
      name: 'aliased import',
    },
  ],
  valid: [
    'const run = poll.pipe(Effect.timeout(limit), Effect.ignore);',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.map(Option.isSome));',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.flatMap(Option.match({ onNone: retry, onSome: Effect.succeed })), Effect.ignore);',
    'const run = poll.pipe(Effect.ignore, Effect.timeoutOption(limit));',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.asVoid);',
    "import { Effect } from 'other'; const run = poll.pipe(Effect.timeoutOption(limit), Effect.ignore);",
  ],
});
