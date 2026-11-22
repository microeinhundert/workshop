import { Function, Match } from 'effect';

import breakpoints from '@studio/ui/styles/breakpoints.module.css';

/**
 * Where a preview image is laid out: a gallery card, a group member in the detail grid, or the result page's figure,
 * which is capped by the image's native width and height.
 */
export type PreviewLayout =
  | {
      readonly height: number;
      readonly variant: 'result';
      readonly width: number;
    }
  | {
      readonly variant: 'detail';
    }
  | {
      readonly variant: 'gallery';
    };

/**
 * The `sizes` of the layouts whose columns do not depend on the image: gallery cards and group members, matching the
 * card widths of the gallery grid and the column widths of the group grid at each named breakpoint.
 */
const COLUMN_SIZES = {
  detail: `auto, ${breakpoints.tablet} calc(100vw - 70px), ${breakpoints['small-desktop']} calc((100vw - 330px) / 2), 420px`,
  gallery: `auto, ${breakpoints.phone} calc(100vw - 46px), ${breakpoints.tablet} calc(50vw - 29px), ${breakpoints['small-desktop']} calc(50vw - 160px), ${breakpoints['wide-desktop']} 310px, calc(33vw - 120px)`,
};

/**
 * Width the result page's side panel and its gap take from the content column beside the full rail: the
 * `--size-detail-aside` panel and the `--space-7` gap of `result-content.module.css`.
 */
const RESULT_ASIDE = 348;

/**
 * The size of a result preview at desktop widths: the content column next to a navigation rail of the given width,
 * less the side panel's width when the panel sits beside it, capped by 75% of the viewport height at the image's
 * aspect ratio and by its native width.
 */
const desktopResultSize = (
  rail: number,
  aside: number,
  image: {
    readonly aspect: number;
    readonly width: number;
  },
) => {
  return `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - ${62 + aside}px), ${(75 * image.aspect).toFixed(3)}vh, ${image.width}px)`;
};

/**
 * The `sizes` of a result preview: it fills the content column, capped by the viewport height at the image's aspect
 * ratio and by its native width; on tablets and phones, stacked above the side panel beside the compact rail up to
 * laptops, and beside both the full rail and the side panel above them.
 */
const resultSizes = (width: number, height: number) => {
  const image = {
    aspect: width / height,
    width,
  };

  const phone = `min(calc(100vw - 70px), ${(65 * image.aspect).toFixed(3)}vh, ${width}px)`;

  return `${breakpoints.tablet} ${phone}, ${breakpoints.laptop} ${desktopResultSize(195, 0, image)}, ${desktopResultSize(224, RESULT_ASIDE, image)}`;
};

/**
 * The responsive `sizes` attribute of a preview in a layout. Its media conditions are the named breakpoints of
 * `breakpoints.module.css`, the ones the layouts' stylesheets adapt at, because CSS custom properties cannot be used
 * in media conditions; its lengths restate the column widths those stylesheets give the image.
 */
export const previewSizes = (layout: PreviewLayout) => {
  return Match.value(layout).pipe(
    Match.discriminatorsExhaustive('variant')({
      detail: Function.constant(COLUMN_SIZES.detail),
      gallery: Function.constant(COLUMN_SIZES.gallery),
      result: ({ height, width }) => {
        return resultSizes(width, height);
      },
    }),
  );
};
