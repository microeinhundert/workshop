import type { Handle } from 'remix/component';

import { referenceLabel, type ResultReference } from '#src/features/results/model/result-references.ts';
import { REFERENCE_CHIP_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/reference-chip/reference-chip.module.css';

/**
 * Props of {@link ReferenceChip}: the reference image a text cites.
 */
interface ReferenceChipProps {
  readonly reference: ResultReference;
}

/**
 * A reference cited in running text, drawn inline as a small pill of its thumbnail and short label, which keeps the
 * tag it stands for as its title.
 */
export const ReferenceChip = (handle: Handle<ReferenceChipProps>) => {
  return () => {
    const { reference } = handle.props;

    return (
      <span class={styles.chip} data-tag={reference.tag} title={reference.tag}>
        <span class={styles.thumbnail}>
          <PreviewImage alt="" class={styles.picture} sizes={REFERENCE_CHIP_SIZES} src={reference.previewUrl} view="tile" whenUnavailable="blank" />
        </span>
        <span class={styles.label}>{referenceLabel(reference)}</span>
      </span>
    );
  };
};
