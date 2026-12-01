import { Duration } from 'effect';

import type { ProviderVoice } from '#src/shared/lib/provider-answers.ts';

/**
 * Who Openverse failures are reported for.
 */
export const OPENVERSE: ProviderVoice = {
  label: 'Openverse',
  provider: 'openverse',
};

/**
 * The longest one Openverse request may take, from the token to decoding the answer.
 */
export const OPENVERSE_TIMEOUT = Duration.seconds(10);
