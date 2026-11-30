import { Effect, Option, Ref } from 'effect';

import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import type { OpenPullRequest } from '#src/features/git/model/pull-request-heads.ts';
import { ExternalSetupFailed } from '#src/shared/model/protocol-failures.ts';

/**
 * A forge method a test does not script: calling it dies, so a test notices a call it did not expect.
 */
const unscripted = (operation: string) => {
  return () => {
    return Effect.die(`the stand-in forge does not answer ${operation}`);
  };
};

/**
 * A stand-in forge that answers only the given methods.
 */
export const standInForge = (methods: Partial<ForgePort>) => {
  return Forge.of({
    capabilities: unscripted('capabilities'),
    classifyCommand: unscripted('classify_command'),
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
 * A pull request summary of the given number and head, against `develop`.
 */
export const pullRequestSummary = ({ head, number }: OpenPullRequest) => {
  return {
    base: 'develop',
    draft: false,
    head,
    headSha: 'c0ffee',
    number,
    state: 'open' as const,
    title: `Change ${number}`,
    url: `https://forge.example/team/app/pull/${number}`,
  };
};

/**
 * What a stand-in `pr_list` answers: the open pull requests, a failure, or no answer at all.
 */
export type Listing = readonly OpenPullRequest[] | 'fails' | 'hangs';

/**
 * A forge whose `pr_list` answers with the listing and records each input it gets.
 */
export const listingForge = Effect.fnUntraced(function* (listing: Listing) {
  const inputs = yield* Ref.make<readonly Parameters<ForgePort['prList']>[0][]>([]);

  const answer = (input: Parameters<ForgePort['prList']>[0]) => {
    return Effect.andThen(
      Ref.update(inputs, (recorded) => {
        return [...recorded, input];
      }),
      listingAnswer(listing),
    );
  };

  return {
    forge: standInForge({
      prList: answer,
    }),
    inputs,
  };
});

/**
 * The answer a listing gives.
 */
const listingAnswer = (listing: Listing) => {
  if (listing === 'hangs') {
    return Effect.never;
  }

  if (listing === 'fails') {
    return Effect.fail(
      ExternalSetupFailed.make({
        executable: 'gh',
        message: 'gh pr_list: gh is not installed',
        operation: 'pr_list',
      }),
    );
  }

  return Effect.succeed({
    pullRequests: listing.map(pullRequestSummary),
  });
};

/**
 * Whether a recorded input asked for open pull requests of any head, up to the given limit.
 */
export const askedOpen = (input: Parameters<ForgePort['prList']>[0], limit: number) => {
  return input.state === 'open' && input.limit === limit && Option.isNone(input.head);
};

/**
 * A forge whose `pr_get` answers every pull request, by number or by branch, with the given base branch, and records
 * what it was asked.
 */
export const basedForge = Effect.fnUntraced(function* (base: string) {
  const inputs = yield* Ref.make<readonly Parameters<ForgePort['prGet']>[0][]>([]);

  const forge = standInForge({
    prGet: (input) => {
      return Effect.as(
        Ref.update(inputs, (recorded) => {
          return [...recorded, input];
        }),
        {
          ...pullRequestSummary({
            head: 'feature/abc-1-x',
            number: 'number' in input ? input.number : 123,
          }),
          author: 'someone',
          base,
          body: '',
          createdAt: '2026-01-01T00:00:00Z',
          editedAt: Option.none(),
          finish: Option.none(),
          fork: false,
          headCommittedAt: Option.none(),
          threads: [],
        },
      );
    },
  });

  return {
    forge,
    inputs,
  };
});
