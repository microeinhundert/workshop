import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Effect } from 'effect';

import { CI_COVERS_CHECK_CONSTRUCTOR } from '#src/features/workflows/lib/ci-covers-check-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';
import { RELEASE_WORKFLOW, WORKFLOW_REPOSITORY } from '#tests/helpers/workflow-repositories.ts';

layer(NodeServices.layer)('CI covers check', (it) => {
  it.effect('reports each task of the root `check` script that no step of CI runs, as CI would run it', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(CI_COVERS_CHECK_CONSTRUCTOR, WORKFLOW_REPOSITORY);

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
        ...WORKFLOW_REPOSITORY,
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
        '.github/workflows/release.yml': RELEASE_WORKFLOW,
        'package.json': WORKFLOW_REPOSITORY['package.json'] ?? {},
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
});
