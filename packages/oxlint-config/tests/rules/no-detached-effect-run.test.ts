import { ruleTester } from '#src/rule-tester.ts';
import { noDetachedEffectRun } from '#src/rules/no-detached-effect-run.ts';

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
  ],
  valid: [
    'const runPromise = Effect.runPromiseWith(services); const bytes = runPromise(asset.readBytes);',
    'Effect.runSyncWith(fiber.context)(Effect.logError(message));',
    'const body = Stream.toReadableStreamWith(Stream.succeed(bytes), services);',
    'const response = runtime.runPromise(program, { signal });',
    'const runPromise = 1; const local = { runPromise };',
  ],
});
