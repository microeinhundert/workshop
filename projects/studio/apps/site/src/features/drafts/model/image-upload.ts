import { HashSet, Result } from 'effect';

import { requireImageRole } from '#src/features/drafts/model/image-role.ts';
import { requireImageSize } from '#src/features/drafts/model/image-size-limits.ts';
import type { ImageId } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Image formats Studio accepts for uploads.
 */
const IMAGE_MIME_TYPES = HashSet.make('image/jpeg', 'image/png');

/**
 * An uploaded image to validate: its bytes, its declared MIME type and the role it fills on the draft.
 */
interface ImageUploadInput {
  readonly data: Uint8Array;
  readonly mime: string;
  readonly role: string;
}

/**
 * Fails unless the MIME type is a supported image format.
 */
const requireImageMime = (mime: string): Result.Result<void, ValidationError> => {
  if (!HashSet.has(IMAGE_MIME_TYPES, mime)) {
    return Result.fail(
      ValidationError.make({
        message: 'Invalid image format',
      }),
    );
  }

  return Result.void;
};

/**
 * Checks that an upload's role and MIME type are both supported.
 */
const requireImageFormat = (role: string, mime: string) => {
  return Result.gen(function* () {
    yield* requireImageRole(role);
    yield* requireImageMime(mime);
  });
};

/**
 * An uploaded image whose role, format and dimensions are validated.
 */
export class ImageUpload {
  readonly data: Uint8Array;
  readonly height: number;
  readonly mime: string;
  readonly role: string;
  readonly width: number;

  /**
   * Stores validated input with its measured dimensions.
   */
  private constructor(input: ImageUploadInput, width: number, height: number) {
    this.data = input.data;
    this.height = height;
    this.mime = input.mime;
    this.role = input.role;
    this.width = width;
  }

  /**
   * Validates the upload's role, format and dimensions and builds the upload.
   */
  static requireImageUpload(input: ImageUploadInput) {
    return Result.gen(function* () {
      yield* requireImageFormat(input.role, input.mime);
      const [width, height] = yield* requireImageSize(input.data, input.mime);

      return new ImageUpload(input, width, height);
    });
  }

  /**
   * Metadata the draft stores for this image once it is saved under the given id.
   */
  reference(id: ImageId) {
    return {
      height: this.height,
      id,
      mime: this.mime,
      size: this.data.length,
      width: this.width,
    };
  }
}
