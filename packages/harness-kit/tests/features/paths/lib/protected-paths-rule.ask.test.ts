import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { bashIn, outcomes, projectPolicies, protectedProject, questionTo } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that protects `secrets/` and one file of `config/` from shell writes, with self-protection switched
 * off, so that `protected-paths` answers alone.
 */
const PROTECTED_ALONE = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/**', 'config/app.json'],
      },
      use: 'protected-paths',
    },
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
};

/**
 * How `protected-paths` alone answers each of the given commands at a project's root.
 */
const answered = Effect.fnUntraced(function* (commands: readonly string[]) {
  const project = yield* protectedProject(PROTECTED_ALONE);
  const list = yield* projectPolicies(project);

  return yield* outcomes(list, project.root, commands);
});

layer(SESSION_STATE_LAYER)('protected-paths over what it cannot resolve', (it) => {
  it.effect('asks about a write or evaluated code it cannot resolve', () => {
    return Effect.gen(function* () {
      const found = yield* answered(['read d; echo k > "$d/token"', 'eval "$cmd"', 'echo k > "$(mktemp)"', 'echo "unterminated']);

      assert.deepStrictEqual(found, ['ask', 'ask', 'ask', 'ask']);
    });
  });

  it.effect('asks about a pattern that may name a protected path, lets one that cannot through and refuses one that lies in a protected folder', () => {
    return Effect.gen(function* () {
      const found = yield* answered(['rm -f secret*/token', 'rm -f config/*.json', 'echo k | tee config/{app,web}.json', 'rm -f dist/*.js', 'rm -f config/*.yaml', 'rm -f secrets/*.key']);

      assert.deepStrictEqual(found, ['ask', 'ask', 'ask', 'allow', 'allow', 'refuse']);
    });
  });

  it.effect('refuses a removal of a folder that holds a protected path, and a write a failed cd would leave in one', () => {
    return Effect.gen(function* () {
      const found = yield* answered(['rm -rf config', 'cd /nonexistent-folder; echo k > secrets/token', 'rm -rf config/other.json']);

      assert.deepStrictEqual(found, ['refuse', 'refuse', 'allow']);
    });
  });

  it.effect('names the protected paths in its question', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_ALONE);
      const list = yield* projectPolicies(project);
      const question = yield* questionTo(list, bashIn(project.root, 'rm -f config/*.json'));

      assert.include(question, '`rm ');
      assert.include(question, 'a pattern the shell expands, which may name a protected path');
      assert.include(question, 'the paths this configuration protects (secrets/**, config/app.json)');
    });
  });
});
