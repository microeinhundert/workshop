/** @typedef {{view:string,width:number,quality:number,key:string}} PreviewSpec */
import {
  PREVIEW_WIDTHS,
  GALLERY_PREVIEW_WIDTHS,
  PREVIEW_VERSION,
} from '../shared/preview-images.js';
import { ValidationError } from '../domain/errors.js';

export function previewSpec(width, view = 'detail') {
  if (!['gallery', 'detail'].includes(view))
    throw new ValidationError('Use gallery or detail preview');
  const widths = view === 'gallery' ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;
  const value = width === undefined ? (view === 'gallery' ? 480 : 960) : Number(width);
  if (!widths.includes(value)) throw new ValidationError('Unsupported preview width');
  return {
    width: value,
    view,
    quality: view === 'gallery' ? 78 : 84,
    key: `${PREVIEW_VERSION}/${view}-${value}`,
  };
}
