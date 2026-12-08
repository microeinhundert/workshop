import { applyReleasePlan } from '@changesets/apply-release-plan';
import { assembleReleasePlan } from '@changesets/assemble-release-plan';
import { readConfig } from '@changesets/config';
import { readChangesets } from '@changesets/read';
import type { ComprehensiveRelease, Config, NewChangeset, Package, Packages, PreState } from '@changesets/types';
import { getPackages } from '@manypkg/get-packages';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Cause, Context, Effect, FileSystem, Function, Layer, Option, Path, Predicate, Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { preState } from '#src/shared/api/changesets-pre-state.ts';
import { refreshLockfile, runVersionScript } from '#src/shared/api/version-script.ts';
import { changelogEntry } from '#src/shared/model/changelog-entry.ts';
import type { PendingChangeset, VersionBump, VersionedRelease } from '#src/shared/model/changeset.ts';
import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';
import { isThrownDefect } from '#src/shared/model/thrown-defect.ts';

/**
 * What to version: the changesets a Project's release pull request consumes, and the tag of its prerelease train while
 * one runs.
 */
export interface VersionRequest {
  readonly changesets: readonly PendingChangeset[];
  readonly prerelease: Option.Option<string>;
}

/**
 * The fix of a repository whose workspaces or Changesets configuration cannot be read.
 */
const CONFIG_FIX = "Make `.changeset/config.json` a valid Changesets configuration and every workspace manifest valid JSON, with npm's `package-lock.json` at the root.";

/**
 * The fix of changesets Changesets cannot plan or apply.
 */
const CHANGESET_FIX = 'Make every changeset in `.changeset/` name workspaces of the repository, then run release-kit again.';

/**
 * The part of a workspace manifest that says whether it has a `version` script.
 */
const ManifestScriptsSchema = Schema.Struct({
  scripts: Schema.Struct({
    version: Schema.String,
  }),
});

/**
 * Whether a workspace manifest has a `version` script.
 */
const hasVersionScript = Schema.is(ManifestScriptsSchema);

/**
 * A release of Changesets' plan that changes a version.
 */
type ChangedRelease = Exclude<
  ComprehensiveRelease,
  {
    readonly type: 'none';
  }
>;

/**
 * How a call into Changesets ends that threw or rejected: a bug's throw (a `TypeError`, say) is a defect, kept with its
 * stack, which the command line reports as one; any other throw is the failure, naming it after what the call was
 * doing, with the given fix.
 */
const endedWith = (doing: string, fix: string) => {
  return (cause: unknown): Cause.Cause<ChangesetsFailed> => {
    if (isThrownDefect(cause)) {
      return Cause.die(cause);
    }

    return Cause.fail(
      ChangesetsFailed.make({
        fix,
        message: `Changesets failed ${doing}: ${causeProblem(cause)}.`,
      }),
    );
  };
};

/**
 * Runs an asynchronous call into Changesets ({@link endedWith}).
 */
const attempt = <Value>(doing: string, fix: string, run: () => Promise<Value>) => {
  return Effect.tryPromise({
    catch: endedWith(doing, fix),
    try: run,
  }).pipe(Effect.catch(Effect.failCause));
};

/**
 * Runs a synchronous call into Changesets, which throws what it cannot do ({@link endedWith}).
 */
const attemptSync = <Value>(doing: string, fix: string, run: () => Value) => {
  return Effect.try({
    catch: endedWith(doing, fix),
    try: run,
  }).pipe(Effect.catch(Effect.failCause));
};

/**
 * A changeset's releases, copied, so that neither side holds the other's arrays.
 */
const releasesOf = (changeset: NewChangeset | PendingChangeset) => {
  return Array.map(changeset.releases, (release) => {
    return {
      name: release.name,
      type: release.type,
    };
  });
};

/**
 * A changeset as Changesets takes it.
 */
const toChangeset = (changeset: PendingChangeset): NewChangeset => {
  return {
    id: changeset.id,
    releases: releasesOf(changeset),
    summary: changeset.summary,
  };
};

/**
 * A changeset Changesets read, as release-kit holds it.
 */
const fromChangeset = (changeset: NewChangeset): PendingChangeset => {
  return {
    id: changeset.id,
    releases: releasesOf(changeset),
    summary: changeset.summary,
  };
};

/**
 * The pre state of a prerelease train, from the Project's configuration: never Changesets' own `pre.json`.
 */
const preStateOf = (prerelease: Option.Option<string>): PreState | undefined => {
  return Option.match(prerelease, {
    onNone: Function.constUndefined,
    onSome: (tag) => {
      return {
        mode: 'pre',
        tag,
      };
    },
  });
};

/**
 * Whether a release of the plan changes a version.
 */
const isChanged = (release: ComprehensiveRelease): release is ChangedRelease => {
  return release.type !== 'none';
};

/**
 * A changed release of the plan, as a version bump.
 */
const toBump = (release: ChangedRelease): VersionBump => {
  return {
    name: release.name,
    newVersion: release.newVersion,
    oldVersion: release.oldVersion,
    type: release.type,
  };
};

/**
 * The repository's workspaces and Changesets configuration, with private workspaces versioned like any other, so that a
 * target that is not an npm package (a Pages site) gets a version too; the repository's file is not changed.
 */
const repositoryOf = Effect.fn('repositoryOf')(function* (root: string) {
  const packages: Packages = yield* attempt('reading the workspaces', CONFIG_FIX, () => {
    return getPackages(root);
  });

  const parsed = yield* attempt('reading `.changeset/config.json`', CONFIG_FIX, () => {
    return readConfig(root, packages);
  });

  if (Predicate.isUndefined(parsed.config)) {
    return yield* ChangesetsFailed.make({
      fix: CONFIG_FIX,
      message: `Changesets' configuration in \`.changeset/config.json\` is invalid: ${Array.join(parsed.errors ?? [], '; ')}`,
    });
  }

  const config: Config = {
    ...parsed.config,
    privatePackages: {
      tag: false,
      version: true,
    },
  };

  return {
    config,
    packages,
  };
});

