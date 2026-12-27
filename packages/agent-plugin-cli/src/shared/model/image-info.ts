/**
 * The image formats a file is read as.
 */
export type ImageFormat = 'jpeg' | 'png' | 'svg' | 'webp';

/**
 * A size in pixels (SVG user units).
 */
export interface Sides {
  readonly height: number;
  readonly width: number;
}

/**
 * What an image file holds: its format and its size in pixels (SVG user units).
 */
export interface ImageInfo extends Sides {
  readonly format: ImageFormat;
}

/**
 * Why an image is refused: a code and a sentence a person can act on.
 */
export interface ImageProblem {
  readonly code: string;
  readonly message: string;
}

/**
 * A problem of an image.
 */
export const imageProblem = (code: string, message: string): ImageProblem => {
  return {
    code,
    message,
  };
};
