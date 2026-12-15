import { Command } from '@effect/ui';
import { Html, HtmlCommand } from '@effect/ui/html';
import { ButtonControl } from '@microeinhundert/studio-ui';
import { Option } from 'effect';

import { submitLabel } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyField, KEY_INPUT } from '#src/features/connections/ui/connection-key-field/connection-key-field.ts';
import { ConnectionKeyFormEvents, ConnectionKeyFormMessage, ConnectionKeyFormModel, ConnectionKeyFormProps } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';
import { ConnectionKeyValidation, emptyKeyForm, keyFieldState } from '#src/features/connections/ui/connection-key-form/connection-key-form-state.ts';
import { FormRoute } from '#src/shared/model/routes/server-route.ts';

import styles from '#src/features/connections/ui/connection-key-form/connection-key-form.module.css';

/**
 * Options of {@link ConnectionKeyFormSubmit}.
 */
interface ConnectionKeyFormSubmitOptions {
  /**
   * The form's props, which it labels itself for.
   */
  readonly props: typeof ConnectionKeyFormProps.Type;
}

/**
 * The form's submit button, whose label reflects a running verification and whether a key is already saved.
 */
const ConnectionKeyFormSubmit = <Msg>(h: Html.H<Msg>, options: ConnectionKeyFormSubmitOptions) => {
  const { busy, connected, verifying } = options.props;

  return ButtonControl(h, {
    props: {
      disabled: busy,
      isWide: true,
      type: 'submit',
      variant: 'primary',
    },
  })
    .id('connect')
    .class(styles.submit)
    .children(
      submitLabel({
        busy,
        connected,
        failed: false,
        message: '',
        verifying,
      }),
    );
};

/**
 * The form that submits a new BFL API key for verification and storage: with JavaScript a submit checks the key against
 * the rules the server checks, shows an invalid key as the field's error, focuses the field and tells the page nothing,
 * and sends a valid key to the page, redacted, clearing the field; without JavaScript the form posts to the server.
 * It is locked while the page verifies a key and shows the server's rejection on the field until a key is typed. It
 * is a plain form with `novalidate`, not the Studio's `Form`: the kit's form logs every named field of a submit
 * unredacted, and the key's field must be named for the post without JavaScript. Its state holds a redacted key, so
 * the form neither restores nor hydrates; its only child is the kit `Field` of its key, whose focus state goes with it.
 */
export const ConnectionKeyForm = Html.component({
  events: ConnectionKeyFormEvents,
  message: ConnectionKeyFormMessage,
  model: ConnectionKeyFormModel,
  name: 'ConnectionKeyForm',
  props: ConnectionKeyFormProps,
}).make({
  init: () => {
    return {
      form: emptyKeyForm(),
    };
  },
  update: {
    SubmittedForm: ($) => {
      if ($.props.busy) {
        return $.model;
      }

      const form = ConnectionKeyValidation.submit($.model.form);

      return Option.match(ConnectionKeyValidation.validate(form).value, {
        onNone: () => {
          return $.evolve({
            form,
          }).run(
            HtmlCommand.Focus.make({
              ref: KEY_INPUT,
            }).pipe(Command.asNoop),
          );
        },
        onSome: ({ key }) => {
          return $.set({
            form: emptyKeyForm(),
          }).emit(
            ConnectionKeyFormEvents.Submitted({
              key,
            }),
          );
        },
      });
    },
    UpdatedKey: ($, { key }) => {
      if ($.props.busy) {
        return $.model;
      }

      return $.evolve({
        form: (form) => {
          return ConnectionKeyValidation.change(form, 'key', key);
        },
      });
    },
  },
  view: (h, model) => {
    return h.form
      .attrs({
        action: FormRoute.print(FormRoute.Connect()),
        method: 'post',
        novalidate: '',
      })
      .id('connection-form')
      .class(styles.form)
      .on('submit', ConnectionKeyFormMessage.SubmittedForm())
      .children(
        ConnectionKeyField(h, {
          onEnter: (key) => {
            return ConnectionKeyFormMessage.UpdatedKey({
              key,
            });
          },
          props: {
            busy: h.props.busy,
            key: model.form.values.key,
            state: keyFieldState(model.form, h.props.rejection),
          },
        }),
        ConnectionKeyFormSubmit(h, {
          props: h.props,
        }),
      );
  },
});
