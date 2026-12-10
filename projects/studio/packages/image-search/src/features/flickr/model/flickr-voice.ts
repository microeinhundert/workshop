import { providerFailure, type ProviderVoice } from '#src/shared/lib/provider-answers.ts';
import type { SnapshotProviderFailureReason } from '#src/shared/model/snapshot-failures.ts';

/**
 * Who the Flickr failures are reported for.
 */
export const FLICKR: ProviderVoice = {
  label: 'Flickr',
  provider: 'flickr',
};

/**
 * The failure of a Flickr answer of one kind, with its message and, when there is one, the cause it keeps for the
 * server.
 */
export const flickrFailure = (reason: SnapshotProviderFailureReason, message: string, cause?: unknown) => {
  return providerFailure(FLICKR, {
    cause,
    message,
    reason,
  });
};
