import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, type Schema } from 'effect';

import { editedIn, formatConfig, formatOutcome, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { worktreeOf } from '#tests/helpers/shell-edits-project.ts';

/**
 * Two formatters for every `.ts` file, each of a project that holds its configuration file.
 */
const FORMATTERS = [
  {
    glob: '**/*.ts',
    run: ['old-tidy', '{file}'],
    whenFile: 'old-tidy.json',
  },
  {
    glob: '**/*.ts',
    run: ['new-tidy', '{file}'],
    whenFile: 'new-tidy.json',
  },
];

/**
 * A committed git working copy formatted by `old-tidy`, its entry limited by the
 * given fields, as the project of a session that started in the given folder of it.
 */
const oldTidyProject = Effect.fnUntraced(function* (fields: { readonly [Key in string]: Schema.Json } = {}, sessionFolder: string = '.') {
  const path = yield* Path.Path;

  const project = yield* formatProject(formatConfig(FORMATTERS, fields), {
    files: {
      'old-tidy.json': {},
      'web/a.ts': '',
      'web/marker.json': {},
      'web/old-tidy.json': {},
    },
    onPath: ['new-tidy', 'old-tidy'],
  });

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  const session: FormatProject = {
    ...project,
    variables: {
      ...project.variables,
      CLAUDE_PROJECT_DIR: path.join(project.root, sessionFolder),
    },
  };

  return session;
});

/**
 * Moves a checkout from `old-tidy` to `new-tidy`, in its root and in its `web` folder.
 */
const moveToNewTidy = Effect.fnUntraced(function* (checkout: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.rename(path.join(checkout, 'old-tidy.json'), path.join(checkout, 'new-tidy.json'));
  yield* fileSystem.rename(path.join(checkout, 'web', 'old-tidy.json'), path.join(checkout, 'web', 'new-tidy.json'));
});

layer(SESSION_STATE_LAYER)('format-on-edit after an edit in another checkout than the session', (it) => {
  it.effect("formats a worktree's file with the formatter the worktree is configured for, in the worktree", () => {
    return Effect.gen(function* () {
      const project = yield* oldTidyProject();
      const worktree = yield* worktreeOf(project);
      yield* moveToNewTidy(worktree);

      const outcome = yield* formatOutcome(project, editedIn(worktree, `${worktree}/web/a.ts`));

      assert.deepStrictEqual(outcome.calls, [`new-tidy in ${worktree}: ${worktree}/web/a.ts`]);
    });
  });

  it.effect("formats a file of a worktree beside the session's checkout, in the worktree's folder of an entry limited to one", () => {
    return Effect.gen(function* () {
      const project = yield* oldTidyProject(
        {
          whenFile: 'marker.json',
        },
        'web',
      );

      const beside = yield* temporaryDirectory();
      const worktree = `${beside}/worktree`;
      yield* git(project.root, ['worktree', 'add', '--quiet', '--detach', worktree]);
      yield* moveToNewTidy(worktree);

      const outcome = yield* formatOutcome(project, editedIn(project.root, `${worktree}/web/a.ts`));

      assert.deepStrictEqual(outcome.calls, [`new-tidy in ${worktree}/web: ${worktree}/web/a.ts`]);
    });
  });

  it.effect("formats a file of the session's checkout there when the call runs in a worktree", () => {
    return Effect.gen(function* () {
      const project = yield* oldTidyProject();
      const worktree = yield* worktreeOf(project);
      yield* moveToNewTidy(worktree);

      const outcome = yield* formatOutcome(project, editedIn(worktree, `${project.root}/web/a.ts`));

      assert.deepStrictEqual(outcome.calls, [`old-tidy in ${project.root}: ${project.root}/web/a.ts`]);
    });
  });

  it.effect("formats a file of another repository inside the session's checkout from the session's checkout, as any file in it", () => {
    return Effect.gen(function* () {
      const project = yield* oldTidyProject();
      const nested = `${project.root}/vendor/nested`;

      yield* writeFiles(nested, {
        'b.ts': '',
        'new-tidy.json': {},
      });

      yield* git(nested, ['init', '--quiet']);

      const outcome = yield* formatOutcome(project, editedIn(project.root, `${nested}/b.ts`));

      assert.deepStrictEqual(outcome.calls, [`old-tidy in ${project.root}: ${nested}/b.ts`]);
    });
  });
});
