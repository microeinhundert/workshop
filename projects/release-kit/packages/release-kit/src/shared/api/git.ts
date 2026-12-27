import { Context, type DateTime, Effect, Layer, type Option } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gitOverCli } from '#src/shared/api/git-cli.ts';
import type { GitCommandFailed } from '#src/shared/model/git-failures.ts';

/**
 * A checkout as it stands: the commit it is on, when that was committed, and the files that differ from it, relative to
 * the repository's root.
 */
export interface WorkingTree {
  readonly changed: readonly string[];
  readonly commit: string;
  readonly committedAt: DateTime.Utc;
}

/**
 * What release-kit reads from git and the branch it pushes. Two kinds of operation, which is why only some take a root:
 * those of a job act on the job's checkout, the working directory every stage runs in, and never on another
 * folder; the history reads of `plan`'s notices and the pull request check read the repository a configuration file or
 * `check --root` names, from whatever folder of it release-kit was started in, so the caller resolves that
 * repository's root and passes it, as it does to `Changesets`.
 */
export interface GitPort {
  /**
   * Where a commit since the given one (one the checked-out commit reaches and the given one does not) adds a file,
   * by its path relative to the repository's root: the files that differ between the given commit and the newest such
   * commit, the file itself included; none where no commit since adds it. A history read: it reads the repository at
   * the given root.
   */
  readonly addedWith: (root: string, since: string, path: string) => Effect.Effect<Option.Option<readonly string[]>, GitCommandFailed>;
  /**
   * The files, relative to the repository's root, that differ between a commit and the checked-out one; a renamed file
   * counts as both its old and its new path. A history read: it reads the repository at the given root.
   */
  readonly changedPaths: (root: string, commit: string) => Effect.Effect<readonly string[], GitCommandFailed>;
  /**
   * A file's text at a revision (a commit, a tag or `HEAD`), by its path relative to the repository's root, as written;
   * none where the revision does not hold it. A revision the checkout does not have, or any other failed read, fails
   * rather than reading as absent. A history read: it reads the repository at the given root.
   */
  readonly fileAt: (root: string, revision: string, path: string) => Effect.Effect<Option.Option<string>, GitCommandFailed>;
  /**
   * The commit checked out, the one a run releases. A stage's operation: it acts on the job's checkout.
   */
  readonly head: Effect.Effect<string, GitCommandFailed>;
  /**
   * The commit where the checked-out commit's history meets the given revision's (a pull request's base, a release
   * tag): the point its changes are counted from. Fails, naming the revision, where the histories share no commit or
   * the checkout does not hold the revision, such as a shallow clone. A history read: it reads the repository at the
   * given root.
   */
  readonly mergeBase: (root: string, revision: string) => Effect.Effect<string, GitCommandFailed>;
  /**
   * The newest tag reachable from the checked-out commit that matches a pattern (`*` for any text), such as a target's
   * last release tag; none where there is no such tag. Fails outside a checkout with a commit, so that a checkout git
   * cannot read never reads as one without a tag. A history read: it reads the repository at the given root.
   */
  readonly nearestTag: (root: string, pattern: string) => Effect.Effect<Option.Option<string>, GitCommandFailed>;
  /**
   * Commits every change of the working tree on top of the commit checked out and force-pushes it as the given branch,
   * so that the branch is rewritten from that commit on every run: what a release pull request's branch gets. A
   * stage's operation: it acts on the job's checkout.
   */
  readonly pushBranch: (branch: string, message: string) => Effect.Effect<void, GitCommandFailed>;
  /**
   * The tags matching a pattern (`*` for any text) that the commit checked out reaches and the given tag does not,
   * oldest first: `git tag --list <pattern> --merged HEAD --no-merged <since> --sort=creatordate`. Fails where the
   * checkout lacks the given tag. A stage's operation: it acts on the job's checkout.
   */
  readonly tagsSince: (pattern: string, since: string) => Effect.Effect<readonly string[], GitCommandFailed>;
  /**
   * The files git tracks in the repository at the given root, those of its submodules included, that are as the commit
   * checked out has them, relative to that root: what `release-kit attach` needs no other proof of. Left out are the
   * files git was told not to look at for changes, and every file of a submodule that one tracked file changed in.
   */
  readonly unchangedFiles: (root: string) => Effect.Effect<readonly string[], GitCommandFailed>;
  /**
   * The commit checked out in the repository at the given root, and every file there that differs from it, an untracked
   * one included and an ignored one left out: what `release-kit attach` holds a person's build against.
   */
  readonly workingTree: (root: string) => Effect.Effect<WorkingTree, GitCommandFailed>;
}

/**
 * git's command line on the job's checkout, the folder release-kit runs in.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return gitOverCli(childProcessSpawner);
});

/**
 * git, on the checkout of the commit being released. `Git.layerNoDeps` is git's command line
 * (`src/shared/api/git-cli.ts`, with the history reads in `src/shared/api/git-reads.ts`), over the process spawner it
 * is given; tests run against its fake over the in-memory world (`tests/helpers/fake-git.ts`).
 */
export class Git extends Context.Service<Git, GitPort>()('@microeinhundert/release-kit/shared/api/git', {
  make,
}) {
  /**
   * git's command line, over the process spawner the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
