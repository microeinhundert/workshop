import { Option, type Schema } from 'effect';
import type { ToMatchScreenshotOptions } from 'vitest/node';

import { pictureDifference } from '#src/shared/model/picture-difference.ts';

declare module 'vitest/browser' {
  /**
   * The comparisons a project may name.
   */
  interface ScreenshotComparatorRegistry {
    'steady-pixels': Schema.JsonObject;
  }
}

/**
 * The size of a picture in words.
 */
const sizeOf = ({ height, width }: { readonly height: number; readonly width: number }) => {
  return `${width} by ${height}`;
};

/**
 * Compares two pictures pixel by pixel, and lets nothing pass but the browser's own rounding.
 */
export const steadyPixels: ToMatchScreenshotOptions['comparators']['steady-pixels'] = (reference, actual) => {
  const kept = sizeOf(reference.metadata);
  const drawn = sizeOf(actual.metadata);

  if (kept !== drawn) {
    return {
      diff: null,
      message: `The picture is ${drawn} pixels, and the one kept is ${kept}.`,
      pass: false,
    };
  }

  return Option.match(pictureDifference(reference.data, actual.data), {
    onNone: () => {
      return {
        diff: null,
        message: null,
        pass: true,
      };
    },
    onSome: ({ message, painted }) => {
      return {
        diff: painted,
        message,
        pass: false,
      };
    },
  });
};
