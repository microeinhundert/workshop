import { measureProviderCall } from '@studio/shared/lib/call-metrics.ts';

import type { KeyVerifier } from '#src/features/connections/model/key-verification.ts';

/**
 * The image provider's key check, measured on the provider metrics.
 */
export const measuredKeyVerifier = (verifier: KeyVerifier): KeyVerifier => {
  return {
    verify: (key) => {
      return measureProviderCall('verify', verifier.verify(key));
    },
  };
};
