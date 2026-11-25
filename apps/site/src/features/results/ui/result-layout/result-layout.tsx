import { Array, Option } from 'effect';
import type { Handle } from 'remix/component';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { type LayoutMark, layoutMarks, type NumberedLayoutRow, numberedRows } from '#src/features/results/model/layout-marks.ts';
import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.tsx';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.tsx';
import { LAYOUT_OVERVIEW_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/result-layout/result-layout.module.css';

/**
 * Props of the overview's marks: the box they draw.
 */
interface ResultLayoutMarkProps {
  readonly mark: LayoutMark;
}

/**
 * The outline of one box on the overview, in its row's tone.
 */
export const ResultLayoutMarkBox = (handle: Handle<ResultLayoutMarkProps>) => {
  return () => {
    const { marker, rect, tone } = handle.props.mark;

    return <rect class={styles.box} data-tone={tone} height={rect.height} rx={marker.radius / 2} width={rect.width} x={rect.x} y={rect.y} />;
  };
};

/**
 * The number of one box on the overview, in a marker of its row's tone near its top-left corner.
 */
export const ResultLayoutMarkNumber = (handle: Handle<ResultLayoutMarkProps>) => {
  return () => {
    const { marker, number, tone } = handle.props.mark;

    return (
      <g data-tone={tone}>
        <circle class={styles.marker} cx={marker.cx} cy={marker.cy} r={marker.radius} />
        <text class={styles.number} dominant-baseline="central" font-size={marker.radius * 1.15} text-anchor="middle" x={marker.cx} y={marker.cy}>
          {number}
        </text>
      </g>
    );
  };
};

/**
 * Props of {@link ResultLayoutOverview}: the details with the layout and the image's dimensions, and the image's
 * preview.
 */
interface ResultLayoutOverviewProps {
  readonly details: CitationDetails;
  readonly image: string;
}

/**
 * The generated image with every box of the layout drawn where it landed, numbered like the rows below; the numbers
 * are drawn above every outline so none is hidden. The boxes are decorative, since each row names its element.
 */
export const ResultLayoutOverview = (handle: Handle<ResultLayoutOverviewProps>) => {
  return () => {
    const { details, image } = handle.props;
    const marks = layoutMarks(details.layout, details);

    return (
      <figure class={styles.overview}>
        <PreviewImage alt="" class={styles.picture} fallback="labelled" sizes={LAYOUT_OVERVIEW_SIZES} src={image} view="detail" />
        <svg aria-hidden="true" class={styles.marks} viewBox={`0 0 ${details.width} ${details.height}`}>
          {Array.map(marks, (mark) => {
            return <ResultLayoutMarkBox key={mark.id} mark={mark} />;
          })}
          {Array.map(marks, (mark) => {
            return <ResultLayoutMarkNumber key={mark.id} mark={mark} />;
          })}
        </svg>
      </figure>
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
 * Where a row takes its element from: the cited reference as a chip, or its tag as text; nothing for a new element.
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
      <p class={styles.source}>
        <span class={styles.term}>From</span> {source}
      </p>
    );
  };
};

/**
 * Props of {@link ResultLayoutBox}: the numbered row, and the details whose references and rows its description may
 * cite.
 */
interface ResultLayoutBoxProps {
  readonly details: CitationDetails;
  readonly numbered: NumberedLayoutRow;
}

/**
 * One layout row: its number in its tone beside its id, its description with its citations as chips and, for an
 * element taken from an image, its source; a row that removes an element says so.
 */
export const ResultLayoutBox = (handle: Handle<ResultLayoutBoxProps>) => {
  return () => {
    const { details, numbered } = handle.props;
    const { number, row, tone } = numbered;

    return (
      <li class={styles.row} data-tone={tone} id={layoutRowAnchor(row.id)}>
        <span aria-hidden="true" class={styles.badge}>
          {number}
        </span>
        <div class={styles.details}>
          <p class={styles.id}>
            {row.id}
            {row.tgtBbox === null && <span class={styles.removed}>Removed</span>}
          </p>
          <p class={styles.description}>
            <CitedText details={details} text={row.desc} />
          </p>
          <ResultLayoutSource references={details.references} row={row} />
        </div>
      </li>
    );
  };
};

/**
 * Props of {@link ResultLayout}: the details with the layout rows of the prompt, the reference images they may cite
 * and the dimensions of the image they place elements in, and that image's preview.
 */
interface ResultLayoutProps {
  readonly details: CitationDetails;
  readonly image: string;
}

/**
 * The bounding boxes the prompt placed elements with: the image with every box drawn on it, then one numbered row per
 * box; nothing when the prompt carries no layout.
 */
export const ResultLayout = (handle: Handle<ResultLayoutProps>) => {
  return () => {
    const { details, image } = handle.props;

    if (!Array.isReadonlyArrayNonEmpty(details.layout)) {
      return null;
    }

    return (
      <section aria-labelledby="layout-title" class={styles.layout}>
        <h3 class={styles.heading} id="layout-title">
          Layout
        </h3>
        <ResultLayoutOverview details={details} image={image} />
        <ol class={styles.rows}>
          {Array.map(numberedRows(details.layout), (numbered) => {
            return <ResultLayoutBox details={details} key={numbered.row.id} numbered={numbered} />;
          })}
        </ol>
      </section>
    );
  };
};
