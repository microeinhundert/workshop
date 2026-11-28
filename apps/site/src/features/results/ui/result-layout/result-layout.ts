import type { Html } from '@effect/ui/html';
import { PreviewImage } from '@studio/ui/primitives/preview-image/preview-image.ts';
import { Array, Option, Predicate, Struct } from 'effect';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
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
 * One box on the overview: a thin rounded outline in its hue over a faint tint of it.
 */
const ResultLayoutMarkBox = <Msg>(h: Html.H<Msg>, mark: LayoutMark, dimensions: Dimensions) => {
  return h.span
    .key(mark.id)
    .class(styles.box)
    .style(Struct.assign(layoutTone(mark.number), boxPlacement(mark.rect, dimensions)));
};

/**
 * The number of one box on the overview, on a tag in the box's hue set into its top-left corner, or further along its
 * top edge when an earlier box's tag holds the corner.
 */
const ResultLayoutMarkNumber = <Msg>(h: Html.H<Msg>, mark: LayoutMark, dimensions: Dimensions) => {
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
 * The generated image with every box of the layout drawn where it landed, numbered like the rows below; the numbers
 * are drawn above every box so none is hidden, and keep their size however wide the image is drawn. The boxes are
 * decorative, since each row names its element.
 */
const ResultLayoutOverview = <Msg>(h: Html.H<Msg>, { details, image }: ResultLayoutProps) => {
  const marks = layoutMarks(details.layout, details);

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
    h.div
      .attr('aria-hidden', 'true')
      .class(styles.marks)
      .style({
        aspectRatio: `${details.width} / ${details.height}`,
      })
      .children(
        Array.map(marks, (mark) => {
          return ResultLayoutMarkBox(h, mark, details);
        }),
        Array.map(marks, (mark) => {
          return ResultLayoutMarkNumber(h, mark, details);
        }),
      ),
  );
};

/**
 * Where a row takes its element from: the cited reference as a chip, or its tag as text; nothing for a new element.
 */
const ResultLayoutSource = <Msg>(h: Html.H<Msg>, references: readonly ResultReference[], row: PromptLayoutRow) => {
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
          key: `source-${row.id}`,
          reference,
        }),
      ];
    },
  });

  return [h.span.class(styles.source).children('From ', source)];
};

/**
 * One layout row: its number on a pin in the hue of its box and tag on the image, its description with its citations
 * as chips, and below it the row's id, the reference it takes its element from, or that it removes its element.
 */
const ResultLayoutBox = <Msg>(h: Html.H<Msg>, { number, row }: NumberedLayoutRow, { details, scope }: ResultLayoutProps) => {
  return h.li
    .key(row.id)
    .attr('id', scopedId(scope, layoutRowAnchor(row.id)))
    .class(styles.row)
    .children(
      h.span.attr('aria-hidden', 'true').class(styles.pin).style(layoutTone(number)).children(`${number}`),
      h.div.class(styles.details).children(
        h.p.class(styles.description).children(
          CitedText(h, {
            details,
            place: `layout-${row.id}`,
            scope,
            text: row.desc,
          }),
        ),
        h.p.class(styles.meta).children(h.span.class(styles.id).children(row.id), Predicate.isNull(row.tgtBbox) ? [h.span.children('Removed')] : [], ResultLayoutSource(h, details.references, row)),
      ),
    );
};

/**
 * The bounding boxes the prompt placed elements with: the image with every box drawn on it, then one numbered row per
 * box; nothing when the prompt carries no layout.
 */
export const ResultLayout = <Msg>(h: Html.H<Msg>, props: ResultLayoutProps) => {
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
        ResultLayoutOverview(h, props),
        h.ol.class(styles.rows).children(
          Array.map(numberedRows(props.details.layout), (numbered) => {
            return ResultLayoutBox(h, numbered, props);
          }),
        ),
      ),
  ];
};
