import { Array, Effect, type FileSystem, Option, type Path, Record, Schema, String } from 'effect';

import { failedRun, retryingNpm, runCommand, type Spawner, succeeded } from '#src/shared/api/npm-cli.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import type { Tarball } from '#src/shared/model/npm-records.ts';

/**
 * A workspace manifest as JSON, every field kept.
 */
const ManifestJsonSchema = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json));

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
  version: Schema.NonEmptyString,
}).pipe(Schema.NonEmptyArray, Schema.fromJsonString);

/**
 * Reads what `npm pack --json` printed.
 */
const decodePackOutput = Schema.decodeEffect(PackOutputSchema);

/**
 * What packing needs: the spawner, the file system and paths, and the npm floor's check, run once.
 */
export interface Packing {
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
 * The commit the workspace's checkout is on (`git rev-parse HEAD` in its folder).
 */
const commitOf = Effect.fnUntraced(function* (packing: Packing, folder: string) {
  const run = yield* runCommand(packing.spawner, ['git', 'rev-parse', 'HEAD'], Option.some(folder));

  if (!succeeded(run)) {
    return yield* NpmCommandFailed.make({
      fix: 'Run release-kit in a git checkout of the repository (`actions/checkout`), then rerun the job.',
      message: `The commit of ${folder} could not be read: ${String.trim(run.stderr)}`,
    });
  }

  return String.trim(run.stdout);
});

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
    version: entry.version,
  };

  return tarball;
});

/**
 * Packs the workspace in a folder with the commit stamped into its manifest as `gitHead`, which the registry keeps for
 * a version published from a tarball, where npm records none itself: a rerun tells a rebuild of the same commit from
 * other contents by it. The manifest is restored afterwards, whatever happens.
 */
export const packWithCommit = (packing: Packing) => {
  return Effect.fn('Npm.pack')(function* (folder: string) {
    const file = packing.path.join(folder, 'package.json');
    const gitHead = yield* commitOf(packing, folder);
    const original = yield* Effect.mapError(packing.fileSystem.readFileString(file), manifestFailed(file));
    const manifest = yield* Effect.mapError(decodeManifest(original), manifestFailed(file));
    const stamped = yield* Effect.mapError(encodeManifest(Record.set(manifest, 'gitHead', gitHead)), manifestFailed(file));

    return yield* Effect.acquireUseRelease(
      Effect.mapError(packing.fileSystem.writeFileString(file, stamped), manifestFailed(file)),
      () => {
        return npmPack(packing, folder, gitHead);
      },
      () => {
        return Effect.orDie(packing.fileSystem.writeFileString(file, original));
      },
    );
  });
};
