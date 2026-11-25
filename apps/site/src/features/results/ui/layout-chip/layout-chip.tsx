import type { Handle } from 'remix/component';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { LayoutFrame } from '#src/features/results/ui/layout-frame/layout-frame.tsx';
import type { Dimensions } from '#src/shared/model/images.ts';

import styles from '#src/features/results/ui/layout-chip/layout-chip.module.css';

/**
 * Props of {@link LayoutChip}: the layout row a text cites and the dimensions of the image it places its element in.
 */
interface LayoutChipProps {
  readonly dimensions: Dimensions;
  readonly row: PromptLayoutRow;
}

/**
 * A layout row cited in running text, drawn inline as a small pill of a mini frame with its box and its id, which
 * links to the row in the layout section.
 */
export const LayoutChip = (handle: Handle<LayoutChipProps>) => {
  return () => {
    const { dimensions, row } = handle.props;

    return (
      <a class={styles.chip} data-box={row.id} href={`#${layoutRowAnchor(row.id)}`}>
        <LayoutFrame box={row.tgtBbox} class={styles.frame} dimensions={dimensions} />
        <span class={styles.label}>{row.id}</span>
      </a>
    );
  };
};
