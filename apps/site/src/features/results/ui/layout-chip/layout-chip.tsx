import type { Handle } from 'remix/component';

import { layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import type { NumberedLayoutRow } from '#src/features/results/model/layout-marks.ts';

import styles from '#src/features/results/ui/layout-chip/layout-chip.module.css';

/**
 * A layout row cited in running text, drawn inline as a small pill of its number in its tone and its id, which links
 * to the row in the layout section.
 */
export const LayoutChip = (
  handle: Handle<{
    readonly numbered: NumberedLayoutRow;
  }>,
) => {
  return () => {
    const { number, row, tone } = handle.props.numbered;

    return (
      <a class={styles.chip} data-box={row.id} data-tone={tone} href={`#${layoutRowAnchor(row.id)}`}>
        <span aria-hidden="true" class={styles.number}>
          {number}
        </span>
        <span class={styles.label}>{row.id}</span>
      </a>
    );
  };
};
