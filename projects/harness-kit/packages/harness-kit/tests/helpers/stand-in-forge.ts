import { Array, Deferred, Effect, Function, Match, Option, Ref } from 'effect';

import type { PullRequest } from '#src/features/forge/model/forge-records.ts';
import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';

/**
 * What a forge's `pr_list` is asked.
 */
export type ListingInput = Parameters<ForgePort['prList']>[0];

/**
 * What a forge's `pr_get` is asked.
 */
type PullRequestInput = Parameters<ForgePort['prGet']>[0];

/**
 * A forge method a test does not script: calling it dies, so a test notices a call it did not expect.
 */
const unscripted = (operation: string) => {
  return () => {
    return Effect.die(`the stand-in forge does not answer ${operation}`);
  };
};

/**
 * An open pull request: its number and the branch it is the head of.
 */
export interface OpenPullRequest {
  readonly head: string;
  readonly number: number;
}

/**
 * A stand-in forge that answers only the given methods.
 */
export const standInForge = (methods: Partial<ForgePort>) => {
  return Forge.of({
    capabilities: unscripted('capabilities'),
    compare: unscripted('compare'),
    prCommits: unscripted('pr_commits'),
    prFiles: unscripted('pr_files'),
    prGet: unscripted('pr_get'),
    prList: unscripted('pr_list'),
    prThreads: unscripted('pr_threads'),
    repoGet: unscripted('repo_get'),
    whoami: unscripted('whoami'),
    ...methods,
  });
};

/**
 * An open pull request of the given number and head, against the given base.
 */
const pullRequestOf = ({ head, number }: OpenPullRequest, base: string): PullRequest => {
  return {
    author: 'someone',
    base,
    body: '',
    createdAt: '2026-01-01T00:00:00Z',
    draft: false,
    editedAt: Option.none(),
    finish: Option.none(),
    fork: false,
    head,
    headCommittedAt: Option.none(),
    headSha: 'c0ffee',
    number,
    state: 'open',
    threads: [],
    title: `Change ${number}`,
    url: `https://forge.example/team/app/pull/${number}`,
  };
};

/**
 * The failure of a forge whose CLI is missing.
 */
const NOT_INSTALLED = ExternalSetupFailed.make({
  adapter: 'gh',
  message: 'gh pr_list: gh is not installed',
  operation: 'pr_list',
});

/**
 * What a stand-in `pr_list` answers: the open pull requests, or a failure.
 */
export type Listing = 'fails' | readonly OpenPullRequest[];

/**
 * The answer a listing gives.
 */
const listingAnswer = (listing: Listing) => {
  return Match.value(listing).pipe(
    Match.when('fails', Function.constant(Effect.fail(NOT_INSTALLED))),
    // The rest is the readonly array of pull requests, which no Match pattern narrows to (`Array.isArray` matches a
    // mutable array only), so it stays the fallback.
    Match.orElse((pullRequests) => {
      return Effect.succeed({
        pullRequests: Array.map(pullRequests, (pullRequest) => {
          return pullRequestOf(pullRequest, 'develop');
        }),
      });
    }),
  );
};

/**
 * A forge whose `pr_list` answers with the listing and records each input it gets.
 */
export const listingForge = Effect.fnUntraced(function* (listing: Listing) {
  const inputs = yield* Ref.make<readonly ListingInput[]>([]);

  const forge = standInForge({
    prList: (input) => {
      return Effect.andThen(Ref.update(inputs, Array.append(input)), listingAnswer(listing));
    },
  });

  return {
    forge,
    inputs,
  };
});

/**
 * A forge whose `pr_get` answers every pull request, by number or by branch, with the given base branch, and records
 * what it was asked.
 */
export const basedForge = Effect.fnUntraced(function* (base: string) {
  const inputs = yield* Ref.make<readonly PullRequestInput[]>([]);

  const forge = standInForge({
    prGet: (input) => {
      const pullRequest = pullRequestOf(
        {
          head: 'feature/abc-1-x',
          number: 123,
        },
        base,
      );

      return Effect.as(Ref.update(inputs, Array.append(input)), pullRequest);
    },
  });

  return {
    forge,
    inputs,
  };
});

/**
 * A forge whose `pr_list` never answers, and completes `asked` once it is called, so a test moves the clock only once
 * the guard waits on it.
 */
export const hangingForge = (asked: Deferred.Deferred<void>) => {
  return standInForge({
    prList: () => {
      return Effect.andThen(Deferred.succeed(asked, undefined), Effect.never);
    },
  });
};
