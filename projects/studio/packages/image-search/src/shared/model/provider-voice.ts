import type { SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';

/**
 * Who a failure is reported for: the provider, and the name its messages use.
 */
export interface ProviderVoice {
  readonly label: string;
  readonly provider: SnapshotProviderName;
}

/**
 * Who the Commons failures are reported for.
 */
export const COMMONS: ProviderVoice = {
  label: 'Wikimedia Commons',
  provider: 'commons',
};

/**
 * Who the Flickr failures are reported for.
 */
export const FLICKR: ProviderVoice = {
  label: 'Flickr',
  provider: 'flickr',
};

/**
 * Who the Openverse failures are reported for.
 */
export const OPENVERSE: ProviderVoice = {
  label: 'Openverse',
  provider: 'openverse',
};
