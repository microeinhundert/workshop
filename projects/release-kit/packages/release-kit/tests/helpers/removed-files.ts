import { Effect } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { checkoutFirst } from '#tests/helpers/files-run.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { PERSON_CONFIG } from '#tests/helpers/person-files.ts';
import { checkoutVersion, GADGETS_CONFIG, WIDGETS_CONFIG } from '#tests/helpers/release-scenario.ts';
import { attachStep, besideNpm, type SharedPlace } from '#tests/helpers/shared-release.ts';

/**
 * The commit that removes a target of `@acme/widgets` from the configuration, its version unchanged.
 */
const REMOVAL_COMMIT = 'c0ffee0000000000000000000000000000000009';

/**
 * `@acme/widgets` on npm alone, its `files` target removed.
 */
export const NPM_LEFT: ReleaseConfigInput = {
  ...besideNpm(PERSON_CONFIG),
  targets: WIDGETS_CONFIG.targets,
};

/**
 * The widgets Project once `@acme/widgets` left it: it releases `@acme/gadgets` alone.
 */
export const WIDGETS_REMOVED: ReleaseConfigInput = {
  ...NPM_LEFT,
  targets: GADGETS_CONFIG.targets,
};

/**
 * Checks out the commit that changed the configuration.
 */
const checkoutRemoval = ({ configFile, version, world }: SharedPlace) => {
  return checkoutVersion(world, configFile, {
    commit: REMOVAL_COMMIT,
    version,
  });
};

/**
 * A person attaches the archive of 1.3.0 from the checkout of its tag, which is the place itself; then the commit that
 * changed the configuration is checked out again.
 */
export const attachAtTag = Effect.fnUntraced(function* (place: SharedPlace, changed: SharedPlace) {
  yield* checkoutFirst(place.world, place.configFile);
  yield* attachStep(place);
  yield* checkoutRemoval(changed);
});

/**
 * A repository after the commit that changed its configuration to the given one, at the same version of
 * `@acme/widgets`.
 */
export const reconfigured = Effect.fnUntraced(function* (place: SharedPlace, config: ReleaseConfigInput) {
  const configFile = yield* filesRepository(place.version, config);

  const changed: SharedPlace = {
    ...place,
    configFile,
  };

  yield* checkoutRemoval(changed);

  return changed;
});
