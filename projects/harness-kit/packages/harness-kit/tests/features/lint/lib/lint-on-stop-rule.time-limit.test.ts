import { assert, layer } from '@effect/vitest';
import { signalProcess, unindent } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, inRealTime, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Number, Option, pipe, Record, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, type LintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { loggedCalls, writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * How long the linters have by default: the 5 minutes of the Policy without the time it keeps to answer.
 */
const LINTING_TIME = Duration.seconds(295);

/**
 * The linter `slow`, which records its process id and never ends by itself.
 */
const SLOW = {
  glob: '**/*.ts',
  run: ['slow', '{files}'],
};

/**
 * The linter `first`, which ends at once.
 */
const FIRST = {
  glob: '**/*.ts',
  run: ['first', '{files}'],
};

/**
 * The linter `second`, which ends at once.
 */
const SECOND = {
  glob: '**/*.ts',
  run: ['second', '{files}'],
};

/**
 * A project whose configuration names the given linters, with `slow` on its `PATH`, and the other fields of its entry.
 */
const slowProject = Effect.fnUntraced(function* (linters: readonly (typeof SLOW)[], fields: Parameters<typeof lintConfig>[1] = {}) {
  const project = yield* lintProject(
    lintConfig(
      {
        linters,
      },
      fields,
    ),
  );

  yield* writeProgram(
    project,
    'slow',
    unindent`
      #!/bin/sh
      echo "slow $$" >> '${project.log}'
      exec /bin/sleep 60
    `,
  );

  return project;
});

/**
 * The process ids `slow` recorded so far.
 */
const slowRuns = (project: LintProject) => {
  return Effect.map(loggedCalls(project.log), (calls) => {
    return Array.flatMap(calls, (call) => {
      return pipe(call, Option.liftPredicate(String.startsWith('slow ')), Option.map(String.slice('slow '.length)), Option.flatMap(Number.parse), Option.toArray);
    });
  });
};

/**
 * What a stop answers during which `slow` runs for the given time in vain: its nth run of the session.
 */
const stopAfter = Effect.fnUntraced(function* (project: LintProject, time: Duration.Duration, run: number = 1) {
  const stopping = yield* forkUntilSleeping(lintStop(project), Duration.minutes(5));

  yield* slowRuns(project).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(20)),
      until: (ids) => {
        return ids.length >= run;
      },
    }),
    inRealTime(`start ${run} of the linter slow`, Duration.seconds(20)),
  );

  yield* TestClock.adjust(time);

  return yield* Fiber.join(stopping).pipe(inRealTime('the stop whose time is up', Duration.seconds(20)));
});

layer(SESSION_STATE_LAYER)('lint-on-stop at its time limit', (it) => {
  it.effect(
    'blocks with what the finished linters found, and names the running one, which it stops, and the one it never started',
    () => {
      return Effect.gen(function* () {
        const project = yield* slowProject([FIRST, SLOW, SECOND]);

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad\n',
        });

        const { blocked, calls } = yield* stopAfter(project, LINTING_TIME);
        const ids = yield* slowRuns(project);
        const id = yield* pipe(ids, Array.head, Effect.fromOption);

        const linter = yield* signalProcess({
          group: false,
          id,
          signal: 'probe',
        });

        assert.include(blocked, '`first src/app.ts` failed (exit 1). Fix these issues:\n\nsrc/app.ts:1:bad');
        assert.include(blocked, '\n\n`slow src/app.ts` did not finish in the 4m 55s it had, so the changed files it takes were not all linted.');
        assert.include(blocked, '\n\n`second src/app.ts` was not started before the time was up, so the changed files it takes were not linted.');
        assert.include(blocked, `Fix these issues and run by hand the linters that did not finish in ${project.root}, then end the turn again`);
        assert.strictEqual(calls.length, 2);
        assert.strictEqual(linter, 'gone');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'runs the linter that ran out of time after the others at the next stop, and holds the turn once for it',
    () => {
      return Effect.gen(function* () {
        const project = yield* slowProject([SLOW, SECOND]);

        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const first = yield* stopAfter(project, LINTING_TIME, 1);
        const second = yield* stopAfter(project, LINTING_TIME, 2);

        assert.include(first.blocked, '`slow src/app.ts` did not finish');
        assert.include(first.blocked, '`second src/app.ts` was not started');
        assert.strictEqual(second.blocked, '');

        assert.deepStrictEqual(
          Array.map(second.calls, (call) => {
            return pipe(call, String.split(' '), Array.headNonEmpty);
          }),
          ['slow', 'second', 'slow'],
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'keeps what the finished batches of a linter found, and names it once for the ones that did not finish',
    () => {
      return Effect.gen(function* () {
        const project = yield* slowProject([SLOW]);

        yield* writeProgram(
          project,
          'slow',
          unindent`
            #!/bin/sh
            echo "slow $$" >> '${project.log}'
            if [ "$(/usr/bin/wc -l < '${project.log}')" -gt 1 ]; then exec /bin/sleep 60; fi
            echo 'a finding'
            exit 1
          `,
        );

        const folder = `src/${String.repeat('d', 200)}`;

        const names = Array.makeBy(1000, (index) => {
          return `${folder}/${String.padStart(`${index}`, 200, '0')}.ts`;
        });

        yield* writeFiles(
          project.root,
          Record.fromIterableWith(names, (name) => {
            return [name, ''];
          }),
        );

        const { blocked, calls } = yield* stopAfter(project, LINTING_TIME, 2);

        assert.strictEqual(calls.length, 2);
        assert.include(blocked, 'failed (exit 1). Fix these issues:\n\na finding');
        assert.strictEqual(String.split(blocked, 'did not finish in the 4m 55s it had').length, 2);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'counts the time up as a block in a row, and lets the linter through after three',
    () => {
      return Effect.gen(function* () {
        const project = yield* slowProject([SLOW]);

        const stops = yield* Effect.forEach(
          [1, 2, 3, 4],
          Effect.fnUntraced(function* (run) {
            yield* writeFiles(project.root, {
              'src/app.ts': `version ${run}\n`,
            });

            return yield* stopAfter(project, LINTING_TIME, run);
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(
          Array.map(stops, ({ blocked }) => {
            return String.isNonEmpty(blocked);
          }),
          [true, true, true, false],
        );
        assert.include(pipe(stops, Array.last, Option.getOrThrow).noted, 'blocked the stop 3 times in a row for `slow {files}`');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an entry that fails open lets the turn end within its own time limit, with a note that names the unfinished linter',
    () => {
      return Effect.gen(function* () {
        const project = yield* slowProject([SLOW], {
          failMode: 'open',
          timeoutMillis: 60_000,
        });

        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const { blocked, noted } = yield* stopAfter(project, Duration.seconds(55));

        assert.strictEqual(blocked, '');
        assert.include(noted, '`slow src/app.ts` did not finish in the 55s it had');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an entry that fails open still holds the turn for what the finished linters found',
    () => {
      return Effect.gen(function* () {
        const project = yield* slowProject([FIRST, SLOW], {
          failMode: 'open',
        });

        yield* writeFiles(project.root, {
          'src/app.ts': 'bad\n',
        });

        const { blocked } = yield* stopAfter(project, LINTING_TIME);

        assert.include(blocked, '`first src/app.ts` failed (exit 1)');
        assert.include(blocked, '`slow src/app.ts` did not finish in the 4m 55s it had');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
