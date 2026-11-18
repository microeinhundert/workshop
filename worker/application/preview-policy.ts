import { Result } from 'effect';
export interface PreviewSpec {
  view: string;
  width: number;
  quality: number;
  key: string;
}
import {
  PREVIEW_WIDTHS,
  GALLERY_PREVIEW_WIDTHS,
  PREVIEW_VERSION,
} from '../shared/preview-images.ts';
import { ValidationError } from '../domain/errors.ts';

export function previewSpec(
  width: string | number | undefined,
  view = 'detail',
): Result.Result<PreviewSpec, ValidationError> {
  if (!['gallery', 'detail'].includes(view))
    return Result.fail(new ValidationError('Use gallery or detail preview'));
  const widths = view === 'gallery' ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;
  const value = width === undefined ? (view === 'gallery' ? 480 : 960) : Number(width);
  if (!widths.includes(value))
    return Result.fail(new ValidationError('Unsupported preview width'));
  return Result.succeed({
    width: value,
    view,
    quality: view === 'gallery' ? 78 : 84,
    key: `${PREVIEW_VERSION}/${view}-${value}`,
  });
}
