import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { editedIn, formatOutcome, tidyProject } from '#tests/helpers/format-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('format-on-edit formatter processes', (it) => {
  it.effect('a formatter that cannot be started is noted', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(project, 'tidy', '#!/no/such/interpreter\n');

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.lengthOf(outcome.stderr, 1);
      assert.include(outcome.stderr[0], 'format-on-edit: tidy could not be started, so the edited file was not formatted');
    });
  });

  it.effect('a formatter that outlasts its deadline is stopped and noted', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject(200);

      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          exec /bin/sleep 5
        `,
      );

      const formatting = yield* forkUntilSleeping(formatOutcome(project, editedIn(project.root, 'app.ts')), Duration.millis(200));

      yield* TestClock.adjust(Duration.millis(200));
      const outcome = yield* Fiber.join(formatting);

      assert.deepStrictEqual(outcome.stderr, ['format-on-edit: tidy did not finish within 200ms and was stopped; the edited file may be formatted in part.']);
    });
  });

  it.effect('a formatter ended by a signal is noted apart from one that could not be started', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          kill -KILL $$
        `,
      );

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.deepStrictEqual(outcome.stderr, ['format-on-edit: tidy was ended by SIGKILL; the edited file may be formatted in part.']);
    });
  });

  it.effect('a formatter that leaves a background child holding its output ends when the formatter exits', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject(3000);

      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          /bin/sleep 10 &
          exit 0
        `,
      );

      // Live clock: the formatter is a real child process, which
      // must end before its real 3s deadline, not hang the test.
      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts')).pipe(TestClock.withLive);

      assert.deepStrictEqual(outcome.stderr, []);
    });
  });
});
