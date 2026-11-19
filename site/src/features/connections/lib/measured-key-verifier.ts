import type { KeyVerifier } from '@/features/connections/model/key-verification';
import { measureProviderCall } from '@/shared/lib/observability';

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
