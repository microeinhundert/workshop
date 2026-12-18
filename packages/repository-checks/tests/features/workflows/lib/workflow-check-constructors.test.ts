import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type CheckConstructor, CheckIdSchema } from '@microeinhundert/workspace-checks';
import { type FileTree, runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { CI_COVERS_CHECK_CONSTRUCTOR, PINNED_ACTIONS_CONSTRUCTOR, SAVED_CACHE_KEYS_CONSTRUCTOR } from '#src/features/workflows/lib/workflow-check-constructors.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A CI workflow that runs the format check and the tests with coverage, uses one action by its tag, restores a cache
 * key nothing saves.
 */
const CI = unindent`
  on: [push]
  jobs:
    tasks:
      steps:
        - uses: actions/checkout@v4
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: turbo-cache
        - run: npx turbo run fmt:check test:coverage
`;

/**
 * A release workflow that calls CI.
 */
const RELEASE = unindent`
  on: [push]
  jobs:
    verify:
      uses: ./.github/workflows/ci.yml
`;

/**
 * A repository whose root `check` script runs the format check, the lint and the tests, with the workflows above.
 */
const REPOSITORY: FileTree = {
  '.github/workflows/ci.yml': CI,
  '.github/workflows/release.yml': RELEASE,
  'package.json': {
    name: 'root',
    scripts: {
      check: 'turbo run fmt:check lint test && turbo boundaries',
    },
    workspaces: [],
  },
};

/**
 * A repository whose composite action uses an action by its tag, restores a key the workflow saves and one nothing
 * saves, and saves the key the workflow restores; a folder of its actions folder without an `action.yml` is no action.
 */
const ACTION_REPOSITORY: FileTree = {
  '.github/actions/install/action.yml': unindent`
    name: Install
    runs:
      using: composite
      steps:
        - uses: actions/setup-node@v6
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: node-modules
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: npm-cache
        - uses: actions/cache/save@0123456789abcdef0123456789abcdef01234567
          with:
            key: browsers
  `,
  '.github/actions/notes/README.md': 'Notes on the actions.\n',
  '.github/actions/README.md': 'The repository’s composite actions.\n',
  '.github/workflows/ci.yml': unindent`
    on: [push]
    jobs:
      tasks:
        steps:
          - uses: ./.github/actions/install
          - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
            with:
              key: browsers
          - uses: actions/cache/save@0123456789abcdef0123456789abcdef01234567
            with:
              key: node-modules
  `,
  'package.json': {
    name: 'root',
    workspaces: [],
  },
};

/**
 * The new Violations of the Check a constructor builds with its defaults, over the repository of the given files.
 */
const newViolations = Effect.fn('newViolations')(function* (constructor: CheckConstructor, files: FileTree) {
  const root = yield* temporaryRepository(files);
  const check = yield* builtCheck(constructor);
  const run = yield* runCheck(check, root);

  return run.newViolations;
});

layer(NodeServices.layer)('Workflow checks', (it) => {
  it.effect('reports each task of the root `check` script that no step of CI runs, as CI would run it', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(CI_COVERS_CHECK_CONSTRUCTOR, REPOSITORY);

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('ci-covers-check'),
          fix: 'Run it in a step of .github/workflows/ci.yml, a task of the root `check` script in its `turbo run` (`test` as `test:coverage`) and `turbo boundaries` as a command of its own.',
          message: 'The root `check` script runs lint, which no step of .github/workflows/ci.yml runs, so CI lets a pull request pass without it.',
          subject: 'lint',
        },
        {
          entry: CheckIdSchema.make('ci-covers-check'),
          fix: 'Run it in a step of .github/workflows/ci.yml, a task of the root `check` script in its `turbo run` (`test` as `test:coverage`) and `turbo boundaries` as a command of its own.',
          message: 'The root `check` script runs boundaries, which no step of .github/workflows/ci.yml runs, so CI lets a pull request pass without it.',
          subject: 'boundaries',
        },
      ]);
    });
  });

  it.effect('reports a root manifest without a `check` script', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(CI_COVERS_CHECK_CONSTRUCTOR, {
        ...REPOSITORY,
        'package.json': {
          name: 'root',
          workspaces: [],
        },
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('ci-covers-check'),
          fix: 'Add the `check` script, the command line `npm run check` runs, to the root package.json.',
          message: 'The root package.json has no `check` script, so nothing tells which checks CI must run.',
          subject: 'package.json',
        },
      ]);
    });
  });

  it.effect('reports a repository without the CI workflow', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(CI_COVERS_CHECK_CONSTRUCTOR, {
        '.github/workflows/release.yml': RELEASE,
        'package.json': REPOSITORY['package.json'] ?? {},
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('ci-covers-check'),
          fix: 'Add .github/workflows/ci.yml, which runs the root `check` script’s tasks on every pull request.',
          message: 'The repository has no .github/workflows/ci.yml, so CI runs none of the root `check` script’s tasks.',
          subject: '.github/workflows/ci.yml',
        },
      ]);
    });
  });

  it.effect('reports every action, called workflow and image not pinned to a full commit or digest', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(PINNED_ACTIONS_CONSTRUCTOR, REPOSITORY);

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('pinned-actions'),
          fix: 'Pin it to a full commit (`owner/repo@<40 hex digits> # v1.2.3`), or an image to its digest (`docker://image@sha256:<digest>`).',
          message: 'ci.yml tasks: actions/checkout@v4 is not pinned to a full commit or digest: a tag or a branch can move to other code after review.',
          subject: 'ci.yml tasks: actions/checkout@v4',
        },
      ]);
    });
  });

  it.effect('reports every cache key a workflow restores that no workflow saves', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(SAVED_CACHE_KEYS_CONSTRUCTOR, REPOSITORY);

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('saved-cache-keys'),
          fix: 'Save the key in an `actions/cache/save` step of the workflows, or restore a key one of them saves.',
          message: 'ci.yml tasks key: turbo-cache is restored, but no `actions/cache/save` step of any workflow saves it, so the restore always misses.',
          subject: 'ci.yml tasks key: turbo-cache',
        },
      ]);
    });
  });

  it.effect('reports an action a composite action uses that is not pinned, naming the action', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(PINNED_ACTIONS_CONSTRUCTOR, ACTION_REPOSITORY);

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('pinned-actions'),
          fix: 'Pin it to a full commit (`owner/repo@<40 hex digits> # v1.2.3`), or an image to its digest (`docker://image@sha256:<digest>`).',
          message: 'actions/install/action.yml runs: actions/setup-node@v6 is not pinned to a full commit or digest: a tag or a branch can move to other code after review.',
          subject: 'actions/install/action.yml runs: actions/setup-node@v6',
        },
      ]);
    });
  });

  it.effect('reads the cache steps of composite actions beside the workflows’ jobs, reporting the key nothing saves', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(SAVED_CACHE_KEYS_CONSTRUCTOR, ACTION_REPOSITORY);

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('saved-cache-keys'),
          fix: 'Save the key in an `actions/cache/save` step of the workflows, or restore a key one of them saves.',
          message: 'actions/install/action.yml runs key: npm-cache is restored, but no `actions/cache/save` step of any workflow saves it, so the restore always misses.',
          subject: 'actions/install/action.yml runs key: npm-cache',
        },
      ]);
    });
  });
});
