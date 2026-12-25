import { git } from '@microeinhundert/git/testing';
import { Effect, Function, Option, Path, pipe, type Schema, String } from 'effect';

import { type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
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
 * The first sentence of a note: what the call changed and through what.
 */
export const firstSentence = (note: string) => {
  return pipe(
    String.indexOf(note, '. '),
    Option.match({
      onNone: Function.constant(note),
      onSome: (end) => {
        return pipe(note, String.slice(0, end));
      },
    }),
  );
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
