import { Result } from 'effect';
import {
  imageDimensions,
  requireImageFormat,
  requireImageDimensions,
} from './image-guards.ts';

export class ImageUpload {
  readonly role: string;
  readonly mime: string;
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
  private constructor(
    input: { role: string; mime: string; data: Uint8Array },
    width: number,
    height: number,
  ) {
    this.role = input.role;
    this.mime = input.mime;
    this.data = input.data;
    this.width = width;
    this.height = height;
  }
  static make(input: { role: string; mime: string; data: Uint8Array }) {
    return Result.gen(function* () {
      yield* requireImageFormat(input.role, input.mime);
      const [width, height] = yield* imageDimensions(input.data, input.mime);
      yield* requireImageDimensions(width, height);
      return new ImageUpload(input, width, height);
    });
  }
  reference(id: string) {
    return {
      id,
      mime: this.mime,
      width: this.width,
      height: this.height,
      size_bytes: this.data.length,
    };
  }
}
export { imageDimensions };
