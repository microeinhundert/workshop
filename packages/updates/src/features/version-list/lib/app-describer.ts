import { Effect, Option, Path, Schema, Struct } from 'effect';

import { describeArchive, type PackedArchive } from '#src/features/version-list/lib/archive-describer.ts';
import { wordDifferences } from '#src/features/version-list/model/app-facts.ts';
import { type MacAppProduct, MacAppVersion, type NamedAppVersion } from '#src/features/version-list/model/mac-app.ts';
import { refused, refusedVersion } from '#src/features/version-list/model/signing-failures.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';

/**
 * Reads a Version of an app out of what a person names, what the archive says and what the app does.
 */
const readVersion = Schema.decodeEffect(Schema.toType(MacAppVersion));

/**
 * An app that is to be signed, once its archive is unpacked.
 */
interface UnpackedApp {
  /**
   * The path of the app.
   */
  readonly app: string;
  /**
   * What the app is called in a message: its name, and the archive it came in.
   */
  readonly label: string;
}

/**
 * Checks that an app says of itself what is to be signed of it: what a person names of it, with the identifier of its
 * product.
 */
const checkFacts = Effect.fnUntraced(function* ({ app, label }: UnpackedApp, { identifier }: MacAppProduct, { minimumSystem, version }: NamedAppVersion) {
  const appManifest = yield* AppManifest;

  const stated = yield* Effect.mapError(appManifest.read(app), (error) => {
    return refused(`What ${label} says of itself could not be read: ${error.message}`)(error);
  });

  const signed = {
    identifier,
    minimumSystem,
    version,
  };

  const differences = wordDifferences(signed, stated, ({ expected, name, said }) => {
    return `its ${name} is ${said} where ${expected} is to be signed`;
  });

  if (Option.isSome(differences)) {
    return yield* refused(`${label} is not the app that is to be signed: ${differences.value}`)(undefined);
  }
});

/**
 * Reads the code hash of an app.
 */
const readCodeHash = Effect.fnUntraced(function* ({ app, label }: UnpackedApp) {
  const appSeal = yield* AppSeal;

  return yield* Effect.mapError(appSeal.codeHashOf(app), (error) => {
    return refused(`The code hash of ${label} could not be read: ${error.message}`)(error);
  });
});

/**
 * Makes what describes a packaged Version of an app of macOS as a list does: what a person names of it, once the app
 * says the same of itself, with the sizes and the hash of the archive and the code hash of the app. Make it once, in a
 * module constant.
 */
export const appDescriber = (product: MacAppProduct) => {
  const { bundle, executable } = product;

  return Effect.fn('describeApp')(function* (named: NamedAppVersion, archive: PackedArchive) {
    const path = yield* Path.Path;

    const described = yield* describeArchive(archive, {
      executable,
      inspect: Effect.fnUntraced(function* (folder) {
        const unpacked: UnpackedApp = {
          app: path.join(folder, bundle),
          label: `${bundle} in ${archive.file}`,
        };

        yield* checkFacts(unpacked, product, named);

        return {
          cdhash: yield* readCodeHash(unpacked),
        };
      }),
    });

    return yield* Effect.mapError(readVersion(Struct.assign(named, described)), refusedVersion(archive.file));
  });
};
