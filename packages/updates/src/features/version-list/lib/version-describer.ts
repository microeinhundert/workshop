import { Effect, Function, Schema, Struct } from 'effect';

import { describeArchive, type PackedArchive } from '#src/features/version-list/lib/archive-describer.ts';
import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { refusedVersion } from '#src/features/version-list/model/signing-failures.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Finds nothing in an archive that a list would name.
 */
const findNothing = Function.constant(Effect.succeed({}));

/**
 * Makes what describes a packaged Version of a product as a list does: what a person names of it, with the size, the
 * unpacked size and the hash read off the archive. Make it once, in a module constant.
 */
export const versionDescriber = <Listed extends Version>(product: Product<Listed>) => {
  // Reads the product's Version out of what a person names and what the archive says: no type tells that they make one.
  const readVersion = Schema.decodeUnknownEffect(Schema.toType(product.version));

  return Effect.fn('describeVersion')(function* (named: NamedVersion<Listed>, archive: PackedArchive) {
    const described = yield* describeArchive(archive, {
      executable: product.executableOf(named),
      inspect: findNothing,
    });

    return yield* Effect.mapError(readVersion(Struct.assign(named, described)), refusedVersion(archive.file));
  });
};
