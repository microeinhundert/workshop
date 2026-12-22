import { preferTapCause } from '#src/app/lint/prefer-tap-cause.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'handBuilt',
};

/**
 * The body of a generator that uses the modules of Effect a case names.
 */
const inGenerator = (body: string): string => {
  return `import { Effect, Exit } from 'effect'; const program = Effect.gen(function* () { ${body} });`;
};

ruleTester.run('house/prefer-tap-cause', preferTapCause, {
  invalid: [
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { yield* Effect.ignore(printAnswer); return yield* ran; } yield* printAnswer;'),
      errors: [
        {
          message:
            'This runs an effect on a failure and hands the failure on, which `Effect.tapCause` does: `run.pipe(Effect.tapCause((cause) => …))`, with no `Effect.exit` and no branch. Like the branch, it runs for a defect too; `Effect.tapError` and `Effect.tapErrorTag` run for a typed failure alone, so take one of them only where a defect should not run the effect. A cleanup that an interruption must run too is `Effect.onError`.',
        },
      ],
      name: 'the exit returned at the end of the failure branch',
    },
    {
      code: inGenerator('const ran = yield* run.pipe(Effect.scoped, Effect.exit); if (Exit.isFailure(ran)) { yield* release; } return yield* ran;'),
      errors: [ERROR],
      name: 'the exit of a pipe, returned after the branch',
    },
    {
      code: "import { Effect as Fx, Exit as E, pipe } from 'effect'; const program = Fx.fnUntraced(function* () { const ran = yield* pipe(run, Fx.exit); if (E.isFailure(ran)) { yield* release; return yield* ran; } });",
      errors: [ERROR],
      name: 'aliased imports and the pipe function',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (!Exit.isSuccess(ran)) { yield* release; } return yield* ran;'),
      errors: [ERROR],
      name: 'a branch on an exit that is no success',
    },
    {
      code: inGenerator("const ran = yield* Effect.exit(run); if (ran._tag === 'Failure') { yield* release; } return yield* ran;"),
      errors: [ERROR],
      name: 'a branch on the tag of the exit',
    },
    {
      code: inGenerator("const ran = yield* Effect.exit(run); if (ran._tag !== 'Success') { yield* release; } return yield* ran;"),
      errors: [ERROR],
      name: 'a branch on the other tag of the exit',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); const failed = Exit.isFailure(ran); if (failed) { yield* release; } return yield* ran;'),
      errors: [ERROR],
      name: 'a branch on a constant that holds the test',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); const name = nameOf(run); if (Exit.isFailure(ran)) { yield* release(name); } return yield* ran;'),
      errors: [ERROR],
      name: 'a value between the exit and the branch, which runs no effect',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { yield* Effect.forEach(held, (one) => { return release(one); }); } return yield* ran;'),
      errors: [ERROR],
      name: 'a return of a function inside the branch',
    },
  ],
  valid: [
    {
      code: inGenerator('const ran = yield* Effect.exit(run); yield* tidy; if (Exit.isFailure(ran)) { yield* release; } return yield* ran;'),
      name: 'an effect between the exit and the branch, which a tap would run after its own',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { if (isQuiet) { return; } yield* release; return yield* ran; }'),
      name: 'a branch that ends early in a success',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { if (isQuiet) { return 0; } yield* release; } return yield* ran;'),
      name: 'a branch that ends early, with the exit returned after it',
    },
    {
      code: inGenerator("const ran = yield* Effect.exit(run); if (ran._tag === 'Success') { yield* release; } return yield* ran;"),
      name: 'a branch on the tag of a success',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (isVerbose) { if (Exit.isFailure(ran)) { yield* release; return yield* ran; } }'),
      name: 'a gap on purpose: a branch inside another block, which only some runs reach',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran) && isVerbose) { yield* release; } return yield* ran;'),
      name: 'a gap on purpose: a branch with a condition of its own beside the test',
    },
    {
      code: "import { Effect } from 'effect'; const program = run.pipe(Effect.tapCause(() => release));",
      name: 'the combinator itself',
    },
    {
      code: inGenerator("const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { yield* Effect.logWarning('unwritten'); }"),
      name: 'a failure that is logged and dropped',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { yield* release; return yield* Failed.make({ cause: ran.cause }); }'),
      name: 'another failure in place of the first',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { return yield* ran; } yield* release;'),
      name: 'a branch that only hands the failure on',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isSuccess(ran)) { yield* release; } return yield* ran;'),
      name: 'an effect run on a success',
    },
    {
      code: inGenerator('const ran = yield* Effect.exit(run); if (Exit.isFailure(ran)) { yield* release; } else { yield* keep; } return yield* ran;'),
      name: 'an effect on a success too',
    },
    {
      code: inGenerator('const ran = yield* Fiber.await(fiber); if (Exit.isFailure(ran)) { yield* release; } return yield* ran;'),
      name: 'the exit of a fiber, which no effect in place carries',
    },
  ],
});
