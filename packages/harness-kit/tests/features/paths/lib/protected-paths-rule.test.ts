import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, editIn, outcomes, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration whose `protected-paths` entry keeps shell writes off the secrets folder and the master key.
 */
const PROTECTED_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/**', 'config/master.key'],
      },
      use: 'protected-paths',
    },
  ],
};

layer(SESSION_STATE_LAYER)('protected-paths', (it) => {
  it.effect('refuses a shell write to a protected path through a redirection, tee, sed -i, cp, mv and rm', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo k > config/master.key', 'echo k | tee secrets/token', "sed -i 's/a/b/' config/master.key", 'cp /tmp/key config/master.key', 'mv /tmp/token secrets/', 'rm secrets/token', "sh -c 'echo k >> secrets/deep/token'"];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a change of a protected path through chmod, chown, chgrp, touch, truncate, ln and find -fprint, and asks about one it cannot resolve', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);
      const forms = ['chmod 000', 'chown nobody', 'chgrp staff', 'touch', 'truncate -s 0', 'ln -sf /dev/null', 'find . -fprint', 'find . -fprintf'];

      const found = yield* outcomes(list, project.root, [
        ...Array.map(forms, (form) => {
          return `${form} secrets/token`;
        }),
        ...Array.map(forms, (form) => {
          return `${form} "$TARGET"`;
        }),
      ]);

      assert.deepStrictEqual(found, [...Array.replicate('refuse', forms.length), ...Array.replicate('ask', forms.length)]);
    });
  });

  it.effect('names the file, the form and the protected paths, and the fix', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'echo k > config/master.key'));

      assert.include(answer, `a > redirection would write ${project.root}/config/master.key, which this configuration protects from shell writes (secrets/**, config/master.key).`);
      assert.include(answer, 'Fix: Leave the file as it is, or change it with the Edit or Write tool');
    });
  });

  it.effect('gives the configured hint as the fix', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'secret-writes',
            options: {
              hint: 'Run bin/rotate-key instead.',
              paths: ['config/master.key'],
            },
            use: 'protected-paths',
          },
        ],
      });

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'echo k > config/master.key'));

      assert.include(answer, 'Fix: Run bin/rotate-key instead.');
    });
  });

  it.effect('allows reading a protected path, writing elsewhere, a look-alike path and the editing tools', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['cat config/master.key', 'cp config/master.key /tmp/key', 'echo a > notes.txt', 'echo a > secrets-old/token', 'echo a > config/master.key.bak'];

      const refused = yield* refusals(list, project.root, commands);
      const edit = yield* answerTo(list, editIn(project.root, 'Edit', 'config/master.key'));

      assert.deepStrictEqual(refused, Array.replicate(false, commands.length));
      assert.strictEqual(edit, 'allowed');
    });
  });

  it.effect('refuses raw text it cannot parse that names a protected path next to a write, and lets an unparseable read through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG);
      const list = yield* projectPolicies(project);

      const write = yield* answerTo(list, bashIn(project.root, 'echo "k > config/master.key'));
      const read = yield* answerTo(list, bashIn(project.root, 'cat config/master.key "'));

      assert.include(write, 'harness-kit could not parse the command completely and matched its raw text');
      assert.strictEqual(read, 'allowed');
    });
  });

  it.effect('an extending configuration may add protected paths but not drop one', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [
            {
              id: 'secret-writes',
              options: {
                paths: ['config/master.key', 'config/credentials.yml.enc'],
              },
              use: 'protected-paths',
            },
          ],
        },
        {
          'central/harness.config.json': PROTECTED_CONFIG,
        },
      );

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'touch notes.txt'));

      assert.include(answer, 'Policy secret-writes no longer protects secrets/** from shell writes');
    });
  });

  it.effect('matches a choice of names in a glob', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'secret-writes',
            options: {
              paths: ['config/{master,dev}.key'],
            },
            use: 'protected-paths',
          },
        ],
      });

      const list = yield* projectPolicies(project);

      const refused = yield* refusals(list, project.root, ['echo k > config/master.key', 'echo k > config/dev.key', 'echo k > config/test.key']);

      assert.deepStrictEqual(refused, [true, true, false]);
    });
  });

  it.effect('refuses a configuration whose glob would match no relative path', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          {
            id: 'secret-writes',
            options: {
              paths: ['/etc/master.key'],
            },
            use: 'protected-paths',
          },
        ],
      });

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, bashIn(project.root, 'touch notes.txt'));

      assert.include(answer, 'is not a glob relative to the folder it is matched in');
    });
  });
});
