import { runPackBuild } from '@microeinhundert/bundle-freshness';

import { BUNDLE } from './bundle-config.ts';

/**
 * The package's build (`npm run build`): `vp pack` and the hashes of the bundled sources (`dist/sources.sha256`, which
 * tell the `pretest` step and the bundled-bin tests by content whether `dist/` is current), written into a folder of
 * their own that replaces `dist/` once both have passed, under the build lock (`runPackBuild` of
 * `@microeinhundert/bundle-freshness`).
 */
runPackBuild(import.meta.dirname, BUNDLE);
