import type { Handle } from 'remix/component';

import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GALLERY_PREVIEW_SIZES, previewSourceSet } from '@/shared/lib/preview-images';
import { useLoadFailure } from '@/shared/ui/load-failure';

import styles from '@/features/generations/ui/generation-card-preview-image.module.css';

/**
 * The card's preview image, or a text fallback when the card has no image or it failed to load.
 */
export const GenerationCardPreviewImage = (handle: Handle<{ readonly card: typeof GenerationCardSchema.Type }>) => {
  const { failed, markFailed } = useLoadFailure(handle);

  return () => {
    const { card } = handle.props;

    if (failed()) {
      return <span class={styles.fallback}>Preview unavailable</span>;
    }

    if (card.image_url === undefined) {
      return <span class={styles.fallback}>{card.status}</span>;
    }

    return (
      <img
        alt="Generated person composition"
        class={styles.image}
        decoding="async"
        loading="lazy"
        mix={markFailed}
        sizes={GALLERY_PREVIEW_SIZES}
        src={card.image_url}
        srcset={previewSourceSet(card.image_url, 'gallery')}
      />
    );
  };
};
