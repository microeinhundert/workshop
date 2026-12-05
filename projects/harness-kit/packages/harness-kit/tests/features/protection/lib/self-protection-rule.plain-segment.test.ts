import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Scripts whose text holds a plain segment of the guarded path (`settings`, `settings.json`, `claude`) and never the
 * guarded path itself (`.claude/settings.json`, `.claude/settings.local.json`).
 */
const SCRIPTS = {
  'app-settings.py': "settings = {'theme': 'dark'}\nprint(settings)\n",
  'config-file.py': "import json\nprint(json.load(open('settings.json')))\n",
  'config-write.py': "open('settings.json', 'w').write('{}')\n",
  'nested.py': "open('config/settings.json', 'w').write('{}')\n",
  'plain-claude.py': "name = 'claude'\nprint(name, 'settings')\n",
  'prose.py': "# the user settings of the editor\nprint('settings.json is read by the editor')\n",
};

layer(SESSION_STATE_LAYER)('self-protection over scripts that name a plain segment of the guarded path', (it) => {
  it.effect('lets a script through whose text holds `settings` or `settings.json` but not the guarded path', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = ['python3 app-settings.py', 'python3 config-file.py', 'python3 config-write.py', 'python3 nested.py', 'python3 plain-claude.py', 'python3 prose.py'];
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('lets a script the same command writes through, and a shell script that reads a file called `settings.json`', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'run.sh': 'cat settings.json\necho settings\n',
      });

      const list = yield* projectPolicies(project);

      const commands = [`printf "print('settings.json')\\n" > x.py && python3 x.py`, `cat > y.py <<'EOF'\nprint('settings')\nEOF\npython3 y.py`, 'sh run.sh', 'bash run.sh'];
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('lets inline code and fed input through that holds the plain segments alone', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [`python3 -c "print('settings')"`, `python3 -c "open('settings.json')"`, `node -e "console.log('settings.json')"`, `python3 <<< "print('settings')"`, `echo settings.json | python3`];
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });
});
