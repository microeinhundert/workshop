import { Array, Effect, FileSystem, Option, Path, pipe, Record, Ref, Result, Schema, Struct } from 'effect';

import { PackageManifestSchema } from '#src/features/workspaces/model/package-manifest.ts';
import type { NpmPort } from '#src/shared/api/npm.ts';
import { NpmCommandFailed, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { type RegistryVersion, type StagedPublish, type StagedVersion, type StageId, StageIdSchema, type Tarball, tarballName } from '#src/shared/model/npm-records.ts';
import { type FakeWorld, leaves, nextId, readWorld, type RegistryEntry, type World, writeWorld, type Written } from '#tests/helpers/fake-world.ts';

/**
 * Decodes the text of a workspace's `package.json`.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * The tarball the world packs from a workspace's manifest, the world's commit as its `gitHead`. A build of one commit
 * is reproducible, as release-kit's is with npm, so its digests derive from the package, version and commit: a rebuild
 * packs the same bytes.
 */
const packed = (folder: string, path: Path.Path, manifest: typeof PackageManifestSchema.Type) => {
  return (state: World) => {
    const name = manifest.name ?? 'unnamed';
    const version = manifest.version ?? '0.0.0';
    const built = `${name}@${version}-${state.commit}`;

    const tarball: Tarball = {
      file: path.join(folder, tarballName(name, version)),
      gitHead: state.commit,
      integrity: `sha512-${built}`,
      name,
      shasum: `sha1-${built}`,
      version,
    };

    return tarball;
  };
};

/**
 * The registry's entry of a tarball staged under a dist-tag with a stage id.
 */
const entryOfStaged = (tarball: Tarball, distTag: string, stageId: StageId): RegistryEntry => {
  return {
    distTag,
    gitHead: tarball.gitHead,
    integrity: tarball.integrity,
    shasum: tarball.shasum,
    stageId,
    status: 'staged',
  };
};

/**
 * Stages a tarball on the world's registry, refusing a version it holds.
 */
const stage = (tarball: Tarball, distTag: string) => {
  return (state: World) => {
    const versions = Option.getOrElse(Record.get(state.registry, tarball.name), Record.empty<string, RegistryEntry>);

    if (Record.has(versions, tarball.version)) {
      return Result.fail(
        VersionAlreadyExists.make({
          packageName: tarball.name,
          version: tarball.version,
        }),
      );
    }

    const numbered = nextId(state);

    const entry = entryOfStaged(tarball, distTag, StageIdSchema.make(`stage-${numbered.answer}`));

    const written: Written<StagedPublish> = {
      answer: {
        stageId: entry.stageId,
      },
      state: Struct.assign(numbered.state, {
        registry: Record.set(numbered.state.registry, tarball.name, Record.set(versions, tarball.version, entry)),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * A version of the world's registry as npm reports it: a published one with the commit its packument records, a staged
 * one with only its tarball's `shasum`, as `npm stage view` prints it.
 */
const registryVersion = (name: string, version: string) => {
  return (state: World) => {
    return pipe(
      Record.get(state.registry, name),
      Option.flatMap(Record.get(version)),
      Option.map((entry): RegistryVersion => {
        return {
          gitHead: Option.filter(Option.some(entry.gitHead), () => {
            return entry.status === 'published';
          }),
          shasum: Option.some(entry.shasum),
          status: entry.status,
          version,
        };
      }),
    );
  };
};

/**
 * The versions of a package the world's registry has published, staged ones left out.
 */
const publishedVersions = (name: string) => {
  return (state: World) => {
    return pipe(
      Option.getOrElse(Record.get(state.registry, name), Record.empty<string, RegistryEntry>),
      Record.filter((entry) => {
        return entry.status === 'published';
      }),
      Record.keys,
    );
  };
};

/**
 * The package and version of the world's staged publish of a stage id.
 */
const stagedEntry = (state: World, stageId: StageId) => {
  return Array.findFirst(Record.toEntries(state.registry), ([name, versions]) => {
    return Array.findFirst(Record.toEntries(versions), ([version, entry]) => {
      if (entry.stageId !== stageId || entry.status !== 'staged') {
        return Option.none();
      }

      return Option.some({
        entry,
        name,
        version,
        versions,
      });
    });
  });
};

/**
 * A package's versions on the world's registry.
 */
type RegistryVersions = { readonly [Version in string]: RegistryEntry };

/**
 * What a decision on a staged publish makes of the package's versions.
 */
type StageDecision = (versions: RegistryVersions, version: string, entry: RegistryEntry) => RegistryVersions;

/**
 * Approving a staged publish: its version is published.
 */
const approved: StageDecision = (versions, version, entry) => {
  const published: RegistryEntry = {
    ...entry,
    status: 'published',
  };

  return Record.set(versions, version, published);
};

/**
 * A world's dist-tags of a package with one tag pointed at a version.
 */
export const pointedDistTag = (distTag: string, version: string) => {
  return (state: World, name: string) => {
    const tags = Option.getOrElse(Record.get(state.distTags, name), Record.empty<string, string>);

    return Record.set(state.distTags, name, Record.set(tags, distTag, version));
  };
};

/**
 * Rejecting a staged publish: its version is freed.
 */
const rejected: StageDecision = (versions, version) => {
  return Record.remove(versions, version);
};

/**
 * Decides on a world's staged publish by its stage id; an id that names no staged publish fails as npm does.
 */
const decideStage = (stageId: StageId, decision: StageDecision) => {
  return (state: World) => {
    return Option.match(stagedEntry(state, stageId), {
      onNone: () => {
        return Result.fail(
          NpmCommandFailed.make({
            fix: 'Name a stage id `npm stage list` shows.',
            message: `The registry has no staged publish ${stageId}.`,
          }),
        );
      },
      onSome: ({ entry, name, version, versions }) => {
        const decided = decision(versions, version, entry);

        const published = Option.exists(Record.get(decided, version), (after) => {
          return after.status === 'published';
        });

        return Result.succeed(
          leaves(
            Struct.assign(state, {
              distTags: published ? pointedDistTag(entry.distTag, version)(state, name) : state.distTags,
              registry: Record.set(state.registry, name, decided),
            }),
          ),
        );
      },
    });
  };
};

/**
 * The world's staged publishes of a package.
 */
const stagedOf = (name: string) => {
  return (state: World) => {
    return pipe(
      Option.getOrElse(Record.get(state.registry, name), Record.empty<string, RegistryEntry>),
      Record.toEntries,
      Array.filterMap(([version, entry]) => {
        if (entry.status !== 'staged') {
          return Result.failVoid;
        }

        const staged: StagedVersion = {
          stageId: entry.stageId,
          version,
        };

        return Result.succeed(staged);
      }),
    );
  };
};

/**
 * Points a dist-tag of a package at a version the world's registry has published, refusing any other version as npm
 * does.
 */
const pointDistTag = (name: string, version: string, distTag: string) => {
  return (state: World) => {
    const published = pipe(
      Record.get(state.registry, name),
      Option.flatMap(Record.get(version)),
      Option.exists((entry) => {
        return entry.status === 'published';
      }),
    );

    if (!published) {
      return Result.fail(
        NpmCommandFailed.make({
          fix: 'Move a dist-tag only to a published version.',
          message: `npm failed moving the dist-tag ${distTag} of ${name} to ${version} (E404): the version is not published.`,
        }),
      );
    }

    return Result.succeed(
      leaves(
        Struct.assign(state, {
          distTags: pointedDistTag(distTag, version)(state, name),
        }),
      ),
    );
  };
};

/**
 * The world's dist-tags of a package.
 */
const distTagsNamed = (name: string) => {
  return (state: World) => {
    return Option.getOrElse(Record.get(state.distTags, name), Record.empty<string, string>);
  };
};

/**
 * Packs a workspace of the world: reads its real manifest and records the world's commit as the tarball's `gitHead`.
 */
const packInWorld = (world: FakeWorld, fileSystem: FileSystem.FileSystem, path: Path.Path) => {
  return Effect.fnUntraced(function* (folder: string) {
    const text = yield* fileSystem.readFileString(path.join(folder, 'package.json')).pipe(Effect.orDie);
    const manifest = yield* decodeManifest(text).pipe(Effect.orDie);
    const state = yield* Ref.get(world.state);
    const tarball = packed(folder, path, manifest)(state);

    // The tarball's contents are its integrity's, so that its digest tells one commit's build from another's.
    yield* fileSystem.writeFileString(tarball.file, `${tarball.name}@${tarball.version} ${tarball.integrity}`).pipe(Effect.orDie);

    return tarball;
  });
};

/**
 * Records a dry run of publishing a tarball, which writes nothing to the registry.
 */
const rehearse = (world: FakeWorld) => {
  return (tarball: Tarball, distTag: string) => {
    return Ref.update(world.state, (state) => {
      return Struct.assign(state, {
        rehearsals: Array.append(state.rehearsals, `${tarball.name}@${tarball.version} ${distTag}`),
      });
    });
  };
};

/**
 * npm over the world: `pack` reads the workspace's real manifest and gives every tarball its own integrity, recording
 * the world's commit as its `gitHead`; the registry refuses a version it holds; approving a staged publish publishes
 * it under the dist-tag it was staged with, rejecting it frees the version; a dist-tag moves only to a published
 * version.
 */
export const fakeNpm = (world: FakeWorld, fileSystem: FileSystem.FileSystem, path: Path.Path): NpmPort => {
  return {
    addDistTag: (name, version, distTag) => {
      return writeWorld(world, pointDistTag(name, version, distTag));
    },
    approveStage: (stageId) => {
      return writeWorld(world, decideStage(stageId, approved));
    },
    distTags: (name) => {
      return readWorld(world, distTagsNamed(name));
    },
    pack: packInWorld(world, fileSystem, path),
    publishDryRun: rehearse(world),
    published: (name) => {
      return readWorld(world, publishedVersions(name));
    },
    rejectStage: (stageId) => {
      return writeWorld(world, decideStage(stageId, rejected));
    },
    stagedPublishes: (name) => {
      return readWorld(world, stagedOf(name));
    },
    stagePublish: (tarball, distTag) => {
      return writeWorld(world, stage(tarball, distTag));
    },
    version: (name, version) => {
      return readWorld(world, registryVersion(name, version));
    },
  };
};

/**
 * npm over the world, reading manifests with the running platform's file system.
 */
export const worldNpm = Effect.fn('worldNpm')(function* (world: FakeWorld) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return fakeNpm(world, fileSystem, path);
});
