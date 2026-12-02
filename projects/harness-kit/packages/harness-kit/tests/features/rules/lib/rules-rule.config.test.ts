import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Path } from 'effect';

import { configPolicies } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { filesBelow } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A central configuration with a rules entry whose relative source lies beside it, and a repository configuration in
 * another folder that extends it and adds a rules entry of its own, also with a relative source; the repository
 * configuration's path.
 */
const extendingRules = Effect.fn('extendingRules')(function* () {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'central/harness.config.json': {
      policies: [
        {
          id: 'central-rules',
          options: {
            sources: [
              {
                from: 'rules',
                scope: 'always',
              },
            ],
          },
          use: 'rules',
        },
      ],
    },
    'central/rules/central.md': 'central rule\n',
    'repository/harness.config.json': {
      extend: '../central/harness.config.json',
      policies: [
        {
          id: 'local-rules',
          options: {
            sources: [
              {
                from: 'rules',
                scope: 'always',
              },
            ],
            target: '.claude/rules/local',
          },
          use: 'rules',
        },
      ],
    },
    'repository/rules/local.md': 'local rule\n',
  });

  return path.join(root, 'repository', 'harness.config.json');
});

layer(SESSION_STATE_LAYER)('RULES_CONSTRUCTOR in a configuration', (it) => {
  it.effect('resolves a relative source against the configuration that names it, central or local', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const configFile = yield* extendingRules();
      const cwd = yield* temporaryDirectory();
      const policies = yield* configPolicies(BUILT_IN_CONSTRUCTORS, configFile);

      const contexts = yield* Effect.forEach(
        Array.filter(policies, (policy) => {
          return Array.contains(['central-rules', 'local-rules'], policy.id);
        }),
        (policy) => {
          return policy.run(sessionStartIn(cwd)).pipe(placedAt(cwd));
        },
        {
          concurrency: 1,
        },
      );

      const written = yield* filesBelow(path.join(cwd, '.claude', 'rules'));

      assert.lengthOf(contexts, 2);
      assert.deepStrictEqual(
        Array.map(contexts, (decision) => {
          return decision._tag;
        }),
        ['Allow', 'Allow'],
      );
      assert.deepStrictEqual(written, ['harness/central.md: central rule', 'local/local.md: local rule']);
    });
  });
});
