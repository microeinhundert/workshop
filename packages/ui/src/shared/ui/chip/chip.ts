import type { Html } from '@effect/ui/html';
import { CheckIcon } from '@studio/icons/shared/ui/check.ts';
import { CloseIcon } from '@studio/icons/shared/ui/close.ts';
import { Match } from 'effect';

import styles from '#src/shared/ui/chip/chip.module.css';

/**
 * What a chip marks beside its words: a leading tick that shows while the chip is chosen (`check`), or a trailing cross
 * that tells a press takes the chip off (`remove`).
 */
export type ChipMark = 'check' | 'remove';

/**
 * Props of {@link Chip}: its words and what it marks.
 */
export interface ChipProps {
  readonly label: string;
  readonly mark: ChipMark;
}

/**
 * Options of {@link Chip}: its `props`.
 */
export interface ChipOptions {
  readonly props: ChipProps;
}

/**
 * The words of a chip with its mark: the tick before them, drawn only while the chip is chosen, or the cross after them.
 */
const chipContent = <Msg>(h: Html.H<Msg>, options: ChipOptions) => {
  const { label, mark } = options.props;
  const words = h.span.class(styles.label).children(label);

  return Match.value(mark).pipe(
    Match.when('check', () => {
      return [h.span.attr('aria-hidden', 'true').class(styles.check).children(CheckIcon(h)), words];
    }),
    Match.orElse(() => {
      return [words, h.span.attr('aria-hidden', 'true').class(styles.remove).children(CloseIcon(h))];
    }),
  );
};

/**
 * The button of a chip, the Studio's one look for a short choice or a removable filter: a field-like well of the
 * radius of the Select trigger that is 36px tall at least, which lightens under the pointer, shrinks as it is pressed and
 * fills with the accent while it is chosen (`data-checked`, which the kit's radio sets). It holds the words
 * and the mark; the caller chains any attributes and its press, or hands it on as the element of a kit part.
 */
export const Chip = <Msg>(h: Html.H<Msg>, options: ChipOptions) => {
  return h.button
    .attr('type', 'button')
    .class(styles.chip)
    .children(...chipContent(h, options));
};
