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
      code: 'const run = poll.pipe(Effect.timeoutOption(limit), Effect.ignore({ log: true }));',
      errors: [ERROR],
      name: 'ignore called with a log option',
    },
    {
      code: "const run = poll.pipe(Effect.timeoutOption(limit), Effect.ignoreCause({ log: 'Warn' }));",
      errors: [ERROR],
      name: 'ignoreCause called with a log level',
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
      code: 'const run = Effect.ignore(Effect.timeoutOption(poll, limit), { log: true });',
      errors: [ERROR],
      name: 'data-first ignore of timeoutOption with a log option',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const run = poll.pipe(Fx.timeoutOption(limit), Fx.ignore({ log: true }));",
      errors: [ERROR],
      name: 'aliased import',
    },
  ],
  valid: [
    "const run = poll.pipe(Effect.timeoutOption('5 seconds'), Effect.ignore);",
    'const run = pipe(poll, Effect.timeoutOption(limit), Effect.ignoreCause);',
    'const run = Effect.ignore(Effect.timeoutOption(poll, limit));',
    'const run = Effect.timeoutOption(poll, limit).pipe(Effect.ignore);',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.ignore({ message: true }));',
    'const run = poll.pipe(Effect.timeout(limit), Effect.ignore);',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.map(Option.isSome));',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.flatMap(Option.match({ onNone: retry, onSome: Effect.succeed })), Effect.ignore);',
    'const run = poll.pipe(Effect.ignore, Effect.timeoutOption(limit));',
    'const run = poll.pipe(Effect.timeoutOption(limit), Effect.asVoid);',
    "import { Effect } from 'other'; const run = poll.pipe(Effect.timeoutOption(limit), Effect.ignore);",
  ],
});
