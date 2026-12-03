import { assert, describe, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Function, Option, Ref, String } from 'effect';

import { AccountIdSchema, type IssueDetails, LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { callFailureFields, ExternalNotFound, ExternalRefused, ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { FAKE_TRACKER, recordingTracker } from '#tests/helpers/fake-tracker.ts';
import { runHarnessKit, runHarnessKitOnTrackerFrom } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { runTracker } from '#tests/helpers/tracker-run.ts';

/**
 * A tracker that counts 3 issues for any query.
 */
const COUNTING = {
  count: Function.constant(
    Effect.succeed({
      count: 3,
    }),
  ),
};

/**
 * An issue as the tracker's `get_issue` reads it, with every field the report shows.
 */
const ISSUE: IssueDetails = {
  assignee: Option.some({
    accountId: AccountIdSchema.make('ada'),
    name: 'Ada Lovelace',
  }),
  descriptionMd: 'Fix the **login** form.',
  key: 'T-2',
  links: [
    {
      from: 'T-2',
      id: LinkIdSchema.make('10'),
      to: 'T-3',
      type: 'blocks',
    },
    {
      from: 'T-4',
      id: LinkIdSchema.make('11'),
      to: 'T-2',
      type: 'blocks',
    },
  ],
  parent: Option.some('T-1'),
  status: {
    category: 'in_progress',
    name: 'In Review',
  },
  title: 'Login | form fails',
  type: Option.some({
    level: 0,
    name: 'Bug',
  }),
};

/**
 * What the tracker says of itself: where its issues are.
 */
const CAPABILITIES = {
  cliWritePatterns: [],
  createPatterns: [],
  issueUrlTemplate: 'https://tracker.example/browse/{key}',
  keyPattern: RegExpTextSchema.make('[A-Z]+-[0-9]+'),
  mcpWriteTools: [],
  operations: [OperationNameSchema.make('get_issue')],
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Tracker command', (it) => {
  describe('count', () => {
    it.effect('prints how many issues match the query, which goes to the tracker as given', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(COUNTING, ['count', 'project = T AND status = Open']);

        assert.deepStrictEqual([run.exitCode, run.stdout], [0, ['3']]);
        assert.deepStrictEqual(run.calls, [
          {
            input: {
              query: 'project = T AND status = Open',
            },
            method: 'count',
          },
        ]);
      });
    });

    it.effect('a query the tracker refuses exits 1 with its reason and a pointer to the query', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            count: Function.constant(
              Effect.fail(
                ExternalRefused.make({
                  ...callFailureFields(FAKE_TRACKER, 'count', 'invalid: the query has an error near "AND"'),
                  kind: 'invalid',
                }),
              ),
            ),
          },
          ['count', 'project = T AND'],
        );

        assert.deepStrictEqual([run.exitCode, run.stderr], [1, ['\nERROR\n  fake-tracker count: invalid: the query has an error near "AND"\nCheck the query, which goes to the tracker as given: project = T AND']]);
      });
    });

    it.effect('a tracker that cannot run on this machine exits 2 with its reason', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            count: Function.constant(Effect.fail(ExternalSetupFailed.make(callFailureFields(FAKE_TRACKER, 'count', 'gh is not installed')))),
          },
          ['count', 'is:open'],
        );

        assert.strictEqual(run.exitCode, 2);
        assert.include(Array.join(run.stderr, '\n'), 'gh is not installed');
      });
    });

    it.effect('a missing query or an extra argument exits 2 with usage, asking the tracker nothing', () => {
      return Effect.gen(function* () {
        const missing = yield* runTracker(COUNTING, ['count']);
        const extra = yield* runTracker(COUNTING, ['count', 'is:open', 'is:closed']);

        assert.deepStrictEqual([missing.exitCode, extra.exitCode, missing.calls, extra.calls], [2, 2, [], []]);
        assert.include(Array.join(missing.stdout, '\n'), 'USAGE\n  harness-kit tracker count [flags] <query>');
        assert.include(Array.join(missing.stderr, '\n'), 'Missing required argument: query');
        assert.include(Array.join(extra.stderr, '\n'), 'Unexpected positional argument: "is:closed"');
      });
    });
  });

  describe('show', () => {
    it.effect('prints the issue as a heading, a field table opening with its link, and its description', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            capabilities: Function.constant(Effect.succeed(CAPABILITIES)),
            getIssue: Function.constant(Effect.succeed(ISSUE)),
          },
          ['show', 'T-2'],
        );

        assert.strictEqual(run.exitCode, 0);
        assert.deepStrictEqual(Array.map(run.stdout, String.split('\n')), [
          [
            '# T-2 Login | form fails',
            '',
            '| Field | Value |',
            '| --- | --- |',
            '| URL | https://tracker.example/browse/T-2 |',
            '| Type | Bug |',
            '| Status | In Review (in_progress) |',
            '| Assignee | Ada Lovelace |',
            '| Parent | T-1 |',
            '| Link | T-2 blocks T-3 |',
            '| Link | T-4 blocks T-2 |',
            '',
            '## Description',
            '',
            'Fix the **login** form.',
          ],
        ]);
      });
    });

    it.effect('the request names the key and no extra fields, and a bare issue shows as unassigned without empty rows', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            getIssue: Function.constant(
              Effect.succeed({
                ...ISSUE,
                assignee: Option.none(),
                descriptionMd: '',
                links: [],
                parent: Option.none(),
                type: Option.none(),
              }),
            ),
          },
          ['show', 'T-2'],
        );

        assert.deepStrictEqual(Array.map(run.stdout, String.split('\n')), [['# T-2 Login | form fails', '', '| Field | Value |', '| --- | --- |', '| Status | In Review (in_progress) |', '| Assignee | unassigned |']]);
        assert.deepInclude(run.calls, {
          input: {
            fields: [],
            key: 'T-2',
          },
          method: 'getIssue',
        });
      });
    });

    it.effect('a missing issue exits 1 and names the key and the repair', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            getIssue: Function.constant(Effect.fail(ExternalNotFound.make(callFailureFields(FAKE_TRACKER, 'get_issue', 'not found: Issue does not exist or you do not have permission to see it')))),
          },
          ['show', 'T-9'],
        );

        assert.deepStrictEqual([run.exitCode, run.stderr], [1, ['\nERROR\n  fake-tracker get_issue: not found: Issue does not exist or you do not have permission to see it\nCheck the key T-9, and that the account the tracker acts as can see the issue.']]);
      });
    });

    it.effect('an empty key exits 2 with usage, asking the tracker nothing', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker({}, ['show', '']);

        assert.deepStrictEqual([run.exitCode, run.calls], [2, []]);
      });
    });
  });

  describe('the configured tracker', () => {
    it.effect('the tracker and its settings come from the configuration --config names', () => {
      return Effect.gen(function* () {
        const asked = yield* Ref.make<readonly Option.Option<string>[]>([]);
        const fake = yield* recordingTracker(COUNTING);

        yield* runHarnessKitOnTrackerFrom(
          {
            trackerFor: (flag) => {
              return Effect.as(Ref.update(asked, Array.append(flag)), {
                settings: {},
                tracker: fake.tracker,
              });
            },
          },
          ['--config', 'plugin/harness.config.ts', 'tracker', 'count', 'is:open'],
        );

        const flags = yield* Ref.get(asked);

        assert.deepStrictEqual(flags, [Option.some('plugin/harness.config.ts')]);
      });
    });

    it.effect('with a configuration that names no tracker, a command exits 2 and says how to name one, before anything runs', () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'harness.config.json': {
            policies: [],
          },
        });

        const failure = yield* runHarnessKit(['tracker', 'count', 'is:open'], Effect.succeed('')).pipe(inProject(root), Effect.flip);

        assert.deepInclude(failure, {
          exitCode: 2,
        });
        assert.include(failure.message, 'harness-kit tracker needs a configured tracker: name one as `adapters.tracker`');
      });
    });
  });
});
