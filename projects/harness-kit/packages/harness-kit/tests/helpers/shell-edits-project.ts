import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, Function, Option, Path, pipe, type Schema, String } from 'effect';

import { bashAfter, bashBefore, formatOutcome, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';

/**
 * Files by path, each with its text.
 */
export type Files = { readonly [Path in string]: string };

/**
 * The files every project starts with, committed: two tracked files and a `.gitignore` that ignores `dist/`.
 */
const COMMITTED: Files = {
  '.gitignore': 'dist/\n',
  'README.md': '# Readme\n',
  'src/a.ts': 'export const a = 1;\n',
};

/**
 * What the calls of a test write: a new text for the tracked `src/a.ts`.
 */
export const A_CHANGED: Files = {
  'src/a.ts': 'export const a = 2;\n',
};

/**
 * A committed git working copy of {@link COMMITTED} whose configuration holds one `shell-edits` entry with the given
 * options.
 */
export const editsProject = Effect.fnUntraced(function* (options: Schema.Json = {}) {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'shell-edits',
          options,
          use: 'shell-edits',
        },
      ],
    },
    {
      files: COMMITTED,
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
});

/**
 * What a note says before its last sentence, the step: what the call changed and through what, and what a program may
 * have changed.
 */
export const withoutStep = (note: string) => {
  return pipe(
    String.lastIndexOf(note, '. '),
    Option.match({
      onNone: Function.constant(note),
      onSome: (end) => {
        return pipe(note, String.slice(0, end));
      },
    }),
  );
};

/**
 * What a test reads where the Policy gave no note.
 */
export const NONE = 'none';

/**
 * Runs a Bash call of the given command that writes the given files: its `PreToolUse`, the write, its `PostToolUse`;
 * the context the Policy gave the agent after it.
 */
export const noteAfter = Effect.fnUntraced(function* (project: FormatProject, command: string, files: Files) {
  yield* formatOutcome(project, bashBefore(project.root, command));
  yield* writeFiles(project.root, files);
  const outcome = yield* formatOutcome(project, bashAfter(project.root, command));

  return outcome.verdict.context;
});

/**
 * The note the Policy gives in a new project after the given command wrote the given files, or {@link NONE}.
 */
export const noteText = Effect.fnUntraced(function* (command: string, files: Files) {
  const project = yield* editsProject();
  const note = yield* noteAfter(project, command, files);

  return Option.getOrElse(note, Function.constant(NONE));
});

/**
 * The notes the Policy gives after each of the given commands wrote the given files, one new project each.
 */
export const notesOf = (commands: readonly string[], files: Files) => {
  return Effect.forEach(
    commands,
    (command) => {
      return noteText(command, files);
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * What the note says, without its step, on a call that changed `src/a.ts` alone, which its line gives the given program
 * to write.
 */
export const namesA = (program: string) => {
  return `This Bash call changed a tracked file through \`${program}\`: \`src/a.ts\``;
};

/**
 * What the note says, without its step, on a call that changed `src/a.ts` alone, which the given program may have
 * changed.
 */
export const guessesA = (program: string) => {
  return `A tracked file changed during this Bash call, and \`${program}\` may have changed it: \`src/a.ts\``;
};

/**
 * A linked worktree of a committed project, below its `.claude/worktrees/agent` as the harness places an agent's; its
 * root.
 */
export const worktreeOf = Effect.fnUntraced(function* (project: FormatProject) {
  const path = yield* Path.Path;
  const worktree = path.join(project.root, '.claude', 'worktrees', 'agent');

  yield* git(project.root, ['worktree', 'add', '--quiet', '--detach', worktree]);

  return worktree;
});
