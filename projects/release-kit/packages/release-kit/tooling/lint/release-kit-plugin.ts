import { RELEASE_KIT_PLUGIN } from './release-kit-rules.ts';

/**
 * release-kit's own lint plugin, the module Oxlint loads (`release-kit/hexagonal-architecture` and
 * `release-kit/only-lane-deployment-writes-statuses`, `release-kit-rules.ts`).
 */
export default RELEASE_KIT_PLUGIN.plugin;
