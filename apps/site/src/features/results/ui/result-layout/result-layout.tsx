import { Array, Option } from 'effect';
import type { Handle } from 'remix/component';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { boxLabel, boxRect } from '#src/features/results/model/layout-boxes.ts';
import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';
import { CitedText } from '#src/features/results/ui/cited-text.tsx';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.tsx';
import type { Dimensions } from '#src/shared/model/images.ts';

import styles from '#src/features/results/ui/result-layout/result-layout.module.css';

/**
 * Props of {@link ResultLayoutFrame}: the box to mark, if the row has one, and the dimensions of the image it lands in.
 */
interface ResultLayoutFrameProps {
  readonly box: BoundingBox | null;
  readonly dimensions: Dimensions;
}

/**
 * A small frame of the image's aspect ratio with the target box marked where it lands in the image; empty for a row
 * that removes an element.
 */
export const ResultLayoutFrame = (handle: Handle<ResultLayoutFrameProps>) => {
  return () => {
    const { box, dimensions } = handle.props;

    const marked = Option.map(Option.fromNullOr(box), (target) => {
      return boxRect(target, dimensions);
    });

    return (
      <svg aria-hidden="true" class={styles.frame} viewBox={`0 0 ${dimensions.width} ${dimensions.height}`}>
        <rect class={styles.canvas} height={dimensions.height} width={dimensions.width} x={0} y={0} />
        {Option.match(marked, {
          onNone: () => {
            return null;
          },
          onSome: (rect) => {
            return <rect class={styles.box} height={rect.height} width={rect.width} x={rect.x} y={rect.y} />;
          },
        })}
      </svg>
    );
  };
};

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
 * Props of {@link ResultLayoutBox}: the row, the reference images it may cite and the dimensions of the image.
 */
interface ResultLayoutBoxProps {
  readonly dimensions: Dimensions;
  readonly references: readonly ResultReference[];
  readonly row: PromptLayoutRow;
}

/**
 * One layout row: its frame beside its id, its description with its citations as chips, its target box and, for an
 * element taken from an image, its source.
 */
export const ResultLayoutBox = (handle: Handle<ResultLayoutBoxProps>) => {
  return () => {
    const { dimensions, references, row } = handle.props;

    return (
      <li class={styles.row}>
        <ResultLayoutFrame box={row.tgtBbox} dimensions={dimensions} />
        <div class={styles.details}>
          <p class={styles.id}>{row.id}</p>
          <p class={styles.description}>
            <CitedText references={references} text={row.desc} />
          </p>
          <dl class={styles.facts}>
            <div class={styles.fact}>
              <dt class={styles.term}>Target</dt>
              <dd class={styles.value}>{boxLabel(row.tgtBbox, 'Removed')}</dd>
            </div>
            <ResultLayoutSource references={references} row={row} />
          </dl>
        </div>
      </li>
    );
  };
};

/**
 * Props of {@link ResultLayout}: the layout rows of the prompt, the reference images they may cite and the
 * dimensions of the image they place elements in.
 */
interface ResultLayoutProps {
  readonly dimensions: Dimensions;
  readonly layout: readonly PromptLayoutRow[];
  readonly references: readonly ResultReference[];
}

/**
 * The bounding boxes the prompt placed elements with, one row each under their heading; nothing when the prompt
 * carries no layout.
 */
export const ResultLayout = (handle: Handle<ResultLayoutProps>) => {
  return () => {
    const { dimensions, layout, references } = handle.props;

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
            return <ResultLayoutBox dimensions={dimensions} key={row.id} references={references} row={row} />;
          })}
        </ul>
      </section>
    );
  };
};
