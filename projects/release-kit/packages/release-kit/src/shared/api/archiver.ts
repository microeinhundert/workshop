import { Context, Effect, Layer } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { packOverCli } from '#src/shared/api/archiver-cli.ts';
import type { ArchiveFailed } from '#src/shared/model/archive-failures.ts';

/**
 * A file or folder to pack: the absolute folder it is in, and its name there, which is its name at the archive's top.
 */
export interface ArchiveEntry {
  readonly folder: string;
  readonly name: string;
}

/**
 * How release-kit packs files and folders into the archive a GitHub Release carries.
 */
interface ArchiverPort {
  /**
   * Packs entries side by side into a gzipped tarball at an absolute path, with their links, modes and extended
   * attributes, naming no owner (macOS's `tar` keeps a file's access list as an attribute, with the names in it). A
   * failure can leave a part of the file behind, which its caller removes.
   */
  readonly pack: (entries: readonly ArchiveEntry[], file: string) => Effect.Effect<void, ArchiveFailed>;
}

/**
 * The system's `tar` over the command line.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const archiver: ArchiverPort = {
    pack: packOverCli(childProcessSpawner),
  };

  return archiver;
});

/**
 * The packing of release files. `Archiver.layerNoDeps` is the system's `tar` (`src/shared/api/archiver-cli.ts`); tests
 * run against its fake (`tests/helpers/fake-archiver.ts`).
 */
export class Archiver extends Context.Service<Archiver, ArchiverPort>()('@microeinhundert/release-kit/shared/api/archiver', {
  make,
}) {
  /**
   * The system's `tar`, over the process spawner the layer is given.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
