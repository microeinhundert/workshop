import { Array, Effect, Function, Option, pipe, Result, Schema } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { answerJira, type JiraConnection, jiraRefusal, readBody, requireKey } from '#src/features/jira/api/jira-client.ts';
import { JiraRankAnswerSchema } from '#src/features/jira/model/jira-records.ts';
import { type RANK_OPERATION, RankAfterSchema } from '#src/features/tracker/model/tracker-board-operations.ts';
import type { TrackerCall } from '#src/features/tracker/model/tracker.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';

/**
 * The status of a rank answer that ranked some issues and not others.
 */
const PARTIAL_CONTENT = 207;

/**
 * The status of an issue the rank answer ranked.
 */
const ISSUE_RANKED = 200;

/**
 * Reads a partial rank answer.
 */
const decodeRankAnswer = HttpClientResponse.schemaBodyJson(JiraRankAnswerSchema);

/**
 * Whether a rank input puts the issues after its anchor.
 */
const isRankAfter = Schema.is(RankAfterSchema);

/**
 * Where a batch of issues goes: right after, or right before, the issue of a key.
 */
type Anchor =
  | {
      readonly rankAfterIssue: string;
    }
  | {
      readonly rankBeforeIssue: string;
    };

/**
 * The failure of a partial answer: the issues Jira did not move, each with its reasons.
 */
const partialFailure = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse): Effect.fn.Return<never, ExternalFailure> {
  const answer = yield* readBody('rank', response, decodeRankAnswer);

  const failed = Array.filterMap(answer.entries, (entry) => {
    if (entry.status === ISSUE_RANKED) {
      return Result.failVoid;
    }

    return Result.succeed(`${entry.issueKey}: ${Array.join(entry.errors ?? [], '; ')}`);
  });

  return yield* jiraRefusal('rank', 'invalid', `Jira did not rank ${Array.join(failed, ', ')}`);
});

/**
 * Ranks one batch of issues at an anchor (`PUT /rest/agile/1.0/issue/rank`). A partial answer (207) fails with the
 * issues Jira did not move; the deadline covers reading it.
 */
const rankBatch = Effect.fnUntraced(function* (jira: JiraConnection, keys: readonly string[], anchor: Anchor) {
  const request = yield* Effect.orDie(
    HttpClientRequest.bodyJson(HttpClientRequest.put('/rest/agile/1.0/issue/rank'), {
      issues: keys,
      ...anchor,
    }),
  );

  return yield* answerJira(
    jira,
    {
      operation: 'rank',
      request,
    },
    (response): Effect.Effect<HttpClientResponse.HttpClientResponse, ExternalFailure> => {
      return HttpClientResponse.matchStatus(response, {
        orElse: (ranked: HttpClientResponse.HttpClientResponse) => {
          return Effect.succeed(ranked);
        },
        [PARTIAL_CONTENT]: partialFailure,
      });
    },
  );
});

/**
 * The anchor of the batch at the given position: the input's own for the first, after the last issue of the batch
 * before it for every other.
 */
const anchorOf = (first: Anchor, batches: readonly (readonly string[])[], index: number): Anchor => {
  return pipe(
    Array.get(batches, index - 1),
    Option.flatMap(Array.last),
    Option.match({
      onNone: Function.constant(first),
      onSome: (last) => {
        return {
          rankAfterIssue: last,
        };
      },
    }),
  );
};

/**
 * The input of `rank`.
 */
type RankInput = Parameters<TrackerCall<typeof RANK_OPERATION>>[0];

/**
 * The key of the issue a rank input puts its issues after or before.
 */
const anchorKeyOf = (input: RankInput) => {
  if (isRankAfter(input)) {
    return input.after;
  }

  return input.before;
};

/**
 * The anchor of the first batch of a rank input, at the given key.
 */
const firstAnchor = (input: RankInput, key: string): Anchor => {
  if (isRankAfter(input)) {
    return {
      rankAfterIssue: key,
    };
  }

  return {
    rankBeforeIssue: key,
  };
};

/**
 * `rank`: puts the issues in their order after (or before) the anchor, in batches of the configured size: the first
 * batch at the anchor, each later one after the last issue of the batch before it.
 */
export const rank = (jira: JiraConnection): TrackerCall<typeof RANK_OPERATION> => {
  return Effect.fn('jiraRank')(function* (input) {
    const first = yield* Effect.map(requireKey(jira, 'rank', anchorKeyOf(input)), (key) => {
      return firstAnchor(input, key);
    });

    const keys = yield* Effect.forEach(
      input.keys,
      (key) => {
        return requireKey(jira, 'rank', key);
      },
      {
        concurrency: 1,
      },
    );

    const batches = Array.chunksOf(keys, jira.config.rankBatch);

    yield* Effect.forEach(
      batches,
      (batch, index) => {
        return rankBatch(jira, batch, anchorOf(first, batches, index));
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

    return {};
  });
};
