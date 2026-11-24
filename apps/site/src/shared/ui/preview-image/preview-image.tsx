import { useLoadFailure } from '@studio/ui/lib/load-failure.ts';
import type { Handle } from 'remix/component';

import { previewSourceSet } from '#src/shared/lib/preview-images.ts';

import styles from '#src/shared/ui/preview-image/preview-image.module.css';

/**
 * Props of {@link PreviewImage}: the preview's address and text, the widths it is drawn at, the rendering it is
 * picked from (`tile` for tiles and covers, `detail` for the viewer), its class, and what it shows once it could
 * not be loaded (`labelled` for an image a person looks at, `blank` for a backdrop). It loads lazily, as it comes near
 * the screen.
 */
interface PreviewImageProps {
  readonly alt: string;
  readonly class: string;
  readonly sizes: string;
  readonly src: string;
  readonly view: 'detail' | 'tile';
  readonly whenUnavailable: 'blank' | 'labelled';
}

/**
 * A preview image picked from the renderings of its view. A preview that fails to load is tried again after a growing
 * pause, while nothing is drawn, and once the retries are spent reads "Preview unavailable" under a crossed-out picture or draws nothing, as its
 * props ask.
 */
export const PreviewImage = (handle: Handle<PreviewImageProps>) => {
  const { failed, markFailed, retrying } = useLoadFailure(handle);

  return () => {
    const { props } = handle;

    if (failed() && props.whenUnavailable === 'labelled') {
      return (
        <span class={styles.unavailable}>
          <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" viewBox="0 0 24 24">
            <rect height="15" rx="3" width="17" x="3.5" y="4.5" />
            <path d="m3.5 16 4.5-4.5 4 4 2.5-2.5 6 6" />
            <path d="M4 4 20 20" />
          </svg>
          Preview unavailable
        </span>
      );
    }

    if (failed() || retrying()) {
      return null;
    }

    return <img alt={props.alt} class={props.class} decoding="async" draggable={false} loading="lazy" mix={markFailed} sizes={props.sizes} src={props.src} srcset={previewSourceSet(props.src, props.view)} />;
  };
};
