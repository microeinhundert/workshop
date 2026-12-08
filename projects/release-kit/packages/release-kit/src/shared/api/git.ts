import { Context, type Effect } from 'effect';

import type { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * What release-kit reads from the checkout it runs in.
 */
export interface GitPort {
  /**
   * The commit checked out, the one a run releases.
   */
  readonly head: Effect.Effect<string, GitCommandFailed>;
  /**
   * Commits every change of the working tree on top of the commit checked out and force-pushes it as the given branch,
   * so that the branch is rewritten from that commit on every run: what a release pull request's branch gets.
   */
  readonly pushBranch: (branch: string, message: string) => Effect.Effect<void, GitCommandFailed>;
}

/**
 * git, on the checkout of the commit being released. The live layer comes with the live platform services; tests run
 * against its fake over the in-memory world (`tests/helpers/world-services.ts`).
 */
export class Git extends Context.Service<Git, GitPort>()('@microeinhundert/release-kit/shared/api/git') {}
