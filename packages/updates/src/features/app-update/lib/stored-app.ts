import { Effect } from 'effect';

import { appInspector } from '#src/features/app-update/lib/app-inspector.ts';
import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { versionRecord } from '#src/features/install/api/version-record.ts';
import type { MacAppProduct, MacAppVersion } from '#src/features/version-list/model/mac-app.ts';

/**
 * The file in the folder of a kept Version that says which one it is.
 */
const RECORD_FILE = 'version.json';

/**
 * An app of macOS as its newer Versions are kept beside it.
 */
export const storedApp = Effect.fnUntraced(function* (product: MacAppProduct) {
  const stored: StoredProduct<MacAppVersion> = {
    executableOf: product.executableOf,
    inspect: yield* appInspector(product),
    record: versionRecord(product, RECORD_FILE),
  };

  return stored;
});
