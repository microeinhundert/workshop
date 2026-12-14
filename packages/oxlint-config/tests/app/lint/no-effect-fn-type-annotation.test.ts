import { noEffectFnTypeAnnotation } from '#src/app/lint/no-effect-fn-type-annotation.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'functionTypeAnnotation',
};

ruleTester.run('house/no-effect-fn-type-annotation', noEffectFnTypeAnnotation, {
  invalid: [
    {
      code: 'const climb: (folder: string) => Effect.Effect<Checkout> = Effect.fnUntraced(function* (folder: string) { return yield* look(folder); });',
      errors: [ERROR],
      name: 'a function type on an Effect.fnUntraced constant',
    },
    {
      code: 'const climb: (folder: string) => Effect.Effect<Checkout> = Effect.fnUntracedEager(function* (folder: string) { return yield* look(folder); });',
      errors: [ERROR],
      name: 'a function type on an Effect.fnUntracedEager constant',
    },
    {
      code: "const climb: (folder: string) => Effect.Effect<Checkout> = Effect.fn('climb')(function* (folder: string) { return yield* look(folder); });",
      errors: [ERROR],
      name: 'a function type on a named Effect.fn constant',
    },
    {
      code: 'const climb: (folder: string) => Effect.Effect<Checkout> = Effect.fn(function* (folder) { return yield* look(folder); });',
      errors: [ERROR],
      name: 'a function type on an unnamed Effect.fn constant',
    },
    {
      code: "import { Effect as Fx } from 'effect'; export const climb: (folder: string) => Fx.Effect<Checkout> = Fx.fnUntraced(function* (folder) { return yield* look(folder); });",
      errors: [ERROR],
      name: 'an aliased import and an export',
    },
  ],
  valid: [
    'const climb = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<Checkout> { return yield* look(folder); });',
    "const climb = Effect.fn('climb')(function* (folder: string) { return yield* look(folder); });",
    'const climb: Climb = Effect.fnUntraced(function* (folder: string) { return yield* look(folder); });',
    'const climb: (folder: string) => Effect.Effect<Checkout> = (folder) => look(folder);',
    'const climb: (folder: string) => Effect.Effect<Checkout> = look;',
    "import { Effect } from 'other'; const climb: (folder: string) => Effect.Effect<Checkout> = Effect.fnUntraced(function* (folder) { return yield* look(folder); });",
  ],
});
