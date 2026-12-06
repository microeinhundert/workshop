import type { Html } from '@effect/ui/html';
import { PreviewImage } from '@microeinhundert/studio-ui/shared/ui/preview-image/preview-image.ts';
import { Array, Option, Predicate, Struct } from 'effect';

import type { SubmittedLayoutRow } from '#src/features/drafts/model/submitted-layout-row.ts';
import { scopedId } from '#src/features/results/model/details-scope.ts';
import { boxPlacement, layoutRowAnchor } from '#src/features/results/model/layout-boxes.ts';
import { type LayoutMark, layoutMarks, layoutTone, type NumberedLayoutRow, numberedRows } from '#src/features/results/model/layout-marks.ts';
import { citedReference, type ResultReference } from '#src/features/results/model/result-references.ts';
import { type CitationDetails, CitedText } from '#src/features/results/ui/cited-text.ts';
import { ReferenceChip } from '#src/features/results/ui/reference-chip/reference-chip.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import type { Dimensions } from '#src/shared/model/images.ts';
import { LAYOUT_OVERVIEW_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/results/ui/result-layout/result-layout.module.css';

/**
 * Props of {@link ResultLayout}: the details with the layout rows of the prompt, the reference images they may cite
 * and the dimensions of the image they place elements in, that image's preview, and the scope the section stands in,
 * if any.
 */
export interface ResultLayoutProps {
  readonly details: CitationDetails;
  readonly image: string;
  readonly scope: string | undefined;
}

/**
 * Props of the box and the number of one mark on the overview: the mark, and the dimensions of the image it is placed
 * on.
 */
interface ResultLayoutMarkProps {
  readonly dimensions: Dimensions;
  readonly mark: LayoutMark;
}

/**
 * Options of {@link ResultLayoutMarkBox} and {@link ResultLayoutMarkNumber}.
 */
interface ResultLayoutMarkOptions {
  /**
   * The props of the marks.
   */
  readonly props: ResultLayoutMarkProps;
}

/**
 * Props of {@link ResultLayoutSource} and {@link ResultLayoutMeta}: the reference images the row may cite, and the row.
 */
interface ResultLayoutSourceProps {
  readonly references: readonly ResultReference[];
  readonly row: SubmittedLayoutRow;
}

/**
 * Options of {@link ResultLayoutSource} and {@link ResultLayoutMeta}.
 */
interface ResultLayoutSourceOptions {
  /**
   * The props of the source and of the meta.
   */
  readonly props: ResultLayoutSourceProps;
}

/**
 * Props of {@link ResultLayoutBox}: the layout's, and the numbered row it draws.
 */
interface ResultLayoutBoxProps extends ResultLayoutProps {
  readonly numbered: NumberedLayoutRow;
}

/**
 * Options of {@link ResultLayoutBox}.
 */
interface ResultLayoutBoxOptions {
  /**
   * The props of the box.
   */
  readonly props: ResultLayoutBoxProps;
}

/**
 * One box on the overview: a thin rounded outline in its hue over a faint tint of it.
 */
const ResultLayoutMarkBox = <Msg>(h: Html.H<Msg>, options: ResultLayoutMarkOptions) => {
  const { dimensions, mark } = options.props;

  return h.span
    .key(mark.id)
    .class(styles.box)
    .style(Struct.assign(layoutTone(mark.number), boxPlacement(mark.rect, dimensions)));
};

/**
 * The number of one box on the overview, on a tag in the box's hue set into its top-left corner, or further along its
 * top edge when an earlier box's tag holds the corner.
 */
const ResultLayoutMarkNumber = <Msg>(h: Html.H<Msg>, options: ResultLayoutMarkOptions) => {
  const { dimensions, mark } = options.props;
  const { left, top } = boxPlacement(mark.rect, dimensions);

  return h.span
    .key(`${mark.id}-number`)
    .class(styles.tag)
    .style({
      ...layoutTone(mark.number),
      '--tag-shift': `${mark.shift}`,
      left,
      top,
    })
    .children(`${mark.number}`);
};

/**
 * Options of {@link ResultLayoutMarks}.
 */
interface ResultLayoutMarksOptions {
  /**
   * The details whose layout they draw.
   */
  readonly props: ResultLayoutProps['details'];
}

/**
 * Every box of the layout over the image, then every number above them all, so none is hidden; decorative, since
 * each row names its element.
 */
const ResultLayoutMarks = <Msg>(h: Html.H<Msg>, options: ResultLayoutMarksOptions) => {
  const details = options.props;
  const marks = layoutMarks(details.layout, details);

  return h.div
    .attr('aria-hidden', 'true')
    .class(styles.marks)
    .style({
      aspectRatio: `${details.width} / ${details.height}`,
    })
    .children(
      Array.map(marks, (mark) => {
        return ResultLayoutMarkBox(h, {
          props: {
            dimensions: details,
            mark,
          },
        });
      }),
      Array.map(marks, (mark) => {
        return ResultLayoutMarkNumber(h, {
          props: {
            dimensions: details,
            mark,
          },
        });
      }),
    );
};

/**
 * Options of {@link ResultLayout}.
 */
export interface ResultLayoutOptions {
  /**
   * The props of the layout.
   */
  readonly props: ResultLayoutProps;
}

/**
 * The generated image with every box of the layout drawn where it landed, numbered like the rows below; the numbers
 * are drawn above every box so none is hidden, and keep their size however wide the image is drawn. The boxes are
 * decorative, since each row names its element.
 */
const ResultLayoutOverview = <Msg>(h: Html.H<Msg>, options: ResultLayoutOptions) => {
  const { details, image } = options.props;

  return h.figure.class(styles.overview).children(
    PreviewImage(h, {
      key: 'layout-overview',
      props: {
        alt: '',
        class: styles.picture,
        fallback: 'labelled',
        sizes: LAYOUT_OVERVIEW_SIZES,
        src: image,
        srcset: previewSourceSet(image, 'detail'),
      },
    }),
    ResultLayoutMarks(h, {
      props: details,
    }),
  );
};

/**
 * Where a row takes its element from: the cited reference as a chip, or its tag as text; nothing for a new element.
 */
const ResultLayoutSource = <Msg>(h: Html.H<Msg>, options: ResultLayoutSourceOptions) => {
  const { references, row } = options.props;

  if (Predicate.isNull(row.from)) {
    return [];
  }

  const source = Option.match(citedReference(references, row.from), {
    onNone: () => {
      return [row.from ?? ''];
    },
    onSome: (reference) => {
      return [
        ReferenceChip(h, {
          props: {
            key: `source-${row.id}`,
            reference,
          },
        }),
      ];
    },
  });

  return [h.span.class(styles.source).children('From ', source)];
};

/**
 * The line under a row's description: the row's id, that it removes its element, and where it takes its element from.
 */
const ResultLayoutMeta = <Msg>(h: Html.H<Msg>, options: ResultLayoutSourceOptions) => {
  const { row } = options.props;

  return h.p.class(styles.meta).children(h.span.class(styles.id).children(row.id), Predicate.isNull(row.tgtBbox) ? [h.span.children('Removed')] : [], ResultLayoutSource(h, options));
};

/**
 * One layout row: its number on a pin in the hue of its box and tag on the image, its description with its citations
 * as chips, and below it the row's id, the reference it takes its element from, or that it removes its element.
 */
const ResultLayoutBox = <Msg>(h: Html.H<Msg>, options: ResultLayoutBoxOptions) => {
  const { details, numbered, scope } = options.props;
  const { number, row } = numbered;

  return h.li
    .key(row.id)
    .attr('id', scopedId(scope, layoutRowAnchor(row.id)))
    .class(styles.row)
    .children(
      h.span.attr('aria-hidden', 'true').class(styles.pin).style(layoutTone(number)).children(`${number}`),
      h.div.class(styles.details).children(
        h.p.class(styles.description).children(
          CitedText(h, {
            props: {
              details,
              place: `layout-${row.id}`,
              scope,
              text: row.desc,
            },
          }),
        ),
        ResultLayoutMeta(h, {
          props: {
            references: details.references,
            row,
          },
        }),
      ),
    );
};

/**
 * The bounding boxes the prompt placed elements with: the image with every box drawn on it, then one numbered row per
 * box; nothing when the prompt carries no layout.
 */
export const ResultLayout = <Msg>(h: Html.H<Msg>, options: ResultLayoutOptions) => {
  const { props } = options;

  const titleId = scopedId(props.scope, 'layout-title');

  if (!Array.isReadonlyArrayNonEmpty(props.details.layout)) {
    return [];
  }

  return [
    h.section
      .attr('aria-labelledby', titleId)
      .class(styles.layout)
      .children(
        h.h3.attr('id', titleId).class(styles.heading).children('Layout'),
        ResultLayoutOverview(h, options),
        h.ol.class(styles.rows).children(
          Array.map(numberedRows(props.details.layout), (numbered) => {
            return ResultLayoutBox(h, {
              props: {
                ...props,
                numbered,
              },
            });
          }),
        ),
      ),
  ];
};
