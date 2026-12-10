import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The commands that change a file's mode, owner, times, size or link, or that `find` writes its list into, each
 * naming its target as `<target>`.
 */
const TEMPLATES = [
  'chmod 000 <target>',
  'chmod -w <target>',
  'chmod -R --reference=a.txt <target>',
  'chown nobody <target>',
  'chown -h nobody:staff <target>',
  'chgrp staff <target>',
  'touch <target>',
  'touch -d yesterday -t 202601010000 <target>',
  'truncate -s 0 <target>',
  'truncate -r a.txt <target>',
  'ln -sf /dev/null <target>',
  'sort -o <target> input.txt',
  'sort -r -o<target> input.txt',
  'sort --output=<target> input.txt',
  'sort --output <target> input.txt',
  'find . -fprint <target>',
  'find . -fprint0 <target>',
  "find . -name '*.json' -fprintf <target> '%p'",
  'find . -fls <target>',
];

/**
 * The commands of `TEMPLATES` with the given target.
 */
const aimedAt = (target: string) => {
  return Array.map(TEMPLATES, (template) => {
    return pipe(template, String.replace('<target>', target));
  });
};

/**
 * How the default Policies answer each command at a project's root.
 */
const answered = Effect.fnUntraced(function* (commands: readonly string[]) {
  const project = yield* protectedProject(EMPTY_CONFIG);
  const list = yield* projectPolicies(project);

  return yield* outcomes(list, project.root, commands);
});

layer(SESSION_STATE_LAYER)('self-protection over the file utilities that change a file without writing its content', (it) => {
  it.effect('refuses chmod, chown, chgrp, touch, truncate, ln and find -fprint, -fprint0, -fprintf and -fls onto the settings', () => {
    return Effect.gen(function* () {
      const found = yield* answered(aimedAt('.claude/settings.json'));

      assert.deepStrictEqual(found, Array.replicate('refuse', TEMPLATES.length));
    });
  });

  it.effect('asks about each when its target holds a variable with no known value', () => {
    return Effect.gen(function* () {
      const found = yield* answered(aimedAt('"$TARGET"'));

      assert.deepStrictEqual(found, Array.replicate('ask', TEMPLATES.length));
    });
  });

  it.effect('lets the settings through as a reference, a mode or an owner they only read, and each onto a file of its own', () => {
    return Effect.gen(function* () {
      const commands = [
        'touch -r .claude/settings.json out.txt',
        'truncate -r .claude/settings.json out.log',
        'chmod --reference=.claude/settings.json out.txt',
        'chown --reference=.claude/settings.json out.txt',
        'sort .claude/settings.json',
        'sort -k 2 -t , .claude/settings.json -o out.txt',
        'find .claude -name settings.json -fprint /tmp/found.txt',
        ...aimedAt('notes.txt'),
      ];

      const found = yield* answered(commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });
});
