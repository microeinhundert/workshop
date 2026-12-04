import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Function, Option, pipe, type Schema, String } from 'effect';

import { CommentIdSchema, type ForgeComment, type PullRequest, type ReviewThread, ThreadIdSchema } from '#src/features/forge/model/forge-records.ts';
import { Forge } from '#src/features/forge/model/forge.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { clonedRepository, commitAll } from '#tests/helpers/git-repositories.ts';
import { handOffRule, pullRequestForge, pullRequestOf, stopWith, touchBranch } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';

/**
 * The branches `sharedBranches` gives its origin, all of them shared.
 */
export const SHARED_BRANCHES = ['develop', 'main', 'staging'];

/**
 * Only the PR-exists section of the pull request checks, sharing {@link SHARED_BRANCHES}.
 */
export const EXISTS = {
  body: false,
  currency: false,
  protectedBranches: SHARED_BRANCHES,
};

/**
 * Only the PR-current section of the pull request checks.
 */
export const CURRENT = {
  body: false,
  exists: false,
};

/**
 * The branch of the currency tests.
 */
export const BRANCH = 'feature/hap-1-x';

/**
 * Pull requests by their head branch.
 */
type PullRequests = {
  readonly [Key in string]: PullRequest;
};

/**
 * A clone whose origin has `develop`, `main` and `staging` at the first commit, checked out on `develop`.
 */
export const sharedBranches = Effect.gen(function* () {
  const repository = yield* clonedRepository();

  yield* git(repository.root, ['checkout', '--quiet', '-b', 'develop']);
  yield* git(repository.root, ['push', '--quiet', 'origin', 'develop', 'main:staging']);
  yield* git(repository.root, ['fetch', '--quiet', 'origin']);

  return repository;
});

/**
 * Commits a file on the branch checked out in the clone.
 */
export const commitOn = (root: string, file: string, date = '2026-01-02T10:00:00Z') => {
  return Effect.andThen(
    writeFiles(root, {
      [file]: file,
    }),
    commitAll(root, `Add ${file}`, date),
  );
};

/**
 * Starts a branch from a revision, commits a file named after it and pushes it to origin under the same name.
 */
export const pushedBranch = Effect.fnUntraced(function* (root: string, branch: string, from: string) {
  yield* git(root, ['checkout', '--quiet', '-b', branch, from]);
  yield* commitOn(root, `${pipe(branch, String.replaceAll('/', '-'))}.ts`);
  yield* git(root, ['push', '--quiet', 'origin', branch]);
  yield* git(root, ['fetch', '--quiet', 'origin']);
});

/**
 * The PR-exists check's stop in a clone on a touched branch, on a forge with the given pull requests by head.
 */
export const existsAnswer = Effect.fnUntraced(function* (root: string, pullRequests: PullRequests = {}, options: Schema.Json = EXISTS) {
  const stop = yield* stopWith(root);
  const { asked, forge } = yield* pullRequestForge(pullRequests);
  const rule = yield* handOffRule('pull-request', options);
  const decision = yield* rule.run(stop).pipe(placedAt(root), Effect.provideService(Forge, forge));

  return {
    asked: yield* asked,
    decision,
    stop,
  };
});

/**
 * A clone on `feature/hap-1-x`, cut from `develop`, touched by the session, with one commit.
 */
export const workBranch = Effect.gen(function* () {
  const { root } = yield* sharedBranches;
  const stop = yield* stopWith(root);
  yield* touchBranch(root, BRANCH, stop);
  yield* commitOn(root, 'login.ts');

  return root;
});

/**
 * A clone on the touched branch (`feature/hap-1-x` unless named), cut from `develop` with one commit pushed to origin
 * as `feature/hap-1-x`: its root and the pushed commit.
 */
export const pushedWork = Effect.fnUntraced(function* (branch: string = BRANCH) {
  const { root } = yield* clonedRepository();
  yield* git(root, ['checkout', '--quiet', '-b', 'develop']);
  yield* git(root, ['push', '--quiet', 'origin', 'develop']);
  const stop = yield* stopWith(root);
  yield* touchBranch(root, branch, stop);
  const head = yield* commitOn(root, 'app.rb');
  yield* git(root, ['push', '--quiet', 'origin', `${branch}:${BRANCH}`]);
  yield* git(root, ['fetch', '--quiet', 'origin']);

  return {
    head,
    root,
  };
});

/**
 * The open pull request of the branch at the given head, its body written after its head commit.
 */
export const currentRequest = (head: string, changes: Partial<PullRequest> = {}) => {
  return pullRequestOf(BRANCH, {
    editedAt: Option.some('2026-01-02T11:00:00Z'),
    headCommittedAt: Option.some('2026-01-02T10:00:00Z'),
    headSha: head,
    ...changes,
  });
};

/**
 * A comment of a review thread or of the pull request, by `ada` on the forge unless named.
 */
export const comment = (body: string, author = 'ada', url = 'https://github.com/team/app/pull/7#discussion_r1'): ForgeComment => {
  return {
    author,
    body,
    createdAt: '2026-01-02T12:00:00Z',
    id: CommentIdSchema.make('c1'),
    url,
  };
};

/**
 * An unresolved review thread on `app.rb:3` with the given comments.
 */
export const thread = (comments: readonly ForgeComment[], changes: Partial<ReviewThread> = {}): ReviewThread => {
  return {
    comments,
    id: ThreadIdSchema.make('t1'),
    line: Option.some(3),
    outdated: false,
    path: 'app.rb',
    resolved: false,
    ...changes,
  };
};

/**
 * The pull requests a forge knows: the given one, by its head.
 */
const byHead = (pullRequest: Option.Option<PullRequest>): PullRequests => {
  return Option.match(pullRequest, {
    onNone: Function.constant({}),
    onSome: (found) => {
      return {
        [found.head]: found,
      };
    },
  });
};

/**
 * The currency check's answer to a stop in the working copy, with the branch's pull request, under the given calls and
 * options.
 */
const answerUnder = Effect.fnUntraced(function* (root: string, pullRequest: Option.Option<PullRequest>, under: { readonly calls: readonly HookInput[]; readonly options: Schema.Json }) {
  const { calls, options } = under;
  const stop = yield* stopWith(root);
  const { asked, forge } = yield* pullRequest.pipe(byHead, pullRequestForge);
  const rule = yield* handOffRule('pull-request', options);

  /**
   * Runs the check on one call, on the stand-ins.
   */
  const run = (input: HookInput) => {
    return rule.run(input).pipe(placedAt(root), Effect.provideService(Forge, forge));
  };

  yield* Effect.forEach(calls, run, {
    concurrency: 1,
    discard: true,
  });

  const recorded = yield* asked;
  const decision = yield* run(stop);

  return {
    asked: yield* asked,
    decision,
    recorded,
    run: () => {
      return run(stop);
    },
    stop,
  };
});

/**
 * The currency check's answer to a stop (after the given calls) in the working copy, with the branch's pull request:
 * what the forge was asked while recording and in all, and a way to stop again.
 */
export const currentAnswer = (root: string, pullRequest: Option.Option<PullRequest>, calls: readonly HookInput[] = []) => {
  return answerUnder(root, pullRequest, {
    calls,
    options: CURRENT,
  });
};

/**
 * The currency check's answer to a stop under the given options of the pull request checks.
 */
export const currentAnswerUnder = (root: string, pullRequest: Option.Option<PullRequest>, options: Schema.Json) => {
  return answerUnder(root, pullRequest, {
    calls: [],
    options,
  });
};
