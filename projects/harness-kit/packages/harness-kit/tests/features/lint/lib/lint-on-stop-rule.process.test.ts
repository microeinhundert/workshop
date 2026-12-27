import { assert, layer } from '@effect/vitest';
import { signalProcess, unindent } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, inRealTime, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Number, Option, pipe, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { loggedCalls, writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('the time lint-on-stop takes', (it) => {
  it.effect(
    'a linter is judged when it exits, though a program it started still holds its output open',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                glob: '**/*.ts',
                run: ['first'],
              },
              {
                glob: '**/*.ts',
                run: ['second'],
              },
            ],
          }),
        );

        // The spawner ends the process group of a program that fails, so the second one's child is in its own, as a
        // daemon is (`set -m`).
        yield* writeProgram(project, 'first', '#!/bin/sh\n/bin/sleep 25 &\nexit 0\n');
        yield* writeProgram(project, 'second', "#!/bin/sh\nset -m\n/bin/sleep 25 &\necho 'a finding'\nexit 1\n");
        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const { blocked } = yield* lintStop(project).pipe(inRealTime('the stop', Duration.seconds(15)));

        assert.match(blocked, /^`second` failed \(exit 1\)\. Fix these issues:\n\na finding\n\nThe full/u);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a linter still running when the time of the Policy is up is stopped, and the stop is blocked',
    () => {
      return Effect.gen(function* () {
        const project = yield* lintProject(
          lintConfig({
            linters: [
              {
                glob: '**/*.ts',
                run: ['slow', '{files}'],
              },
            ],
          }),
        );

        yield* writeProgram(
          project,
          'slow',
          unindent`
            #!/bin/sh
            echo "$$" >> '${project.log}'
            exec /bin/sleep 60
          `,
        );
        yield* writeFiles(project.root, {
          'src/app.ts': 'fine\n',
        });

        const stopping = yield* forkUntilSleeping(lintStop(project), Duration.minutes(5));

        // Live clock: the linter is a real child process, whose start leaves its id in the log and nothing on the
        // clock.
        const started = yield* loggedCalls(project.log).pipe(
          Effect.repeat({
            schedule: Schedule.spaced(Duration.millis(20)),
            until: Array.some(String.isNonEmpty),
          }),
          TestClock.withLive,
        );

        yield* TestClock.adjust(Duration.minutes(5));

        const { blocked } = yield* Fiber.join(stopping);
        const id = yield* pipe(started, Array.head, Option.flatMap(Number.parse), Effect.fromOption);

        const linter = yield* signalProcess({
          group: false,
          id,
          signal: 'probe',
        });

        assert.include(blocked, 'did not decide within 5m');
        assert.strictEqual(linter, 'gone');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
