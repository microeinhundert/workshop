import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { answeredIn, bashIn, expecting, type Outcome, projectPolicies, protectedProject, questionTo } from '#tests/helpers/protected-project.ts';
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

layer(SESSION_STATE_LAYER)('protected-paths over what it cannot resolve', (it) => {
  it.effect('asks about a write or evaluated code it cannot resolve', () => {
    return Effect.gen(function* () {
      const commands = ['read d; echo k > "$d/token"', 'eval "$cmd"', 'echo k > "$(mktemp)"', 'echo "unterminated'];
      const found = yield* answeredIn(PROTECTED_ALONE, commands);

      assert.deepStrictEqual(found, expecting(commands, 'ask'));
    });
  });

  it.effect('refuses a write to the protected path a variable holds, which an element assignment does not hide', () => {
    return Effect.gen(function* () {
      const commands = ['a=config/app.json; a[1]=x; echo hi > $a', `a=config/app.json; a[1]=x; echo hi > "\${a}"`];
      const found = yield* answeredIn(PROTECTED_ALONE, commands);

      assert.deepStrictEqual(found, expecting(commands, 'refuse'));
    });
  });

  it.effect('asks about a pattern that may name a protected path, lets one that cannot through and refuses one that lies in a protected folder or expands to a protected path', () => {
    return Effect.gen(function* () {
      const commands = ['rm -f secret*/token', 'rm -f config/*.json', 'echo k | tee config/{app,web}.json', 'rm -f dist/*.js', 'rm -f config/*.yaml', 'rm -f secrets/*.key'];
      const expected: readonly Outcome[] = ['ask', 'ask', 'refuse', 'allow', 'allow', 'refuse'];
      const found = yield* answeredIn(PROTECTED_ALONE, commands);

      assert.deepStrictEqual(found, Array.zip(commands, expected));
    });
  });

  it.effect('refuses a removal of a folder that holds a protected path, and a write a failed cd would leave in one', () => {
    return Effect.gen(function* () {
      const commands = ['rm -rf config', 'cd /nonexistent-folder; echo k > secrets/token', 'rm -rf config/other.json'];
      const expected: readonly Outcome[] = ['refuse', 'refuse', 'allow'];
      const found = yield* answeredIn(PROTECTED_ALONE, commands);

      assert.deepStrictEqual(found, Array.zip(commands, expected));
    });
  });

  it.effect('reads a brace group that spans a slash, in a write target or in a protected glob, as its alternatives', () => {
    return Effect.gen(function* () {
      const commands = ['rm {config/app.json,x}', 'echo k > config/app.json', 'rm -f keys/a.pem', 'rm -f conf*/app.json', 'rm -f {k,n}eys/*.pem', 'rm -f other/x.pem', 'rm -f {other,dist}/x.pem'];
      const expected: readonly Outcome[] = ['refuse', 'refuse', 'refuse', 'ask', 'ask', 'allow', 'allow'];

      const found = yield* answeredIn(
        {
          policies: [
            {
              id: 'brace-writes',
              options: {
                paths: ['{config/app.json,keys/*.pem}'],
              },
              use: 'protected-paths',
            },
            ...Array.drop(PROTECTED_ALONE.policies, 1),
          ],
        },
        commands,
      );

      assert.deepStrictEqual(found, Array.zip(commands, expected));
    });
  });

  it.effect('asks one question with self-protection, listing each construct once and what both guard', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: Array.take(PROTECTED_ALONE.policies, 1),
      });

      const list = yield* projectPolicies(project);
      const question = yield* questionTo(list, bashIn(project.root, 'read d; echo k > "$d/token"; rm -f secret*/x'));
      const guarded = "the paths this configuration protects (secrets/**, config/app.json), a file of the harness configuration, Claude Code's settings, which register the hooks, a plugin's hook registration, the harness's session state";

      assert.deepStrictEqual(
        question,
        Option.some(
          `harness-kit cannot tell what this command writes or runs: \`rm ${project.root}/secret*/x\` (a pattern the shell expands, which may name a protected path); \`> $d/token\` (\`$d\` holds no value harness-kit can read off the line; write the path out). It lets a Bash call through on its own only when every write resolves to a literal path outside ${guarded} and the command runs no data as code, so it asks you: allow it only if none of this touches ${guarded}.`,
        ),
      );
    });
  });

  it.effect('names the protected paths in its question', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_ALONE);
      const list = yield* projectPolicies(project);
      const asked = yield* questionTo(list, bashIn(project.root, 'rm -f config/*.json'));
      const question = Option.getOrThrow(asked);

      assert.include(question, '`rm ');
      assert.include(question, 'a pattern the shell expands, which may name a protected path');
      assert.include(question, 'the paths this configuration protects (secrets/**, config/app.json)');
    });
  });
});
