import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { CloseIcon } from '@microeinhundert/studio-icons/shared/ui/close.ts';
import { Predicate } from 'effect';

import styles from '#src/shared/ui/chip/chip.module.css';

/**
 * How a chip sits on its ground: a tint of the field with a hairline edge on a surface of the page (`field`), or the
 * dense glass tint on a photograph or over scrolling content (`glass`).
 */
export type ChipTone = 'field' | 'glass';

/**
 * How big a chip is: at least as tall as a control, so a press has room (`control`), a compact well for a short fact
 * (`compact`), or as tall as the running text it stands in (`inline`).
 */
export type ChipSize = 'compact' | 'control' | 'inline';

/**
 * Props of {@link Chip}: its words, its look, whether a press takes the chip off, which a trailing cross tells, and
 * the name it states the words of, if it is a name and its value (`term`). A `term` renders a `dt` and a `dd`, so the
 * chip's `element` is then an `h.div` inside an `h.dl`.
 */
export interface ChipProps {
  readonly label: string;
  readonly removable?: boolean;
  readonly size: ChipSize;
  readonly term?: string;
  readonly tone: ChipTone;
}

/**
 * Options of {@link Chip}: the builder it is drawn on (`element`, a `h.span` for a plain chip, a button or a link for
 * one that takes a press, or the element a kit part gets), the mark in front of its words, if it has one (`leading`,
 * such as the kit radio's indicator, which is none while the chip is not chosen), and its `props`.
 */
export interface ChipOptions<Msg, Events, Node, Tag extends string, Leading extends View.Children<Msg> = readonly []> {
  readonly element: Html.Element<Msg, never, Events, Node, Tag>;
  readonly leading?: Leading;
  readonly props: ChipProps;
}

/**
 * Options of {@link ChipWords}: the chip's props.
 */
interface ChipWordsOptions {
  readonly props: ChipProps;
}

/**
 * The words of a chip: its label, preceded by the name it states them of when it is a name and its value, which
 * makes the term a `dt` and the label a `dd` of the row that is the chip.
 */
const ChipWords = <Msg>(h: Html.H<Msg>, options: ChipWordsOptions) => {
  const { label, term } = options.props;

  if (Predicate.isUndefined(term)) {
    return [h.span.class(styles.label).children(label)];
  }

  return [h.dt.class(styles.term).children(term), h.dd.class(styles.label).children(label)];
};

/**
 * The one chip of the Studio, a short label in a well: an active filter, a pressed toggle, a radio choice, a status, a
 * source, a caption, a name and its value, or a reference in running text. Its `tone` is the ground it sits on, its
 * `size` its height, and its `element` what it is: a static span, or a button or link that lightens under the pointer,
 * shrinks as it is pressed, dims while disabled and fills with the accent while it is chosen (`data-checked`, which the
 * kit's radio sets) or pressed (`aria-pressed`). It holds its `leading` mark, which it sizes as a glyph, its words,
 * trimmed to the cap height so the letters themselves sit on the centre line, and, when removable, a trailing cross;
 * the caller chains any attributes and its press, or hands it on as the element of a kit part.
 */
export const Chip = <Msg, Events, Node, Tag extends string, const Leading extends View.Children<Msg> = readonly []>(h: Html.H<Msg>, options: ChipOptions<Msg, Events, Node, Tag, Leading>) => {
  const { removable, size, tone } = options.props;
  const chip = options.element.class(styles.chip, styles[tone], styles[size]);

  const words = ChipWords(h, {
    props: options.props,
  });

  if (removable !== true) {
    return chip.children(options.leading, words);
  }

  return chip.children(options.leading, words, h.span.attr('aria-hidden', 'true').class(styles.remove).children(CloseIcon(h)));
};

/**
 * How a status dot reads: a good state (`success`) or one that still waits (`warning`).
 */
export type ChipDotTone = 'success' | 'warning';

/**
 * Options of {@link ChipDot}: its tone, as its `props`.
 */
export interface ChipDotOptions {
  readonly props: {
    readonly tone: ChipDotTone;
  };
}

/**
 * The status dot a chip leads with, hidden from assistive technology, since the chip's words tell the state.
 */
export const ChipDot = <Msg>(h: Html.H<Msg>, options: ChipDotOptions) => {
  return h.span.attr('aria-hidden', 'true').class(styles.dot, styles[options.props.tone]);
};
