import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { AppManifest, AppSeal } from '@microeinhundert/updates/mac-app';
import { fileSha256 } from '@microeinhundert/updates/signing';
import { Array, ByteSize, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { PackingRefused } from '#src/app/lib/packed-launcher-failures.ts';
import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';

/**
 * The Mac's own program for archives, which alone can leave out what a Mac keeps beside a file.
 */
const TAR = '/usr/bin/tar';

/**
 * How long packing may take: some hundred megabytes, on a Mac that has other work.
 */
const PACKING_DEADLINE = Duration.minutes(10);

/**
 * How wide the names of what is printed are.
 */
const NAME_WIDTH = 16;

/**
 * A packaged Launcher in the archive people download, with everything there is to know of it to sign it as a Version.
 */
interface PackedLauncher {
  /**
   * The path of the app.
   */
  readonly app: string;
  /**
   * The path of the archive, which holds the app alone.
   */
  readonly archive: string;
  readonly codeHash: string;
  readonly minimumSystem: string;
  readonly sha256: string;
  /**
   * How many bytes the archive has.
   */
  readonly size: number;
  readonly version: string;
}

/**
 * Reads off a packaged app what a Version of it says beside its archive. An app whose
 * seal is broken, or that does not say what it is, is none that could be signed.
 */
const readApp = Effect.fnUntraced(function* (app: string) {
  const appManifest = yield* AppManifest;
  const appSeal = yield* AppSeal;

  yield* appSeal.check(app);

  const codeHash = yield* appSeal.codeHashOf(app);
  const { minimumSystem, version } = yield* appManifest.read(app);

  const said = Option.all({
    minimumSystem,
    version,
  });

  const facts = yield* Effect.fromOption(said, () => {
    return PackingRefused.make({
      cause: undefined,
      message: 'it does not say which version it is and which macOS it needs',
    });
  });

  return {
    ...facts,
    codeHash,
  };
});

/**
 * Packs the app in a folder without the extended attributes a Mac keeps
 * beside some files: packed with the app, they would break its seal.
 */
const runTar = Effect.fnUntraced(function* (folder: string, archive: string) {
  const tar = ChildProcess.make(TAR, ['--no-xattrs', '--no-mac-metadata', '-czf', archive, '-C', folder, LAUNCHER.bundle], {
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  const { exitCode, stderr } = yield* Effect.mapError(runBoundedProcess(tar, PACKING_DEADLINE), (error) => {
    return PackingRefused.make({
      cause: error,
      message: `${TAR} ${error.message}`,
    });
  });

  if (exitCode !== 0) {
    return yield* PackingRefused.make({
      cause: undefined,
      message: `${TAR} says ${String.trim(stderr)}`,
    });
  }
});

/**
 * Puts the archive of the app in a folder in its place once it
 * is finished, so that no part of one is ever taken for it.
 */
const packApp = Effect.fnUntraced(function* (folder: string, archive: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const work = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.dirname(archive),
  });

  const unfinished = path.join(work, path.basename(archive));

  yield* runTar(folder, unfinished);
  yield* fileSystem.rename(unfinished, archive);
}, Effect.scoped);

/**
 * Packs the app the packager left in a folder into the archive people download, beside
 * that folder and named after its version, and gives what there is to know of it.
 */
export const packedLauncher = Effect.fn('packedLauncher')(
  function* (folder: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const app = path.join(folder, LAUNCHER.bundle);
    const facts = yield* readApp(app);
    const archive = path.join(path.dirname(folder), `perihelion-launcher-${facts.version}.tar.gz`);

    yield* packApp(folder, archive);

    const { size } = yield* fileSystem.stat(archive);

    const packed: PackedLauncher = {
      ...facts,
      app,
      archive,
      sha256: yield* fileSha256(archive),
      size: ByteSize.toNumberUnsafe(size),
    };

    return packed;
  },
  (packing, folder) => {
    return Effect.mapError(packing, (error) => {
      return PackingRefused.make({
        cause: error,
        message: `The ${LAUNCHER.bundle} in ${folder} was not packed: ${error.message}`,
      });
    });
  },
);

/**
 * One line of what is printed, with its value under those of the others.
 */
const factLine = (name: string, value: string) => {
  return pipe(name, String.padEnd(NAME_WIDTH), String.concat(value));
};

/**
 * What is printed of a packed Launcher: a line for each thing its publisher needs or compares.
 */
export const packedText = ({ app, archive, codeHash, minimumSystem, sha256, size, version }: PackedLauncher): string => {
  return Array.join([factLine('app', app), factLine('archive', archive), factLine('version', version), factLine('minimum system', minimumSystem), factLine('size', `${size} bytes`), factLine('SHA-256', sha256), factLine('code hash', codeHash)], '\n');
};
