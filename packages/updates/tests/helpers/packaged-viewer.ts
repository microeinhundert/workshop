import type { FileTree } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import type { NamedVersion } from '#src/features/version-list/model/product.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { bundleFiles } from '#tests/helpers/bundle-files.ts';
import { VIEWER_PROGRAM, type ViewerVersion } from '#tests/helpers/example-products.ts';
import { packedArchive } from '#tests/helpers/packed-archive.ts';

/**
 * The machine the viewer of a test runs on, whatever machine the test does.
 */
export const VIEWER_PLATFORM = Platform.make('darwin-arm64');

/**
 * The protocol the viewer of a test speaks.
 */
export const VIEWER_PROTOCOL = 3;

/**
 * What a packaged viewer in a test says of itself.
 */
interface ViewerAnswers {
  readonly files: FileTree;
  readonly platform: Platform;
  readonly protocol: number;
  readonly version: string;
}

/**
 * A packaged viewer of a test: its archive, and what a person who signs it tells of it.
 */
export interface PackagedViewer extends NamedVersion<ViewerVersion> {
  readonly file: string;
}

/**
 * A packaged viewer whose program prints its version, but for what a test says otherwise.
 */
export const packagedViewer = Effect.fnUntraced(function* (answers: Partial<ViewerAnswers> = {}) {
  const version = answers.version ?? '1.0.0';
  const files = answers.files ?? (yield* bundleFiles(VIEWER_PROGRAM, `#!/bin/sh\necho ${version}\n`));

  const file = yield* packedArchive({
    files,
    name: `viewer-${version}.tar.gz`,
    program: VIEWER_PROGRAM,
  });

  const packaged: PackagedViewer = {
    file,
    platform: answers.platform ?? VIEWER_PLATFORM,
    program: VIEWER_PROGRAM,
    protocol: answers.protocol ?? VIEWER_PROTOCOL,
    version: VersionNumber.make(version),
  };

  return packaged;
});
