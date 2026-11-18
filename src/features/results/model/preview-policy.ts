import { Result } from 'effect';

export interface PreviewSpec {
  key: string;
  quality: number;
  view: string;
  width: number;
}

import { GALLERY_PREVIEW_WIDTHS, PREVIEW_VERSION, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';
import { ValidationError } from '@/shared/model/domain-errors';

export function previewSpec(width: number | string | undefined, view = 'detail'): Result.Result<PreviewSpec, ValidationError> {
  if (!['detail', 'gallery'].includes(view)) {
    return Result.fail(new ValidationError('Use gallery or detail preview'));
  }
  const widths = view === 'gallery' ? GALLERY_PREVIEW_WIDTHS : PREVIEW_WIDTHS;
  const value = width === undefined ? (view === 'gallery' ? 480 : 960) : Number(width);
  if (!widths.includes(value)) {
    return Result.fail(new ValidationError('Unsupported preview width'));
  }
  return Result.succeed({
    key: `${PREVIEW_VERSION}/${view}-${value}`,
    quality: view === 'gallery' ? 78 : 84,
    view,
    width: value,
  });
}
