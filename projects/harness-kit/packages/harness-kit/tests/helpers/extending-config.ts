import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path, type Schema } from 'effect';

import { configPolicies } from '#src/features/config/lib/config-loading.ts';
import { STAND_IN_CONSTRUCTORS } from '#tests/helpers/stand-in-constructors.ts';

/**
 * The options of the central guard.
 */
export const CENTRAL_GUARD_OPTIONS = {
  deny: ['git push', 'kubectl apply'],
};

/**
 * The options of the central notice.
 */
export const CENTRAL_NOTICE_OPTIONS = {
  text: 'Use the central rules',
};

/**
 * The central configuration every case extends: a closed guard denying `git push` and `kubectl apply`, and an open
 * notice.
 */
const CENTRAL = {
  policies: [
    {
      id: 'guard',
      options: CENTRAL_GUARD_OPTIONS,
      use: 'deny-commands',
    },
    {
      id: 'notice',
      options: CENTRAL_NOTICE_OPTIONS,
      use: 'notice',
    },
  ],
};

/**
 * A repository configuration with the given entries that extends {@link CENTRAL} from another folder; returns its path.
 */
const extendingConfig = Effect.fn('extendingConfig')(function* (policies: readonly Schema.Json[], central: Schema.Json = CENTRAL) {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'central/harness.config.json': central,
    'repository/harness.config.json': {
      extend: '../central/harness.config.json',
      policies,
    },
  });

  return path.join(root, 'repository', 'harness.config.json');
});

/**
 * The Policies of a repository configuration with the given entries that extends {@link CENTRAL}.
 */
export const extending = Effect.fn('extending')(function* (policies: readonly Schema.Json[]) {
  const configFile = yield* extendingConfig(policies);

  return yield* configPolicies(STAND_IN_CONSTRUCTORS, configFile).pipe(Effect.orDie);
});

/**
 * The failure of a repository configuration with the given entries that extends {@link CENTRAL}.
 */
export const extendingFailure = Effect.fn('extendingFailure')(function* (policies: readonly Schema.Json[], central: Schema.Json = CENTRAL) {
  const configFile = yield* extendingConfig(policies, central);

  return yield* configPolicies(STAND_IN_CONSTRUCTORS, configFile).pipe(Effect.flip);
});
