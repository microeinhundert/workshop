import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit';
import { Duration, Effect, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit-constructor.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { bashBefore, type FormatProject, formatProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The Policy's options: a `tidy` formatter for every `.ts` file, with the shell writes on.
 */
const OPTIONS = {
  formatters: [
    {
      glob: '**/*.ts',
      run: ['tidy', '{file}'],
    },
  ],
  shellWrites: true,
};

/**
 * A committed git working copy whose `format` Policy has the {@link OPTIONS}.
 */
const markProject = Effect.gen(function* () {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'format',
          options: OPTIONS,
          use: 'format-on-edit',
        },
      ],
    },
    {
      files: {},
      onPath: ['tidy'],
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');

  return project;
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
      OPTIONS,
      {
        id: PolicyIdSchema.make('format'),
      },
    ),
  );

  const afterVerdict = yield* Effect.fromNullishOr(rule.afterVerdict);

  yield* afterVerdict(call, verdict).pipe(placedAt(project.root));

  const marks = yield* sessionState.list(call, 'shell-marks');

  return marks.length;
});

layer(SESSION_STATE_LAYER)('format-on-edit shellWrites marks', (it) => {
  it.effect('a Bash call the Verdict refuses leaves no mark', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

      const marks = yield* marksAfter(project, 'toolu_refused', {
        ...ALLOWED,
        denial: Option.some('Not this command.'),
      });

      assert.strictEqual(marks, 0);
    });
  });

  it.effect('a mark whose call never ended is dropped by a Bash call over an hour later, and one of a call still running stays', () => {
    return Effect.gen(function* () {
      const project = yield* markProject;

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
