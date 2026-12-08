import { Context, Effect, Layer } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gitOverCli } from '#src/shared/api/git-cli.ts';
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
  /**
   * The tags matching a pattern (`*` for any text) that the commit checked out reaches and the given tag does not,
   * oldest first: `git tag --list <pattern> --merged HEAD --no-merged <since> --sort=creatordate`. Fails where the
   * checkout lacks the given tag.
   */
  readonly tagsSince: (pattern: string, since: string) => Effect.Effect<readonly string[], GitCommandFailed>;
}

/**
 * git's command line on the job's checkout, the folder release-kit runs in.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return gitOverCli(childProcessSpawner);
});

/**
 * git, on the checkout of the commit being released. `Git.layer` is git's command line (`src/shared/api/git-cli.ts`),
 * over the process spawner it is given; tests run against its fake over the in-memory world
 * (`tests/helpers/world-services.ts`).
 */
export class Git extends Context.Service<Git, GitPort>()('@microeinhundert/release-kit/shared/api/git', {
  make,
}) {
  /**
   * git's command line, over the process spawner the layer is given.
   */
  static readonly layer = Layer.effect(this, this.make);
}
