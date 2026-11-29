import type { Html } from '@effect/ui/html';
import { MinusIcon } from '@studio/icons/shared/ui/minus.ts';
import { PlusIcon } from '@studio/icons/shared/ui/plus.ts';

import { ADDITION_COPY, isStepOff } from '#src/features/generations/model/group-addition.ts';

import styles from '#src/features/generations/ui/group-addition-count/group-addition-count.module.css';

/**
 * Props of {@link GroupAdditionCount}: the entry as typed and whether the count is locked, as while it is submitted.
 */
export interface GroupAdditionCountProps {
  readonly entry: string;
  readonly isLocked: boolean;
}

/**
 * Options of {@link GroupAdditionCount}: the messages it sends for the entry as the user typed it, and for a step of
 * one image fewer or more.
 */
export interface GroupAdditionCountOptions<Msg> {
  readonly onEnter: (entry: string) => Msg;
  readonly onStep: (step: -1 | 1) => Msg;
  readonly props: GroupAdditionCountProps;
}

/**
 * Props of {@link GroupAdditionCountStep}: the count's, and the step it takes.
 */
interface GroupAdditionCountStepProps extends GroupAdditionCountProps {
  readonly step: -1 | 1;
}

/**
 * Options of {@link GroupAdditionCountStep}: the message of a step and its props.
 */
interface GroupAdditionCountStepOptions<Msg> {
  readonly onStep: (step: -1 | 1) => Msg;
  readonly props: GroupAdditionCountStepProps;
}

/**
 * The button that steps the count by `step` (`#addition-fewer`, `#addition-more`), off while the count is locked or
 * already at the limit that way.
 */
const GroupAdditionCountStep = <Msg>(h: Html.H<Msg>, options: GroupAdditionCountStepOptions<Msg>) => {
  const { entry, isLocked, step } = options.props;
  const isFewer = step === -1;

  return h.button
    .attrs({
      'aria-label': isFewer ? ADDITION_COPY.decrease : ADDITION_COPY.increase,
      type: 'button',
    })
    .id(isFewer ? 'addition-fewer' : 'addition-more')
    .class(styles.step)
    .disabled(isLocked || isStepOff(entry, step))
    .on('click', options.onStep(step))
    .children(isFewer ? MinusIcon(h) : PlusIcon(h));
};

/**
 * The whole-number field of the count (`#addition-count`), locked while `isLocked`; every keystroke goes up as a
 * message.
 */
const GroupAdditionCountInput = <Msg>(h: Html.H<Msg>, options: GroupAdditionCountOptions<Msg>) => {
  const { entry, isLocked } = options.props;

  return h.input
    .attrs({
      inputmode: 'numeric',
      max: `${ADDITION_COPY.max}`,
      min: `${ADDITION_COPY.min}`,
      step: '1',
      type: 'number',
    })
    .id('addition-count')
    .class(styles.input)
    .disabled(isLocked)
    .value(entry)
    .on('input', ({ value }) => {
      return options.onEnter(value);
    });
};

/**
 * The labelled count of images an addition submits: a whole-number field (`#addition-count`) between the buttons
 * that step it by one, all of them locked while `isLocked`. A presentational view: the entry is its owner's, and every
 * keystroke and step goes up as a message.
 */
export const GroupAdditionCount = <Msg>(h: Html.H<Msg>, options: GroupAdditionCountOptions<Msg>) => {
  return h.div.class(styles.count).children(
    h.label.attr('for', 'addition-count').class(styles.label).children(ADDITION_COPY.countLabel),
    h.div.class(styles.stepper).children(
      GroupAdditionCountStep(h, {
        onStep: options.onStep,
        props: {
          ...options.props,
          step: -1,
        },
      }),
      GroupAdditionCountInput(h, options),
      GroupAdditionCountStep(h, {
        onStep: options.onStep,
        props: {
          ...options.props,
          step: 1,
        },
      }),
    ),
  );
};
