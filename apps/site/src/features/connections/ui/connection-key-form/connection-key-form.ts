import { Component, Mount } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { Effect, Schema, Stream } from 'effect';

import { type ConnectionView, submitLabel } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyField } from '#src/features/connections/ui/connection-key-field/connection-key-field.ts';
import { FormRoute } from '#src/shared/model/routes/form-route.ts';

import styles from '#src/features/connections/ui/connection-key-form/connection-key-form.module.css';

/**
 * Resets the form for every count of submitted keys after the first in `counts`, the count the form mounted with, so
 * a mounted form is left as it is and an entered key does not linger in the page once it was submitted.
 */
export const clearOnEachSubmission = (form: HTMLFormElement, counts: Stream.Stream<unknown>) => {
  return counts.pipe(
    Stream.drop(1),
    Stream.runForEach(() => {
      return Effect.sync(() => {
        form.reset();
      });
    }),
  );
};

/**
 * Clears the key form each time the page counts another submitted key, so a submitted key never stays in its field
 * ({@link clearOnEachSubmission}).
 */
export const ClearKeyForm = Mount.make(
  'ClearKeyForm',
  {
    args: {
      submittedKeys: Schema.Finite,
    },
  },
  (node: HTMLFormElement, _args, changes) => {
    return clearOnEachSubmission(node, changes).pipe(Effect.as(Component.noop));
  },
);

/**
 * Options of {@link ConnectionKeyFormSubmit}: the page it labels itself for, as its `props`.
 */
interface ConnectionKeyFormSubmitOptions {
  readonly props: ConnectionView;
}

/**
 * The form's submit button, whose label reflects a running verification and whether a key is already saved.
 */
const ConnectionKeyFormSubmit = <Msg>(h: Html.H<Msg>, options: ConnectionKeyFormSubmitOptions) => {
  const view = options.props;

  return Button(h, {
    props: {
      disabled: view.busy,
      isWide: true,
      type: 'submit',
      variant: 'primary',
    },
  })
    .id('connect')
    .class(styles.submit)
    .children(submitLabel(view));
};

/**
 * Props of {@link ConnectionKeyForm}: the keys submitted so far and the page it shows.
 */
export interface ConnectionKeyFormProps {
  readonly submittedKeys: number;
  readonly view: ConnectionView;
}

/**
 * Options of {@link ConnectionKeyForm}: the message its submit sends and its props.
 */
export interface ConnectionKeyFormOptions<Msg> {
  readonly onSubmit: (submitted: Html.SubmitPayload) => Msg;
  readonly props: ConnectionKeyFormProps;
}

/**
 * The form that submits a new BFL API key for verification and storage: with JavaScript a submit sends `onSubmit` with
 * the form's fields, and without it the form posts to the server. It is locked while the page verifies a key, and
 * cleared whenever `submittedKeys`, the page's count of the keys it was sent, grows. It is a plain form, not the
 * Studio's `Form`: the kit's form logs every named field of a submit unredacted, and the key's field must be named for
 * the post without JavaScript, so the submit goes straight to the page's redacted message.
 */
export const ConnectionKeyForm = <Msg>(h: Html.H<Msg>, options: ConnectionKeyFormOptions<Msg>) => {
  return h.form
    .attrs({
      action: FormRoute.print(FormRoute.Connect()),
      method: 'post',
    })
    .id('connection-form')
    .class(styles.form)
    .on('submit', options.onSubmit)
    .onMount(
      ClearKeyForm({
        submittedKeys: options.props.submittedKeys,
      }),
    )
    .children(
      ...ConnectionKeyField(h, {
        props: {
          isDisabled: options.props.view.busy,
        },
      }),
      ConnectionKeyFormSubmit(h, {
        props: options.props.view,
      }),
    );
};
