import { Atom } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GALLERY_PREVIEW_SIZES, previewSourceSet } from '@/shared/lib/preview-images';
import { useState } from '@/shared/ui/component-atoms';
import { onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/generation-card-preview-image.module.css';

/**
 * The card's preview image, or a text fallback when the card has no image or it failed to load.
 */
export const GenerationCardPreviewImage = (handle: Handle<{ readonly card: typeof GenerationCardSchema.Type }>) => {
  const unavailable = useState(handle, false);

  const markUnavailable = onEvent(handle, 'error', () => {
    return Atom.set(unavailable.atom, true);
  });

  return () => {
    const { card } = handle.props;

    if (unavailable.read()) {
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
        mix={markUnavailable}
        sizes={GALLERY_PREVIEW_SIZES}
        src={card.image_url}
        srcset={previewSourceSet(card.image_url, 'gallery')}
      />
    );
  };
};
