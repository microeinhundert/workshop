import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { LoadingText } from '@studio/ui/primitives/loading/loading.ts';
import { PrivacyDot } from '@studio/ui/primitives/privacy-dot/privacy-dot.ts';

import styles from '#src/features/results/ui/result-facts/result-facts.module.css';

/**
 * Props of {@link ResultFacts}: the image's format, pixel dimensions and file size, as labels, and whether they are
 * stand-ins while the details load.
 */
export interface ResultFactsProps {
  readonly dimensions: string;
  readonly format: string;
  readonly isPlaceholder: boolean;
  readonly size: string;
}

/**
 * One fact about the image: its name and its value.
 */
const ResultFactsRow = <Msg, Value extends View.Children<Msg>>(h: Html.H<Msg>, term: string, value: Value) => {
  return h.div.class(styles.row).children(h.dt.children(term), h.dd.children(value));
};

/**
 * The value of one of the image's own facts, drawn as a shimmering bar of the stand-in's length while it loads.
 */
const ResultFactsValue = <Msg>(h: Html.H<Msg>, isPlaceholder: boolean, value: string) => {
  return LoadingText(h, {
    props: {
      isPlaceholder,
    },
  }).children(value);
};

/**
 * The section of facts about the finished image under its label: the model that made it, which every image shares
 * and is named while the rest loads, then its format, its pixel dimensions and its file size.
 */
export const ResultFacts = <Msg>(h: Html.H<Msg>, { dimensions, format, isPlaceholder, size }: ResultFactsProps) => {
  return h.section
    .attr('aria-labelledby', 'result-facts-title')
    .class(styles.facts)
    .children(
      h.h2.attr('id', 'result-facts-title').class(styles.label).children('About the file'),
      h.dl
        .class(styles.list)
        .children(
          ResultFactsRow(h, 'Model', [h.span.class(styles.model).children(PrivacyDot(h), h.span.children('BFL FLUX 3 Image'))]),
          ResultFactsRow(h, 'Format', [ResultFactsValue(h, isPlaceholder, format)]),
          ResultFactsRow(h, 'Dimensions', [ResultFactsValue(h, isPlaceholder, dimensions)]),
          ResultFactsRow(h, 'File size', [ResultFactsValue(h, isPlaceholder, size)]),
        ),
    );
};
