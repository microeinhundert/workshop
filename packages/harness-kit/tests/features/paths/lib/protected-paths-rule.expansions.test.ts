import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that protects `secrets/` from shell writes.
 */
const PROTECTED_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/**'],
      },
      use: 'protected-paths',
    },
  ],
};

layer(SESSION_STATE_LAYER)('protected-paths over expansions', (it) => {
  it.effect(`refuses a write whose target a \${…} or a substitution builds from text naming a protected path`, () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`p=secrets/token; echo k > \${p:0}`, `p=secrets/token; echo k > "\${p%zz}"`, 'echo k > "$(echo secrets)/token"', 'd=$(echo secrets); echo k > "$d/token"'];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('lets a write whose target a variable builds elsewhere through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`p=notes/token; echo k > \${p:0}`, 'echo k > "$(mktemp)"'];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(false, commands.length));
    });
  });
});
