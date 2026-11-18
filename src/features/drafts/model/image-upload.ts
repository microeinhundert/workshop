import { Result } from 'effect';

import { imageDimensions, requireImageDimensions, requireImageFormat } from '@/features/drafts/model/image-guards';

export { imageDimensions } from '@/features/drafts/model/image-guards';

interface ImageUploadInput {
  readonly data: Uint8Array;
  readonly mime: string;
  readonly role: string;
}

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
  static make(input: ImageUploadInput) {
    return Result.gen(function* () {
      yield* requireImageFormat(input.role, input.mime);
      const [width, height] = yield* imageDimensions(input.data, input.mime);
      yield* requireImageDimensions(width, height);

      return new ImageUpload(input, width, height);
    });
  }

  /**
   * Metadata the draft stores for this image once it is saved under the given id.
   */
  reference(id: string) {
    return {
      height: this.height,
      id,
      mime: this.mime,
      size_bytes: this.data.length,
      width: this.width,
    };
  }
}
