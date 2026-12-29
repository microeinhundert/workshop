import { Context, Effect, Option, Path } from 'effect';

import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { wordDifferences } from '#src/features/version-list/model/app-facts.ts';
import type { MacAppProduct, MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import { SourceFault } from '#src/features/version-list/model/source-failures.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';

/**
 * Turns a failure to look at an app into one of this machine: it says nothing of the app.
 */
const notLooked = (cause: unknown) => {
  return Effect.fail(
    LibraryUnusable.make({
      cause,
    }),
  );
};

/**
 * Checks that the seal of an app holds and that its code hash is the one its list names. The hash is what ties the app
 * to the list; the seal says that every file of it is the one the hash was made of.
 */
const checkSeal = Effect.fnUntraced(function* (app: string, { bundle }: MacAppProduct, { cdhash }: MacAppVersion) {
  const appSeal = yield* AppSeal;

  yield* appSeal.check(app);
  const codeHash = yield* appSeal.codeHashOf(app);

  if (codeHash !== cdhash) {
    return yield* SourceFault.make({
      message: `The code hash of ${bundle} is ${codeHash}, which is not the one of the list.`,
    });
  }
});

/**
 * Checks that an app says of itself what its list says of it.
 */
const checkFacts = Effect.fnUntraced(function* (app: string, { bundle, identifier }: MacAppProduct, { minimumSystem, version }: MacAppVersion) {
  const appManifest = yield* AppManifest;
  const stated = yield* appManifest.read(app);

  const listed = {
    identifier,
    minimumSystem,
    version,
  };

  const differences = wordDifferences(listed, stated, ({ expected, name, said }) => {
    return `its ${name} is ${said} where the list says ${expected}`;
  });

  if (Option.isSome(differences)) {
    return yield* SourceFault.make({
      message: `${bundle} is not the app of the list: ${differences.value}`,
    });
  }
});

/**
 * Looks at an unpacked app of macOS, and refuses it unless it is the one its list names.
 */
const inspectApp = Effect.fn('inspectApp')(
  function* (product: MacAppProduct, content: string, version: MacAppVersion) {
    const path = yield* Path.Path;
    const app = path.join(content, product.bundle);

    yield* checkSeal(app, product, version);
    yield* checkFacts(app, product, version);
  },
  (looking, { bundle }) => {
    return Effect.catchTags(looking, {
      ManifestBroken: ({ message }) => {
        return Effect.fail(
          SourceFault.make({
            message: `What ${bundle} says of itself cannot be read: ${message}`,
          }),
        );
      },
      ManifestUnread: notLooked,
      SealBroken: ({ message }) => {
        return Effect.fail(
          SourceFault.make({
            message: `The seal of ${bundle} does not hold: ${message}`,
          }),
        );
      },
      SealUnchecked: notLooked,
    });
  },
);

/**
 * Makes what looks at each unpacked Version of an app of macOS.
 */
export const appInspector = Effect.fnUntraced(function* (product: MacAppProduct) {
  const services = yield* Effect.map(Effect.context<AppManifest | AppSeal | Path.Path>(), Context.pick(AppManifest, AppSeal, Path.Path));

  /**
   * Looks at one of them, whoever asks.
   */
  const inspect: StoredProduct<MacAppVersion>['inspect'] = (content, version) => {
    return Effect.provideContext(inspectApp(product, content, version), services);
  };

  return inspect;
});
