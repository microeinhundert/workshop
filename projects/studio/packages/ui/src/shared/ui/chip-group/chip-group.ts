import type { Component } from '@effect/ui';
import { RadioGroup } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { CheckIcon } from '@microeinhundert/studio-icons/shared/ui/check.ts';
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
 * Options of {@link ChipGroup}.
 */
export interface ChipGroupOptions<Msg> {
  /**
   * The message a picked chip sends, with its value.
   */
  readonly onPick: (value: string) => Msg;
  /**
   * The props of the group.
   */
  readonly props: ChipGroupProps;
}

/**
 * The parts of the kit's `RadioGroup` that draw a chip group: `root`, `radio` and `indicator`.
 */
export type ChipGroupParts = Component.Headless.Parts<typeof RadioGroup>;

/**
 * Options of {@link ChipGroupChip}: the kit's parts of the group and the item it draws.
 */
interface ChipGroupChipOptions {
  readonly parts: ChipGroupParts;
  /**
   * The item the chip draws.
   */
  readonly props: ChipGroupItem;
}

/**
 * The radio of an item, a chip: its words, with the kit's indicator before them, which holds a tick while the chip is
 * chosen and through its exit, and is none otherwise.
 */
const ChipGroupChip = <Msg>(h: Html.H<Msg>, options: ChipGroupChipOptions) => {
  const { parts, props } = options;

  return parts.radio({
    element: Chip(h, {
      element: h.button,
      leading: [
        parts
          .indicator({
            element: h.span.class(styles.indicator),
            value: props.value,
          })
          ?.children(CheckIcon(h)),
      ],
      props: {
        label: props.label,
        size: 'control',
        tone: 'field',
      },
    }),
    value: props.value,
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
            return ChipGroupChip(h, {
              parts: radioGroup,
              props: item,
            });
          }),
        );
    },
  });
};
