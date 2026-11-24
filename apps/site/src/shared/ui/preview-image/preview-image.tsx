import { ThinkingAura } from '@studio/ui/components/thinking-aura/thinking-aura.tsx';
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
 * pause, while nothing is drawn, and once the retries are spent reads "Preview unavailable" over a red thinking aura or draws nothing, as its
 * props ask.
 */
export const PreviewImage = (handle: Handle<PreviewImageProps>) => {
  const { failed, markFailed, retrying } = useLoadFailure(handle);

  return () => {
    const { props } = handle;

    if (failed() && props.whenUnavailable === 'labelled') {
      return (
        <span class={styles.unavailable}>
          <ThinkingAura tone="failed" />
          <span class={styles.label}>Preview unavailable</span>
        </span>
      );
    }

    if (failed() || retrying()) {
      return null;
    }

    return <img alt={props.alt} class={props.class} decoding="async" draggable={false} loading="lazy" mix={markFailed} sizes={props.sizes} src={props.src} srcset={previewSourceSet(props.src, props.view)} />;
  };
};
