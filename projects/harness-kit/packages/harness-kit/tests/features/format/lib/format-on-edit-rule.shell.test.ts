import { assert, layer } from '@effect/vitest';
import { git, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Option, Record, type Schema, String, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit-constructor.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { bashAfter, bashBefore, editedIn, formatOutcome, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options a test gives beside the formatter.
 */
type ExtraOptions = { readonly [Key in string]: Schema.Json };

/**
 * Files by path, each with its text.
 */
type Files = { readonly [Path in string]: string };

/**
 * The options that turn the shell writes on.
 */
const SHELL_WRITES = {
  shellWrites: true,
} as const satisfies ExtraOptions;

/**
 * What a `Bash` call did: the files the formatter was called with, relative to the project and sorted, and the lines
 * written to standard error.
 */
interface ShellOutcome {
  readonly formatted: readonly string[];
  readonly stderr: readonly string[];
}

/**
 * What a call that formatted nothing and said nothing leaves.
 */
const NOTHING: ShellOutcome = {
  formatted: [],
  stderr: [],
};

/**
 * A configuration whose `tidy` formatter takes every `.ts` file, with the given options beside it.
 */
const shellConfig = (options: ExtraOptions): Schema.Json => {
  return {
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
          ...options,
        },
        use: 'format-on-edit',
      },
    ],
  };
};

/**
 * The files of the given names, each with the given text.
 */
const filesOf = (text: string, ...names: readonly string[]): Files => {
  return Record.fromEntries(
    Array.map(names, (name) => {
      return Tuple.make(name, text);
    }),
  );
};

/**
 * A committed git working copy of the given files whose `tidy` formatter records its calls.
 */
const shellProject = Effect.fnUntraced(function* (options: ExtraOptions, files: Files = {}) {
  const project = yield* formatProject(shellConfig(options), {
    files,
    onPath: ['tidy'],
  });

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
});

/**
 * Runs a Bash call that writes the given files: its `PreToolUse`, the write, its `PostToolUse`.
 */
const bashWriting = Effect.fnUntraced(function* (project: FormatProject, files: Files) {
  yield* formatOutcome(project, bashBefore(project.root, 'generate'));
  yield* writeFiles(project.root, files);
  const outcome = yield* formatOutcome(project, bashAfter(project.root, 'generate'));

  const formatted = Array.map(outcome.calls, (call) => {
    return String.replace(call, `tidy in ${project.root}: ${project.root}/`, '');
  });

  const made: ShellOutcome = {
    formatted: Array.sort(formatted, String.Order),
    stderr: outcome.stderr,
  };

  return made;
});

/**
 * Sets the modification time of the given files of a project to the start of the epoch, long before any call.
 */
