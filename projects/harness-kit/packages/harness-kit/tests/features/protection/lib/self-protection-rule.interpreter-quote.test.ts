import { assert, layer } from '@effect/vitest';
import { Effect, String } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The scripts a project holds: one whose second line names a protected file, and one whose line is long.
 */
const SCRIPTS = {
  'long.py': `    note = '${String.repeat('x', 200)} .claude/settings.json ${String.repeat('y', 200)}'\n`,
  'reword.py': "path = 'src/areas.ts'\n    open(path, 'w').write('the plugin hooks live in hooks/hooks.json')   \n",
};

layer(SESSION_STATE_LAYER)('self-protection quotes what named the guarded place in an interpreter run (#1939)', (it) => {
  it.effect('quotes the line of the script that names it, trimmed', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, 'python3 reword.py'));

      assert.include(text, "in the line `open(path, 'w').write('the plugin hooks live in hooks/hooks.json')`");
    });
  });

  it.effect('shortens a long line around the name', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, 'python3 long.py'));

      assert.include(text, `in the line \`…${String.repeat('x', 39)} .claude/settings.json ${String.repeat('y', 39)}…\``);
      assert.notInclude(text, String.repeat('x', 100));
    });
  });

  it.effect('quotes the argument of the command line that names it, for inline code', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, `python3 -c "open('.claude/settings.json')"`));

      assert.include(text, "in the argument `open('.claude/settings.json')`");
    });
  });

  it.effect('quotes the argument of a command that writes the script it runs', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const text = yield* answerTo(list, bashIn(project.root, 'printf x ".claude/settings.json" > run.py && python3 run.py'));

      assert.include(text, 'in the argument `".claude/settings.json"`');
    });
  });

  it.effect('quotes the command line around a name that holds a space, for inline code', () => {
    return Effect.gen(function* () {
      const outer = yield* protectedProject(EMPTY_CONFIG, {
        'my project/.git/HEAD': 'ref: refs/heads/main\n',
        'my project/harness.config.json': EMPTY_CONFIG,
      });

      const root = `${outer.root}/my project`;

      const list = yield* projectPolicies({
        home: outer.home,
        root,
      });

      const text = yield* answerTo(list, bashIn(root, `python3 -c "open('${root}/.claude/settings.json')"`));

      assert.match(text, /in the argument `[^`]*my project\/\.claude\/settings\.json[^`]*`/u);
    });
  });
});
