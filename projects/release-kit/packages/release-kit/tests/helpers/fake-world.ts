import { Deferred, Effect, Fiber, Function, Option, Record, Ref, Result, Semaphore, Struct, Tuple } from 'effect';

import type { ChangesetsPreState, PendingChangeset } from '#src/shared/model/changeset.ts';
import type { Deployment, GitHubRelease, PullRequest, WorkflowDispatch } from '#src/shared/model/github-records.ts';
import type { Environment, PagesSource, Visibility } from '#src/shared/model/github-settings.ts';
import type { StageId } from '#src/shared/model/npm-records.ts';
import type { RunnerReport } from '#tests/helpers/recorded-runner.ts';

/**
 * A version as the fake registry holds it.
 */
export interface RegistryEntry {
  /** The dist-tag it was staged under. */
  readonly distTag: string;
  /** The commit it was packed from. */
  readonly gitHead: string;
  /** Its tarball's integrity. */
  readonly integrity: string;
  /** Its tarball's SHA-1 digest, the one record of its bytes `npm stage view` prints. */
  readonly shasum: string;
  /** The stage id npm gave it. */
  readonly stageId: StageId;
  /** Whether it waits for approval or is published. */
  readonly status: 'published' | 'staged';
}

/**
 * A workspace of the world's checkout: its folder relative to the repository root and its manifest's version.
 */
export interface WorldWorkspace {
  readonly folder: string;
  readonly version: string;
}

/**
 * A branch pushed to the world's repository: the commit it was made on top of, its commit's message, and the checkout
 * it holds (its pending changesets and its workspaces' versions).
 */
export interface WorldBranch {
  readonly changesets: readonly PendingChangeset[];
  readonly message: string;
  readonly parent: string;
  readonly workspaces: { readonly [Name in string]: WorldWorkspace };
}

/**
 * The repository's settings an admin manages: its environments, whether its releases are immutable, the names of the
 * secrets its jobs can read, who can see it, and the GitHub id of the person whose token release-kit runs with.
 */
export interface WorldSettings {
  readonly environments: readonly Environment[];
  readonly immutableReleases: boolean;
  /**
   * How GitHub Pages builds the repository's site, none where it has no Pages site.
   */
  readonly pages: Option.Option<PagesSource>;
  /**
   * The names of the secrets the repository's jobs can read, none where the token may not list them, as a job's
   * workflow token may not: GitHub answers 403.
   */
  readonly secrets: Option.Option<readonly string[]>;
  readonly viewer: number;
  readonly visibility: Visibility;
}

/**
 * The world's counters: ids GitHub and npm hand out and writes made since the last cut-off was set.
 */
interface WorldCounters {
  readonly ids: number;
  readonly writes: number;
}

/**
 * The in-memory world every fake platform service reads and writes: the checkout (its commit, its pending changesets
 * and its workspaces' versions), GitHub (default branch, tags, Releases, Deployments), the npm registry, and what each
 * run reported to its runner. The repository's files the configuration loads from are a temporary directory.
 */
export interface World {
  /**
   * The contents of the files GitHub Releases carry, by `<release id>/<asset name>`: what uploading the asset read from
   * its file, and what downloading it gives back.
   */
  readonly assetContents: { readonly [Asset in string]: string };
  /**
   * The branches runs pushed, by name, each with the checkout it holds.
   */
  readonly branches: { readonly [Name in string]: WorldBranch };
  /**
   * The checkout's pending changesets, those a prerelease train consumed under `pre/`.
   */
  readonly changesets: readonly PendingChangeset[];
  /**
   * The folder the checkout is in: git's history reads at any other root fail, as outside a checkout. None where a case
   * does not say, and then every root reads as the checkout.
   */
  readonly checkoutRoot: Option.Option<string>;
  /**
   * The repository's closed pull requests, as they were closed.
   */
  readonly closedPullRequests: readonly PullRequest[];
  readonly commit: string;
  readonly counters: WorldCounters;
  /**
   * The write after which the next run is cut off, as a cancelled job or a lost runner would cut it.
   */
  readonly cutOffAfter: Option.Option<number>;
  readonly defaultBranch: string;
  readonly deployments: readonly Deployment[];
  /**
   * The manual runs started, in order.
   */
  readonly dispatches: readonly WorkflowDispatch[];
  /**
   * The registry's dist-tags of each package: each tag with the published version it points at.
   */
  readonly distTags: { readonly [Name in string]: { readonly [Tag in string]: string } };
  /**
   * The default branch's commits, oldest first: a commit reaches itself and every commit before it. A commit outside
   * it reaches only itself.
   */
  readonly history: readonly string[];
  /**
   * The id of the release GitHub shows as the repository's latest, none before one claims it.
   */
  readonly latest: Option.Option<number>;
  /**
   * The files GitHub Pages serves, by path relative to the site's root; none before a site was deployed.
   */
  readonly pages: Option.Option<{ readonly [Path in string]: string }>;
  /**
   * Whether `actions/deploy-pages` fails to deploy a site, as when GitHub Pages is down.
   */
  readonly pagesRefuses: boolean;
  /**
   * The address GitHub Pages serves the repository's site at.
   */
  readonly pagesUrl: string;
  /**
   * Changesets' own pre mode, where the checkout has a `.changeset/pre.json`.
   */
  readonly preState: Option.Option<ChangesetsPreState>;
  /**
   * The repository's open pull requests.
   */
  readonly pullRequests: readonly PullRequest[];
  readonly registry: { readonly [Name in string]: { readonly [Version in string]: RegistryEntry } };
  /**
   * The dry runs of publishing (`npm publish --dry-run`), each as `<name>@<version> <dist-tag>`, which write nothing.
   */
  readonly rehearsals: readonly string[];
  readonly releases: readonly GitHubRelease[];
  readonly reports: { readonly [Run in string]: RunnerReport };
  /**
   * The repository the world's GitHub is, as `owner/name`.
   */
  readonly repository: string;
  /**
   * The workflow file each workflow run ran, by run id.
   */
  readonly runs: { readonly [Run in string]: string };
  /**
   * The repository's settings; a Deployment to an environment it lacks creates the environment, accepting any ref.
   */
  readonly settings: WorldSettings;
  /**
   * The Pages sites built, each as `<workspace>@<version> under <base path>`, which write nothing.
   */
  readonly siteBuilds: readonly string[];
  readonly tags: { readonly [Name in string]: string };
  /**
   * The files of each commit that a case reads through git, by the commit's id, each file's text by its path relative
   * to the repository's root. A commit without an entry holds no file.
   */
  readonly trees: { readonly [Commit in string]: { readonly [Path in string]: string } };
  /**
   * The checkout's workspaces by package name, which the fake Changesets versions.
   */
  readonly workspaces: { readonly [Name in string]: WorldWorkspace };
}

