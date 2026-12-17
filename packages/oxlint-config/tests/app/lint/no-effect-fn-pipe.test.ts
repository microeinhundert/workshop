import { noEffectFnPipe } from '#src/app/lint/no-effect-fn-pipe.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each piped `Effect.fn` function reports.
 */
const ERROR = {
  messageId: 'fnPipe',
};

ruleTester.run('house/no-effect-fn-pipe', noEffectFnPipe, {
  invalid: [
    {
      code: "import * as effect from 'effect'; const send = effect.Effect.fn('Mailer.send')(function* (to: string) { yield* deliver(to); }).pipe(effect.Effect.mapError(toMailerError));",
      errors: [ERROR],
      name: 'a namespace import of the package',
    },
    {
      code: "import { Effect } from 'effect'; const send = Effect.fn('Mailer.send')(function* (to: string) { yield* deliver(to); }).pipe(Effect.mapError(toMailerError));",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const send = Effect.fnUntraced(function* (to: string) { yield* deliver(to); }).pipe(Effect.scoped);",
      errors: [ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const send = Effect.fnUntracedEager(function* (to: string) { yield* deliver(to); }).pipe(Effect.scoped);",
      errors: [ERROR],
      name: 'a pipe on an Effect.fnUntracedEager function',
    },
    {
      code: "import * as Fx from 'effect/Effect'; const send = Fx.fn('Mailer.send')(function* (to: string) { yield* deliver(to); }).pipe(Fx.orDie);",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const send = Effect.fn('Mailer.send')(function* (to: string) { yield* deliver(to); }, Effect.mapError(toMailerError));",
    "import { Effect } from 'effect'; const sent = Effect.fn('Mailer.send')(function* (to: string) { yield* deliver(to); })(to).pipe(Effect.asVoid);",
    "import { Effect } from 'effect'; const sent = Effect.gen(function* () { yield* deliver(to); }).pipe(Effect.asVoid);",
  ],
});
