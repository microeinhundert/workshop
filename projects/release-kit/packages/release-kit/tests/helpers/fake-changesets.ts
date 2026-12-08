import { Array, Effect, Option, pipe, Predicate, Record, Result, String, Struct, Tuple } from 'effect';

import type { VersionRequest } from '#src/shared/api/changesets.ts';
import type { PendingChangeset, VersionBump, VersionedRelease } from '#src/shared/model/changeset.ts';
import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';
import { type Bump, bumped, larger } from '#tests/helpers/fake-versions.ts';
import { type FakeWorld, readWorld, type World, type WorldWorkspace, writeWorld } from '#tests/helpers/fake-world.ts';

/**
 * A section of a changelog entry: the bump whose changesets it lists, and its heading.
 */
interface ChangelogSection {
  readonly heading: string;
  readonly type: Bump;
}

/**
 * The changelog sections of a version, largest bump first, each with its heading.
 */
const SECTIONS: readonly ChangelogSection[] = [
  {
    heading: '### Major Changes',
    type: 'major',
  },
  {
    heading: '### Minor Changes',
    type: 'minor',
  },
  {
    heading: '### Patch Changes',
    type: 'patch',
  },
];

/**
 * The bumps the given changesets ask of a workspace, with the summary of each; a `none` release asks none.
 */
const asksOf = (changesets: readonly PendingChangeset[], name: string) => {
  return Array.flatMap(changesets, (changeset) => {
    return Array.filterMap(changeset.releases, (release) => {
      if (release.name !== name || release.type === 'none') {
        return Result.failVoid;
      }

      return Result.succeed({
        summary: changeset.summary,
        type: release.type,
      });
    });
  });
};

/**
 * The changelog entry Changesets writes for a workspace's new version: a section per bump, a line per changeset.
 */
const changelogOf = (changesets: readonly PendingChangeset[], name: string) => {
  const asks = asksOf(changesets, name);

  const sections = Array.filterMap(SECTIONS, ({ heading, type }) => {
    const lines = Array.filterMap(asks, (ask) => {
      if (ask.type !== type) {
        return Result.failVoid;
      }

      return Result.succeed(`- ${ask.summary}`);
    });

    if (!Array.isReadonlyArrayNonEmpty(lines)) {
      return Result.failVoid;
    }

    return Result.succeed(`${heading}\n\n${Array.join(lines, '\n')}`);
  });

  return Array.join(sections, '\n\n');
};

/**
 * Whether a changeset is one a prerelease train already consumed, under `pre/`.
 */
const isConsumedByTrain = (changeset: PendingChangeset) => {
  return String.startsWith(changeset.id, 'pre/');
};

/**
 * The request as Changesets applies it: in a prerelease train, without the changesets the train already consumed under
 * `pre/`, which pre mode leaves out; outside one, every requested changeset, those under `pre/` included, which end the
 * train at their stable version.
 */
const applied = (request: VersionRequest): VersionRequest => {
  if (Option.isNone(request.prerelease)) {
    return request;
  }

  return Struct.assign(request, {
    changesets: Array.filter(request.changesets, Predicate.not(isConsumedByTrain)),
  });
};

/**
 * Every workspace the requested changesets name, by package name, sorted.
 */
const namesOf = (request: VersionRequest) => {
  return pipe(request.changesets, Array.flatMap(Struct.get('releases')), Array.map(Struct.get('name')), Array.dedupe, Array.sort(String.Order));
};

/**
 * A workspace's bump from the requested changesets, none where they only name it with `none`.
 */
const bumpOf = (request: VersionRequest, name: string, workspace: WorldWorkspace) => {
  const types = Array.map(asksOf(request.changesets, name), Struct.get('type'));

  return Option.map(Array.head(types), (first): VersionBump => {
    const type = Array.reduce(types, first, larger);

    return {
      name,
      newVersion: bumped(workspace.version, type, request.prerelease),
      oldVersion: workspace.version,
      type,
    };
  });
};

/**
 * The versioned release of each workspace the requested changesets bump, over the world's versions (no dependents);
 * a changeset naming a package that is no workspace of the checkout fails, as Changesets does.
 */
const plannedReleases = (state: World, request: VersionRequest) => {
  return Result.all(
    Array.map(namesOf(request), (name) => {
      return Option.match(Record.get(state.workspaces, name), {
        onNone: () => {
          return Result.fail(
            ChangesetsFailed.make({
              fix: 'Make every changeset in `.changeset/` name workspaces of the repository, then run release-kit again.',
              message: `Changesets versioned ${name}, which is not a workspace of the repository.`,
            }),
          );
        },
        onSome: (workspace) => {
          return Result.succeed(
            Option.map(bumpOf(request, name, workspace), (bump): VersionedRelease => {
              return Struct.assign(bump, {
                changelog: changelogOf(request.changesets, name),
                folder: workspace.folder,
              });
            }),
          );
        },
      });
    }),
  ).pipe(Result.map(Array.getSomes));
};

/**
 * The pending changesets once the requested ones are consumed: deleted, or moved under `pre/` in a prerelease train.
 */
const consumed = (state: World, request: VersionRequest) => {
  const ids = Array.map(request.changesets, Struct.get('id'));

  return Array.filterMap(state.changesets, (changeset) => {
    if (!Array.contains(ids, changeset.id)) {
      return Result.succeed(changeset);
    }

    if (Option.isNone(request.prerelease)) {
      return Result.failVoid;
    }

    return Result.succeed(
      Struct.assign(changeset, {
        id: `pre/${changeset.id}`,
      }),
    );
  });
};

/**
 * Applies the requested changesets to the world in one write: each bumped workspace's version, the consumed changesets.
 */
const versioned = (requested: VersionRequest) => {
  const request = applied(requested);

  return (state: World) => {
    return Result.map(plannedReleases(state, request), (releases) => {
      const versions = Record.fromEntries(
        Array.map(releases, (release) => {
          const workspace: WorldWorkspace = {
            folder: release.folder,
            version: release.newVersion,
          };

          return Tuple.make(release.name, workspace);
        }),
      );

      return {
        answer: Array.fromIterable(releases),
        state: Struct.assign(state, {
          changesets: consumed(state, request),
          workspaces: Struct.assign(state.workspaces, versions),
        }),
      };
    });
  };
};

/**
 * Changesets over the world, with the live service's interface (`Changesets.of`): `pending` reads the checkout's
 * changesets and `preState` its `.changeset/pre.json`, `bumps` plans each named workspace at its largest bump over the world's versions (no dependents, nothing
 * written), and `version` applies them in one write, answering with each changelog entry; in a prerelease train both
 * leave out the changesets the train consumed under `pre/` ({@link applied}). It runs no `version` script.
 */
export const fakeChangesets = (world: FakeWorld) => {
  return {
    bumps: (_root: string, request: VersionRequest) => {
      const planned = readWorld(world, (state) => {
        return Result.map(plannedReleases(state, applied(request)), Array.map(Struct.omit(['changelog', 'folder'])));
      });

      return Effect.flatMap(planned, Effect.fromResult);
    },
    pending: (_root: string) => {
      return readWorld(world, (state) => {
        return Array.fromIterable(state.changesets);
      });
    },
    preState: (_root: string) => {
      return readWorld(world, Struct.get('preState'));
    },
    version: (_root: string, request: VersionRequest) => {
      return writeWorld(world, versioned(request));
    },
  };
};
