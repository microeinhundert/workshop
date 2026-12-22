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
            'This failure is built once, as the module loads: its stack names the load, not the run that failed, and every run that fails with it shares the one object. Build it per run: in the function that fails, in one the callers share (`const refusal = () => { return SomeFailure.make({ … }); }`), or for an effect a constant holds with `Effect.failSync(refusal)`.',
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
    {
      code: `${IMPORT}const refusal = (name) => { return ChecksFailed.make({ message: name }); }; const REFUSED = refusal('a');`,
      errors: [
        {
          column: IMPORT.length + 'const refusal = (name) => { return ChecksFailed.make({ message: name }); }; const REFUSED = '.length,
          messageId: 'sharedFailure',
        },
      ],
      name: 'a call of a helper of the module that builds one',
    },
    {
      code: `import { PlatformError } from 'effect'; const signalledExit = (signal) => { return { exitCode: Effect.fail(PlatformError.systemError({ description: signal })), exitStatus: Effect.succeed(signal) }; }; const spawner = standInSpawner(signalledExit('SIGKILL'));`,
      errors: [ERROR],
      name: 'a helper that puts the one failure into an effect',
    },
    {
      code: `${IMPORT}function refusal(name) { return ChecksFailed.make({ message: name }); } const REFUSED = refusal('a');`,
      errors: [ERROR],
      name: 'a function declaration that builds one',
    },
    {
      code: `${IMPORT}const refusal = (name) => { return ChecksFailed.make({ message: name }); }; const refused = (name) => { return Effect.fail(refusal(name)); }; const REFUSED = refused('a');`,
      errors: [ERROR],
      name: 'a helper that calls another one',
    },
    {
      code: `${IMPORT}const refusals = { mismatch: () => { return ChecksFailed.make({ message: 'new Violations' }); } }; const REFUSED = refusals.mismatch();`,
      errors: [ERROR],
      name: 'a function of an object of the module',
    },
    {
      code: `${IMPORT}const refusal = (name) => { return name === '' ? ChecksFailed.make({ message: 'no name' }) : new ChecksFailed({ message: name }); }; const REFUSED = refusal('a');`,
      errors: [ERROR],
      name: 'a helper each branch of whose conditional builds one',
    },
    {
      code: `${IMPORT}const refused = () => { return ChecksFailed.make({ message: 'a' }).pipe(Effect.fail, Effect.delay('1 second')); }; const REFUSED = refused();`,
      errors: [ERROR],
      name: 'a helper that pipes the failure into an effect',
    },
  ],
  valid: [
    {
      code: `${IMPORT}const refusal = (count) => { return count > 1 ? ChecksFailed.make({ message: 'a' }) : undefined; }; const known = (name) => { return found.get(name) ?? ChecksFailed.make({ message: name }); }; const REFUSED = [refusal(2), known('a')];`,
      name: 'helpers that fail only for some input, in one expression',
    },
    {
      code: `${IMPORT}const TEXT = ChecksFailed.make({ message: 'new Violations' }).message; const textOf = (message) => { return ChecksFailed.make({ message }).message; }; const OTHER = textOf('a');`,
      name: 'a field read from a failure, whose object nothing keeps',
    },
    {
      code: `${IMPORT}const refusal = () => { return refusal(); }; const REFUSED = refusal();`,
      name: 'a helper that only ever calls itself',
    },
    {
      code: `${IMPORT}const refusal = () => { const failure = ChecksFailed.make({ message: 'a' }); return failure; }; const REFUSED = refusal();`,
      name: 'a gap on purpose: a helper that names the failure before it returns it',
    },
    {
      code: `${IMPORT}import { refusal } from './refusal.ts'; const REFUSED = refusal('a');`,
      name: 'a gap on purpose: a helper of another module',
    },
    {
      code: `import { PlatformError } from 'effect'; const signalledExit = (signal) => { return { exitCode: Effect.failSync(() => { return PlatformError.systemError({ description: signal }); }) }; }; const spawner = standInSpawner(signalledExit('SIGKILL'));`,
      name: 'a helper whose effect builds its failure on every run',
    },
    {
      code: `${IMPORT}const portOf = (text) => { if (text === '') { return Result.fail(ChecksFailed.make({ message: 'no port' })); } return Result.succeed(text); }; const PORT = Result.getOrThrow(portOf('80'));`,
      name: 'a helper that fails only for some input',
    },
    {
      code: `${IMPORT}const checks = Effect.fnUntraced(function* () { return yield* ChecksFailed.make({ message: 'new Violations' }); }); const program = checks();`,
      name: 'a function of an effect, which runs later',
    },
    {
      code: `${IMPORT}const refuse = function* () { return ChecksFailed.make({ message: 'new Violations' }); }; const steps = refuse();`,
      name: 'a generator, whose body has not run',
    },
    {
      code: `${IMPORT}const refusal = () => { return ChecksFailed.make({ message: 'new Violations' }); }; const check = () => { return Effect.fail(refusal()); };`,
      name: 'a helper called as a function runs',
    },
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
