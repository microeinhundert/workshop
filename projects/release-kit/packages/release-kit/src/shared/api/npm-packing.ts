import { headCommit } from '@microeinhundert/git';
import { Array, Duration, Effect, type FileSystem, Function, Match, Option, type Path, Record, Schema, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { failedRun, retryingNpm, runCommand, type Spawner, succeeded } from '#src/shared/api/npm-cli.ts';
import { unfinishedWords } from '#src/shared/api/unfinished-process.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import type { Tarball } from '#src/shared/model/npm-records.ts';

/**
 * A workspace manifest as JSON, every field kept.
 */
const ManifestJsonSchema = Schema.fromJsonString(Schema.JsonObject);

/**
 * Reads a manifest's text.
 */
const decodeManifest = Schema.decodeEffect(ManifestJsonSchema);

/**
 * Writes a manifest's text.
 */
const encodeManifest = Schema.encodeEffect(ManifestJsonSchema);

/**
 * What `npm pack --json` prints: one entry per packed package.
 */
const PackOutputSchema = Schema.Struct({
  filename: Schema.NonEmptyString,
  integrity: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  shasum: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
}).pipe(Schema.NonEmptyArray, Schema.fromJsonString);

/**
 * Reads what `npm pack --json` printed.
 */
const decodePackOutput = Schema.decodeEffect(PackOutputSchema);

/**
 * What packing needs: the spawner, the file system and paths, and the npm floor's check, run once.
 */
interface Packing {
  readonly fileSystem: FileSystem.FileSystem;
  readonly floor: Effect.Effect<void, NpmCommandFailed>;
  readonly path: Path.Path;
  readonly spawner: Spawner;
}

/**
 * The failure of a manifest packing cannot read or write.
 */
const manifestFailed = (file: string) => {
  return (error: { readonly message: string }) => {
    return NpmCommandFailed.make({
      fix: `Make ${file} a valid manifest the job can write, then rerun the job.`,
      message: `release-kit could not stamp the commit into ${file}: ${error.message}.`,
    });
  };
};

/**
 * How long reading the checkout's commit may take: git answers at once.
 */
const COMMIT_DEADLINE = Duration.seconds(30);

/**
 * The commit the workspace's checkout is on (`git rev-parse --verify HEAD` in its folder).
 */
const commitOf = (packing: Packing, folder: string) => {
  return headCommit(folder, COMMIT_DEADLINE).pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, packing.spawner),
    Effect.mapError((failure) => {
      return Match.value(failure.reason).pipe(
        Match.tag('GitRefused', (reason) => {
          return NpmCommandFailed.make({
            fix: 'Run release-kit in a git checkout of the repository (`actions/checkout`), then rerun the job.',
            message: `The commit of ${folder} could not be read: ${String.trim(reason.stderr)}`,
          });
        }),
        Match.orElse((reason) => {
          return NpmCommandFailed.make(
            unfinishedWords({
              line: `git ${Array.join(failure.args, ' ')}`,
              tool: 'git',
              within: `${Duration.toSeconds(COMMIT_DEADLINE)} seconds`,
            })({
              reason,
            }),
          );
        }),
      );
    }),
  );
};

/**
 * Runs `npm pack --json` in the folder and reads the tarball it wrote.
 */
const npmPack = Effect.fnUntraced(function* (packing: Packing, folder: string, gitHead: string) {
  yield* packing.floor;

  const run = yield* retryingNpm(
    Effect.filterOrFail(runCommand(packing.spawner, ['npm', 'pack', '--json'], Option.some(folder)), succeeded, (ended) => {
      return failedRun(`packing ${folder}`, ended, 'Make `npm pack` succeed in the workspace, then rerun the job.');
    }),
  );

  const packed = yield* Effect.mapError(decodePackOutput(run.stdout), manifestFailed(`the output of \`npm pack\` in ${folder}`));
  const entry = Array.headNonEmpty(packed);

  const tarball: Tarball = {
    file: packing.path.join(folder, entry.filename),
    gitHead,
    integrity: entry.integrity,
    name: entry.name,
    shasum: entry.shasum,
    version: entry.version,
  };

  return tarball;
});

