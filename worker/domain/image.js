import {
  imageDimensions,
  requireImageFormat,
  requireImageDimensions,
} from './image-guards.js';

export class ImageUpload {
  constructor({ role, mime, data }) {
    requireImageFormat(role, mime);
    const [width, height] = imageDimensions(data, mime);
    requireImageDimensions(width, height);
    Object.assign(this, { role, mime, data, width, height });
  }
  reference(id) {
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
