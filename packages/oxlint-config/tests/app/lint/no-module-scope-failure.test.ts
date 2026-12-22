import { noModuleScopeFailure } from '#src/app/lint/no-module-scope-failure.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'sharedFailure',
};

/**
 * The import of a failure class, which only a `-failures` module declares.
 */
const IMPORT = "import { ChecksFailed } from '#src/shared/model/check-failures.ts'; ";

ruleTester.run('house/no-module-scope-failure', noModuleScopeFailure, {
  invalid: [
    {
      code: `${IMPORT}const MISMATCH = ChecksFailed.make({ message: 'new Violations' });`,
      errors: [
        {
          message:
            'This failure is built once, as the module loads, so every run that fails with it shares one object. Effect keeps the annotations of a cause by its error, so a later failure carries the annotations of an earlier one, and its stack names the load. Build it per run: in the function that fails, in one the callers share (`const refusal = () => { return SomeFailure.make({ … }); }`), or for an effect a constant holds with `Effect.failSync(refusal)`.',
        },
      ],
      name: 'a constant of a failure class’s make',
    },
    {
      code: `${IMPORT}const MISMATCH = new ChecksFailed({ message: 'new Violations' });`,
      errors: [ERROR],
      name: 'a constant of its constructor',
    },
    {
      code: `${IMPORT}const mismatched = Effect.fail(ChecksFailed.make({ message: 'new Violations' }));`,
      errors: [ERROR],
      name: 'an effect that fails with the one object on every run',
    },
    {
      code: "import { PlatformError } from 'effect'; const NOT_STARTED = PlatformError.systemError({ _tag: 'NotFound' });",
      errors: [ERROR],
      name: 'a platform error',
    },
    {
      code: "import { CliError } from 'effect/cli'; const REFUSED = CliError.InvalidValue.make({ expected: 'a number' });",
      errors: [ERROR],
      name: 'an error of the command line',
    },
    {
      code: "import { Data } from 'effect'; class Refused extends Data.TaggedError('Refused') {} const REFUSED = new Refused();",
      errors: [ERROR],
      name: 'a failure class of the module itself',
    },
    {
      code: "import { GitHubRefused, RequestFailed } from './request-failures.ts'; const REFUSED = RequestFailed.make({ reason: GitHubRefused.make({ status: 403 }) });",
      errors: [ERROR],
      name: 'a failure within a failure, reported once',
    },
  ],
  valid: [
    {
      code: `${IMPORT}const mismatch = () => { return ChecksFailed.make({ message: 'new Violations' }); };`,
      name: 'a function that builds a failure per call',
    },
    {
      code: `${IMPORT}const check = Effect.gen(function* () { return yield* ChecksFailed.make({ message: 'new Violations' }); });`,
      name: 'a failure built as an effect runs',
    },
    {
      code: `${IMPORT}const mismatched = Effect.failSync(() => { return ChecksFailed.make({ message: 'new Violations' }); });`,
      name: 'an effect that builds its failure on every run',
    },
    {
      code: "import { reportingAs } from './check-failures.ts'; const report = reportingAs('check');",
      name: 'a function of a failures module',
    },
    {
      code: `${IMPORT}const isMismatch = Schema.is(ChecksFailed);`,
      name: 'a failure class read as a schema',
    },
    {
      code: "import { ReasonSchema } from './request-failures.ts'; const REASON = ReasonSchema.make('refused');",
      name: 'a schema of a failures module',
    },
    {
      code: "import { Order } from './orders.ts'; const FIRST = Order.make({ id: 1 });",
      name: 'a value of another class',
    },
  ],
});
