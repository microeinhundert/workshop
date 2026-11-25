import { Array, Option } from 'effect';
import type { Handle } from 'remix/component';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { boxLabel, layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.tsx';
import { LayoutFrame } from '#src/features/results/ui/layout-frame/layout-frame.tsx';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.tsx';

import styles from '#src/features/results/ui/result-layout/result-layout.module.css';

/**
 * Props of {@link ResultLayoutSource}: the row whose source it names and the reference images its tag may cite.
 */
interface ResultLayoutSourceProps {
  readonly references: readonly ResultReference[];
  readonly row: PromptLayoutRow;
}

/**
 * Where a row takes its element from: the cited reference as a chip, or its tag as text, with the source box; nothing
 * for a new element.
 */
export const ResultLayoutSource = (handle: Handle<ResultLayoutSourceProps>) => {
  return () => {
    const { references, row } = handle.props;

    if (row.from === null) {
      return null;
    }

    const source = Option.match(citedReference(references, row.from), {
      onNone: () => {
        return row.from;
      },
      onSome: (reference) => {
        return <ReferenceChip reference={reference} />;
      },
    });

    return (
      <div class={styles.fact}>
        <dt class={styles.term}>Source</dt>
        <dd class={styles.value}>
          {source} {boxLabel(row.srcBbox, '')}
        </dd>
      </div>
    );
  };
};

/**
 * Props of {@link ResultLayoutBox}: the row, and the details whose references and rows its description may cite.
 */
interface ResultLayoutBoxProps {
  readonly details: CitationDetails;
  readonly row: PromptLayoutRow;
}

/**
 * One layout row: its frame beside its id, its description with its citations as chips, its target box and, for an
 * element taken from an image, its source.
 */
export const ResultLayoutBox = (handle: Handle<ResultLayoutBoxProps>) => {
  return () => {
    const { details, row } = handle.props;

    return (
      <li class={styles.row} id={layoutRowAnchor(row.id)}>
        <LayoutFrame box={row.tgtBbox} class={styles.frame} dimensions={details} />
        <div class={styles.details}>
          <p class={styles.id}>{row.id}</p>
          <p class={styles.description}>
            <CitedText details={details} text={row.desc} />
          </p>
          <dl class={styles.facts}>
            <div class={styles.fact}>
              <dt class={styles.term}>Target</dt>
              <dd class={styles.value}>{boxLabel(row.tgtBbox, 'Removed')}</dd>
            </div>
            <ResultLayoutSource references={details.references} row={row} />
          </dl>
        </div>
      </li>
    );
  };
};

/**
 * Props of {@link ResultLayout}: the details with the layout rows of the prompt, the reference images they may cite
 * and the dimensions of the image they place elements in.
 */
interface ResultLayoutProps {
  readonly details: CitationDetails;
}

/**
 * The bounding boxes the prompt placed elements with, one row each under their heading; nothing when the prompt
 * carries no layout.
 */
export const ResultLayout = (handle: Handle<ResultLayoutProps>) => {
  return () => {
    const { details } = handle.props;
    const { layout } = details;

    if (!Array.isReadonlyArrayNonEmpty(layout)) {
      return null;
    }

    return (
      <section aria-labelledby="layout-title" class={styles.layout}>
        <h3 class={styles.heading} id="layout-title">
          Layout
        </h3>
        <ul class={styles.rows}>
          {Array.map(layout, (row) => {
            return <ResultLayoutBox details={details} key={row.id} row={row} />;
          })}
        </ul>
      </section>
    );
  };
};
