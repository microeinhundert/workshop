import { Function, Option, String } from 'effect';

import { fileMetadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import { optionalField } from '#src/features/commons/model/optional-field.ts';
import type { CameraKind, SnapshotCamera } from '#src/shared/model/camera.ts';

/**
 * Makers whose devices are phones.
 */
const PHONE_MAKERS = /\b(?:apple|google|xiaomi|huawei|oneplus|oppo|vivo|motorola|nokia|fairphone|honor|realme)\b/iu;

/**
 * Samsung, which makes phones and, by their model codes, cameras.
 */
const SAMSUNG = /\bsamsung\b/iu;

/**
 * Samsung's cameras (`NX1`, `EK-GC200`).
 */
const SAMSUNG_CAMERA_MODELS = /^(?:nx|ek-g)/iu;

/**
 * Sony, which makes cameras and phones.
 */
const SONY = /\bsony\b/iu;

/**
 * Sony's phones, which carry the Xperia name or a phone model code, unlike its cameras (`ILCE-7M3`, `DSC-RX100`).
 */
const SONY_PHONE_MODELS = /^(?:xperia|xq-|so-\d|sov\d|sgp|[a-z]\d{4}$)/iu;

/**
 * Whether the make and model name a phone.
 */
const isPhone = (make: string, model: string) => {
  if (SAMSUNG.test(make)) {
    return !SAMSUNG_CAMERA_MODELS.test(model);
  }

  if (SONY.test(make)) {
    return SONY_PHONE_MODELS.test(model);
  }

  return PHONE_MAKERS.test(make);
};

/**
 * The kind of a device by its EXIF make and model: a phone for a known phone maker, a camera for any other make.
 */
const kindOf = (make: string, model: string): CameraKind => {
  if (isPhone(make, model)) {
    return 'phone';
  }

  return 'camera';
};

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
  const make = exifText(info, 'Make');
  const model = exifText(info, 'Model');

  return {
    kind: Option.match(make, {
      onNone: Function.constant<CameraKind>('unknown'),
      onSome: (name) => {
        return kindOf(name, Option.getOrElse(model, Function.constant('')));
      },
    }),
    ...optionalField('make', make),
    ...optionalField('model', model),
  };
};
