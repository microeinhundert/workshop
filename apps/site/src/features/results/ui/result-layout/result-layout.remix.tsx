import { Array, Option, Struct } from 'effect';
import type { Handle } from 'remix/component';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { scopedId } from '#src/features/results/model/details-scope.ts';
import { boxPlacement, layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { type LayoutMark, layoutMarks, layoutTone, type NumberedLayoutRow, numberedRows } from '#src/features/results/model/layout-marks.ts';
import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.remix.tsx';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.remix.tsx';
import type { Dimensions } from '#src/shared/model/images.ts';
import { LAYOUT_OVERVIEW_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/result-layout/result-layout.module.css';

/**
 * Props of the overview's marks: the box they draw and the dimensions of the image it lands in.
 */
interface ResultLayoutMarkProps {
  readonly dimensions: Dimensions;
  readonly mark: LayoutMark;
}

/**
 * One box on the overview: a thin rounded outline in its hue over a faint tint of it.
 */
const ResultLayoutMarkBox = (handle: Handle<ResultLayoutMarkProps>) => {
  return () => {
    const { dimensions, mark } = handle.props;

    return <span class={styles.box} style={Struct.assign(layoutTone(mark.number), boxPlacement(mark.rect, dimensions))} />;
  };
};

/**
 * The number of one box on the overview, on a tag in the box's hue set into its top-left corner, or further along its
 * top edge when an earlier box's tag holds the corner.
 */
const ResultLayoutMarkNumber = (handle: Handle<ResultLayoutMarkProps>) => {
  return () => {
    const { dimensions, mark } = handle.props;
    const { left, top } = boxPlacement(mark.rect, dimensions);

    return (
      <span
        class={styles.tag}
        style={{
          ...layoutTone(mark.number),
          '--tag-shift': `${mark.shift}`,
          left,
          top,
        }}
      >
        {mark.number}
      </span>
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
 * are drawn above every box so none is hidden, and keep their size however wide the image is drawn. The boxes are
 * decorative, since each row names its element.
 */
const ResultLayoutOverview = (handle: Handle<ResultLayoutOverviewProps>) => {
  return () => {
    const { details, image } = handle.props;
    const marks = layoutMarks(details.layout, details);

    return (
      <figure class={styles.overview}>
        <PreviewImage alt="" class={styles.picture} fallback="labelled" sizes={LAYOUT_OVERVIEW_SIZES} src={image} view="detail" />
        <div
          aria-hidden="true"
          class={styles.marks}
          style={{
            aspectRatio: `${details.width} / ${details.height}`,
          }}
        >
          {Array.map(marks, (mark) => {
            return <ResultLayoutMarkBox dimensions={details} key={mark.id} mark={mark} />;
          })}
          {Array.map(marks, (mark) => {
            return <ResultLayoutMarkNumber dimensions={details} key={`${mark.id}-number`} mark={mark} />;
          })}
        </div>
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
const ResultLayoutSource = (handle: Handle<ResultLayoutSourceProps>) => {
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

    return <span class={styles.source}>From {source}</span>;
  };
};

/**
 * Props of {@link ResultLayoutBox}: the numbered row, the details whose references and rows its description may
 * cite, and the scope its section stands in, if any.
 */
interface ResultLayoutBoxProps {
  readonly details: CitationDetails;
  readonly numbered: NumberedLayoutRow;
  readonly scope?: string;
}

/**
 * One layout row: its number on a pin in the hue of its box and tag on the image, its description with its citations as chips, and
 * below it the row's id, the reference it takes its element from, or that it removes its element.
 */
const ResultLayoutBox = (handle: Handle<ResultLayoutBoxProps>) => {
  return () => {
    const { details, numbered, scope } = handle.props;
    const { number, row } = numbered;

    return (
      <li class={styles.row} id={scopedId(scope, layoutRowAnchor(row.id))}>
        <span aria-hidden="true" class={styles.pin} style={layoutTone(number)}>
          {number}
        </span>
        <div class={styles.details}>
          <p class={styles.description}>
            <CitedText details={details} text={row.desc} {...Struct.pick(handle.props, ['scope'])} />
          </p>
          <p class={styles.meta}>
            <span class={styles.id}>{row.id}</span>
            {row.tgtBbox === null && <span>Removed</span>}
            <ResultLayoutSource references={details.references} row={row} />
          </p>
        </div>
      </li>
    );
  };
};

/**
 * Props of {@link ResultLayout}: the details with the layout rows of the prompt, the reference images they may cite
 * and the dimensions of the image they place elements in, that image's preview, and the scope the section stands in,
 * if any.
 */
interface ResultLayoutProps {
  readonly details: CitationDetails;
  readonly image: string;
  readonly scope?: string;
}

/**
 * The bounding boxes the prompt placed elements with: the image with every box drawn on it, then one numbered row per
 * box; nothing when the prompt carries no layout.
 */
export const ResultLayout = (handle: Handle<ResultLayoutProps>) => {
  return () => {
    const { details, image, scope } = handle.props;
    const titleId = scopedId(scope, 'layout-title');

    if (!Array.isReadonlyArrayNonEmpty(details.layout)) {
      return null;
    }

    return (
      <section aria-labelledby={titleId} class={styles.layout}>
        <h3 class={styles.heading} id={titleId}>
          Layout
        </h3>
        <ResultLayoutOverview details={details} image={image} />
        <ol class={styles.rows}>
          {Array.map(numberedRows(details.layout), (numbered) => {
            return <ResultLayoutBox details={details} key={numbered.row.id} numbered={numbered} {...Struct.pick(handle.props, ['scope'])} />;
          })}
        </ol>
      </section>
    );
  };
};
