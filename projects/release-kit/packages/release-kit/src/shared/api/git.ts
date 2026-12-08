import { Context, Effect, Layer, type Option } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gitOverCli } from '#src/shared/api/git-cli.ts';
import type { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * What release-kit reads from the checkout it runs in.
 */
export interface GitPort {
  /**
   * The files, relative to the repository's root, that differ between a commit and the checked-out one; a renamed file
   * counts as both its old and its new path.
   */
  readonly changedPaths: (root: string, commit: string) => Effect.Effect<readonly string[], GitCommandFailed>;
  /**
   * A file's text at a revision (a commit, a tag or `HEAD`), by its path relative to the repository's root, as written;
   * none where the revision does not hold it. A revision the checkout does not have, or any other failed read, fails
   * rather than reading as absent.
   */
  readonly fileAt: (root: string, revision: string, path: string) => Effect.Effect<Option.Option<string>, GitCommandFailed>;
  /**
   * The commit checked out, the one a run releases.
   */
  readonly head: Effect.Effect<string, GitCommandFailed>;
  /**
   * The commit where the checked-out commit's history meets the given revision's (a pull request's base, a release
   * tag): the point its changes are counted from. Fails, naming the revision, where the histories share no commit or
   * the checkout does not hold the revision, such as a shallow clone.
   */
  readonly mergeBase: (root: string, revision: string) => Effect.Effect<string, GitCommandFailed>;
  /**
   * The newest tag reachable from the checked-out commit that matches a pattern (`*` for any text), such as a target's
   * last release tag; none where there is no such tag. Fails outside a checkout with a commit, so that a checkout git
   * cannot read never reads as one without a tag.
   */
  readonly nearestTag: (root: string, pattern: string) => Effect.Effect<Option.Option<string>, GitCommandFailed>;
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