/**
 * A world, the concurrency groups the reusable workflow runs its jobs in, and the signal the world gives the running
 * run's harness when it cuts the run off.
 */
export interface FakeWorld {
  /**
   * Completed by the write the world cuts the current run off after; {@link runExit} then interrupts the run's fiber.
   */
  readonly cut: Ref.Ref<Deferred.Deferred<void>>;
  /**
   * The concurrency groups jobs ran in so far, by name, each letting one job in at a time ({@link inGroup}).
   */
  readonly groups: Ref.Ref<{ readonly [Name in string]: Semaphore.Semaphore }>;
  readonly state: Ref.Ref<World>;
}

/**
 * The commit a world's checkout is on unless a case names another.
 */
export const RELEASED_COMMIT = 'c0ffee0000000000000000000000000000000001';

/**
 * A world on {@link RELEASED_COMMIT} with `main` as the default branch and nothing in it.
 */
const EMPTY_WORLD: World = {
  assetContents: {},
  branches: {},
  changesets: [],
  checkoutRoot: Option.none(),
  closedPullRequests: [],
  commit: RELEASED_COMMIT,
  counters: {
    ids: 0,
    writes: 0,
  },
  cutOffAfter: Option.none(),
  defaultBranch: 'main',
  deployments: [],
  dispatches: [],
  distTags: {},
  history: [],
  latest: Option.none(),
  pages: Option.none(),
  pagesRefuses: false,
  pagesUrl: 'https://acme.github.io/widgets/',
  preState: Option.none(),
  pullRequests: [],
  registry: {},
  rehearsals: [],
  releases: [],
  reports: {},
  repository: 'acme/widgets',
  runs: {},
  settings: {
    environments: [],
    immutableReleases: false,
    pages: Option.some('workflow'),
    secrets: Option.some([]),
    viewer: 41,
    visibility: 'private',
  },
  siteBuilds: [],
  tags: {},
  trees: {},
  workspaces: {},
};

/**
 * An empty world ({@link EMPTY_WORLD}), or the world a seed makes of it.
 */
export const makeWorld = Effect.fn('makeWorld')(function* (seed: (empty: World) => World = Function.identity) {
  const state = yield* Ref.make(seed(EMPTY_WORLD));
  const groups = yield* Ref.make<{ readonly [Name in string]: Semaphore.Semaphore }>({});
  const signal = yield* Deferred.make<void>();
  const cut = yield* Ref.make(signal);

  const world: FakeWorld = {
    cut,
    groups,
    state,
  };

  return world;
});

/**
 * Runs a job inside one of the world's concurrency groups, by name: one job of a group at a time, as GitHub Actions
 * runs the jobs sharing a `concurrency.group`. A group is made the first time a job names it.
 */
export const inGroup = (world: FakeWorld, name: string) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(job: Effect.Effect<Value, Failure, Requirements>) {
    const fresh = yield* Semaphore.make(1);

    const group = yield* Ref.modify(world.groups, (groups) => {
      const made = Option.getOrElse(Record.get(groups, name), Function.constant(fresh));

      return Tuple.make(made, Record.set(groups, name, made));
    });

    return yield* group.withPermits(1)(job);
  });
};

/**
 * A new world holding what another holds now, with a state of its own from here on: a case that runs a stage again
 * and again from one prepared world forks it instead of preparing it each time.
 */
