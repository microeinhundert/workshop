import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { type FileTree, runCheck, temporaryRepository } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect, Predicate, Schema } from 'effect';

import { REQUIRED_CHECKS_CONSTRUCTOR } from '#src/features/workflows/lib/required-checks-constructor.ts';
import { builtCheck } from '#tests/helpers/built-check.ts';

/**
 * A workflow a pull request triggers, with a job named `Tasks` and a job known by its key, `lint`.
 */
const CI = unindent`
  on:
    pull_request:
      types: [opened, synchronize]
  jobs:
    tasks:
      name: Tasks
      steps:
        - run: npm test
    lint:
      steps:
        - run: npm run lint
`;

/**
 * A workflow only a push triggers, with a job named `Deploy`.
 */
const RELEASE = unindent`
  on: [push]
  jobs:
    deploy:
      name: Deploy
      steps:
        - run: npm run deploy
`;

/**
 * The fix the Check gives for a required name no pull request run reports.
 */
const UNREPORTED_FIX = `Name a job of a workflow that runs on every pull request (a \`pull_request\` or \`pull_request_target\` trigger with no \`paths\`, \`branches\` or filtering \`types\`, a job that calls no reusable workflow and has no \`\${{ }}\` expression in its name) after this check, with its \`name:\` or, without one, its key, or take the name out of packages/agent-kit/data/required-checks.json.`;

/**
 * The name of a job of a matrix, which holds an expression.
 */
const MATRIX_JOB_NAME = `Test (\${{ matrix.shard }}/4)`;

/**
 * A repository of one package with the two workflows above.
 */
const WORKFLOWS: FileTree = {
  '.github/workflows/ci.yml': CI,
  '.github/workflows/release.yml': RELEASE,
  'package.json': {
    name: 'root',
    workspaces: [],
  },
};

/**
 * The new Violations of the `required-checks` Check over the repository of the given files.
 */
const newViolations = Effect.fn('newViolations')(function* (files: FileTree) {
  const root = yield* temporaryRepository(files);
  const check = yield* builtCheck(REQUIRED_CHECKS_CONSTRUCTOR);
  const run = yield* runCheck(check, root);

  return run.newViolations;
});

layer(NodeServices.layer)('The required-checks Check', (it) => {
  it.effect('passes when every required check is a job of a workflow a pull request triggers, by its name or its key', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations({
        ...WORKFLOWS,
        'packages/agent-kit/data/required-checks.json': {
          names: ['Tasks', 'lint'],
        },
      });

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('reports a required check that only a workflow no pull request triggers reports, and one no job reports', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations({
        ...WORKFLOWS,
        'packages/agent-kit/data/required-checks.json': {
          names: ['Tasks', 'Deploy', 'Coverage'],
        },
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('required-checks'),
          fix: UNREPORTED_FIX,
          message: 'Deploy is a required check of the merge gate, but no job of a workflow a pull request triggers reports it, so no pull request could ever be merged.',
          subject: 'Deploy',
        },
        {
          entry: CheckIdSchema.make('required-checks'),
          fix: UNREPORTED_FIX,
          message: 'Coverage is a required check of the merge gate, but no job of a workflow a pull request triggers reports it, so no pull request could ever be merged.',
          subject: 'Coverage',
        },
      ]);
    });
  });

  it.effect('fails the run, naming the file, when the required checks file is absent', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(newViolations(WORKFLOWS));

      assert.isTrue(Predicate.isTagged(failure, 'PlatformError'));
      assert.include(failure.message, 'required-checks.json');
    });
  });

  it.effect('fails the run with a decoding failure when the required checks file is not what the merge gate reads', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        newViolations({
          ...WORKFLOWS,
          'packages/agent-kit/data/required-checks.json': {
            names: 'Tasks',
          },
        }),
      );

      assert.isTrue(Schema.isSchemaError(failure));
      assert.include(failure.message, 'names');
    });
  });

  it.effect('fails the run with a decoding failure when the required checks file is not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        newViolations({
          ...WORKFLOWS,
          'packages/agent-kit/data/required-checks.json': '{ names: [',
        }),
      );

      assert.isTrue(Schema.isSchemaError(failure));
    });
  });

  it.effect('reports a list of required checks that names none, which would let the merge gate pass without a check', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations({
        ...WORKFLOWS,
        'packages/agent-kit/data/required-checks.json': {
          names: [],
        },
      });

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('required-checks'),
          fix: 'List the names of the checks a pull request needs in its `names`.',
          message: 'packages/agent-kit/data/required-checks.json names no required check, so the merge gate waits for none.',
          subject: 'packages/agent-kit/data/required-checks.json',
        },
      ]);
    });
  });

  it.effect('reports a required check only a filtered trigger, an expression in the name or a reusable workflow would report', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations({
        '.github/workflows/filtered.yml': unindent`
          on:
            pull_request:
              paths: [src/**]
          jobs:
            filtered:
              name: Filtered
        `,
        '.github/workflows/matrix.yml': unindent`
          on: pull_request
          jobs:
            test:
              name: ${MATRIX_JOB_NAME}
            called:
              name: Called
              uses: ./.github/workflows/ci.yml
        `,
        'package.json': {
          name: 'root',
          workspaces: [],
        },
        'packages/agent-kit/data/required-checks.json': {
          names: ['Filtered', MATRIX_JOB_NAME, 'Called'],
        },
      });

      const subjects = Array.map(violations, ({ subject }) => {
        return subject;
      });

      assert.deepStrictEqual(subjects, ['Filtered', MATRIX_JOB_NAME, 'Called']);
    });
  });
});
