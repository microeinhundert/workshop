import { assert, describe, layer } from '@effect/vitest';
import { Array, Effect, Function, Number, Option, Ref } from 'effect';

import { callFailureFields, ExternalProtocolViolated, ExternalRefused, ExternalTimedOut } from '#src/shared/model/protocol-failures.ts';
import { EMPTY_PROJECT, FAKE_TRACKER, type TrackerCallRecord } from '#tests/helpers/fake-tracker.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { runTracker, runTrackerWith } from '#tests/helpers/tracker-run.ts';

/**
 * An issue the tracker holds, as `find_recent` finds it.
 */
const FOUND = {
  key: 'T-7',
  title: 'Fix the login form',
  url: 'https://tracker.example/browse/T-7',
};

/**
 * A `find_recent` that finds nothing the first time it is asked, and the issue {@link FOUND} after that, as a tracker
 * does that stored an issue whose create answer was lost.
 */
const foundOnSecondSearch = Effect.fn('foundOnSecondSearch')(function* () {
  const searches = yield* Ref.make(0);

  return () => {
    return Effect.map(Ref.getAndUpdate(searches, Number.increment), (before) => {
      return {
        issues: Array.take([FOUND], before),
      };
    });
  };
});

/**
 * The methods the tracker was called with, in their order.
 */
const methodsOf = (calls: readonly TrackerCallRecord[]) => {
  return Array.map(calls, (call) => {
    return call.method;
  });
};

/**
 * A create the tracker refused, with its reason.
 */
const refusedCreate = Function.constant(
  Effect.failSync(() => {
    return ExternalRefused.make({
      ...callFailureFields(FAKE_TRACKER, 'create_issue', 'invalid: the field "priority" is required'),
      kind: 'invalid',
    });
  }),
);

/**
 * A tracker that finds nothing before the create, and the issue {@link FOUND} after it.
 */
