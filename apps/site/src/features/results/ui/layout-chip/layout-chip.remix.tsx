import type { Handle } from 'remix/component';

import { scopedId } from '#src/features/results/model/details-scope.ts';
import { layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { layoutTone, type NumberedLayoutRow } from '#src/features/results/model/layout-marks.ts';

import styles from '#src/features/results/ui/layout-chip/layout-chip.module.css';

/**
 * Props of {@link LayoutChip}: the numbered row a text cites, and the scope of the layout section that lists it, if
 * the section stands in one.
 */
interface LayoutChipProps {
  readonly numbered: NumberedLayoutRow;
  readonly scope?: string;
}

/**
 * A layout row cited in running text, drawn inline as a small pill of its number on a pin in its box's hue and its id, which links
 * to the row in the layout section.
 */
export const LayoutChip = (handle: Handle<LayoutChipProps>) => {
  return () => {
    const { number, row } = handle.props.numbered;

    return (
      <a class={styles.chip} data-box={row.id} href={`#${scopedId(handle.props.scope, layoutRowAnchor(row.id))}`}>
        <span aria-hidden="true" class={styles.number} style={layoutTone(number)}>
          <span class={styles.digit}>{number}</span>
        </span>
        <span class={styles.label}>{row.id}</span>
      </a>
    );
  };
};
