import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { LoadingText } from '@studio/ui/primitives/loading/loading.ts';
import { PrivacyDot } from '@studio/ui/primitives/privacy-dot/privacy-dot.ts';
import { Array } from 'effect';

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
 * Options of {@link ResultFactsRow}: the fact's name as `props`, and its value.
 */
interface ResultFactsRowOptions<Value> {
  readonly props: string;
  readonly view: Value;
}

/**
 * One fact about the image: its name and its value.
 */
const ResultFactsRow = <Msg, Value extends View.Children<Msg>>(h: Html.H<Msg>, options: ResultFactsRowOptions<Value>) => {
  return h.div.class(styles.row).children(h.dt.children(options.props), h.dd.children(options.view));
};

/**
 * One of the image's own facts: its name and its value, as a label.
 */
interface ResultFact {
  readonly term: string;
  readonly value: string;
}

/**
 * Props of {@link ResultFactsValue}: whether the facts are stand-ins while they load, and the fact.
 */
interface ResultFactsValueProps extends ResultFact {
  readonly isPlaceholder: boolean;
}

/**
 * Options of {@link ResultFactsValue}: its `props`.
 */
interface ResultFactsValueOptions {
  readonly props: ResultFactsValueProps;
}

/**
 * The image's own facts, after the model every image shares: its format, its pixel dimensions and its file size.
 */
const ownFacts = ({ dimensions, format, size }: ResultFactsProps): readonly ResultFact[] => {
  return [
    {
      term: 'Format',
      value: format,
    },
    {
      term: 'Dimensions',
      value: dimensions,
    },
    {
      term: 'File size',
      value: size,
    },
  ];
};

/**
 * One of the image's own facts, its value drawn as a shimmering bar of the stand-in's length while it loads.
 */
const ResultFactsValue = <Msg>(h: Html.H<Msg>, options: ResultFactsValueOptions) => {
  const { isPlaceholder, term, value } = options.props;

  return ResultFactsRow(h, {
    props: term,
    view: [
      LoadingText(h, {
        props: {
          isPlaceholder,
        },
      }).children(value),
    ],
  });
};

/**
 * Options of {@link ResultFacts}: its `props`.
 */
export interface ResultFactsOptions {
  readonly props: ResultFactsProps;
}

/**
 * The section of facts about the finished image under its label: the model that made it, which every image shares
 * and is named while the rest loads, then its format, its pixel dimensions and its file size.
 */
export const ResultFacts = <Msg>(h: Html.H<Msg>, options: ResultFactsOptions) => {
  const { isPlaceholder } = options.props;

  return h.section
    .attr('aria-labelledby', 'result-facts-title')
    .class(styles.facts)
    .children(
      h.h2.attr('id', 'result-facts-title').class(styles.label).children('About the file'),
      h.dl.class(styles.list).children(
        ResultFactsRow(h, {
          props: 'Model',
          view: [h.span.class(styles.model).children(PrivacyDot(h), h.span.children('BFL FLUX 3 Image'))],
        }),
        ...Array.map(ownFacts(options.props), (fact) => {
          return ResultFactsValue(h, {
            props: {
              ...fact,
              isPlaceholder,
            },
          });
        }),
      ),
    );
};
