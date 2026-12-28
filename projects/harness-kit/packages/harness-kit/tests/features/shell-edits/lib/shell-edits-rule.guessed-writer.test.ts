import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { A_CHANGED, editsProject, type Files, noteAfter, noteText } from '#tests/helpers/shell-edits-project.ts';

/**
 * New texts for the tracked `README.md` and `src/a.ts`.
 */
const TWO_CHANGED: Files = {
  ...A_CHANGED,
  'README.md': '# Read me\n',
};

/**
 * New texts for every tracked file of the project.
 */
const ALL_CHANGED: Files = {
  ...TWO_CHANGED,
  '.gitignore': 'dist/\nout/\n',
};

layer(SESSION_STATE_LAYER)('shell-edits of a line that may not have written what it changed', (it) => {
  it.effect('says that a program beside a formatter may have changed the file, and gives the step for the case that it did', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('npx vp fmt src && node check.mjs', A_CHANGED);

      assert.strictEqual(
        note,
        "A tracked file changed during this Bash call, and `node` may have changed it: `src/a.ts`. If it did, change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
      );
    });
  });

  it.effect('says that a call changed the file its line gives a program to write', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('sed -i s/1/2/ src/a.ts', A_CHANGED);

      assert.strictEqual(
        note,
        "This Bash call changed a tracked file through `sed`: `src/a.ts`. Change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
      );
    });
  });

  it.effect('says first which file the call changed, then which another program may have changed', () => {
    return Effect.gen(function* () {
      const note = yield* noteText('sed -i s/1/2/ src/a.ts; python3 fix.py', TWO_CHANGED);

      assert.strictEqual(
        note,
        "This Bash call changed a tracked file through `sed`: `src/a.ts`. Another tracked file changed in the same call, and `python3` may have changed it: `README.md`. Change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.",
      );
    });
  });

  it.effect('gives the step of its hint as written after what a program may have changed', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject({
        hint: 'Edit files with the Edit and Write tools.',
      });

      const note = yield* noteAfter(project, 'printf x > src/a.ts; node fix.mjs', ALL_CHANGED);

      assert.deepStrictEqual(
        note,
        Option.some('This Bash call changed a tracked file through a redirection: `src/a.ts`. 2 more tracked files changed in the same call, and `node` may have changed them: `.gitignore`, `README.md`. Edit files with the Edit and Write tools.'),
      );
    });
  });
});
