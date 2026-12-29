import { headCommit } from '@microeinhundert/git';
import { Array, Data, Duration, Effect, FileSystem, Function, Option, Path, pipe, Record, Result, type Scope } from 'effect';

import { type DocumentedProject, documentedProjects } from '#src/app/cli/assemble.ts';
import { releasedVersion } from '#src/shared/api/npm-registry.ts';
import type { CommitBuildRequest } from '#src/shared/api/release-checkout.ts';
import type { CoveredRelease } from '#src/shared/model/covered-release.ts';
import { decodeProjectMetadata, encodeProjectMetadata, PROJECT_METADATA_FILE } from '#src/shared/model/project-metadata.ts';
import { ReleasedVersionUnknown } from '#src/shared/model/released-build-failures.ts';
import { ReleasedVersion } from '#src/shared/model/released-version.ts';

/**
 * How long reading the commit the checkout stands at may take.
 */
const HEAD_DEADLINE = Duration.seconds(30);

/**
 * Where the deployed sub-site of a package's docs comes from: a build of the commit npm's `latest` was published from
 * (`AtCommit`); the build of this checkout, which stands at that commit (`Current`); or nowhere, since npm holds no
 * release of the package (`LeftOut`).
 */
export type ReleasedSource = Data.TaggedEnum<{
  readonly AtCommit: {
    readonly commit: string;
    readonly release: CoveredRelease;
  };
  readonly Current: {
    readonly release: CoveredRelease;
  };
  readonly LeftOut: {
    readonly package: string;
  };
}>;

/**
 * The constructors and matcher of {@link ReleasedSource}.
 */
export const ReleasedSource = Data.taggedEnum<ReleasedSource>();

/**
 * Builds the docs apps in the given folders (relative to the repository's root) at a commit, under a base path, and
 * gives the checkout they were built in, which lasts as long as the scope: `builtAtCommit`, or a stand-in in a test.
 */
export type BuildAtCommit<Failure, Requirements> = (request: CommitBuildRequest) => Effect.Effect<string, Failure, Requirements | Scope.Scope>;

/**
 * What the step needs: the repository's root, the registry it asks, the base path the site is served at and how a
 * commit is built.
 */
export interface ReleasedBuildsOptions<Failure, Requirements> {
  readonly basePath: string;
  readonly build: BuildAtCommit<Failure, Requirements>;
  readonly registry: string;
  readonly root: string;
}

/**
 * A project whose docs document a package, with where its deployed sub-site comes from.
 */
interface PlannedProject {
  readonly project: DocumentedProject;
  readonly source: ReleasedSource;
}

/**
 * A project whose sub-site is built from a commit, with the release it then describes.
 */
interface CommitBuild {
  readonly commit: string;
  readonly project: DocumentedProject;
  readonly release: CoveredRelease;
}

/**
 * The source of a released version by the commit npm records it was published from: this checkout where it stands at
 * that commit, a build of the commit otherwise; fails where npm records none.
 */
const requirePublishedFrom = (release: CoveredRelease, commit: Option.Option<string>, head: string): Result.Result<ReleasedSource, ReleasedVersionUnknown> => {
  if (Option.isNone(commit)) {
    return Result.fail(
      ReleasedVersionUnknown.make({
        message: `npm records no commit that ${release.package}@${release.version} was published from, so its docs cannot be built from it: publish the package from a git checkout, as the release workflow does.`,
      }),
    );
  }

  if (commit.value === head) {
    return Result.succeed(
      ReleasedSource.Current({
        release,
      }),
    );
  }

  return Result.succeed(
    ReleasedSource.AtCommit({
      commit: commit.value,
      release,
    }),
  );
};

/**
 * Where the deployed docs of a package come from, by what the registry says of its `latest` and the commit this
 * checkout stands at; fails where the registry could not tell, or names a release it records no commit for, since the
 * docs would then describe a version nobody checked.
 */
export const requireReleasedSource = (name: string, answer: ReleasedVersion, head: string): Result.Result<ReleasedSource, ReleasedVersionUnknown> => {
  return ReleasedVersion.match(answer, {
    RegistryUnreachable: ({ reason }) => {
      return Result.fail(
        ReleasedVersionUnknown.make({
          message: `The version npm's latest names for ${name} could not be read (${reason}), so its docs are not deployed: run the deployment again once the registry answers.`,
        }),
      );
    },
    Released: ({ commit, version }) => {
      return requirePublishedFrom(
        {
          package: name,
          version,
        },
        commit,
        head,
      );
    },
    Unreleased: () => {
      return Result.succeed(
        ReleasedSource.LeftOut({
          package: name,
        }),
      );
    },
  });
};

/**
 * A project whose docs document a package, with the package as its build named it.
 */
interface PackageProject {
  readonly name: string;
  readonly project: DocumentedProject;
}

/**
 * The projects whose docs document a package.
 */