/**
 * The failure of a README written for npm that packing cannot read or put in place.
 */
const readmeFailed = (file: string) => {
  return (error: { readonly message: string }) => {
    return NpmCommandFailed.make({
      fix: `Write the README for npm at ${file} (the target's \`readme\`, relative to its workspace), or remove \`readme\` from the target, then rerun the job.`,
      message: `release-kit could not put the README written for npm in place from ${file}: ${error.message}.`,
    });
  };
};

/**
 * The workspace's `README.md` as it is, none where it has none.
 */
const keptReadme = (fileSystem: FileSystem.FileSystem, file: string) => {
  return Effect.flatMap(fileSystem.exists(file), (exists) => {
    if (!exists) {
      return Effect.succeedNone;
    }

    return Effect.asSome(fileSystem.readFileString(file));
  });
};

/**
 * Puts the README written for npm (`source`) in the place of the workspace's (`target`): the workspace's as it was.
 */
const swapReadme = Effect.fnUntraced(function* (fileSystem: FileSystem.FileSystem, source: string, target: string) {
  const text = yield* fileSystem.readFileString(source);
  const kept = yield* keptReadme(fileSystem, target);

  yield* fileSystem.writeFileString(target, text);

  return kept;
});

/**
 * Puts the workspace's own README back, or removes the one packing put where it had none.
 */
const restoreReadme = (fileSystem: FileSystem.FileSystem, target: string) => {
  return (kept: Option.Option<string>) => {
    return Option.match(kept, {
      onNone: () => {
        return fileSystem.remove(target, {
          force: true,
        });
      },
      onSome: (text) => {
        return fileSystem.writeFileString(target, text);
      },
    }).pipe(Effect.orDie);
  };
};

/**
 * Runs an effect (packing) with the README written for npm in the place of the workspace's `README.md`, where the
 * target names one (`readme`, relative to the workspace's folder), so that the package page does not link into files
 * the package does not ship. The workspace's own README is put back afterwards, whatever happens, and one the workspace
 * did not have is removed.
 */
export const withNpmReadme = (fileSystem: FileSystem.FileSystem, path: Path.Path) => {
  return (folder: string, readme: Option.Option<string>) => {
    return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
      if (Option.isNone(readme)) {
        return effect;
      }

      const target = path.join(folder, 'README.md');
      const swapped = Effect.mapError(swapReadme(fileSystem, path.join(folder, readme.value), target), readmeFailed(readme.value));

      return Effect.acquireUseRelease(swapped, Function.constant(effect), restoreReadme(fileSystem, target));
    };
  };
};

/**
 * Packs the workspace in a folder with the commit stamped into its manifest as `gitHead`, which the registry keeps for
 * a version published from a tarball, where npm records none itself: a rerun tells a rebuild of the same commit from
 * other contents by it, and with the README written for npm where the target names one ({@link withNpmReadme}). The
 * manifest is restored afterwards, whatever happens.
 */
export const packWithCommit = (packing: Packing) => {
  return Effect.fn('Npm.pack')(function* (folder: string, readme: Option.Option<string>) {
    const file = packing.path.join(folder, 'package.json');
    const gitHead = yield* commitOf(packing, folder);
    const original = yield* Effect.mapError(packing.fileSystem.readFileString(file), manifestFailed(file));
    const manifest = yield* Effect.mapError(decodeManifest(original), manifestFailed(file));
    const stamped = yield* Effect.mapError(encodeManifest(Record.set(manifest, 'gitHead', gitHead)), manifestFailed(file));

    return yield* Effect.acquireUseRelease(
      Effect.mapError(packing.fileSystem.writeFileString(file, stamped), manifestFailed(file)),
      () => {
        return withNpmReadme(packing.fileSystem, packing.path)(folder, readme)(npmPack(packing, folder, gitHead));
      },
      () => {
        return Effect.orDie(packing.fileSystem.writeFileString(file, original));
      },
    );
  });
};
