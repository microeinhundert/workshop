import type { Html } from '@effect/ui/html';
import { Function, type Redacted } from 'effect';

import { isChangingKey } from '#src/features/connections/model/connection-view.ts';
import { ConnectionStatusCard, type ConnectionStatusCardProps } from '#src/features/connections/ui/connection-status-card/connection-status-card.ts';
import { DataErasure } from '#src/features/connections/ui/data-erasure/data-erasure.ts';
import { ConnectionPageMessage } from '#src/pages/connect/connection-page/connection-page-messages.ts';

import styles from '#src/pages/connect/connection-page/connection-page.module.css';

/**
 * The page's message for the key its key form submitted.
 */
const submittedKey = (key: Redacted.Redacted) => {
  return ConnectionPageMessage.SubmittedKey({
    key,
  });
};

/**
 * Options of {@link ConnectionPageColumn}.
 */
export interface ConnectionPageColumnOptions {
  /**
   * The props of the connection card.
   */
  readonly props: ConnectionStatusCardProps;
}

/**
 * The column of the connection card and the erasure card, which tells the page when the erasure starts and when it
 * ends, and which waits while a key change runs.
 */
export const ConnectionPageColumn = (h: Html.H<typeof ConnectionPageMessage.Type>, options: ConnectionPageColumnOptions) => {
  return h.div.class(styles.column).children(
    ConnectionStatusCard(h, {
      onConnect: submittedKey,
      onDisconnect: ConnectionPageMessage.SubmittedDisconnect(),
      props: options.props,
    }),
    DataErasure(h, {
      onEmit: {
        Erased: Function.constant(ConnectionPageMessage.SucceededErase()),
        FailedErase: Function.constant(ConnectionPageMessage.EndedErase()),
        StartedErase: Function.constant(ConnectionPageMessage.StartedErase()),
      },
      props: {
        isBlocked: isChangingKey(options.props.change),
      },
    }),
  );
};
