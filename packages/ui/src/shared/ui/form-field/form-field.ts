import type { Component, Validation, View } from '@effect/ui';
import { Field, fieldValidationProps } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Function, Match, Option, pipe, Predicate, Schema } from 'effect';

import styles from '#src/shared/ui/form-field/form-field.module.css';

/**
 * What the control of a {@link FormField} is drawn from: Effect UI kit's `Field` parts, `control` for the control.
 */
export type FieldParts = Component.Headless.Parts<typeof Field>;

/**
 * The id of a field's control, which a page picks when its selectors name the control.
 */
export const FormFieldIdSchema = Schema.NonEmptyString.pipe(Schema.brand('FormFieldId'));

/**
 * The id of a field's control, as {@link FormFieldIdSchema} reads it.
 */
export type FormFieldId = typeof FormFieldIdSchema.Type;

/**
 * The class of a field's text box or list of choices, for a control drawn with `field.control(h.input)` or
 * `field.control(h.select)`.
 */
export const FORM_FIELD_CONTROL = styles.control;

/**
 * Props of {@link FormField}: its label; what the field asks for, if it says; the error it shows while `invalid`;
 * whether it is locked, valid (`false`), invalid (`true`) or not yet judged (left out), and whether it holds a value;
 * the control's id, when a page's selectors name it; and the field's `Validation` result, from which a verdict, a
 * filled state and an error the props leave out are derived.
 */
export interface FormFieldProps {
  readonly description?: string;
  readonly disabled?: boolean;
  readonly error?: string;
  readonly filled?: boolean;
  readonly id?: FormFieldId;
  readonly invalid?: boolean;
  readonly label: string;
  readonly validation?: Validation.Field<unknown>;
}

/**
 * What a field shows of its verdict: whether it is invalid, left out while not judged, whether it holds a value, and
 * the error it shows while invalid.
 */
interface FormFieldVerdict {
  readonly error: string | undefined;
  readonly filled: boolean | undefined;
  readonly invalid: boolean | undefined;
}

/**
 * The first error of a validated field, while it is invalid.
 */
const firstError = (validation: Validation.Field<unknown>) => {
  return Match.value(validation).pipe(
    Match.tag('Invalid', ({ errors }) => {
      return errors[0];
    }),
    Match.orElse(Function.constUndefined),
  );
};

/**
 * A field's verdict: what its props say, else what its `validation` derives, as the kit's `fieldValidationProps` maps
 * it, with the first error of an invalid field.
 */
const verdictOf = (props: FormFieldProps): FormFieldVerdict => {
  return Option.match(Option.fromUndefinedOr(props.validation), {
    onNone: () => {
      return {
        error: props.error,
        filled: props.filled,
        invalid: props.invalid,
      };
    },
    onSome: (validation) => {
      const judged = fieldValidationProps(validation);

      return {
        error: props.error ?? firstError(validation),
        filled: props.filled ?? judged.filled,
        invalid: props.invalid ?? judged.invalid,
      };
    },
  });
};

/**
 * Options of {@link FormField}: the key that tells it apart from the other fields of its parent, its props, and its
 * control, drawn from the kit field's parts with `field.control(…)`.
 */
export interface FormFieldOptions<Msg, Requirements> {
  readonly control: (field: FieldParts) => View.Content<Msg, Requirements>;
  readonly key?: string;
  readonly props: FormFieldProps;
}

/**
 * Options of {@link FormFieldDescription}: the kit field's `parts` and the field's props.
 */
interface FormFieldDescriptionOptions {
  readonly parts: FieldParts;
  readonly props: FormFieldProps;
}

/**
 * The description of a field, if its props give one.
 */
const FormFieldDescription = <Msg>(h: Html.H<Msg>, options: FormFieldDescriptionOptions) => {
  return pipe(
    Option.fromUndefinedOr(options.props.description),
    Option.map((description) => {
      return options.parts.description(h.p.class(styles.description)).children(description);
    }),
    Option.toArray,
  );
};

/**
 * A labelled form field on Effect UI kit's `Field`: its label names the control, its control points at its
 * description and, while it is invalid and enabled, at its error, which the field shows as an alert and marks the
 * control `aria-invalid`; a locked field disables its control. A form that validates with `Validation` passes
 * `fieldValidationProps` of the kit for `invalid` and `filled`.
 */
export const FormField = <Msg, Requirements>(h: Html.H<Msg>, options: FormFieldOptions<Msg, Requirements>) => {
  const { props } = options;
  const verdict = verdictOf(props);

  return Field(h, {
    key: options.key,
    props: {
      described: Predicate.isNotUndefined(props.description),
      disabled: props.disabled,
      filled: verdict.filled,
      id: props.id,
      invalid: verdict.invalid,
    },
    view: (field) => {
      return field.root(h.div.class(styles.field)).children(
        field.label(h.label.class(styles.label)).children(props.label),
        options.control(field),
        ...FormFieldDescription(h, {
          parts: field,
          props,
        }),
        field.error(h.p.class(styles.error))?.children(verdict.error),
      );
    },
  });
};
