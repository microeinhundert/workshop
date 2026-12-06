import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { answerTo, bashIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration whose `protected-paths` entry keeps shell writes off the master key.
 */
const PROTECTED_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['config/master.key'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * The files a project holds for the interpreter runs: a script that names a protected path.
 */
const SCRIPTS = {
  'edit.py': "open('config/master.key', 'w').write('k')\n",
};

layer(SESSION_STATE_LAYER)('protected-paths saying which text names the protected path', (it) => {
  it.effect.each([
    {
      command: 'python3 edit.py',
      expected: /would run the script \S*edit\.py; the text in \S*edit\.py \(not the command line\) names `config\/master\.key`, a protected path/u,
      source: 'a script file',
    },
    {
      command: 'python3 < edit.py',
      expected: /would run the file \S*edit\.py, which it reads as its input; the text in \S*edit\.py \(not the command line\) names `config\/master\.key`/u,
      source: 'a file that is the input',
    },
    {
      command: `python3 -c "open('config/master.key')"`,
      expected: /would run inline code; that code names `config\/master\.key`/u,
      source: 'inline code',
    },
  ])('says that $source names the protected path', ({ command, expected }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, command));

      assert.match(text, expected, command);
    });
  });

  it.effect('says that the name alone is the cause', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG, {
        'reword.py': "open('notes.md', 'w').write('see config/master.key')\n",
      });

      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, 'python3 reword.py'));

      assert.match(text, /refused for what it names, even in a string or a comment, whether or not the code writes there/u);
    });
  });
});
