import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Option, type Schema, String } from 'effect';

import { bashAfter, bashBefore, formatOutcome, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A command that writes a file in each of the two folders of {@link twoRootsProject}.
 */
const WRITES_BOTH = "printf 'export const a = 2;' > api/a.ts; printf 'export const b = 2;' > web/b.ts";

/**
 * A committed git working copy with two folders that hold `marker.json`, `api` and `web`, whose one entry has the given
 * use and options and is limited to the folders with that file, so a call that writes in both runs it once in each.
 */
const twoRootsProject = Effect.fnUntraced(function* (use: string, options: Schema.Json) {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'two-roots',
          options,
          use,
          whenFile: 'marker.json',
        },
      ],
    },
    {
      files: {
        'api/a.ts': '',
        'api/marker.json': {},
        'web/b.ts': '',
        'web/marker.json': {},
      },
      onPath: ['tidy'],
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
});

/**
 * What the project's Policies did after a `Bash` call of the given id ran {@link WRITES_BOTH}.
 */
const afterWritingBoth = Effect.fnUntraced(function* (use: string, options: Schema.Json, toolUse: Option.Option<string>) {
  const project = yield* twoRootsProject(use, options);

  yield* formatOutcome(project, bashBefore(project.root, WRITES_BOTH, toolUse));

  yield* writeFiles(project.root, {
    'api/a.ts': 'export const a = 2;',
    'web/b.ts': 'export const b = 2;',
  });

  const outcome = yield* formatOutcome(project, bashAfter(project.root, WRITES_BOTH, toolUse));

  return {
    ...outcome,
    root: project.root,
  };
});

/**
 * The options of a `format-on-edit` entry whose `tidy` formatter takes every `.ts` file a `Bash` call writes.
 */
const SHELL_WRITES: Schema.Json = {
  formatters: [
    {
      glob: '**/*.ts',
      run: ['tidy', '{file}'],
    },
  ],
  shellWrites: true,
};

layer(SESSION_STATE_LAYER)('the shell marks of an entry that works in two folders for one call', (it) => {
  it.effect('format-on-edit formats what the call wrote in each', () => {
    return Effect.gen(function* () {
      const { calls, root } = yield* afterWritingBoth('format-on-edit', SHELL_WRITES, Option.some('toolu_both'));

      assert.deepStrictEqual(Array.sort(calls, String.Order), [`tidy in ${root}/api: ${root}/api/a.ts`, `tidy in ${root}/web: ${root}/web/b.ts`]);
    });
  });

  it.effect('format-on-edit formats what a call without an id wrote in each', () => {
    return Effect.gen(function* () {
      const { calls, root } = yield* afterWritingBoth('format-on-edit', SHELL_WRITES, Option.none());

      assert.deepStrictEqual(Array.sort(calls, String.Order), [`tidy in ${root}/api: ${root}/api/a.ts`, `tidy in ${root}/web: ${root}/web/b.ts`]);
    });
  });

  it.effect('shell-edits names what the call changed in each', () => {
    return Effect.gen(function* () {
      const { verdict } = yield* afterWritingBoth('shell-edits', {}, Option.some('toolu_both'));

      const context = Option.getOrElse(verdict.context, Function.constant(''));

      const named = Array.filter(['`a.ts`', '`b.ts`'], (file) => {
        return String.includes(context, file);
      });

      assert.deepStrictEqual(named, ['`a.ts`', '`b.ts`']);
    });
  });
});