const makeOld = Effect.fnUntraced(function* (project: FormatProject, ...names: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const longAgo = 0;

  yield* Effect.forEach(
    names,
    (name) => {
      return fileSystem.utimes(`${project.root}/${name}`, longAgo, longAgo);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A Verdict that lets the call run and says nothing.
 */
const ALLOWED: Verdict = {
  context: Option.none(),
  denial: Option.none(),
  question: Option.none(),
  stopBlock: Option.none(),
};

/**
 * Runs what the Policy does before a `Bash` call of the given id once the call has the given Verdict; how many marks
 * the session then holds.
 */
const marksAfter = Effect.fnUntraced(function* (project: FormatProject, toolUse: string, verdict: Verdict) {
  const sessionState = yield* SessionState;
  const call = bashBefore(project.root, 'generate', Option.some(toolUse));

  const rule = yield* Effect.fromResult(
    FORMAT_ON_EDIT.requireRule(
      {
        formatters: [
          {
            glob: '**/*.ts',
            run: ['tidy', '{file}'],
          },
        ],
        ...SHELL_WRITES,
      },
      {
        id: PolicyIdSchema.make('format'),
      },
    ),
  );

  yield* Effect.fromNullishOr(rule.afterVerdict).pipe(
    Effect.flatMap((afterVerdict) => {
      return afterVerdict(call, verdict);
    }),
    placedAt(project.root),
  );

  const marks = yield* sessionState.list(call, 'shell-marks');

  return marks.length;
});

layer(SESSION_STATE_LAYER)('format-on-edit shellWrites', (it) => {
  it.effect('two Bash calls that overlap, each with its id, both get the files written while they ran formatted', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES);
      const first = Option.some('toolu_first');
      const second = Option.some('toolu_second');

      yield* formatOutcome(project, bashBefore(project.root, 'generate', first));
      yield* formatOutcome(project, bashBefore(project.root, 'build', second));
      yield* writeFiles(project.root, filesOf('export const a = 1;', 'first.ts'));
      const afterFirst = yield* formatOutcome(project, bashAfter(project.root, 'generate', first));
      yield* writeFiles(project.root, filesOf('export const b = 1;', 'second.ts'));
      const afterSecond = yield* formatOutcome(project, bashAfter(project.root, 'build', second));

      assert.deepStrictEqual(afterFirst.calls, [`tidy in ${project.root}: ${project.root}/first.ts`]);
      assert.include(afterSecond.calls, `tidy in ${project.root}: ${project.root}/second.ts`);
    });
  });

  it.effect('a file a heredoc writes is formatted', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES);
      const outcome = yield* bashWriting(project, filesOf('export const a = 1;', 'notes.ts'));

      assert.deepStrictEqual(outcome.formatted, ['notes.ts']);
      assert.deepStrictEqual(outcome.stderr, []);
    });
  });

  it.effect('every file a generator writes is formatted, but those no formatter takes', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES);
      const outcome = yield* bashWriting(project, filesOf('', 'generated/a.ts', 'generated/c.ts', 'generated/deep/b.ts', 'generated/readme.md'));

      assert.deepStrictEqual(outcome.formatted, ['generated/a.ts', 'generated/c.ts', 'generated/deep/b.ts']);
    });
  });

  it.effect('a file git ignores is left alone', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES, {
        '.gitignore': 'dist/\n',
      });

      const outcome = yield* bashWriting(project, filesOf('', 'dist/out.ts', 'src/in.ts'));

      assert.deepStrictEqual(outcome.formatted, ['src/in.ts']);
    });
  });

  it.effect('a file changed before the call and not touched by it is left alone', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES, {
        'kept.ts': 'export const kept = 1;',
      });

      yield* writeFiles(project.root, {
        'kept.ts': 'export const kept = 2;',
        'pending.ts': '',
      });

      yield* makeOld(project, 'kept.ts', 'pending.ts');

      const outcome = yield* bashWriting(project, filesOf('', 'fresh.ts'));

      assert.deepStrictEqual(outcome.formatted, ['fresh.ts']);
    });
  });

  it.effect('a file changed before the call and written again by it is formatted', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES, {
        'again.ts': 'export const again = 1;',
      });

      yield* writeFiles(project.root, filesOf('export const again = 2;', 'again.ts'));
      yield* makeOld(project, 'again.ts');

      const outcome = yield* bashWriting(project, filesOf('export const again = 3;', 'again.ts'));

      assert.deepStrictEqual(outcome.formatted, ['again.ts']);
    });
  });

  it.effect('past shellWritesLimit no file is formatted and one note names the count', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject({
        ...SHELL_WRITES,
        shellWritesLimit: 2,
      });

      const outcome = yield* bashWriting(project, filesOf('', 'a.ts', 'b.ts', 'c.ts'));

      assert.deepStrictEqual(outcome, {
        formatted: [],
        stderr: ['format-on-edit: the command wrote 3 files a formatter takes, more than shellWritesLimit (2), so none was formatted.'],
      });
    });
  });

  it.effect('exactly shellWritesLimit files are formatted', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject({
        ...SHELL_WRITES,
        shellWritesLimit: 2,
      });

      const outcome = yield* bashWriting(project, filesOf('', 'a.ts', 'b.ts'));

      assert.deepStrictEqual(outcome.formatted, ['a.ts', 'b.ts']);
    });
  });

  it.effect('nothing is formatted while a merge, a rebase or a cherry-pick is in progress', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const project = yield* shellProject(SHELL_WRITES);

      yield* writeFiles(project.root, filesOf('', '.git/CHERRY_PICK_HEAD', '.git/MERGE_HEAD', '.git/rebase-merge/head-name'));

      const merging = yield* bashWriting(project, filesOf('', 'merged.ts'));

      yield* fileSystem.remove(`${project.root}/.git/MERGE_HEAD`);
      const picking = yield* bashWriting(project, filesOf('', 'picked.ts'));

      yield* fileSystem.remove(`${project.root}/.git/CHERRY_PICK_HEAD`);
      const rebasing = yield* bashWriting(project, filesOf('', 'rebased.ts'));

      yield* fileSystem.remove(`${project.root}/.git/rebase-merge`, {
        recursive: true,
      });

      const done = yield* bashWriting(project, filesOf('', 'done.ts'));

      assert.deepStrictEqual([merging, picking, rebasing], [NOTHING, NOTHING, NOTHING]);
      assert.deepStrictEqual(done.formatted, ['done.ts']);
    });
  });

  it.effect('a Bash call is left alone without shellWrites', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject({});
      const outcome = yield* bashWriting(project, filesOf('', 'notes.ts'));

      assert.deepStrictEqual(outcome, NOTHING);
    });
  });

  it.effect('an edit is still formatted with shellWrites', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES, filesOf('', 'app.ts'));
      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.lengthOf(outcome.calls, 1);
    });
  });

  it.effect('a Bash call the Verdict refuses leaves no mark', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES);

      const marks = yield* marksAfter(project, 'toolu_refused', {
        ...ALLOWED,
        denial: Option.some('Not this command.'),
      });

      assert.strictEqual(marks, 0);
    });
  });

  it.effect('a mark whose call never ended is dropped by a Bash call over an hour later, and one of a call still running stays', () => {
    return Effect.gen(function* () {
      const project = yield* shellProject(SHELL_WRITES);

      yield* marksAfter(project, 'toolu_declined', ALLOWED);
      yield* TestClock.adjust(Duration.minutes(50));
      const running = yield* marksAfter(project, 'toolu_running', ALLOWED);
      yield* TestClock.adjust(Duration.minutes(20));
      const later = yield* marksAfter(project, 'toolu_later', ALLOWED);

      assert.strictEqual(running, 2);
      assert.strictEqual(later, 2);
    });
  });
});
