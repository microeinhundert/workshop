import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Effect } from 'effect';

import { SAVED_CACHE_KEYS_CONSTRUCTOR } from '#src/features/workflows/lib/saved-cache-keys-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';
import { ACTION_REPOSITORY, WORKFLOW_REPOSITORY } from '#tests/helpers/workflow-repositories.ts';

layer(NodeServices.layer)('Saved cache keys', (it) => {
  it.effect('reports every cache key a workflow restores that no workflow saves', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(SAVED_CACHE_KEYS_CONSTRUCTOR, WORKFLOW_REPOSITORY);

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
