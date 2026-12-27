import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, type Schema, String } from 'effect';

import { bashAfter, bashBefore, formatOutcome, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { type Files, worktreeOf } from '#tests/helpers/shell-edits-project.ts';

/**
 * A new text for a tracked file.
 */
const CHANGED = 'export const a = 2;\n';

/**
 * A committed git working copy of the given files whose `tidy` formatter takes every `.ts` file a `Bash` call writes,
 * its entry limited by the given fields, and a linked worktree of it.
 */
const shellProject = Effect.fnUntraced(function* (files: FileTree, fields: { readonly [Key in string]: Schema.Json } = {}) {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'format',
          options: {
            formatters: [
              {
                glob: '**/*.ts',
                run: ['tidy', '{file}'],
              },
            ],
            shellWrites: true,
          },
          use: 'format-on-edit',
          ...fields,
        },
      ],
    },
    {
      files,
      onPath: ['tidy'],
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');
  const worktree = yield* worktreeOf(project);

  return {
    project,
    worktree,
  };
});

/**
 * The formatter calls of a Bash call run in the given folder while the given files were written, by absolute path.
 */
const formattedBy = Effect.fnUntraced(function* (project: FormatProject, call: { readonly command: string; readonly cwd: string }, written: Files) {
  yield* formatOutcome(project, bashBefore(call.cwd, call.command));
  yield* writeFiles('/', written);
  const outcome = yield* formatOutcome(project, bashAfter(call.cwd, call.command));

  return Array.sort(outcome.calls, String.Order);
});

layer(SESSION_STATE_LAYER)('format-on-edit shellWrites in another checkout than the session', (it) => {
  it.effect('formats what a call of an agent in a worktree wrote there, in the worktree, and nothing another session wrote in the main checkout', () => {
    return Effect.gen(function* () {
      const { project, worktree } = yield* shellProject({
        'a.ts': '',
      });

      const calls = yield* formattedBy(
        project,
        {
          command: 'generate',
          cwd: worktree,
        },
        {
          [`${project.root}/a.ts`]: CHANGED,
          [`${worktree}/a.ts`]: CHANGED,
        },
      );

      assert.deepStrictEqual(calls, [`tidy in ${worktree}: ${worktree}/a.ts`]);
    });
  });

  it.effect("formats in the worktree's folder of an entry limited to one folder of the repository", () => {
    return Effect.gen(function* () {
      const { project, worktree } = yield* shellProject(
        {
          'other/b.ts': '',
          'web/a.ts': '',
          'web/marker.json': {},
        },
        {
          whenFile: 'marker.json',
        },
      );

      const session = {
        ...project,
        variables: {
          ...project.variables,
          CLAUDE_PROJECT_DIR: `${project.root}/web`,
        },
      };

      const calls = yield* formattedBy(
        session,
        {
          command: 'generate',
          cwd: worktree,
        },
        {
          [`${worktree}/other/b.ts`]: CHANGED,
          [`${worktree}/web/a.ts`]: CHANGED,
        },
      );

      assert.deepStrictEqual(calls, [`tidy in ${worktree}/web: ${worktree}/web/a.ts`]);
    });
  });

  it.effect("formats in the folder of the files a line names where that lies in a worktree and the call runs in the session's checkout", () => {
    return Effect.gen(function* () {
      const { project, worktree } = yield* shellProject(
        {
          'web/a.ts': '',
          'web/marker.json': {},
        },
        {
          whenFile: 'marker.json',
        },
      );

      const calls = yield* formattedBy(
        project,
        {
          command: `echo 'export const a = 2;' > ${worktree}/web/a.ts`,
          cwd: project.root,
        },
        {
          [`${worktree}/web/a.ts`]: CHANGED,
        },
      );

      assert.deepStrictEqual(calls, [`tidy in ${worktree}/web: ${worktree}/web/a.ts`]);
    });
  });
});
