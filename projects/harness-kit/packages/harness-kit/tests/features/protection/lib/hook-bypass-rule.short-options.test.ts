import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('hook-bypass short option clusters', (it) => {
  it.effect('reads a commit cluster up to its first option that takes a value: -n before it skips the hooks, an n in the value does not', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {});
      const list = yield* projectPolicies(project, {});
      const skipping = ['git commit -nm wip', 'git commit -anm wip', 'git commit -an', 'git commit -sn -m wip'];
      const keeping = ['git commit -mfinal', 'git commit -amfixing', 'git commit -Fnotes.txt', 'git commit -Cnext', 'git commit -uno -m wip', 'git commit -Snkey -m wip', 'git commit -tnotes.txt'];

      const skipped = yield* refusals(list, project.root, skipping);
      const kept = yield* refusals(list, project.root, keeping);

      assert.deepStrictEqual(skipped, Array.replicate(true, skipping.length));
      assert.deepStrictEqual(kept, Array.replicate(false, keeping.length));
    });
  });
});
