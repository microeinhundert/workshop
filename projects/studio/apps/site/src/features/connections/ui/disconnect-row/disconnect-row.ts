import type { Html } from '@effect/ui/html';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { FormControl } from '@microeinhundert/studio-ui/shared/ui/form/form.ts';
import { Function } from 'effect';

import { FormRoute } from '#src/shared/model/routes/server-route.ts';

import styles from '#src/features/connections/ui/disconnect-row/disconnect-row.module.css';

/**
 * Props of {@link DisconnectRow}: whether a change is in flight.
 */
export interface DisconnectRowProps {
  readonly isBusy: boolean;
}

/**
 * Options of {@link DisconnectRow}: the message its submit sends and its props.
 */
export interface DisconnectRowOptions<Msg> {
  readonly onSubmit: Msg;
  readonly props: DisconnectRowProps;
}

/**
 * The form that removes the saved key, on the Studio's {@link FormControl}, posting to the server without JavaScript.
 */
const DisconnectRowForm = <Msg>(h: Html.H<Msg>, options: DisconnectRowOptions<Msg>) => {
  return FormControl(h, {
    key: 'disconnect',
    onSubmit: Function.constant(options.onSubmit),
    view: (form) => {
      return form
        .root(h.form)
        .attrs({
          action: FormRoute.print(FormRoute.Disconnect()),
          method: 'post',
        })
        .class(styles.form)
        .children(
          ButtonControl(h, {
            props: {
              disabled: options.props.isBusy,
              type: 'submit',
              variant: 'text',
            },
          })
            .id('disconnect')
            .children('Remove saved key'),
        );
    },
  });
};

/**
 * Confirmation that a key is saved, with the form that removes it: with JavaScript a submit sends `onSubmit`, and
 * without it the form posts to the server. Its button is locked while `isBusy`, as a change is in flight.
 */
export const DisconnectRow = <Msg>(h: Html.H<Msg>, options: DisconnectRowOptions<Msg>) => {
  return h.div.id('disconnect-row').class(styles.row).children(h.span.children('A key is securely saved.'), DisconnectRowForm(h, options));
};
