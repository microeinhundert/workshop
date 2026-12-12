import type { Component, View } from '@effect/ui';
import { Select, type SelectProps, type SelectValue } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { CheckIcon } from '@microeinhundert/studio-icons/shared/ui/check.ts';
import { ChevronDownIcon } from '@microeinhundert/studio-icons/shared/ui/chevron-down.ts';
import { Array, Function, Match, Option, Predicate } from 'effect';

import { FORM_FIELD_CONTROL, FORM_FIELD_LABEL, FORM_FIELD_STACK, FormFieldWell } from '#src/shared/ui/form-field/form-field.ts';

import styles from '#src/shared/ui/select/select.module.css';

/**
 * The value the kit's `Select` is given for the choice whose value is the empty string, which the kit counts as no
 * value at all, so its trigger would show a placeholder instead of the choice's label.
 */
const EMPTY_CHOICE = '~empty';

/**
 * What the views of a {@link SelectControl} draw with: the parts and plain values of Effect UI kit's `Select`, such as
 * `trigger`, `value`, `positioner`, `popup` and `item`.
 */
export type SelectParts = Component.Headless.Parts<typeof Select>;

/**
 * One choice of a {@link SelectControl}: the value it submits, which may be empty, how it reads in short, which is what
 * the trigger shows once it is chosen, and, if the label leaves out what the choice means, the detail the popup adds
 * below it.
 */
export interface SelectItem {
  readonly detail?: string;
  readonly label: string;
  readonly value: string;
}

/**
 * Props of {@link SelectControl}: the choices in the order they are drawn, the label that names the select, the form
 * field it submits its value under, whether its popup is open, which the caller owns, the chosen value, which the
 * caller owns too, and whether it is locked.
 */
export interface SelectControlProps {
  readonly disabled?: boolean;
  readonly items: readonly SelectItem[];
  readonly label: string;
  readonly name: string;
  readonly open: boolean;
  readonly value: string;
}

/**
 * Options of {@link SelectControl}: the key that tells it apart from the other selects of its parent, the icon in front
 * of its trigger, if it has one, and the messages it sends.
 */
export interface SelectOptions<Msg, Requirements> {
  readonly icon?: View.Content<Msg, Requirements>;
  readonly key?: string;
  /**
   * The message the select sends to ask for its popup to close.
   */
  readonly onClose: Msg;
  /**
   * The message the select sends to ask for its popup to open.
   */
  readonly onOpen: Msg;
  /**
   * The message a picked choice sends, with the choice's value.
   */
  readonly onPick: (value: string) => Msg;
  /**
   * The props of the select.
   */
  readonly props: SelectControlProps;
}

/**
 * Options of the select's parts: the select's, and the parts of the kit's `Select` they draw with.
 */
interface SelectPartOptions<Msg, Requirements> extends SelectOptions<Msg, Requirements> {
  readonly parts: SelectParts;
}

/**
 * Options of {@link SelectChoice}.
 */
interface SelectChoiceOptions {
  /**
   * The kit's parts of the select.
   */
  readonly parts: SelectParts;
  /**
   * The choice it draws.
   */
  readonly props: SelectItem;
}

/**
 * Options of {@link SelectChoiceDetail}.
 */
interface SelectChoiceDetailOptions {
  /**
   * The choice whose detail it draws.
   */
  readonly props: SelectItem;
}

/**
 * Options of {@link SelectTrigger}.
 */
interface SelectTriggerOptions {
  /**
   * The kit's parts of the select.
   */
  readonly parts: SelectParts;
}

/**
 * A choice's value as the kit's `Select` holds it.
 */
const kitValue = (value: string) => {
  return Match.value(value).pipe(
    Match.when('', Function.constant(EMPTY_CHOICE)),
    Match.orElse((other) => {
      return other;
    }),
  );
};

/**
 * The value of what the kit's `Select` says was picked: the choice's own, the empty string for the empty choice and for
 * no choice.
 */
const pickedValue = (picked: SelectValue) => {
  if (!Predicate.isString(picked) || picked === EMPTY_CHOICE) {
    return '';
  }

  return picked;
};

/**
 * The detail under a choice's label in the popup, in a quieter voice; none for a choice without one.
 */
const SelectChoiceDetail = <Msg>(h: Html.H<Msg>, options: SelectChoiceDetailOptions) => {
  return Option.match(Option.fromUndefinedOr(options.props.detail), {
    onNone: Function.constant([]),
    onSome: (detail) => {
      return [h.div.class(styles.detail).children(detail)];
    },
  });
};

