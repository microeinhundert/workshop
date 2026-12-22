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
  ],
  valid: [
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
