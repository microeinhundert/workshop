export const PREVIEW_WIDTHS = Object.freeze([320, 384, 480, 640, 768, 800, 960, 1120, 1280, 1536, 1600, 1792, 1920, 2048]);

export const GALLERY_PREVIEW_WIDTHS = Object.freeze(
  PREVIEW_WIDTHS.filter((width) => {
    return width <= 1280;
  }),
);

export const PREVIEW_VERSION = 'v1';

export const GALLERY_PREVIEW_SIZES = 'auto, (max-width: 480px) calc(100vw - 46px), (max-width: 760px) calc(50vw - 29px), (max-width: 1200px) calc(50vw - 160px), (min-width: 1600px) 310px, calc(33vw - 120px)';

const previewWidthsFor = (view: string) => {
  if (view === 'gallery') {
    return GALLERY_PREVIEW_WIDTHS;
  }
  return PREVIEW_WIDTHS;
};

/** Builds the URL of one preview rendition of an image. */
export const previewImageUrl = (base: string, width: number, view = 'detail') => {
  return `${base.split('?')[0]}?view=${view}&width=${width}`;
};

/** Builds a `srcset` listing every preview width offered for a view. */
export const previewSourceSet = (base: string, view = 'detail') => {
  return previewWidthsFor(view)
    .map((width) => {
      return `${previewImageUrl(base, width, view)} ${width}w`;
    })
    .join(', ');
};
