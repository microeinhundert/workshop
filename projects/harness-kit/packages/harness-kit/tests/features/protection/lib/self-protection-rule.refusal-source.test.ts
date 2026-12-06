import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: a script that names a protected file.
 */
const SCRIPTS = {
  'edit.py': "open('.claude/settings.json', 'w')\n",
  'reword.py': "path = 'src/areas.ts'\nopen(path, 'w').write('the plugin hooks live in hooks/hooks.json')\n",
};

layer(SESSION_STATE_LAYER)('self-protection saying which text names the guarded place', (it) => {
  it.effect.each([
    {
      command: 'python3 edit.py',
      expected: /would run the script \S*edit\.py; the text in \S*edit\.py \(not the command line\) names `\.claude\/settings\.json`/u,
      source: 'a script file',
    },
    {
      command: 'cp edit.py run.py; python3 run.py',
      expected: /the text in \S*edit\.py \(not the command line\) names `\.claude\/settings\.json`/u,
      source: 'the source of a copy that becomes the script',
    },
    {
      command: 'python3 < edit.py',
      expected: /would run the file \S*edit\.py, which it reads as its input; the text in \S*edit\.py \(not the command line\) names `\.claude\/settings\.json`/u,
      source: 'a file that is the input',
    },
    {
      command: `python3 -c "open('.claude/settings.json')"`,
      expected: /would run inline code; that code names `\.claude\/settings\.json`/u,
      source: 'inline code',
    },
    {
      command: `python3 <<< "open('.claude/settings.json')"`,
      expected: /would run code it reads from its input; that code names `\.claude\/settings\.json`/u,
      source: 'text fed to its input',
    },
  ])('says that $source names the guarded place', ({ command, expected }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, command));

      assert.match(text, expected, command);
    });
  });

  it.effect('says that the name alone is the cause and how to change another file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, 'python3 reword.py'));

      assert.match(text, /names `hooks\/hooks\.json`/u);
      assert.match(text, /refused for naming it, even in a string or a comment, whether or not the code writes there/u);
      assert.match(text, /If the code only names `hooks\/hooks\.json` and changes another file, make that change with the Edit or Write tool/u);
    });
  });
});
