import type { Html } from '@effect/ui/html';
import { PreviewImage } from '@studio/ui/primitives/preview-image/preview-image.ts';

import { referenceLabel, type ResultReference } from '#src/features/results/model/result-references.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { REFERENCE_CHIP_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/results/ui/reference-chip/reference-chip.module.css';

/**
 * Props of {@link ReferenceChip}: the reference image a text cites, and the key of its thumbnail, which names the
 * place the chip stands in among every preview of the details.
 */
export interface ReferenceChipProps {
  readonly key: string;
  readonly reference: ResultReference;
}

/**
 * Options of {@link ReferenceChip}: its `props`.
 */
export interface ReferenceChipOptions {
  readonly props: ReferenceChipProps;
}

/**
 * A reference cited in running text, drawn inline as a small pill of its thumbnail and short label, which keeps the
 * tag it stands for as its title.
 */
export const ReferenceChip = <Msg>(h: Html.H<Msg>, options: ReferenceChipOptions) => {
  const { key, reference } = options.props;

  return h.span
    .attrs({
      'data-tag': reference.tag,
      title: reference.tag,
    })
    .class(styles.chip)
    .children(
      h.span.class(styles.thumbnail).children(
        PreviewImage(h, {
          key: `chip-${key}`,
          props: {
            alt: '',
            class: styles.picture,
            fallback: 'icon',
            sizes: REFERENCE_CHIP_SIZES,
            src: reference.previewUrl,
            srcset: previewSourceSet(reference.previewUrl, 'tile'),
          },
        }),
      ),
      h.span.class(styles.label).children(referenceLabel(reference)),
    );
};
