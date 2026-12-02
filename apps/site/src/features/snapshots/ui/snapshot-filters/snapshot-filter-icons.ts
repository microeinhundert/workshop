import { LookupTable } from '@microeinhundert/effect-kit';
import { AspectRatioIcon } from '@microeinhundert/studio-icons/shared/ui/aspect-ratio.ts';
import { CameraIcon } from '@microeinhundert/studio-icons/shared/ui/camera.ts';
import { CrosshairIcon } from '@microeinhundert/studio-icons/shared/ui/crosshair.ts';
import { ExpandIcon } from '@microeinhundert/studio-icons/shared/ui/expand.ts';
import { EyeOffIcon } from '@microeinhundert/studio-icons/shared/ui/eye-off.ts';
import { GlobeIcon } from '@microeinhundert/studio-icons/shared/ui/globe.ts';
import { LensIcon } from '@microeinhundert/studio-icons/shared/ui/lens.ts';
import { LicenceIcon } from '@microeinhundert/studio-icons/shared/ui/licence.ts';
import { MapPinIcon } from '@microeinhundert/studio-icons/shared/ui/map-pin.ts';
import { OrientationIcon } from '@microeinhundert/studio-icons/shared/ui/orientation.ts';
import { SearchIcon } from '@microeinhundert/studio-icons/shared/ui/search.ts';
import { ShieldCheckIcon } from '@microeinhundert/studio-icons/shared/ui/shield-check.ts';
import { SnapshotsIcon } from '@microeinhundert/studio-icons/shared/ui/snapshots.ts';
import { SunIcon } from '@microeinhundert/studio-icons/shared/ui/sun.ts';

import type { SnapshotFilterName } from '#src/shared/model/snapshot-query.ts';

/**
 * The icon in front of each filter's control, by the filter's name: what the filter is about, at a glance.
 */
export const SNAPSHOT_FILTER_ICONS = LookupTable.make<SnapshotFilterName, typeof SearchIcon>({
  aspect: AspectRatioIcon,
  authenticity: ShieldCheckIcon,
  camera: CameraIcon,
  cameraModel: LensIcon,
  country: GlobeIcon,
  licenceMode: LicenceIcon,
  locationEvidence: CrosshairIcon,
  minMegapixels: ExpandIcon,
  orientation: OrientationIcon,
  place: MapPinIcon,
  scene: SnapshotsIcon,
  setting: SunIcon,
  settingMode: EyeOffIcon,
  text: SearchIcon,
});
