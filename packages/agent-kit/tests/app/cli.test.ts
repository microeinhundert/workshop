import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Config, Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a run of the bin may take.
 */
const RUN_DEADLINE = Duration.seconds(15);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The arguments every command takes: pull request 7 of `acme/widgets`.
 */
const ARGS = ['--pr', '7', '--repository', 'acme/widgets'];

/**
 * A stand-in for `gh` that answers `gh api <path>` from the file of the case's `answers/` folder named after the path
 * (`/`, `?`, `&` and `=` written as `_`), and answers 404 on standard error where the case has no such file.
 */
const GH_STUB = unindent`
  #!/bin/sh
  [ "$1" = "api" ] || exit 64
  answer="$(dirname "$0")/../answers/$(printf '%s' "$2" | tr '/?&=' '____')"
  [ -f "$answer" ] || { echo "HTTP 404: Not Found ($2)" >&2; exit 1; }
  cat "$answer"
`;

/**
 * A pull request of `acme/widgets` that is open, not a draft, and ends in the commit `abc`.
 */
const OPEN_PULL = {
  changed_files: 1,
  draft: false,
  head: {
    sha: 'abc',
  },
  labels: [],
  state: 'open',
};

/**
 * A completed, successful check run of a name.
 */
const successOf = (name: string) => {
  return {
    conclusion: 'success',
    name,
    started_at: '2026-01-01T00:00:00Z',
    status: 'completed',
  };
};

/**
 * Runs the bin from the package's sources with the given arguments and a `gh` stand-in first on the `PATH`, answering
 * from the given files of the `answers/` folder.
 */
const run = Effect.fn('run')(function* (answers: FileTree, args: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const inherited = yield* Config.String('PATH');

  const root = yield* temporaryDirectory({
    ...answers,
    'bin/gh': GH_STUB,
  });

  const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts');

  yield* fileSystem.chmod(path.join(root, 'bin', 'gh'), 0o755);

  return yield* runBoundedProcess(
    ChildProcess.make('node', ['--no-warnings', bin, ...args], {
      cwd: root,
      env: {
        NODE_V8_COVERAGE: undefined,
        PATH: `${path.join(root, 'bin')}:${inherited}`,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );
});

/**
 * The answers of a pull request whose every required check succeeded.
 */
const GREEN: FileTree = {
  'answers/repos_acme_widgets_commits_abc_check-runs_per_page_100_page_1': {
    check_runs: Array.map(['Tasks', 'Coverage', 'Workflows', 'Check', 'Owner approval'], successOf),
    total_count: 5,
  },
  'answers/repos_acme_widgets_pulls_7': OPEN_PULL,
};

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('agent-kit bin', (it) => {
  it.effect(
    'merge-gate exits 0 and says passed where every required check succeeded',
    () => {
      return Effect.gen(function* () {
        const result = yield* run(GREEN, ['merge-gate', ...ARGS]);

        assert.strictEqual(result.stdout, 'merge-gate: passed\n');
        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'merge-gate exits 1 with a report that names the missing check',
    () => {
      return Effect.gen(function* () {
        const result = yield* run(
          {
            ...GREEN,
            'answers/repos_acme_widgets_commits_abc_check-runs_per_page_100_page_1': {
              check_runs: [successOf('Tasks')],
              total_count: 1,
            },
          },
          ['merge-gate', ...ARGS],
        );

        assert.include(result.stdout, 'merge-gate: refused\n- Required check "Coverage" has not run on the head commit.');
        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(1));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'owner-approval exits 0 for a pull request that changes no protected path',
    () => {
      return Effect.gen(function* () {
        const result = yield* run(
          {
            'answers/repos_acme_widgets_pulls_7': OPEN_PULL,
            'answers/repos_acme_widgets_pulls_7_files_per_page_100_page_1': [{ filename: 'README.md' }],
          },
          ['owner-approval', ...ARGS],
        );

        assert.strictEqual(result.stdout, 'owner-approval: passed\n');
        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'owner-approval exits 1 for a protected change an app labelled',
    () => {
      return Effect.gen(function* () {
        const labeled = {
          actor: {
            login: 'owner',
          },
          created_at: '2026-01-01T00:00:00Z',
          event: 'labeled',
          label: {
            name: 'owner-approved',
          },
          performed_via_github_app: {
            slug: 'claude',
          },
        };

        const result = yield* run(
          {
            'answers/repos_acme_widgets': {
              owner: {
                login: 'owner',
              },
            },
            'answers/repos_acme_widgets_issues_7_events_per_page_100_page_1': [labeled],
            'answers/repos_acme_widgets_pulls_7': {
              ...OPEN_PULL,
              labels: [{ name: 'owner-approved' }],
            },
            'answers/repos_acme_widgets_pulls_7_files_per_page_100_page_1': [{ filename: 'harness.config.ts' }],
          },
          ['owner-approval', ...ARGS],
        );

        assert.include(result.stdout, 'owner-approval: refused');
        assert.include(result.stdout, 'GitHub App `claude`');
        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(1));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2, distinct from a refusal, where GitHub cannot be read',
    () => {
      return Effect.gen(function* () {
        const result = yield* run({}, ['merge-gate', ...ARGS]);

        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(2));
        assert.include(result.stderr, 'HTTP 404');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2 where gh prints no JSON',
    () => {
      return Effect.gen(function* () {
        const result = yield* run(
          {
            'answers/repos_acme_widgets_pulls_7': 'not json',
          },
          ['merge-gate', ...ARGS],
        );

        assert.strictEqual(result.exitCode, ChildProcessSpawner.ExitCode(2));
        assert.include(result.stderr, 'did not print JSON');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2, not 1 (refused), on a usage error',
    () => {
      return Effect.gen(function* () {
        const unknownFlag = yield* run({}, ['merge-gate', ...ARGS, '--bogus']);
        const missingFlag = yield* run({}, ['merge-gate', '--pr', '7']);
        const badPull = yield* run({}, ['merge-gate', '--pr', '0', '--repository', 'acme/widgets']);
        const badRepository = yield* run({}, ['merge-gate', '--pr', '7', '--repository', 'widgets']);

        assert.deepStrictEqual([unknownFlag.exitCode, missingFlag.exitCode, badPull.exitCode, badRepository.exitCode], Array.map([2, 2, 2, 2], ChildProcessSpawner.ExitCode));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'does not exit 0 (passed) without a subcommand or for --help alone',
    () => {
      return Effect.gen(function* () {
        const bare = yield* run({}, []);
        const help = yield* run({}, ['--help']);

        assert.strictEqual(bare.exitCode, ChildProcessSpawner.ExitCode(2));
        assert.strictEqual(help.exitCode, ChildProcessSpawner.ExitCode(2));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'exits 2, not 0 (passed), where a built-in flag ends the program as a success before any verdict',
    () => {
      return Effect.gen(function* () {
        const help = yield* run(GREEN, ['merge-gate', ...ARGS, '--help']);
        const version = yield* run(GREEN, ['merge-gate', ...ARGS, '--version']);

        assert.deepStrictEqual([help.exitCode, version.exitCode], Array.map([2, 2], ChildProcessSpawner.ExitCode));
        assert.notInclude(help.stdout, 'passed');
        assert.include(help.stderr, 'no verdict');
      });
    },
    CASE_TIMEOUT,
  );
});
