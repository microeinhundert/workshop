import { noDetachedEffectRun } from '#src/app/lint/no-detached-effect-run.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'detachedRun',
};

ruleTester.run('studio/no-detached-effect-run', noDetachedEffectRun, {
  invalid: [
    {
      code: 'const bytes = Effect.runPromise(asset.readBytes);',
      errors: [ERROR],
    },
    {
      code: 'Effect.runSync(Console.error(message));',
      errors: [ERROR],
    },
    {
      code: 'Effect.runFork(program, { signal });',
      errors: [ERROR],
    },
    {
      code: 'const settle = Effect.fn(function* () {}, Effect.runPromise);',
      errors: [ERROR],
    },
    {
      code: "const exit = Effect['runPromiseExit'](program);",
      errors: [ERROR],
    },
    {
      code: 'const body = Stream.toReadableStream(Stream.succeed(bytes));',
      errors: [ERROR],
    },
    {
      code: "import { runPromise } from 'effect/Effect'; const bytes = runPromise(asset.readBytes);",
      errors: [ERROR],
    },
    {
      code: "import { runSync as run } from 'effect/Effect'; run(program);",
      errors: [ERROR],
    },
    {
      code: "import * as Fx from 'effect/Effect'; const bytes = Fx.runPromise(asset.readBytes);",
      errors: [ERROR],
    },
    {
      code: "import { Effect as Fx } from 'effect'; Fx.runFork(program);",
      errors: [ERROR],
    },
    {
      code: "import * as effect from 'effect'; effect.Effect.runSync(program);",
      errors: [ERROR],
    },
    {
      code: "import * as Effect from 'effect/Effect'; Effect.runPromise(program);",
      errors: [ERROR],
    },
  ],
  valid: [
    'const runPromise = Effect.runPromiseWith(services); const bytes = runPromise(asset.readBytes);',
    'Effect.runSyncWith(fiber.context)(Effect.logError(message));',
    'const body = Stream.toReadableStreamWith(Stream.succeed(bytes), services);',
    'const response = runtime.runPromise(program, { signal });',
    'const runPromise = 1; const local = { runPromise };',
    "import { runPromiseWith } from 'effect/Effect'; const bytes = runPromiseWith(services)(asset.readBytes);",
    "import * as Fx from 'effect/Effect'; const bytes = Fx.runPromiseWith(services)(asset.readBytes);",
    "import { runPromise } from 'other-library'; runPromise(task);",
    "import * as Fx from 'other-library/Effect'; Fx.runPromise(task);",
    "import type { Effect } from 'effect'; const program: Effect.Effect<void> = task;",
  ],
});
