import { Array, Number, Option, Predicate, Record, Result } from 'effect';

import { DETAIL_PREVIEW_WIDTH, GALLERY_PREVIEW_WIDTH, GALLERY_PREVIEW_WIDTHS, PREVIEW_VERSION, PREVIEW_WIDTHS } from '@/shared/lib/preview-images';
import { ValidationError } from '@/shared/model/domain-errors';

export interface PreviewSpec {
  readonly key: string;
  readonly quality: number;
  readonly view: string;
  readonly width: number;
}

interface ViewPolicy {
  readonly defaultWidth: number;
  readonly quality: number;
  readonly widths: readonly number[];
}

/**
 * Supported widths, default width and JPEG quality of each preview view.
 */
const VIEW_POLICIES: Record.ReadonlyRecord<string, ViewPolicy> = {
  detail: { defaultWidth: DETAIL_PREVIEW_WIDTH, quality: 84, widths: PREVIEW_WIDTHS },
  gallery: { defaultWidth: GALLERY_PREVIEW_WIDTH, quality: 78, widths: GALLERY_PREVIEW_WIDTHS },
};

/**
 * The requested width as a number, or the view's default when none was given; absent when the text is no
 * number.
 */
const requestedWidth = (width: number | string | undefined, policy: ViewPolicy) => {
  if (Predicate.isUndefined(width)) {
    return Option.some(policy.defaultWidth);
  }

  if (Predicate.isNumber(width)) {
    return Option.some(width);
  }

  return Number.parse(width);
};

/**
 * Validates a preview request against the widths each view supports.
 */
export const previewSpec = (width: number | string | undefined, view = 'detail'): Result.Result<PreviewSpec, ValidationError> => {
  const policy = Record.get(VIEW_POLICIES, view);

  if (Option.isNone(policy)) {
    return Result.fail(ValidationError.make({ message: 'Use gallery or detail preview' }));
  }

  const value = Option.filter(requestedWidth(width, policy.value), (candidate) => {
    return Array.contains(policy.value.widths, candidate);
  });

  if (Option.isNone(value)) {
    return Result.fail(ValidationError.make({ message: 'Unsupported preview width' }));
  }

  return Result.succeed({
    key: `${PREVIEW_VERSION}/${view}-${value.value}`,
    quality: policy.value.quality,
    view,
    width: value.value,
  });
};
