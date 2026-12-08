import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';

/**
 * How long a run of the bin may take: starting Node on the sources and planning takes a second or two, far below it.
 */
const RUN_DEADLINE = Duration.seconds(15);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The manifest of a repository of one npm workspace named `@acme/widgets` whose manifest names `acme/widgets`.
 */
const WIDGETS_MANIFEST = {
  name: '@acme/widgets',
  repository: {
    type: 'git',
    url: 'git+https://github.com/acme/widgets.git',
  },
  type: 'module',
  version: '1.0.0',
};

/**
 * Runs the bin from the package's sources, `release-kit plan --config release.config.ts`, in a repository whose
 * `release.config.ts` is the given text, as a job of `acme/widgets` would (outside GitHub Actions unless the case says
 * so, with the environment variables the case adds); returns its exit code and what it wrote, or fails when it has not
 * ended by {@link RUN_DEADLINE}.
 */
const planIn = Effect.fn('planIn')(function* (configText: string, inActions: boolean, env: { readonly [Name in string]: string } = {}) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'package.json': WIDGETS_MANIFEST,
    'release.config.ts': configText,
  });

  const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'bin.ts');

  return yield* runProcess(
    ChildProcess.make('node', ['--no-warnings', bin, 'plan', '--config', 'release.config.ts'], {
      cwd: root,
      env: {
        GITHUB_ACTIONS: inActions ? 'true' : undefined,
        GITHUB_OUTPUT: undefined,
        GITHUB_REPOSITORY: 'acme/widgets',
        GITHUB_STEP_SUMMARY: undefined,
        NODE_V8_COVERAGE: undefined,
        ...env,
      },
      extendEnv: true,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  ).pipe(Effect.timeout(RUN_DEADLINE));
});

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('release-kit bin', (it) => {
  it.effect(
    'prints the plan and ends, even when the configuration keeps a timer running',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);
        const run = yield* planIn(`setInterval(() => {}, 1000);\n${module}`, false);

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.strictEqual(run.stdout, '{"approved":[],"awaitingApproval":[],"deploys":[],"drift":[],"notices":[],"project":"widgets","rejected":[],"releases":[],"signOffs":[],"siteDeploys":[],"siteReleases":[],"superseded":[]}\n');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'reads a platform variable set but empty as unset, and plans',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          GITHUB_ACTIONS: '',
          GITHUB_API_URL: '',
          GITHUB_OUTPUT: '',
          GITHUB_STEP_SUMMARY: '',
          GITHUB_TOKEN: '',
          npm_config_registry: '',
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.include(run.stdout, '"project":"widgets"');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'writes a defect to standard error and ends with 1',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);
        const valid = pipe(module, String.replace('export default ', 'const valid = '));
        const run = yield* planIn(`${valid}export default { ...valid, get name() { throw new Error('the name getter broke'); } };\n`, false);

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, 'the name getter broke');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'annotates a failure with its fix on the workflow run, and prints it once with its fix',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText({
          ...VALID_CONFIG,
          prerelease: 'beta',
        });

        const run = yield* planIn(module, true);

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, '::error title=release-kit%3A action needed::');
        assert.include(run.stderr, '%0AFix: Correct ');
        assert.include(run.stderr, '\nFix: Correct ');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'refuses to run under a reusable workflow of another release-kit version, naming both versions and the fix',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          RELEASE_KIT_WORKFLOW_VERSION: '9.9.9',
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(run.stdout, '');
        assert.include(run.stderr, 'release-kit 0.0.0 runs under the reusable workflow of release-kit 9.9.9');
        assert.include(run.stderr, '\nFix: ');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'runs under a reusable workflow of its own version',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          RELEASE_KIT_WORKFLOW_VERSION: '0.0.0',
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'takes an empty workflow version as none',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          RELEASE_KIT_WORKFLOW_VERSION: '',
        });

        assert.notInclude(run.stderr, 'RELEASE_KIT_WORKFLOW_VERSION');
        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    CASE_TIMEOUT,
  );
});