const holdingAfterCreate = Effect.fn('holdingAfterCreate')(function* (createIssue: () => Effect.Effect<never, ExternalProtocolViolated | ExternalRefused>) {
  const findRecent = yield* foundOnSecondSearch();

  return {
    createIssue,
    findRecent,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Tracker command create', (it) => {
  describe('the create path', () => {
    it.effect('a project with no issue of the title gets the create, and the key alone is printed', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form']);

        assert.deepStrictEqual([run.exitCode, run.stdout, methodsOf(run.calls)], [0, ['T-8'], ['findRecent', 'createIssue']]);
      });
    });

    it.effect('the report names the creation and carries the issue link', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form']);

        assert.deepStrictEqual(run.stderr, ['created T-8. Link: https://tracker.example/browse/T-8']);
      });
    });

    it.effect('the create carries the project, the title, the type, the parent, the description and the fields as given', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form', '--type', 'Bug', '--parent', 'T-1', '--description', 'It *fails*.', '--field', 'labels=["web"]', '--field', 'estimate=3', '--field', 'team=web']);

        assert.deepInclude(run.calls, {
          input: {
            descriptionMd: 'It *fails*.',
            fields: {
              estimate: 3,
              labels: ['web'],
              team: 'web',
            },
            parent: Option.some('T-1'),
            project: 'T',
            title: 'Fix the login form',
            type: 'Bug',
          },
          method: 'createIssue',
        });
      });
    });
  });

  describe('the search before a create', () => {
    it.effect('an issue with the same title is printed, not created again, and the report names it and says nothing was created', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            ...EMPTY_PROJECT,
            findRecent: Function.constant(
              Effect.succeed({
                issues: [FOUND],
              }),
            ),
          },
          ['create', 'T', 'Fix the login form'],
        );

        assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr, methodsOf(run.calls)], [0, ['T-7'], ['T already holds an issue titled "Fix the login form": T-7. Link: https://tracker.example/browse/T-7. Nothing was created.'], ['findRecent']]);
      });
    });

    it.effect('the search asks for exactly the title in the project, within the configured window', () => {
      return Effect.gen(function* () {
        const run = yield* runTrackerWith(
          {
            dedupeWindowMinutes: 15,
          },
          EMPTY_PROJECT,
          ['create', 'T', 'Fix the "login" form'],
        );

        const unconfigured = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the "login" form']);

        assert.deepStrictEqual(Array.take(run.calls, 1), [
          {
            input: {
              project: 'T',
              sinceMinutes: 15,
              title: 'Fix the "login" form',
            },
            method: 'findRecent',
          },
        ]);
        assert.deepNestedPropertyVal(unconfigured.calls, '[0].input.sinceMinutes', 60);
      });
    });

    it.effect('a search that fails stops the run with exit 1 and creates nothing', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            ...EMPTY_PROJECT,
            findRecent: Function.constant(Effect.fail(ExternalTimedOut.make(callFailureFields(FAKE_TRACKER, 'find_recent', 'no answer within 30 seconds')))),
          },
          ['create', 'T', 'Fix the login form'],
        );

        assert.deepStrictEqual(
          [run.exitCode, run.stderr, methodsOf(run.calls)],
          [1, ['\nERROR\n  fake-tracker find_recent: no answer within 30 seconds\nCreate nothing until the search works: without it, an issue created before cannot be told apart.'], ['findRecent']],
        );
      });
    });
  });

  describe('the recovery after a create', () => {
    it.effect('a create answer that cannot be read ends in a search that finds the issue, not a failure', () => {
      return Effect.gen(function* () {
        const noKey = ExternalProtocolViolated.make(callFailureFields(FAKE_TRACKER, 'create_issue', 'the response holds no key'));

        const tracker = yield* holdingAfterCreate(noKey.pipe(Effect.fail, Function.constant));

        const run = yield* runTracker(tracker, ['create', 'T', 'Fix the login form']);

        assert.deepStrictEqual(
          [run.exitCode, run.stdout, run.stderr, methodsOf(run.calls)],
          [0, ['T-7'], ['The create failed (fake-tracker create_issue: the response holds no key), but T holds an issue titled "Fix the login form" now: T-7. Link: https://tracker.example/browse/T-7'], ['findRecent', 'createIssue', 'findRecent']],
        );
      });
    });

    it.effect('a failed create that the tracker holds anyway prints the issue', () => {
      return Effect.gen(function* () {
        const tracker = yield* holdingAfterCreate(refusedCreate);

        const run = yield* runTracker(tracker, ['create', 'T', 'Fix the login form']);

        assert.deepStrictEqual([run.exitCode, run.stdout], [0, ['T-7']]);
      });
    });

    it.effect('a failed create with no issue to find exits 1 with the reason and tells the agent to search before it creates again', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            ...EMPTY_PROJECT,
            createIssue: refusedCreate,
          },
          ['create', 'T', 'Fix the login form'],
        );

        assert.deepStrictEqual(
          [run.exitCode, run.stderr, methodsOf(run.calls)],
          [
            1,
            ['\nERROR\n  fake-tracker create_issue: invalid: the field "priority" is required\nT holds no issue titled "Fix the login form" after the failed create. Never retry a create blind: search the project for the title before you run a create again.'],
            ['findRecent', 'createIssue', 'findRecent'],
          ],
        );
      });
    });

    it.effect('a search after a failed create that fails too exits 1 and says the outcome is unknown', () => {
      return Effect.gen(function* () {
        const searches = yield* Ref.make(0);

        const run = yield* runTracker(
          {
            createIssue: refusedCreate,
            findRecent: () => {
              return Effect.flatMap(Ref.getAndUpdate(searches, Number.increment), (before) => {
                if (before === 0) {
                  return Effect.succeed({
                    issues: [],
                  });
                }

                return Effect.fail(ExternalTimedOut.make(callFailureFields(FAKE_TRACKER, 'find_recent', 'no answer within 30 seconds')));
              });
            },
          },
          ['create', 'T', 'Fix the login form'],
        );

        assert.deepStrictEqual(
          [run.exitCode, run.stderr],
          [
            1,
            [
              '\nERROR\n  fake-tracker create_issue: invalid: the field "priority" is required\nThe search after the failed create failed too (fake-tracker find_recent: no answer within 30 seconds), so whether T holds the issue is unknown. Never retry a create blind: search the project for the title before you run a create again.',
            ],
          ],
        );
      });
    });
  });
});
