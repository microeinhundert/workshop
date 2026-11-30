import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { CloseIcon } from '@studio/icons/shared/ui/close.ts';

import styles from '#src/shared/ui/chip/chip.module.css';

/**
 * Props of {@link Chip}: its words, and whether a press takes the chip off, which a trailing cross tells.
 */
export interface ChipProps {
  readonly label: string;
  readonly removable: boolean;
}

/**
 * Options of {@link Chip}: the mark in front of its words, if it has one (`leading`, such as the kit radio's indicator,
 * which is none while the chip is not chosen), and its `props`.
 */
export interface ChipOptions<Msg, Leading extends View.Children<Msg>> {
  readonly leading: Leading;
  readonly props: ChipProps;
}

/**
 * The button of a chip, the Studio's one look for a short choice, a removable filter, a pressed toggle (the favorite, a
 * collection, a rating) and a plain action (Copy ID, Reject): a field-like well of the radius of the Select trigger that
 * is 36px tall at least, which lightens under the pointer, shrinks as it is pressed, dims while disabled and fills with the
 * accent while it is chosen (`data-checked`, which the kit's radio sets) or pressed (`aria-pressed`). It holds its
 * `leading` mark, which it sizes as a glyph, its words and, when removable, a trailing cross; the caller chains any
 * attributes and its press, or hands it on as the element of a kit part.
 */
export const Chip = <Msg, const Leading extends View.Children<Msg>>(h: Html.H<Msg>, options: ChipOptions<Msg, Leading>) => {
  const { label, removable } = options.props;
  const chip = h.button.attr('type', 'button').class(styles.chip);
  const words = h.span.class(styles.label).children(label);

  if (!removable) {
    return chip.children(options.leading, words);
  }

  return chip.children(options.leading, words, h.span.attr('aria-hidden', 'true').class(styles.remove).children(CloseIcon(h)));
};
