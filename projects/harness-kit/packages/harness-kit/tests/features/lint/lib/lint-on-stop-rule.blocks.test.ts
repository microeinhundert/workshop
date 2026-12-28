import { assert, layer } from '@effect/vitest';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, type LintOutcome, type LintProject, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A project with two linters, `first` for TypeScript and `second` for Python, each of which objects to every line with
 * `bad`.
 */
const twoLinters = lintProject(
  lintConfig({
    linters: [
      {
        glob: '**/*.ts',
        run: ['first', '{files}'],
      },
      {
        glob: '**/*.py',
        run: ['second', '{files}'],
      },
    ],
  }),
);

/**
 * What a stop did once the given files are written.
 */
const stopAfter = (project: LintProject) => {
  return Effect.fnUntraced(function* (files: FileTree) {
    yield* writeFiles(project.root, files);

    return yield* lintStop(project);
  });
};

/**
 * What a stop did with the turn, in a word.
 */
const answerOf = ({ blocked, noted }: LintOutcome) => {
  if (String.isNonEmpty(blocked)) {
    return 'blocked';
  }

  if (String.isNonEmpty(noted)) {
    return 'noted';
  }

  return 'ended';
};

/**
 * A file with a line the linters object to, another one for each number.
 */
const bad = (count: number) => {
  return `bad ${count}\n`;
};

layer(SESSION_STATE_LAYER)('how often a linter of lint-on-stop blocks', (it) => {
  it.effect(
    'a linter that blocked three times in a row is let through with a note that names it, and quiet from then on',
    () => {
      return Effect.gen(function* () {
        const project = yield* twoLinters;

        const outcomes = yield* Effect.forEach(
          Array.range(1, 5),
          (count) => {
            return stopAfter(project)({
              'src/app.ts': bad(count),
            });
          },
          {
            concurrency: 1,
          },
        );

        const note = yield* Effect.fromOption(Array.get(outcomes, 3));

        assert.deepStrictEqual(Array.map(outcomes, answerOf), ['blocked', 'blocked', 'blocked', 'noted', 'ended']);
        assert.include(note.noted, 'The stop check lint blocked the stop 3 times in a row for `first {files}`, which still fails, so it no longer holds the turn');
        assert.include(note.noted, 'bad 4');
        assert.notInclude(note.noted, 'second');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'the other linters still hold the turn after one was let through, and that one again once it has passed',
    () => {
      return Effect.gen(function* () {
        const project = yield* twoLinters;
        const stop = stopAfter(project);

        yield* Effect.forEach(
          Array.range(1, 4),
          (count) => {
            return stop({
              'src/app.ts': bad(count),
            });
          },
          {
            concurrency: 1,
            discard: true,
          },
        );

        const other = yield* stop({
          'src/app.py': bad(1),
        });

        const passed = yield* stop({
          'src/app.py': bad(2),
          'src/app.ts': 'fine\n',
        });

        const again = yield* stop({
          'src/app.ts': bad(5),
        });

        assert.include(other.blocked, '`second src/app.py` failed (exit 1)');
        assert.notInclude(other.blocked, 'bad 4');
        assert.include(other.blocked, '`first {files}` still fails too; it blocked the stop 3 times in a row, so it no longer holds the turn');
        assert.include(passed.blocked, 'bad 2');
        assert.notInclude(passed.blocked, 'first');
        assert.include(again.blocked, 'bad 5');
        assert.include(again.blocked, 'bad 2');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
