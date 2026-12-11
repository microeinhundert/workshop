import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type CheckConstructor, CheckIdSchema } from '@microeinhundert/workspace-checks';
import { type FileTree, runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Effect } from 'effect';

import { CI_CALLER_PERMISSIONS_CONSTRUCTOR, CI_COVERS_CHECK_CONSTRUCTOR, PINNED_ACTIONS_CONSTRUCTOR, SAVED_CACHE_KEYS_CONSTRUCTOR } from '#src/features/workflows/lib/workflow-check-constructors.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A CI workflow that runs the format check and the tests with coverage, uses one action by its tag, restores a cache
 * key nothing saves and asks for `contents: read`.
 */
const CI = unindent`
  on: [push]
  jobs:
    tasks:
      permissions:
        contents: read
      steps:
        - uses: actions/checkout@v4
        - uses: actions/cache/restore@0123456789abcdef0123456789abcdef01234567
          with:
            key: turbo-cache
        - run: npx turbo run fmt:check test:coverage
`;

/**
 * A release workflow that calls CI without granting it anything.
 */
const RELEASE = unindent`
  on: [push]
  permissions: {}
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

  it.effect('reports every permission CI asks for that a job calling it does not grant', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(CI_CALLER_PERMISSIONS_CONSTRUCTOR, REPOSITORY);

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('ci-caller-permissions'),
          fix: 'Grant the scope in the calling job’s `permissions:` block (or its workflow’s, when the job has none).',
          message: 'release.yml verify: contents: read is asked for by a job of ci.yml, but the job that calls ci.yml does not grant it, and a called workflow gets no more than its caller grants.',
          subject: 'release.yml verify: contents: read',
        },
      ]);
    });
  });

  it.effect('reports a CI workflow that no job calls, so that the permissions check does not pass for want of callers', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(CI_CALLER_PERMISSIONS_CONSTRUCTOR, {
        '.github/workflows/ci.yml': CI,
        'package.json': REPOSITORY['package.json'] ?? {},
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('ci-caller-permissions'),
          fix: 'Call ci.yml from the workflows that verify a commit before they release it, or remove the Check from the configuration.',
          message: 'No job of the workflows calls ci.yml, so no caller’s permissions are checked.',
          subject: 'ci.yml',
        },
      ]);
    });
  });
});
