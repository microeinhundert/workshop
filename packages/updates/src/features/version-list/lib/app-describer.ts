import { Array, Effect, Function, Option, Path, pipe, Schema, Struct } from 'effect';

import { describeArchive, type PackedArchive } from '#src/features/version-list/lib/archive-describer.ts';
import { type MacAppProduct, MacAppVersion, type NamedAppVersion } from '#src/features/version-list/model/mac-app.ts';
import { refused } from '#src/features/version-list/model/signing-failures.ts';
import { type AppFacts, AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';

/**
 * Reads a Version of an app out of what a person names, what the archive says and what the app does.
 */
const readVersion = Schema.decodeEffect(Schema.toType(MacAppVersion));

/**
 * One thing an app says of itself, beside what is to be signed of it.
 */
interface ComparedFact {
  readonly name: string;
  readonly signed: string;
  readonly stated: Option.Option<string>;
}

/**
 * Says how an app differs from what is to be signed, none where it does not.
 */
const differenceIn = ({ name, signed, stated }: ComparedFact) => {
  if (Option.contains(stated, signed)) {
    return Option.none<string>();
  }

  const said = Option.getOrElse(stated, Function.constant('not named'));

  return Option.some(`its ${name} is ${said} where ${signed} is to be signed`);
};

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
 * What is to be signed of an app: what a person names of it, with the identifier of its product.
 */
interface SignedFacts extends Pick<NamedAppVersion, 'minimumSystem' | 'version'> {
  readonly identifier: string;
}

/**
 * Everything in which an app says something else of itself than the list is to say of it.
 */
const differencesOf = (signed: SignedFacts, stated: AppFacts) => {
  return pipe(
    [
      {
        name: 'identifier',
        signed: signed.identifier,
        stated: stated.identifier,
      },
      {
        name: 'version',
        signed: signed.version,
        stated: stated.version,
      },
      {
        name: 'minimum system',
        signed: signed.minimumSystem,
        stated: stated.minimumSystem,
      },
    ],
    Array.map(differenceIn),
    Array.getSomes,
  );
};

/**
 * Checks that an app says of itself what is to be signed of it.
 */
const checkFacts = Effect.fnUntraced(function* ({ app, label }: UnpackedApp, signed: SignedFacts) {
  const appManifest = yield* AppManifest;

  const stated = yield* Effect.mapError(appManifest.read(app), (error) => {
    return refused(`What ${label} says of itself could not be read: ${error.message}`)(error);
  });

  const differences = differencesOf(signed, stated);

  if (Array.isReadonlyArrayNonEmpty(differences)) {
    return yield* refused(`${label} is not the app that is to be signed: ${Array.join(differences, '; ')}`)(undefined);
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
export const appDescriber = ({ bundle, executable, identifier }: MacAppProduct) => {
  return Effect.fn('describeApp')(function* (named: NamedAppVersion, archive: PackedArchive) {
    const path = yield* Path.Path;

    const described = yield* describeArchive(archive, {
      executable,
      inspect: Effect.fnUntraced(function* (folder) {
        const unpacked: UnpackedApp = {
          app: path.join(folder, bundle),
          label: `${bundle} in ${archive.file}`,
        };

        yield* checkFacts(unpacked, {
          ...named,
          identifier,
        });

        return {
          cdhash: yield* readCodeHash(unpacked),
        };
      }),
    });

    return yield* readVersion(Struct.assign(named, described));
  });
};
