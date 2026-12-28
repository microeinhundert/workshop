import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option } from 'effect';

import { type HookInput, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { bashAfter, bashBefore, editedIn, formatOutcome, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { worktreeOf } from '#tests/helpers/shell-edits-project.ts';

/**
 * What is said of a file `tidy` would have formatted.
 */
const TIDY_NOTE = 'format-on-edit: tidy is not on PATH, so the edited file was not formatted; install tidy.';

/**
 * What is said of a file `neat` would have formatted.
 */
const NEAT_NOTE = 'format-on-edit: neat is not on PATH, so the edited file was not formatted.';

/**
 * A committed git working copy whose TypeScript files `tidy` formats and whose Markdown files `neat`, neither of which
 * is installed.
 */
const unequippedProject = Effect.fnUntraced(function* () {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'format',
          options: {
            formatters: [
              {
                glob: '**/*.ts',
                missingHint: 'install tidy',
                run: ['tidy', '{file}'],
              },
              {
                glob: '**/*.md',
                run: ['neat', '{file}'],
              },
            ],
            shellWrites: true,
          },
          use: 'format-on-edit',
        },
      ],
    },
    {
      files: {
        'app.ts': '',
        'readme.md': '',
      },
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
});

/**
 * A call as the given session makes it.
 */
const inSession = (call: HookInput, session: string): HookInput => {
  return {
    ...call,
    sessionId: SessionIdSchema.make(session),
  };
};

layer(SESSION_STATE_LAYER)('format-on-edit without the formatter installed', (it) => {
  it.effect('tells the agent at the first edit of a session, and writes the note on standard error at every later one', () => {
    return Effect.gen(function* () {
      const project = yield* unequippedProject();
      const first = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));
      const second = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.deepStrictEqual([first.verdict.context, first.stderr], [Option.some(TIDY_NOTE), []]);
      assert.deepStrictEqual([second.verdict.context, second.stderr], [Option.none(), [TIDY_NOTE]]);
    });
  });

  it.effect('tells the agent of each program that is missing, and each session', () => {
    return Effect.gen(function* () {
      const project = yield* unequippedProject();
      const edit = editedIn(project.root, 'app.ts');

      yield* formatOutcome(project, edit);
      const other = yield* formatOutcome(project, editedIn(project.root, 'readme.md'));
      const later = yield* formatOutcome(project, inSession(edit, 'session-2'));

      assert.deepStrictEqual([other.verdict.context, later.verdict.context], [Option.some(NEAT_NOTE), Option.some(TIDY_NOTE)]);
    });
  });

  it.effect("tells an agent in a linked worktree too, which has an install of its own, though the session's checkout was told", () => {
    return Effect.gen(function* () {
      const project = yield* unequippedProject();
      const worktree = yield* worktreeOf(project);

      yield* formatOutcome(project, editedIn(project.root, 'app.ts'));
      const inWorktree = yield* formatOutcome(project, editedIn(worktree, 'app.ts'));
      const again = yield* formatOutcome(project, editedIn(worktree, 'app.ts'));

      assert.deepStrictEqual([inWorktree.verdict.context, again.verdict.context], [Option.some(TIDY_NOTE), Option.none()]);
    });
  });

  it.effect('tells the agent once of the files one Bash call wrote', () => {
    return Effect.gen(function* () {
      const project = yield* unequippedProject();

      yield* formatOutcome(project, bashBefore(project.root, 'generate'));

      yield* writeFiles(project.root, {
        'a.ts': '',
        'b.ts': '',
        'c.ts': '',
      });

      const outcome = yield* formatOutcome(project, bashAfter(project.root, 'generate'));

      assert.deepStrictEqual([outcome.verdict.context, outcome.stderr], [Option.some(TIDY_NOTE), Array.replicate(TIDY_NOTE, 2)]);
    });
  });

  it.effect('writes the note on standard error where the session state cannot be written, and the edit stands', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const project = yield* unequippedProject();

      yield* fileSystem.writeFileString(`${project.root}/.git/harness-kit`, 'no folder');
      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.deepStrictEqual([outcome.verdict.context, outcome.stderr], [Option.none(), [TIDY_NOTE]]);
    });
  });
});
