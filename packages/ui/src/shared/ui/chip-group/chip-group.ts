import { RadioGroup } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Array, Struct } from 'effect';

import { Chip } from '#src/shared/ui/chip/chip.ts';

import styles from '#src/shared/ui/chip-group/chip-group.module.css';

/**
 * One chip of a {@link ChipGroup}: the value it submits and how it reads.
 */
export interface ChipGroupItem {
  readonly label: string;
  readonly value: string;
}

/**
 * Props of {@link ChipGroup}: the chips in the order they are drawn, what names the group, the form field it submits
 * its value under, and the chosen chip's value, or none.
 */
export interface ChipGroupProps {
  readonly items: readonly ChipGroupItem[];
  readonly label: string;
  readonly name: string;
  readonly value: null | string;
}

/**
 * Options of {@link ChipGroup}: the message a picked chip sends (`onPick`, with its value) and its `props`.
 */
export interface ChipGroupOptions<Msg> {
  readonly onPick: (value: string) => Msg;
  readonly props: ChipGroupProps;
}

/**
 * Options of {@link ChipGroupChip}: the item it draws, as its `props`.
 */
interface ChipGroupChipOptions {
  readonly props: ChipGroupItem;
}

/**
 * The chip of an item: its words, with a tick that shows while it is chosen.
 */
const ChipGroupChip = <Msg>(h: Html.H<Msg>, options: ChipGroupChipOptions) => {
  return Chip(h, {
    props: {
      label: options.props.label,
      mark: 'check',
    },
  });
};

/**
 * A row of chips of which one is chosen, or none, on Effect UI kit's `RadioGroup`: the chosen chip's value is a form
 * value under `name`, so a form that holds the group submits it without JavaScript, and the arrow keys move focus and
 * the choice between the chips, one of which holds the tab stop. Choosing a chip sends `onPick`; the owner keeps the
 * choice and passes it back as `value`.
 */
export const ChipGroup = <Msg>(h: Html.H<Msg>, options: ChipGroupOptions<Msg>) => {
  const { items, label, name, value } = options.props;

  return RadioGroup(h, {
    onEmit: {
      Picked: ({ value: picked }) => {
        return options.onPick(picked);
      },
    },
    props: {
      items: Array.map(items, Struct.pick(['value'])),
      name,
      value,
    },
    view: (radioGroup) => {
      return radioGroup
        .root(h.div.attr('aria-label', label))
        .class(styles.chips)
        .children(
          ...Array.map(items, (item) => {
            return radioGroup.radio({
              element: ChipGroupChip(h, {
                props: item,
              }),
              value: item.value,
            });
          }),
        );
    },
  });
};
