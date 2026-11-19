import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupImageCount } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { PreviewImage } from '@/shared/ui/preview-image';

import styles from '@/features/generations/ui/generation-card-preview.module.css';

/**
 * The card's preview with the image count of a group, linking to the composition when the card has a view page.
 */
export const GenerationCardPreview = (handle: Handle<{ readonly card: typeof GenerationCardSchema.Type }>) => {
  return () => {
    const { card } = handle.props;

    const preview = (
      <>
        <PreviewImage alt="Generated person composition" placeholder={card.status} src={card.image_url} variant="gallery" />
        {Option.match(groupImageCount(card), {
          onNone: Function.constNull,
          onSome: (count) => {
            return <span class={styles.count}>{count}</span>;
          },
        })}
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
