import type { Validation } from '@effect/ui';
import { fieldValidationProps } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { MinusIcon } from '@studio/icons/shared/ui/minus.ts';
import { PlusIcon } from '@studio/icons/shared/ui/plus.ts';
import { type FieldParts, FormField, FormFieldIdSchema } from '@studio/ui/shared/ui/form-field/form-field.ts';
import { Function, Match, Option } from 'effect';

import { ADDITION_COPY, isStepOff } from '#src/features/generations/model/group-addition.ts';

import styles from '#src/features/generations/ui/group-addition-count/group-addition-count.module.css';

/**
 * Props of {@link GroupAdditionCount}: the count field as its validation derives it, whose value is the entry as
 * typed, and whether the count is locked, as while it is submitted.
 */
export interface GroupAdditionCountProps {
  readonly field: Validation.Field<string>;
  readonly isLocked: boolean;
}

/**
 * Options of {@link GroupAdditionCount}: the messages it sends for the entry as the user typed it, for leaving the
 * field, and for a step of one image fewer or more.
 */
export interface GroupAdditionCountOptions<Msg> {
  readonly onEnter: (entry: string) => Msg;
  readonly onLeave: Msg;
  readonly onStep: (step: -1 | 1) => Msg;
  readonly props: GroupAdditionCountProps;
}

/**
 * Props of {@link GroupAdditionCountStep}: the count's, and the step it takes.
 */
interface GroupAdditionCountStepProps {
  readonly entry: string;
  readonly isLocked: boolean;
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
 * Options of {@link GroupAdditionCountInput}: the count's, and the kit field's parts that draw the control.
 */
interface GroupAdditionCountInputOptions<Msg> extends GroupAdditionCountOptions<Msg> {
  readonly parts: FieldParts;
}

/**
 * The whole-number field of the count, locked while `isLocked`; every keystroke goes up as a message, and so does
 * leaving the field.
 */
const GroupAdditionCountInput = <Msg>(h: Html.H<Msg>, options: GroupAdditionCountInputOptions<Msg>) => {
  const { field, isLocked } = options.props;

  return options.parts
    .control(h.input)
    .attrs({
      inputmode: 'numeric',
      max: `${ADDITION_COPY.max}`,
      min: `${ADDITION_COPY.min}`,
      step: '1',
      type: 'number',
    })
    .class(styles.input)
    .disabled(isLocked)
    .value(field.value)
    .on('blur', options.onLeave)
    .on('input', ({ value }) => {
      return options.onEnter(value);
    });
};

/**
 * The first reason the count is refused, while its field shows an error, else none.
 */
const countError = (field: Validation.Field<string>) => {
  return Match.value(field).pipe(
    Match.tag('Invalid', ({ errors }) => {
      return errors[0];
    }),
    Match.orElse(Function.constant('')),
  );
};

/**
 * The props the field's validation sets: whether it holds a value and, once it was judged, whether it is invalid.
 */
const validationProps = (field: Validation.Field<string>) => {
  const { filled, invalid } = fieldValidationProps(field);

  return {
    filled,
    ...Option.match(Option.fromUndefinedOr(invalid), {
      onNone: Function.constant({}),
      onSome: (judged) => {
        return {
          invalid: judged,
        };
      },
    }),
  };
};

/**
 * The stepper of the count: the step down, the field and the step up.
 */
const GroupAdditionCountStepper = <Msg>(h: Html.H<Msg>, options: GroupAdditionCountInputOptions<Msg>) => {
  const { field, isLocked } = options.props;

  /**
   * The button that steps the count in `direction`.
   */
  const step = (direction: -1 | 1) => {
    return GroupAdditionCountStep(h, {
      onStep: options.onStep,
      props: {
        entry: field.value,
        isLocked,
        step: direction,
      },
    });
  };

  return h.div.class(styles.stepper).children(step(-1), GroupAdditionCountInput(h, options), step(1));
};

/**
 * The labelled count of images an addition submits (`#addition-count`): a whole-number field between the buttons that
 * step it by one, all of them locked while `isLocked`, with the error of its validation. A presentational view: the
 * entry is its owner's, and every keystroke, leaving the field and step goes up as a message.
 */
export const GroupAdditionCount = <Msg>(h: Html.H<Msg>, options: GroupAdditionCountOptions<Msg>) => {
  const { field, isLocked } = options.props;

  return FormField(h, {
    control: (parts) => {
      return GroupAdditionCountStepper(h, {
        ...options,
        parts,
      });
    },
    props: {
      ...validationProps(field),
      disabled: isLocked,
      error: countError(field),
      id: FormFieldIdSchema.make('addition-count'),
      label: ADDITION_COPY.countLabel,
    },
  });
};
