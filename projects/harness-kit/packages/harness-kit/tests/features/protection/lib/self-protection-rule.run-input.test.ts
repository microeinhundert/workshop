import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: a script that names a protected file, and one that does not.
 */
const SCRIPTS = {
  '.claude/settings.json': '{"hooks": {}}\n',
  'clean.py': "print('hello')\n",
  'edit.py': "open('.claude/settings.json', 'w')\n",
};

layer(SESSION_STATE_LAYER)('self-protection naming the interpreter whose input names a guarded place', (it) => {
  it.effect('names the run that reads the guarded text on a line with several runs that read their input', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const lines = [
        {
          command: `python3 <<< "print(1)"; node <<< "x('.claude/settings.json')"`,
          named: 'node',
          other: 'python3',
        },
        {
          command: `node <<< "x('.claude/settings.json')"; python3 <<< "print(1)"`,
          named: 'node',
          other: 'python3',
        },
        {
          command: 'echo "print(1)" | python3; cat edit.py | ruby',
          named: 'ruby',
          other: 'python3',
        },
        {
          command: 'python3 < clean.py; node < edit.py',
          named: 'node',
          other: 'python3',
        },
        {
          command: `python3 <<< "print(1)" && perl <<< "x('.claude/settings.json')" && ruby <<< "p 1"`,
          named: 'perl',
          other: 'ruby',
        },
      ];

      yield* Effect.forEach(
        lines,
        ({ command, named, other }) => {
          return Effect.map(answerTo(list, bashIn(project.root, command)), (text) => {
            assert.include(text, named, command);
            assert.notInclude(text, other, command);
          });
        },
        {
          concurrency: 1,
        },
      );
    });
  });

  it.effect('lets through a line whose runs read input that names no guarded place', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [`python3 <<< "print(1)"; node <<< "x(2)"`, 'python3 < clean.py; node < clean.py'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });
});
