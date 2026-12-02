import { Option, String } from 'effect';

import { fileMetadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import { deviceCamera } from '#src/shared/model/camera-device.ts';
import type { SnapshotCamera } from '#src/shared/model/camera.ts';

/**
 * A field of the file's own EXIF as text, when it holds any.
 */
const exifText = (info: CommonsImageInfo, name: string) => {
  return fileMetadataText(info, name).pipe(Option.map(String.trim), Option.filter(String.isNonEmpty));
};

/**
 * The device a file's own EXIF `Make` and `Model` name: a phone for a known phone maker, a camera for any other
 * make, and unknown without a make.
 */
export const commonsCamera = (info: CommonsImageInfo): SnapshotCamera => {
  return deviceCamera(exifText(info, 'Make'), exifText(info, 'Model'));
};
