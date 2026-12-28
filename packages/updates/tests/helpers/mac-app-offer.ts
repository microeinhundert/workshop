import { Effect, Option, Struct } from 'effect';

import type { MacAppProduct, MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { NamedVersion } from '#src/features/version-list/model/product.ts';
import type { AppFacts } from '#src/shared/api/app-manifest.ts';
import { bundleFiles } from '#tests/helpers/bundle-files.ts';
import { manifestFile } from '#tests/helpers/bundled-manifest.ts';
import { type OfferingSource, versionOffer } from '#tests/helpers/offering-source.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';
import { CODE_HASH } from '#tests/helpers/whole-seal.ts';

/**
 * What a test says of an app it offers: its number and its machine, and the rest where it matters to the test.
 */
export type OfferedApp = Partial<NamedVersion<MacAppVersion>> & Pick<NamedVersion<MacAppVersion>, 'platform' | 'version'>;

/**
 * Makes what offers a stand-in for a packaged app of macOS on a source's server, in the place of what it offered
 * before. It says of itself what its list says of it, but for what a test has it say.
 */
export const macAppOffer = (product: MacAppProduct) => {
  const offer = versionOffer(product);

  return Effect.fnUntraced(function* (source: Pick<OfferingSource, 'keyFile' | 'sequence' | 'server'>, offered: OfferedApp, stated: Partial<AppFacts> = {}) {
    const named: NamedVersion<MacAppVersion> = {
      cdhash: CODE_HASH,
      minimumSystem: '13.0',
      ...offered,
    };

    const program = yield* bundleFiles(product.executable, `#!/bin/sh\necho ${named.version}\n`);

    const manifest = yield* manifestFile(product.bundle, {
      identifier: Option.some(product.identifier),
      minimumSystem: Option.some(named.minimumSystem),
      version: Option.some(named.version),
      ...stated,
    });

    const file = yield* packedArchive({
      files: Struct.assign(program, manifest),
      name: `app-${named.version}.tar.gz`,
      program: product.executable,
    });

    yield* offer(source, {
      ...named,
      file,
    });
  });
};
