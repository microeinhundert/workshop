import { Option, Record, Result } from 'effect';

import { GALLERY_PREVIEW_WIDTHS, PREVIEW_VERSION, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';
import { ValidationError } from '@/shared/model/domain-errors';

export interface PreviewSpec {
  key: string;
  quality: number;
  view: string;
  width: number;
}

interface ViewPolicy {
  defaultWidth: number;
  quality: number;
  widths: readonly number[];
}

/**
 * Supported widths, default width and JPEG quality of each preview view.
 */
const VIEW_POLICIES: Record.ReadonlyRecord<string, ViewPolicy> = {
  detail: { defaultWidth: 960, quality: 84, widths: PREVIEW_WIDTHS },
  gallery: { defaultWidth: 480, quality: 78, widths: GALLERY_PREVIEW_WIDTHS },
};

/**
 * The requested width as a number, or the view's default when none was given.
 */
const requestedWidth = (width: number | string | undefined, policy: ViewPolicy) => {
  if (width === undefined) {
    return policy.defaultWidth;
  }

  return Number(width);
};

/**
 * Validates a preview request against the widths each view supports.
 */
export const previewSpec = (width: number | string | undefined, view = 'detail'): Result.Result<PreviewSpec, ValidationError> => {
  const policy = Record.get(VIEW_POLICIES, view);

  if (Option.isNone(policy)) {
    return Result.fail(new ValidationError('Use gallery or detail preview'));
  }

  const value = requestedWidth(width, policy.value);

  if (!policy.value.widths.includes(value)) {
    return Result.fail(new ValidationError('Unsupported preview width'));
  }

  return Result.succeed({
    key: `${PREVIEW_VERSION}/${view}-${value}`,
    quality: policy.value.quality,
    view,
    width: value,
  });
};