/**
 * The release plan of the requested changesets in a repository, with the repository it was planned over.
 */
const planOf = Effect.fn('planOf')(function* (root: string, request: VersionRequest) {
  const { config, packages } = yield* repositoryOf(root);

  const plan = yield* attemptSync('planning the versions', CHANGESET_FIX, () => {
    return assembleReleasePlan(Array.map(request.changesets, toChangeset), packages, config, preStateOf(request.prerelease));
  });

  return {
    config,
    packages,
    plan,
  };
});

/**
 * The version bumps applying the requested changesets would make, dependents included, writing nothing.
 */
const bumps = Effect.fn('Changesets.bumps')(function* (root: string, request: VersionRequest) {
  const { plan } = yield* planOf(root, request);

  return Array.flatMap(plan.releases, (release) => {
    if (!isChanged(release)) {
      return [];
    }

    return [toBump(release)];
  });
});

/**
 * Every pending changeset of the repository's `.changeset/`, none where it has no such folder.
 */
const pending = Effect.fn('Changesets.pending')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const exists = yield* fileSystem.exists(path.join(root, '.changeset')).pipe(
    Effect.mapError((error) => {
      return ChangesetsFailed.make({
        fix: 'Make `.changeset/` readable by the user running release-kit.',
        message: `\`.changeset/\` could not be read: ${error.message}.`,
      });
    }),
  );

  if (!exists) {
    return [];
  }

  const read = yield* attempt('reading `.changeset/`', CHANGESET_FIX, () => {
    return readChangesets(root);
  });

  return Array.map(read, fromChangeset);
});

/**
 * The release a bump became once applied: its folder and the changelog entry read back from its `CHANGELOG.md`.
 */
const versionedRelease = Effect.fn('versionedRelease')(function* (root: string, workspace: Package, bump: VersionBump) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const changelog = yield* fileSystem.readFileString(path.join(workspace.dir, 'CHANGELOG.md')).pipe(
    Effect.mapError((error) => {
      return ChangesetsFailed.make({
        fix: `Make the changelog of ${bump.name} readable.`,
        message: `The changelog Changesets wrote for ${bump.name} could not be read: ${error.message}.`,
      });
    }),
  );

  const release: VersionedRelease = {
    ...bump,
    changelog: changelogEntry(changelog, bump.newVersion),
    folder: path.relative(root, workspace.dir),
  };

  return release;
});

/**
 * Runs the `version` script of a changed release's workspace and reads back what it became.
 */
const finishRelease = (root: string, packages: Packages) => {
  return Effect.fn('finishRelease')(function* (release: ChangedRelease) {
    const workspace = Array.findFirst(packages.packages, (candidate) => {
      return candidate.packageJson.name === release.name;
    });

    const found = yield* Effect.fromOption(workspace).pipe(
      Effect.mapError(() => {
        return ChangesetsFailed.make({
          fix: CHANGESET_FIX,
          message: `Changesets versioned ${release.name}, which is not a workspace of the repository.`,
        });
      }),
    );

    if (hasVersionScript(found.packageJson)) {
      yield* runVersionScript(release.name, found.dir);
    }

    return yield* versionedRelease(root, found, toBump(release));
  });
};

/**
 * Applies the requested changesets: each versioned workspace's manifest and `CHANGELOG.md`, the internal dependency
 * ranges, and the consumed changeset files, deleted (moved to `.changeset/pre/` in a train); then runs each versioned
 * workspace's `version` script, in its folder, and refreshes npm's `package-lock.json` (`refreshLockfile`). Returns what
 * was versioned, with each changelog entry.
 */
const version = Effect.fn('Changesets.version')(function* (root: string, request: VersionRequest) {
  const { config, packages, plan } = yield* planOf(root, request);

  yield* attempt('applying the versions', CHANGESET_FIX, () => {
    return applyReleasePlan(plan, packages, config);
  });

  const released = yield* Effect.forEach(Array.filter(plan.releases, isChanged), finishRelease(root, packages), {
    concurrency: 1,
  });

  yield* refreshLockfile(root);

  return released;
});

/**
 * Changesets over the machine's files and processes: each operation runs on the file system, path and process spawner
 * the layer is built with.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path));

  return {
    bumps: (root: string, request: VersionRequest) => {
      return bumps(root, request);
    },
    pending: (root: string) => {
      return pending(root).pipe(Effect.provideContext(services));
    },
    preState: (root: string) => {
      return preState(root).pipe(Effect.provideContext(services));
    },
    version: (root: string, request: VersionRequest) => {
      return version(root, request).pipe(Effect.provideContext(services));
    },
  };
});

/**
 * Changesets as a library, the one module that imports `@changesets/*`: `pending` reads the repository's changesets,
 * `bumps` plans the versions some of them apply, writing nothing, and `version` applies them, then runs each versioned
 * workspace's `version` npm script and refreshes npm's `package-lock.json` at the root. It never runs Changesets' repository-wide `version` and never versions by
 * `pre.json`, which `preState` reads only for the plan to refuse it: a request names the changesets and the train's
 * tag. A test gives the fake over the in-memory world, `Changesets.of(fakeChangesets(world))` (`tests/helpers/fake-changesets.ts`).
 */
export class Changesets extends Context.Service<Changesets>()('@microeinhundert/release-kit/shared/api/changesets', {
  make,
}) {
  /**
   * Changesets over the file system, path and process spawner the layer is given.
   */
  static readonly layer = Layer.effect(this, this.make);
}
