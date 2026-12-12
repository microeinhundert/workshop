import { LookupTable } from '@microeinhundert/effect-kit';
import { ArchiveIcon, OpenCircleIcon, PhotoFrameIcon } from '@microeinhundert/studio-icons';
import type { SnapshotProviderName } from '@microeinhundert/studio-image-search';

/**
 * The glyph in front of each provider's name on a snapshot's source badge: a generic mark of the kind of site it is,
 * never the provider's own logo.
 */
export const SNAPSHOT_SOURCE_ICONS = LookupTable.make<SnapshotProviderName, typeof ArchiveIcon>({
  commons: ArchiveIcon,
  flickr: PhotoFrameIcon,
  openverse: OpenCircleIcon,
});