export const forkWorld = Effect.fnUntraced(function* (world: FakeWorld) {
  const state = yield* Ref.get(world.state);

  return yield* makeWorld(Function.constant(state));
});

/**
 * The durable facts of a world, what a run leaves for the next: the pending changesets, the workspaces' versions, the
 * branches pushed, the open and closed pull requests, tags, Releases (and which is the latest), Deployments, manual
 * runs started, the registry's versions and dist-tags (by status, dist-tag and commit, not by the integrity a rebuild
 * changes or the stage id), the site GitHub Pages serves, and the repository's settings. Counters, cut-offs, runs and
 * runner reports are not facts.
 */
export const worldFacts = (world: World) => {
  return {
    branches: world.branches,
    changesets: world.changesets,
    closedPullRequests: world.closedPullRequests,
    deployments: world.deployments,
    dispatches: world.dispatches,
    distTags: world.distTags,
    latest: world.latest,
    pages: world.pages,
    pullRequests: world.pullRequests,
    registry: Record.map(world.registry, (versions) => {
      return Record.map(versions, Struct.pick(['distTag', 'gitHead', 'status']));
    }),
    releases: world.releases,
    settings: world.settings,
    tags: world.tags,
    workspaces: world.workspaces,
  };
};

/**
 * Reads the world, first letting other runs' fibers go, so that concurrent runs interleave at every platform call.
 */
export const readWorld = <Value>(world: FakeWorld, read: (state: World) => Value) => {
  return Effect.andThen(Effect.yieldNow, Effect.map(Ref.get(world.state), read));
};

/**
 * What a write answers with and the world it leaves.
 */
export interface Written<Answer> {
  readonly answer: Answer;
  readonly state: World;
}

/**
 * A write's answer, and whether the world cuts the run off right after it.
 */
interface WriteOutcome<Answer> {
  readonly answer: Answer;
  readonly cutOff: boolean;
}

/**
 * The world after a write: the change's world with the write counted.
 */
const counted = (state: World): World => {
  return Struct.assign(state, {
    counters: Struct.assign(state.counters, {
      writes: state.counters.writes + 1,
    }),
  });
};

/**
 * Signals the current run's harness that the world cut the run off, and waits there to be interrupted: no handler of
 * the run can carry it past the cut.
 */
const cutOff = (world: FakeWorld) => {
  return Effect.andThen(
    Effect.flatMap(Ref.get(world.cut), (signal) => {
      return Deferred.succeed(signal, undefined);
    }),
    Effect.never,
  );
};

/**
 * Writes to the world in one atomic change, first letting other runs' fibers go: the change answers or fails, the
 * write is counted, and where the world cuts runs off after this write the run stops right after it, its fiber
 * interrupted by {@link runExit}.
 */
export const writeWorld = <Answer, Failure>(world: FakeWorld, change: (state: World) => Result.Result<Written<Answer>, Failure>) => {
  const outcome = Ref.modify(world.state, (state): readonly [Result.Result<WriteOutcome<Answer>, Failure>, World] => {
    return Result.match(change(state), {
      onFailure: (failure) => {
        return Tuple.make(Result.fail(failure), state);
      },
      onSuccess: (written) => {
        const after = counted(written.state);

        const done: WriteOutcome<Answer> = {
          answer: written.answer,
          cutOff: Option.contains(after.cutOffAfter, after.counters.writes),
        };

        return Tuple.make(Result.succeed(done), after);
      },
    });
  });

  return Effect.andThen(
    Effect.yieldNow,
    Effect.flatMap(outcome, (result) => {
      return Effect.flatMap(Effect.fromResult(result), (done) => {
        if (done.cutOff) {
          return cutOff(world);
        }

        return Effect.succeed(done.answer);
      });
    }),
  );
};

/**
 * Runs an effect as one run against the world, in a fiber of its own: its exit, the fiber interrupted where the world
 * cut it off, as a cancelled job or a lost runner stops a job.
 */
const cutOffExit = Effect.fnUntraced(function* <Value, Failure, Requirements>(world: FakeWorld, effect: Effect.Effect<Value, Failure, Requirements>) {
  const signal = yield* Deferred.make<void>();
  yield* Ref.set(world.cut, signal);
  const fiber = yield* Effect.forkChild(effect);

  yield* Effect.raceFirst(Fiber.await(fiber), Effect.andThen(Deferred.await(signal), Fiber.interrupt(fiber)));

  return yield* Fiber.await(fiber);
});

/**
 * Runs an effect as one run against the world ({@link cutOffExit}).
 */
export const runExit = (world: FakeWorld) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return cutOffExit(world, effect);
  };
};

/**
 * The next id the world hands out, and the world that handed it out.
 */
export const nextId = (state: World): Written<number> => {
  const id = state.counters.ids + 1;

  return {
    answer: id,
    state: Struct.assign(state, {
      counters: Struct.assign(state.counters, {
        ids: id,
      }),
    }),
  };
};

/**
 * A write that answers with nothing and leaves the given world.
 */
export const leaves = (state: World): Written<void> => {
  return {
    answer: undefined,
    state,
  };
};
