import { LookupTable } from '@microeinhundert/effect-kit';
import { ArchiveIcon } from '@microeinhundert/studio-icons/shared/ui/archive.ts';
import { OpenCircleIcon } from '@microeinhundert/studio-icons/shared/ui/open-circle.ts';
import { PhotoFrameIcon } from '@microeinhundert/studio-icons/shared/ui/photo-frame.ts';
import type { SnapshotProviderName } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';

/**
 * The glyph in front of each provider's name on a snapshot's source badge: a generic mark of the kind of site it is,
 * never the provider's own logo.
 */
export const SNAPSHOT_SOURCE_ICONS = LookupTable.make<SnapshotProviderName, typeof ArchiveIcon>({
  commons: ArchiveIcon,
  flickr: PhotoFrameIcon,
  openverse: OpenCircleIcon,
});
