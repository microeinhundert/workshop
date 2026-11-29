import type { PreviewImageProps } from '#src/primitives/preview-image/preview-image-messages.ts';

/**
 * A tile's preview of a summer photo, with the fallback `fallback`.
 */
export const summer = (fallback: (typeof PreviewImageProps.Type)['fallback']): typeof PreviewImageProps.Type => {
  return {
    alt: 'Summer',
    class: 'tile',
    fallback,
    sizes: '50vw',
    src: '/previews/summer.webp',
    srcset: '/previews/summer-320.webp 320w, /previews/summer-640.webp 640w',
  };
};
