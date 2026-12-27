import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Effect } from 'effect';

import { PINNED_ACTIONS_CONSTRUCTOR } from '#src/features/workflows/lib/pinned-actions-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';
import { ACTION_REPOSITORY, WORKFLOW_REPOSITORY } from '#tests/helpers/workflow-repositories.ts';

layer(NodeServices.layer)('Pinned actions', (it) => {
  it.effect('reports every action, called workflow and image not pinned to a full commit or digest', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(PINNED_ACTIONS_CONSTRUCTOR, WORKFLOW_REPOSITORY);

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
});
