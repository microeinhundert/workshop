import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option, String } from 'effect';

import { AccountIdSchema, type IssueComment, type IssueDetails } from '#src/features/tracker/model/tracker-records.ts';
import { callFailureFields, ExternalNotFound, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';
import { FAKE_TRACKER } from '#tests/helpers/fake-tracker.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { runTracker } from '#tests/helpers/tracker-run.ts';

/**
 * A bare issue as the tracker's `get_issue` reads it, with a description.
 */
const ISSUE: IssueDetails = {
  assignee: Option.none(),
  descriptionMd: 'Fix the login form.',
  key: 'T-2',
  links: [],
  parent: Option.none(),
  status: {
    category: 'to_do',
    name: 'Open',
  },
  title: 'Login form fails',
  type: Option.none(),
};

/**
 * Two comments, oldest first: one by Ada, one by an author the tracker no longer names.
 */
const COMMENTS: readonly IssueComment[] = [
  {
    author: Option.some({
      accountId: AccountIdSchema.make('ada'),
      name: 'Ada Lovelace',
    }),
    bodyMd: 'Reproduced on **Safari**.\n\nSee the log.',
    createdAt: '2026-11-03T09:00:00.000+0100',
  },
  {
    author: Option.none(),
    bodyMd: 'Fixed.',
    createdAt: '2026-11-04T23:30:00Z',
  },
];

/**
 * A tracker that reads the issue and answers its comments with the given ones.
 */
const withComments = (comments: readonly IssueComment[]) => {
  return {
    getComments: Function.constant(
      Effect.succeed({
        comments,
      }),
    ),
    getIssue: Function.constant(Effect.succeed(ISSUE)),
  };
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Tracker show --comments', (it) => {
  it.effect('with --comments the request asks the tracker for the comments of the issue', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(withComments(COMMENTS), ['show', 'T-2', '--comments']);

      assert.strictEqual(run.exitCode, 0);
      assert.deepInclude(run.calls, {
        input: {
          key: 'T-2',
        },
        method: 'getComments',
      });
    });
  });

  it.effect('comments are left out unless asked for', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(withComments(COMMENTS), ['show', 'T-2']);

      assert.strictEqual(run.exitCode, 0);
      assert.notInclude(
        Array.map(run.calls, (call) => {
          return call.method;
        }),
        'getComments',
      );
      assert.notInclude(Array.join(run.stdout, '\n'), '## Comments');
    });
  });

  it.effect('with --comments the thread renders after the description, oldest first, each with its author and date', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(withComments(COMMENTS), ['show', 'T-2', '--comments']);

      assert.deepStrictEqual(Array.map(run.stdout, String.split('\n')), [
        [
          '# T-2 Login form fails',
          '',
          '| Field | Value |',
          '| --- | --- |',
          '| Status | Open (to_do) |',
          '| Assignee | unassigned |',
          '',
          '## Description',
          '',
          'Fix the login form.',
          '',
          '## Comments',
          '',
          '### Ada Lovelace · 2026-11-03',
          '',
          'Reproduced on **Safari**.',
          '',
          'See the log.',
          '',
          '### unknown author · 2026-11-04',
          '',
          'Fixed.',
        ],
      ]);
    });
  });

  it.effect('with --comments an issue without comments says so', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(withComments([]), ['show', 'T-2', '--comments']);

      assert.include(Array.join(run.stdout, '\n'), 'Fix the login form.\n\n## Comments\n\nNo comments.');
    });
  });

  it.effect('a comment whose time does not start with a date shows the time as the tracker gave it', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(
        withComments([
          {
            author: Option.none(),
            bodyMd: 'Seen.',
            createdAt: 'yesterday',
          },
        ]),
        ['show', 'T-2', '--comments'],
      );

      assert.include(Array.join(run.stdout, '\n'), '### unknown author · yesterday\n\nSeen.');
    });
  });

  it.effect('comments the tracker cannot read for the key exit 1 and name the key and the repair', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(
        {
          getComments: Function.constant(Effect.fail(ExternalNotFound.make(callFailureFields(FAKE_TRACKER, 'get_comments', 'not found: Issue does not exist')))),
          getIssue: Function.constant(Effect.succeed(ISSUE)),
        },
        ['show', 'T-2', '--comments'],
      );

      assert.deepStrictEqual([run.exitCode, run.stderr], [1, ['\nERROR\n  fake-tracker get_comments: not found: Issue does not exist\nCheck the key T-2, and that the account the tracker acts as can see the issue.']]);
    });
  });

  it.effect('a tracker that cannot read comments exits 1 with its reason and what to do instead', () => {
    return Effect.gen(function* () {
      const run = yield* runTracker(
        {
          getComments: Function.constant(Effect.fail(ExternalUnsupported.make(callFailureFields(FAKE_TRACKER, 'get_comments', 'unsupported: its capabilities do not list it')))),
          getIssue: Function.constant(Effect.succeed(ISSUE)),
        },
        ['show', 'T-2', '--comments'],
      );

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [1, [], ['\nERROR\n  fake-tracker get_comments: unsupported: its capabilities do not list it\nThis tracker cannot read comments; show the issue without --comments.']]);
    });
  });
});
