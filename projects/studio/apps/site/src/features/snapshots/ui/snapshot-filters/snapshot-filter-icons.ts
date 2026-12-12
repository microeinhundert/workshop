import { LookupTable } from '@microeinhundert/effect-kit';
import { AspectRatioIcon, CameraIcon, CrosshairIcon, ExpandIcon, EyeOffIcon, GlobeIcon, LensIcon, LicenceIcon, MapPinIcon, OrientationIcon, SearchIcon, ShieldCheckIcon, SnapshotsIcon, SunIcon } from '@microeinhundert/studio-icons';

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
