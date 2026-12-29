import { hashSources, provideBuilt } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';
import { Digest } from 'effect/crypto';

import { BUILD_RECORD_FILE, SITE_PART_FILE } from '#src/shared/model/site-part.ts';

/**
 * The folder a fixture part of the site is built from, by its path from the fixture workspace's root.
 */
const SOURCE = 'projects/alpha/apps/site/src';

/**
 * The file of that folder a case edits to make the build an older one.
 */
export const PART_SOURCE_FILE = `${SOURCE}/part.ts`;

/**
 * Writes a shared app of a fixture workspace that declares itself a part of the site at `path`, and nothing its build
 * would leave behind.
 */
export const writeSitePart = Effect.fn('writeSitePart')(function* (root: string, app: string, path: string) {
  yield* writeFiles(root, {
    [`apps/${app}/${SITE_PART_FILE}`]: {
      description: 'Every part & its states',
      path,
      title: 'Catalogue',
    },
  });
});

/**
 * Writes what the build of such an app leaves behind: its pages and the record of what it was built from.
 */
export const writeSitePartBuild = Effect.fn('writeSitePartBuild')(function* (root: string, app: string) {
  yield* writeFiles(root, {
    [PART_SOURCE_FILE]: 'export const part = 1;\n',
  });

  const hashes = yield* provideBuilt(Digest.layerWebCrypto)(
    hashSources([
      {
        root,
        source: SOURCE,
      },
    ]),
  );

  yield* writeFiles(root, {
    [`apps/${app}/dist/${BUILD_RECORD_FILE}`]: {
      folders: [SOURCE],
      hashes,
    },
    [`apps/${app}/dist/pages/index.html`]: '<html><head><title>Catalogue</title></head></html>',
  });
});
