import { Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { groupImageCount } from '#src/features/generations/model/gallery-display.ts';
import type { GenerationCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/generations/ui/generation-card-preview/generation-card-preview.module.css';

/**
 * The card's preview with the image count of a group, linking to the composition when the card has a view page.
 */
export const GenerationCardPreview = (
  handle: Handle<{
    readonly card: typeof GenerationCardSchema.Type;
  }>,
) => {
  return () => {
    const { card } = handle.props;

    const preview = (
      <>
        <PreviewImage alt="Generated person composition" placeholder={card.status} src={card.imageUrl} variant="gallery" />
        {Option.match(groupImageCount(card), {
          onNone: Function.constNull,
          onSome: (count) => {
            return <span class={styles.count}>{count}</span>;
          },
        })}
      </>
    );

    if (card.viewUrl === undefined) {
      return <div class={styles.preview}>{preview}</div>;
    }

    return (
      <a aria-label="View composition" class={styles.preview} data-rmx-prefetch="intent" href={card.viewUrl}>
        {preview}
      </a>
    );
  };
};
