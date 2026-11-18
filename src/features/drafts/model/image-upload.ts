import { Result } from 'effect';

import { imageDimensions, requireImageDimensions, requireImageFormat } from '@/features/drafts/model/image-guards';

export { imageDimensions } from '@/features/drafts/model/image-guards';

interface ImageUploadInput {
  data: Uint8Array;
  mime: string;
  role: string;
}

export class ImageUpload {
  readonly data: Uint8Array;
  readonly height: number;
  readonly mime: string;
  readonly role: string;
  readonly width: number;

  private constructor(input: ImageUploadInput, width: number, height: number) {
    this.data = input.data;
    this.height = height;
    this.mime = input.mime;
    this.role = input.role;
    this.width = width;
  }

  static make(input: ImageUploadInput) {
    return Result.gen(function* () {
      yield* requireImageFormat(input.role, input.mime);
      const [width, height] = yield* imageDimensions(input.data, input.mime);
      yield* requireImageDimensions(width, height);
      return new ImageUpload(input, width, height);
    });
  }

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