/**
 * One choice in the popup: its label with its detail below it, and a tick while it is the chosen one.
 */
const SelectChoice = <Msg>(h: Html.H<Msg>, options: SelectChoiceOptions) => {
  const { parts: select, props: item } = options;
  const value = kitValue(item.value);

  return select
    .item({
      element: h.div.class(styles.item),
      value,
    })
    .children(
      h.div.class(styles.words).children(
        select.itemText(h.div.class(styles.text)).children(item.label),
        ...SelectChoiceDetail(h, {
          props: item,
        }),
      ),
      select
        .itemIndicator({
          element: h.span.class(styles.tick),
          value,
        })
        ?.children(CheckIcon(h)),
    );
};

/**
 * The trigger: a button that shows the chosen choice and a chevron, on the look of every control of a field.
 */
const SelectTrigger = <Msg>(h: Html.H<Msg>, options: SelectTriggerOptions) => {
  const { parts: select } = options;

  return select
    .trigger(h.button)
    .class(FORM_FIELD_CONTROL, styles.trigger)
    .children(select.value(h.span.class(styles.value)), select.icon(h.span.class(styles.chevron)).children(ChevronDownIcon(h)));
};

/**
 * The popup of choices, a glass panel that grows from the trigger, in a manual popover of the top layer the kit places.
 */
const SelectPopup = <Msg, Requirements>(h: Html.H<Msg>, options: SelectPartOptions<Msg, Requirements>) => {
  const { parts: select } = options;

  return select.positioner(h.div.class(styles.positioner)).children(
    select.popup(h.div.class(styles.popup)).children(
      ...Array.map(options.props.items, (item) => {
        return SelectChoice(h, {
          parts: select,
          props: item,
        });
      }),
    ),
  );
};

/**
 * The choice the select submits: a hidden input of its name that holds the chosen value as the choice states it, so a
 * form that holds the select, the kit's `Form` or a native one, reads the value the filters name.
 */
const SelectSubmission = <Msg, Requirements>(h: Html.H<Msg>, options: SelectOptions<Msg, Requirements>) => {
  const { name, value } = options.props;

  return h.input
    .attrs({
      name,
      type: 'hidden',
    })
    .value(value);
};

/**
 * The field of the select: its label, its trigger and popup in a well with the icon in front, and its submission.
 */
const SelectField = <Msg, Requirements>(h: Html.H<Msg>, options: SelectPartOptions<Msg, Requirements>) => {
  return h.div.class(FORM_FIELD_STACK).children(
    options.parts.label(h.div.class(FORM_FIELD_LABEL)).children(options.props.label),
    FormFieldWell(h, {
      icon: Option.toArray(Option.fromUndefinedOr(options.icon)),
      view: [SelectTrigger(h, options), SelectPopup(h, options)],
    }),
    SelectSubmission(h, options),
  );
};

/**
 * What the kit's `Select` is given of the select: its choices as it holds them, the chosen value, whether its popup is
 * open and whether it is locked, placed under the trigger and not modal.
 */
const kitProps = (props: SelectControlProps): SelectProps => {
  return {
    alignItemWithTrigger: false,
    disabled: props.disabled,
    items: Array.map(props.items, (item) => {
      return {
        label: item.label,
        value: kitValue(item.value),
      };
    }),
    modal: false,
    open: props.open,
    side: 'bottom',
    sideOffset: 6,
    value: kitValue(props.value),
  };
};

/**
 * A select of the Studio on Effect UI kit's `Select`: a labelled button that opens a glass popup of choices, with the
 * kit's keyboard (the arrow keys, Home, End, typing to find a choice, Enter or Space to pick, Escape to close), and the
 * field's look, so it sits among text boxes: the icon in front of its trigger, its chevron, its tick on the chosen
 * choice and its highlighted one, the popup growing from the trigger on the springs. The label names the trigger, the
 * caller owns whether the popup is open and which choice is chosen, and the chosen value is a form value under `name`.
 * The popup is not modal, so a select inside a dialog leaves the dialog's own focus and dismissal alone.
 */
export const SelectControl = <Msg, Requirements>(h: Html.H<Msg>, options: SelectOptions<Msg, Requirements>) => {
  return Select(h, {
    key: options.key,
    onEmit: {
      Picked: ({ value: picked }) => {
        return options.onPick(pickedValue(picked));
      },
      RequestedClose: Function.constant(options.onClose),
      RequestedOpen: Function.constant(options.onOpen),
      Settled: Function.constUndefined,
    },
    props: kitProps(options.props),
    view: (select) => {
      return SelectField(h, {
        ...options,
        parts: select,
      });
    },
  });
};
