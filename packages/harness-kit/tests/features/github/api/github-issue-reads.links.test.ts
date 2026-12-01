import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Function, Option, type Schema } from 'effect';

import { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';
import { LinkIdSchema } from '#src/features/tracker/model/tracker-records.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { gqlIssue } from '#tests/helpers/github-graphql-answers.ts';
import { type GhReply, runOnScriptedGh } from '#tests/helpers/scripted-gh.ts';

/**
 * The GitHub Issues tracker of a stand-in repository.
 */
const TRACKER = gitHubIssues({
  host: Option.none(),
  mcpWriteTools: [],
  repository: 'acme/app',
  statuses: [],
  timeout: Duration.seconds(5),
});

/**
 * Reads issue #12 from a `gh` that answers with the given reply.
 */
const getIssue12 = (reply: Effect.Effect<GhReply, Schema.SchemaError>) => {
  return runOnScriptedGh(
    Function.constant(reply),
    TRACKER,
    Tracker.use((tracker) => {
      return tracker.getIssue({
        fields: [],
        key: '12',
      });
    }),
  );
};

describe('GitHub issue reads of links', () => {
  it.effect('reads the issues an issue blocks and is blocked by as blocks links', () => {
    return Effect.gen(function* () {
      const { result } = yield* getIssue12(
        gqlIssue({
          blockedBy: {
            nodes: [
              {
                number: 30,
              },
            ],
          },
          blocking: {
            nodes: [
              {
                number: 20,
              },
            ],
          },
        }),
      );

      assert.deepStrictEqual(result.links, [
        {
          from: '12',
          id: LinkIdSchema.make('blocks:12:20'),
          to: '20',
          type: 'blocks',
        },
        {
          from: '30',
          id: LinkIdSchema.make('blocks:30:12'),
          to: '12',
          type: 'blocks',
        },
      ]);
    });
  });
});
