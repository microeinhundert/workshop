import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { editIn } from '#tests/helpers/protected-project.ts';
import { referenceWorld } from '#tests/helpers/reference-harness.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A Rails repository.
 */
const RUBY_FILES = {
  'db/migrate/.keep': '',
  Gemfile: "source 'https://rubygems.org'\n",
};

layer(SESSION_STATE_LAYER)('The reference configuration screens tool calls', (it) => {
  it.effect(
    'P9: refuses a new migration whose timestamp is not the time it is written',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const world = yield* referenceWorld({
          repository: RUBY_FILES,
        });

        const run = yield* world.run(editIn(world.root, 'Write', path.join(world.root, 'db/migrate/20000101000000_add_users.rb')));

        assert.strictEqual(run.exitCode, 2);
        assert.include(run.stderr, '20000101000000');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
