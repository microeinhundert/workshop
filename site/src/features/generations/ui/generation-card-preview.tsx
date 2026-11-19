import type { Handle } from 'remix/component';

import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GenerationCardPreviewImage } from '@/features/generations/ui/generation-card-preview-image';

import styles from '@/features/generations/ui/generation-card-preview.module.css';

/**
 * The card's preview with the image count of a group, linking to the composition when the card has a view page.
 */
export const GenerationCardPreview = (handle: Handle<{ readonly card: typeof GenerationCardSchema.Type }>) => {
  return () => {
    const { card } = handle.props;

    const preview = (
      <>
        <GenerationCardPreviewImage card={card} />
        {card.kind === 'bulk' && <span class={styles.count}>{card.count} images</span>}
      </>
    );

    if (card.view_url === undefined) {
      return <div class={styles.preview}>{preview}</div>;
    }

    return (
      <a aria-label="View composition" class={styles.preview} data-rmx-prefetch="intent" href={card.view_url}>
        {preview}
      </a>
    );
  };
};
