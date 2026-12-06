import type { Html } from '@effect/ui/html';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';

import { scopedId } from '#src/features/results/model/details-scope.ts';
import { layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { layoutTone, type NumberedLayoutRow } from '#src/features/results/model/layout-marks.ts';

import styles from '#src/features/results/ui/layout-chip/layout-chip.module.css';

/**
 * Props of {@link LayoutChip}: the numbered row a text cites, and the scope of the layout section that lists it, if
 * the section stands in one.
 */
export interface LayoutChipProps {
  readonly numbered: NumberedLayoutRow;
  readonly scope: string | undefined;
}

/**
 * Options of {@link LayoutChip}.
 */
export interface LayoutChipOptions {
  /**
   * The props of the chip.
   */
  readonly props: LayoutChipProps;
}

/**
 * A layout row cited in running text, drawn inline as a small pill of its number on a pin in its box's hue and its
 * id, which links to the row in the layout section.
 */
export const LayoutChip = <Msg>(h: Html.H<Msg>, options: LayoutChipOptions) => {
  const { numbered, scope } = options.props;

  const { number, row } = numbered;

  return Chip(h, {
    element: h.a
      .attrs({
        'data-box': row.id,
        href: `#${scopedId(scope, layoutRowAnchor(row.id))}`,
      })
      .class(styles.id),
    leading: [
      h.span
        .attr('aria-hidden', 'true')
        .class(styles.number)
        .style(layoutTone(number))
        .children(h.span.class(styles.digit).children(`${number}`)),
    ],
    props: {
      label: row.id,
      size: 'inline',
      tone: 'field',
    },
  });
};
