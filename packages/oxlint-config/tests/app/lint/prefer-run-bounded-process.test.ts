import { preferRunBoundedProcess } from '#src/app/lint/prefer-run-bounded-process.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'runBoundedProcess',
};

/**
 * The imports the cases share: `runProcess` of effect-kit, and `Effect` and `pipe` of Effect.
 */
const IMPORTS = "import { runProcess } from '@microeinhundert/effect-kit'; import { Effect, pipe } from 'effect';";

ruleTester.run('house/prefer-run-bounded-process', preferRunBoundedProcess, {
  invalid: [
    {
      code: `${IMPORTS} const run = runProcess(command).pipe(Effect.timeout(deadline));`,
      errors: [ERROR],
      name: 'a process piped into Effect.timeout',
    },
    {
      code: `${IMPORTS} const run = pipe(runProcess(command), Effect.timeoutOrElse({ duration: deadline, orElse: fallback }));`,
      errors: [ERROR],
      name: 'a process in the pipe function with Effect.timeoutOrElse',
    },
    {
      code: `${IMPORTS} const run = Effect.timeout(runProcess(command), deadline);`,
      errors: [ERROR],
      name: 'a process passed to Effect.timeout data-first',
    },
    {
      code: `${IMPORTS} const run = runProcess(command).pipe(Effect.timeoutOption(deadline));`,
      errors: [ERROR],
      name: 'a process piped into Effect.timeoutOption',
    },
    {
      code: `${IMPORTS} const run = runProcess(command).pipe(Effect.provide(layer), Effect.flatMap(read), Effect.timeout(deadline));`,
      errors: [ERROR],
      name: 'other steps before the timeout',
    },
    {
      code: "import { runProcess as exec } from '@microeinhundert/effect-kit'; import { Effect as Fx } from 'effect'; const run = exec(command).pipe(Fx.timeout(deadline));",
      errors: [ERROR],
      name: 'aliased imports',
    },
    {
      code: "import { runProcess } from '#src/shared/lib/run-process.ts'; import { Effect } from 'effect'; const run = runProcess(command).pipe(Effect.timeout(deadline));",
      errors: [ERROR],
      name: 'the module of effect-kit itself',
    },
  ],
  valid: [
    `${IMPORTS} const run = runBoundedProcess(command, deadline);`,
    `${IMPORTS} const run = runProcess(command).pipe(Effect.provide(layer));`,
    `${IMPORTS} const run = other(command).pipe(Effect.timeout(deadline));`,
    `${IMPORTS} const run = Effect.timeout(read(command), deadline);`,
    `${IMPORTS} const run = pipe(read(command), Effect.timeout(deadline));`,
    "import { runProcess } from 'other'; import { Effect } from 'effect'; const run = runProcess(command).pipe(Effect.timeout(deadline));",
    "import { runProcess } from '@microeinhundert/effect-kit'; import { Effect } from 'other'; const run = runProcess(command).pipe(Effect.timeout(deadline));",
  ],
});
