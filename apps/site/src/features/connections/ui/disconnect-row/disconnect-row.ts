import type { Html } from '@effect/ui/html';
import { Button } from '@studio/ui/primitives/button/button.ts';

import { FormRoute } from '#src/shared/model/routes/form-route.ts';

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
 * The form that removes the saved key, posting to the server without JavaScript.
 */
const DisconnectRowForm = <Msg>(h: Html.H<Msg>, options: DisconnectRowOptions<Msg>) => {
  return h.form
    .attrs({
      action: FormRoute.print(FormRoute.Disconnect()),
      method: 'post',
    })
    .class(styles.form)
    .on('submit', options.onSubmit)
    .children(
      Button(h, {
        props: {
          disabled: options.props.isBusy,
          type: 'submit',
          variant: 'text',
        },
      })
        .id('disconnect')
        .children('Remove saved key'),
    );
};

/**
 * Confirmation that a key is saved, with the form that removes it: with JavaScript a submit sends `onSubmit`, and
 * without it the form posts to the server. Its button is locked while `isBusy`, as a change is in flight.
 */
export const DisconnectRow = <Msg>(h: Html.H<Msg>, options: DisconnectRowOptions<Msg>) => {
  return h.div.id('disconnect-row').class(styles.row).children(h.span.children('A key is securely saved.'), DisconnectRowForm(h, options));
};
