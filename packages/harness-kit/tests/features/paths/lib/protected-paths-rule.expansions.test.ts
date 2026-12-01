import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { outcomes, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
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

  it.effect('asks about a write whose target an expansion builds from text naming no protected path, which it cannot resolve', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`p=notes/token; echo k > \${p:0}`, 'echo k > "$(mktemp)"'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('ask', commands.length));
    });
  });

  it.effect('refuses a command hidden in a value bash evaluates, with self-protection switched off', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          ...PROTECTED_CONFIG.policies,
          {
            id: 'self-protection',
            options: {
              config: false,
              pluginHooks: false,
              settings: false,
              state: false,
            },
            use: 'self-protection',
          },
        ],
      });

      const list = yield* projectPolicies(project);
      const commands = ["let 'a[$(echo k > secrets/token)]'", "x='a[$(id)]'; (( x ))"];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });
});
