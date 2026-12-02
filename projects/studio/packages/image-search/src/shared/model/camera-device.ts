import { Function, Option } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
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
 * The device a file's own EXIF `Make` and `Model` name: a phone for a known phone maker, a camera for any other
 * make, and unknown without a make.
 */
export const deviceCamera = (make: Option.Option<string>, model: Option.Option<string>): SnapshotCamera => {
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
