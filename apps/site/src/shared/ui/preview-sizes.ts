import breakpoints from '@studio/ui/styles/breakpoints.module.css';

/**
 * Where a preview image is laid out: a gallery card, a group member in the detail grid, or the result page's figure,
 * which is capped by the image's native width and height.
 */
export type PreviewLayout = { readonly height: number; readonly variant: 'result'; readonly width: number } | { readonly variant: 'detail' } | { readonly variant: 'gallery' };

/**
 * The `sizes` of the layouts whose columns do not depend on the image: gallery cards and group members, matching the
 * card widths of the gallery grid and the column widths of the group grid at each named breakpoint.
 */
const COLUMN_SIZES = {
  detail: `auto, ${breakpoints.tablet} calc(100vw - 44px), ${breakpoints.laptop} calc((100vw - 300px) / 2), 500px`,
  gallery: `auto, ${breakpoints.phone} calc(100vw - 46px), ${breakpoints.tablet} calc(50vw - 29px), ${breakpoints['small-desktop']} calc(50vw - 160px), ${breakpoints['wide-desktop']} 310px, calc(33vw - 120px)`,
};

/**
 * The size of a result preview at desktop widths: the content column next to a navigation rail of the given width,
 * capped by 75% of the viewport height at the image's aspect ratio and by its native width.
 */
const desktopResultSize = (rail: number, width: number, aspect: number) => {
  return `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * aspect).toFixed(3)}vh, ${width}px)`;
};

/**
 * The `sizes` of a result preview: it fills the content column, capped by the viewport height at the image's aspect
 * ratio and by its native width, on tablets and phones, beside the compact rail up to laptops and beside the full rail.
 */
const resultSizes = (width: number, height: number) => {
  const aspect = width / height;
  const phone = `min(calc(100vw - 70px), ${(65 * aspect).toFixed(3)}vh, ${width}px)`;

  return `${breakpoints.tablet} ${phone}, ${breakpoints.laptop} ${desktopResultSize(195, width, aspect)}, ${desktopResultSize(224, width, aspect)}`;
};

/**
 * The responsive `sizes` attribute of a preview in a layout. Its media conditions are the named breakpoints of
 * `breakpoints.module.css`, the ones the layouts' stylesheets adapt at, because CSS custom properties cannot be used
 * in media conditions; its lengths restate the column widths those stylesheets give the image.
 */
export const previewSizes = (layout: PreviewLayout) => {
  if (layout.variant === 'result') {
    return resultSizes(layout.width, layout.height);
  }

  return COLUMN_SIZES[layout.variant];
};
