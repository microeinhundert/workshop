import { Array, Clock, Context, Duration, Effect, Layer, Ref } from 'effect';

import { claimBody, type ClaimMarker, type State, stateBody } from '#src/features/claim/model/claim-records.ts';
import { GitHubWriter } from '#src/shared/api/github-writer.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { Fault } from '#tests/helpers/fake-faults.ts';
import { closed, EMPTY_ISSUE, type FakeIssue, withComment, withLabels } from '#tests/helpers/fake-issue.ts';
import type { Hook, Internals } from '#tests/helpers/fake-paths.ts';
import { readFrom } from '#tests/helpers/fake-reads.ts';
import { writeTo } from '#tests/helpers/fake-writes.ts';

/**
 * Adds a comment to the fake issue as GitHub would have it, written by the login, created now.
 */
const commentOn = (issue: Ref.Ref<FakeIssue>) => {
  return Effect.fn('FakeRepository.commentOn')(function* (login: null | string, text: string) {
    const now = yield* Clock.currentTimeMillis;

    yield* Ref.update(issue, (held) => {
      return withComment(held, {
        body: text,
        createdAt: now,
        login,
      });
    });
  });
};

/**
 * What the fake holds, empty.
 */
const makeInternals = Effect.gen(function* () {
  const internals: Internals = {
    faults: yield* Ref.make<readonly Fault[]>([]),
    hooks: yield* Ref.make<readonly Hook[]>([]),
    issue: yield* Ref.make<FakeIssue>(EMPTY_ISSUE),
    reads: yield* Ref.make<readonly string[]>([]),
    shifts: yield* Ref.make<readonly number[]>([]),
    skew: yield* Ref.make(0),
    writes: yield* Ref.make<readonly string[]>([]),
  };

  return internals;
});

/**
 * The comments a case adds to the fake issue, as other accounts would write them.
 */
const commentsOf = (fake: Internals) => {
  const comment = commentOn(fake.issue);

  return {
    /**
     * Adds a claim comment written by the login, created now.
     */
    claimComment: Effect.fn('FakeRepository.claimComment')(function* (login: null | string, marker: ClaimMarker) {
      const text = yield* claimBody(marker);

      yield* comment(login, text);
    }),
    /**
     * Adds a comment as GitHub would have it, written by the login, created now.
     */
    comment,
    /**
     * Adds that many comments of somebody else, which are no claims.
     */
    remarks: (count: number) => {
      return Effect.forEach(
        Array.range(1, count),
        () => {
          return comment('somebody', 'a remark');
        },
        {
          concurrency: 1,
          discard: true,
        },
      );
    },
    /**
     * Adds a state comment written by the login, created now.
     */
    stateComment: Effect.fn('FakeRepository.stateComment')(function* (login: null | string, state: State) {
      const text = yield* stateBody(state);

      yield* comment(login, text);
    }),
  };
};

/**
 * What a case does to the fake issue itself, as a person would in the UI, and what it reads of it.
 */
const issueOf = (fake: Internals) => {
  return {
    /**
     * Takes every label off the issue.
     */
    clearLabels: Ref.update(fake.issue, (held) => {
      return {
        ...held,
        labels: [],
      };
    }),
    /**
     * Closes the issue.
     */
    close: Ref.update(fake.issue, closed),
    /**
     * What the issue holds now.
     */
    issue: Ref.get(fake.issue),
    /**
     * Puts labels on the issue.
     */
    labelWith: (...labels: readonly string[]) => {
      return Ref.update(fake.issue, (held) => {
        return withLabels(held, labels);
      });
    },
  };
};

/**
 * What a case does to GitHub's behaviour: calls it refuses, comments that vanish while a listing is read, its clock.
 */
const behaviourOf = (fake: Internals) => {
  return {
    /**
     * Runs the effect right after the next call whose `<method> <path>` starts with the key (a write has landed by
     * then): another run acts meanwhile.
     */
    afterNextCall: (key: string, run: Effect.Effect<void>) => {
      return Ref.update(
        fake.hooks,
        Array.append({
          key,
          run,
        }),
      );
    },
    /**
     * Refuses the next call whose `<method> <path>` starts with the key, after `skips` such calls went through and the
     * comments of `removes` vanished (a concurrent delete); with `lands` the write takes effect first.
     */
    failNext: (key: string, options: Partial<Pick<Fault, 'lands' | 'removes' | 'skips'>> = {}) => {
      return Ref.update(
        fake.faults,
        Array.append({
          key,
          lands: options.lands ?? false,
          removes: options.removes ?? [],
          skips: options.skips ?? 0,
        }),
      );
    },
    /**
     * Lets these comments vanish, one per listing, right after the listing's first page was served.
     */
    shiftAfterFirstPage: (...ids: readonly number[]) => {
      return Ref.set(fake.shifts, ids);
    },
    /**
     * Sets how far GitHub's clock, which stamps the comments, is ahead of the test's.
     */
    skewBy: (ahead: Duration.Duration) => {
      return Ref.set(fake.skew, Duration.toMillis(ahead));
    },
  };
};

/**
 * A GitHub over one issue held in memory, with the clock of the test as GitHub's, ids that only grow and a refusal
 * (404) for a label or comment that is not on the issue.
 */
const makeFake = Effect.map(makeInternals, (fake) => {
  return {
    ...behaviourOf(fake),
    ...commentsOf(fake),
    ...issueOf(fake),
    /**
     * Every path read so far.
     */
    reads: Ref.get(fake.reads),
    /**
     * The `GitHub` and `GitHubWriter` over the issue.
     */
    services: Layer.mergeAll(GitHub.layerFrom(readFrom(fake)), GitHubWriter.layerFrom(writeTo(fake))),
    /**
     * Every write sent so far, as `<method> <path>`.
     */
    writes: Ref.get(fake.writes),
  };
});

/**
 * The fake issue as a service, with the reads and writes of GitHub it stands for: build it once per case (`layer(…, {
 * buildPerTest: true })`), so that each case starts with an empty issue.
 */
export class FakeRepository extends Context.Service<FakeRepository>()('@microeinhundert/agent-kit/tests/helpers/fake-repository/FakeRepository', {
  make: makeFake,
}) {
  /**
   * The fake, and the `GitHub` and `GitHubWriter` over it.
   */
  static readonly layer = Layer.unwrap(
    Effect.map(this.make, (fake) => {
      return Layer.mergeAll(Layer.succeed(this, fake), fake.services);
    }),
  );
}
