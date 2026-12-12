import type { Component, View } from '@effect/ui';
import { Form } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { Function } from 'effect';

/**
 * What the view of a {@link FormControl} gets: Effect UI kit's `Form` parts, its `root` for the `<form>` element.
 */
export type FormParts = Component.Headless.Parts<typeof Form>;

/**
 * Options of {@link FormControl}: the key that tells it apart from the other forms of its parent, if it has any; the
 * message a submit sends with the form's named fields, left out for a form whose fields act as they change, whose
 * submit sends nothing; and its view, which draws the `<form>` with `form.root(h.form)`.
 */
export interface FormOptions<Msg, Requirements> {
  readonly key?: string;
  readonly onSubmit?: (submitted: Html.SubmitPayload) => Msg;
  readonly view: (form: FormParts) => View.Content<Msg, Requirements>;
}

/**
 * A form on Effect UI kit's `Form`: its root sets `novalidate`, a submit sends `onSubmit` with the form's named fields
 * instead of leaving the page, and focus moves to the first control marked `aria-invalid` once the submit has
 * rendered. The view draws the `<form>` with the `root` part, so its `action` and `method` still post the form without
 * JavaScript.
 */
export const FormControl = <Msg, Requirements>(h: Html.H<Msg>, options: FormOptions<Msg, Requirements>) => {
  return Form(h, {
    key: options.key,
    onEmit: {
      Submitted: options.onSubmit ?? Function.constUndefined,
    },
    view: options.view,
  });
};
