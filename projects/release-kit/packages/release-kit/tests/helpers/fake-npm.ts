import { Effect, FileSystem, Option, Path, pipe, Record, Ref, Result, Schema, Struct, Tuple } from 'effect';

import { PackageManifestSchema } from '#src/features/workspaces/model/package-manifest.ts';
import type { NpmPort } from '#src/shared/api/npm.ts';
import { VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { type RegistryVersion, type StagedPublish, StageIdSchema, type Tarball, tarballName } from '#src/shared/model/npm-records.ts';
import { type FakeWorld, nextId, readWorld, type RegistryEntry, type World, writeWorld, type Written } from '#tests/helpers/fake-world.ts';

/**
 * Decodes the text of a workspace's `package.json`.
 */
const decodeManifest = Schema.decodeEffect(Schema.fromJsonString(PackageManifestSchema));

/**
 * The tarball the world packs from a workspace's manifest: its own integrity per pack (a build that is not
 * reproducible), the world's commit as its `gitHead`.
 */
const packed = (folder: string, path: Path.Path, manifest: typeof PackageManifestSchema.Type) => {
  return (state: World) => {
    const packs = state.counters.packs + 1;
    const name = manifest.name ?? 'unnamed';
    const version = manifest.version ?? '0.0.0';

    const tarball: Tarball = {
      file: path.join(folder, tarballName(name, version)),
      gitHead: state.commit,
      integrity: `sha512-pack-${packs}`,
      name,
      version,
    };

    const after = Struct.assign(state, {
      counters: Struct.assign(state.counters, {
        packs,
      }),
    });

    return Tuple.make(tarball, after);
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

    const entry: RegistryEntry = {
      distTag,
      gitHead: tarball.gitHead,
      integrity: tarball.integrity,
      stageId: StageIdSchema.make(`stage-${numbered.answer}`),
      status: 'staged',
    };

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
 * A version of the world's registry as npm reports it.
 */
const registryVersion = (name: string, version: string) => {
  return (state: World) => {
    return pipe(
      Record.get(state.registry, name),
      Option.flatMap(Record.get(version)),
      Option.map((entry): RegistryVersion => {
        return {
          gitHead: Option.some(entry.gitHead),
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
 * npm over the world: `pack` reads the workspace's real manifest and gives every tarball its own integrity, recording
 * the world's commit as its `gitHead`; the registry refuses a version it holds.
 */
export const fakeNpm = (world: FakeWorld, fileSystem: FileSystem.FileSystem, path: Path.Path): NpmPort => {
  return {
    pack: Effect.fnUntraced(function* (folder) {
      const text = yield* fileSystem.readFileString(path.join(folder, 'package.json')).pipe(Effect.orDie);
      const manifest = yield* decodeManifest(text).pipe(Effect.orDie);

      return yield* Ref.modify(world.state, packed(folder, path, manifest));
    }),
    published: (name) => {
      return readWorld(world, publishedVersions(name));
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