const packageProjects = (projects: readonly DocumentedProject[]): readonly PackageProject[] => {
  return Array.flatMap(projects, (project) => {
    return pipe(
      Option.fromUndefinedOr(project.metadata.release),
      Option.map(({ package: name }) => {
        return {
          name,
          project,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * Where a project's deployed sub-site comes from, for one whose docs document a package.
 */
const plannedProject = Effect.fn('plannedProject')(function* (registry: string, head: string, { name, project }: PackageProject) {
  const answer = yield* releasedVersion(registry, name);
  const source = yield* Effect.fromResult(requireReleasedSource(name, answer, head));

  const planned: PlannedProject = {
    project,
    source,
  };

  return planned;
});

/**
 * Where each project's deployed sub-site comes from, for the projects whose docs document a package.
 */
const plannedProjects = Effect.fn('plannedProjects')(function* (root: string, registry: string) {
  const projects = yield* documentedProjects(root);
  const head = yield* headCommit(root, HEAD_DEADLINE);

  return yield* Effect.forEach(
    packageProjects(projects),
    (packaged) => {
      return plannedProject(registry, head, packaged);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Writes the metadata of a sub-site with the release it describes.
 */
const writeRelease = Effect.fn('writeRelease')(function* (directory: string, release: CoveredRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(directory, 'dist', PROJECT_METADATA_FILE);
  const text = yield* fileSystem.readFileString(file);
  const metadata = yield* decodeProjectMetadata(text);

  const written = yield* encodeProjectMetadata({
    ...metadata,
    release,
  });

  yield* fileSystem.writeFileString(file, `${written}\n`);
});

/**
 * Takes the built sub-site of a docs app from a checkout in place of the one built here: its pages, and its metadata
 * with the release it describes, which the build of an older shell did not write.
 */
const takeFromCheckout = Effect.fn('takeFromCheckout')(function* (root: string, checkout: string, build: CommitBuild) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { directory, pages } = build.project;
  const built = path.join(checkout, path.relative(root, directory), 'dist');

  yield* fileSystem.remove(pages, {
    force: true,
    recursive: true,
  });
  yield* fileSystem.copy(path.join(built, 'pages'), pages);
  yield* fileSystem.copyFile(path.join(built, PROJECT_METADATA_FILE), path.join(directory, 'dist', PROJECT_METADATA_FILE));
  yield* writeRelease(directory, build.release);
});

/**
 * Builds the docs of the projects whose release was published from one commit, in one checkout of it, and takes them
 * in place of those built here; the checkout goes once they are taken.
 */
const buildCommit = Effect.fn('buildCommit')(function* <Failure, Requirements>(options: ReleasedBuildsOptions<Failure, Requirements>, commit: string, builds: readonly CommitBuild[]) {
  const path = yield* Path.Path;

  const folders = Array.map(builds, ({ project }) => {
    return path.relative(options.root, project.directory);
  });

  const checkout = yield* options.build({
    basePath: options.basePath,
    commit,
    folders,
  });

  yield* Effect.forEach(
    builds,
    (build) => {
      return takeFromCheckout(options.root, checkout, build);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
}, Effect.scoped);

/**
 * The projects whose sub-site is built from a commit, with the release each then describes.
 */
const commitBuilds = (planned: readonly PlannedProject[]): readonly CommitBuild[] => {
  return Array.flatMap(planned, ({ project, source }) => {
    if (!ReleasedSource.$is('AtCommit')(source)) {
      return [];
    }

    return [
      {
        commit: source.commit,
        project,
        release: source.release,
      },
    ];
  });
};

/**
 * Settles a sub-site that is not built from a commit: the one built here gets the release it describes in its
 * metadata, and one of a package npm holds no release of is removed, so the assembler leaves it out.
 */
const settleInPlace = Effect.fn('settleInPlace')(function* ({ project, source }: PlannedProject) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* ReleasedSource.$match(source, {
    AtCommit: Function.constant(Effect.void),
    Current: ({ release }) => {
      return writeRelease(project.directory, release);
    },
    LeftOut: () => {
      return fileSystem.remove(project.pages, {
        force: true,
        recursive: true,
      });
    },
  });
});

/**
 * What became of a sub-site, in a line of the report.
 */
const reportLine = ({ project, source }: PlannedProject) => {
  return ReleasedSource.$match(source, {
    AtCommit: ({ commit, release }) => {
      return `${project.metadata.project}: ${release.package}@${release.version}, built from ${commit}`;
    },
    Current: ({ release }) => {
      return `${project.metadata.project}: ${release.package}@${release.version}, built from this checkout`;
    },
    LeftOut: ({ package: name }) => {
      return `${project.metadata.project}: left out, since npm holds no release of ${name}`;
    },
  });
};

/**
 * Makes the built docs below the repository's root describe the versions npm's `latest` names, before the deployment
 * is assembled: each project whose docs document a package gets its sub-site built from the commit that version was
 * published from (one checkout per commit, for every project it serves), keeps the one built here where that commit is
 * this checkout's, or is left out where npm holds no release of the package. Every other project keeps its build.
 * Fails where the registry cannot tell or a commit cannot be built, so a deployment never describes a version it did
 * not check. Gives a line per package project, saying what became of it.
 */
export const releasedBuilds = Effect.fn('releasedBuilds')(function* <Failure, Requirements>(options: ReleasedBuildsOptions<Failure, Requirements>) {
  const planned = yield* plannedProjects(options.root, options.registry);

  const byCommit = Array.groupBy(commitBuilds(planned), ({ commit }) => {
    return commit;
  });

  yield* Effect.forEach(
    Record.toEntries(byCommit),
    ([commit, builds]) => {
      return buildCommit(options, commit, builds);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
  yield* Effect.forEach(planned, settleInPlace, {
    concurrency: 1,
    discard: true,
  });

  return Array.map(planned, reportLine);
});
