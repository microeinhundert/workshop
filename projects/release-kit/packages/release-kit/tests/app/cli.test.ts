import { NodeServices } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Config, Duration, Effect, FileSystem, Path, pipe, Predicate, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import manifest from '#package.json' with { type: 'json' };
import { shippedWorkflowFile } from '#src/shared/api/shipped-workflow.ts';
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
 * A repository with a pending changeset whose `@changesets/read`, as the bin imports it, throws a `TypeError`, as a bug
 * in Changesets would: `stub/register.mjs` is the module to preload, which points the import at
 * `stub/throwing-read.mjs`. No real input makes Changesets throw one, since it validates what it reads.
 */
const THROWING_CHANGESETS: FileTree = {
  '.changeset/widgets-fold.md': '---\n"@acme/widgets": minor\n---\n\nWidgets fold flat.\n',
  'stub/hooks.mjs': unindent`
    export const resolve = (specifier, context, next) => {
      if (specifier === '@changesets/read') {
        return { shortCircuit: true, url: new URL('./throwing-read.mjs', import.meta.url).href };
      }

      return next(specifier, context);
    };
  `,
  'stub/register.mjs': unindent`
    import { register } from 'node:module';

    register('./hooks.mjs', import.meta.url);
  `,
  'stub/throwing-read.mjs': unindent`
    export const readChangesets = () => {
      throw new TypeError('Changesets misread a changeset');
    };

    export default readChangesets;
  `,
};

/**
 * What a case adds to a run of the bin: environment variables, files of the repository beside its manifest and
 * configuration, and a module of the repository Node imports before the bin (`--import`).
 */
interface BinSetting {
  readonly env?: { readonly [Name in string]: string };
  readonly files?: FileTree;
  readonly preload?: string;
}

/**
 * Runs the bin from the package's sources, `release-kit plan --config release.config.ts`, in a repository whose
 * `release.config.ts` is the given text, as a job of `acme/widgets` would (outside GitHub Actions unless the case says
 * so, with what the case adds); returns its exit code and what it wrote, or fails when it has not ended by
 * {@link RUN_DEADLINE}.
 */
const planIn = Effect.fn('planIn')(function* (configText: string, inActions: boolean, { env = {}, files = {}, preload }: BinSetting = {}) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    ...files,
    'package.json': WIDGETS_MANIFEST,
    'release.config.ts': configText,
  });

  const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'bin.ts');
  const preloads = Predicate.isUndefined(preload) ? [] : ['--import', path.join(root, preload)];

  return yield* runBoundedProcess(
    ChildProcess.make('node', [...preloads, '--no-warnings', bin, 'plan', '--config', 'release.config.ts'], {
      cwd: root,
      env: {
        GITHUB_ACTIONS: inActions ? 'true' : undefined,
        GITHUB_OUTPUT: undefined,
        GITHUB_REPOSITORY: 'acme/widgets',
        GITHUB_STEP_SUMMARY: undefined,
        NODE_COMPILE_CACHE: inject('compileCache'),
        NODE_DISABLE_COMPILE_CACHE: undefined,
        NODE_V8_COVERAGE: undefined,
        ...env,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );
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
          env: {
            GITHUB_ACTIONS: '',
            GITHUB_API_URL: '',
            GITHUB_OUTPUT: '',
            GITHUB_STEP_SUMMARY: '',
            GITHUB_TOKEN: '',
            npm_config_registry: '',
          },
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
    'writes a bug Changesets throws (a TypeError) to standard error once, with its stack, and ends with 1',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          files: THROWING_CHANGESETS,
          preload: 'stub/register.mjs',
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(run.stdout, '');
        assert.strictEqual(String.split(run.stderr, 'TypeError: Changesets misread a changeset').length, 2);
        assert.include(run.stderr, 'stub/throwing-read.mjs');
        assert.notInclude(run.stderr, 'Fix:');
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
    'refuses to run under a workflow file other than the one release-kit ships, naming the file and the fix',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          env: {
            RELEASE_KIT_WORKFLOW: 'release-kit.yml',
          },
          files: {
            'release-kit.yml': 'name: release-kit\n',
          },
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.strictEqual(run.stdout, '');
        assert.include(run.stderr, `The workflow file this job runs, release-kit.yml, differs from the workflow release-kit ${manifest.version} ships`);
        assert.include(run.stderr, '\nFix: Run `npx release-kit workflow`');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'runs under the workflow file it ships',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);
        const shipped = yield* shippedWorkflowFile();

        const run = yield* planIn(module, false, {
          env: {
            RELEASE_KIT_WORKFLOW: shipped,
          },
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'takes an empty workflow file as none',
    () => {
      return Effect.gen(function* () {
        const module = yield* configModuleText(VALID_CONFIG);

        const run = yield* planIn(module, false, {
          env: {
            RELEASE_KIT_WORKFLOW: '',
          },
        });

        assert.notInclude(run.stderr, 'RELEASE_KIT_WORKFLOW');
        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'writes the workflow it ships with no GitHub token or repository set, never asking `gh` for one',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const inherited = yield* Config.String('PATH');

        const root = yield* temporaryDirectory({
          // A `gh` that leaves a mark where it is run, since release-kit keeps the output of `gh` to itself.
          'bin/gh': '#!/bin/sh\ntouch "$(dirname "$0")/../gh-was-called"\nexit 1\n',
          'package.json': WIDGETS_MANIFEST,
        });

        yield* fileSystem.chmod(path.join(root, 'bin', 'gh'), 0o755);

        const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'bin.ts');

        const run = yield* runBoundedProcess(
          ChildProcess.make('node', ['--no-warnings', bin, 'workflow'], {
            cwd: root,
            env: {
              GH_TOKEN: undefined,
              GITHUB_ACTIONS: undefined,
              GITHUB_REPOSITORY: undefined,
              GITHUB_TOKEN: undefined,
              NODE_COMPILE_CACHE: inject('compileCache'),
              NODE_DISABLE_COMPILE_CACHE: undefined,
              NODE_V8_COVERAGE: undefined,
              PATH: `${path.join(root, 'bin')}:${inherited}`,
            },
            extendEnv: true,
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
          RUN_DEADLINE,
        );

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0), run.stderr);
        const askedGh = yield* fileSystem.exists(path.join(root, 'gh-was-called'));

        assert.isFalse(askedGh, 'release-kit asked `gh` for a token');
        assert.include(run.stdout, 'Wrote the workflow the installed release-kit ships to `.github/workflows/release-kit.yml`');
      });
    },
    CASE_TIMEOUT,
  );
});
