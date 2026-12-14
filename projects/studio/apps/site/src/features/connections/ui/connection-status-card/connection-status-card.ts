import type { Html } from '@effect/ui/html';
import { LoadingRegion } from '@microeinhundert/studio-ui';
import { Option, type Redacted } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { type ConnectionCardState, connectionCardView, type ConnectionStatusResult } from '#src/features/connections/model/connection-view.ts';
import { ConnectionCard } from '#src/features/connections/ui/connection-card/connection-card.ts';

/**
 * Props of {@link ConnectionStatusCard}: the change in flight, the page's latest outcome, the result of its connection
 * status query, and the server's rejection of the last key it was sent.
 */
export interface ConnectionStatusCardProps extends ConnectionCardState {
  readonly rejection: Option.Option<string>;
}

/**
 * Whether the status query has neither a value nor a failure yet, so the card draws the state a new user starts in,
 * inert. A failure leaves the card live, with its message in the status region.
 */
const isStatusLoading = (status: ConnectionStatusResult) => {
  if (AsyncResult.isFailure(status)) {
    return false;
  }

  return status.pipe(AsyncResult.value, Option.isNone);
};

/**
 * Options of {@link ConnectionStatusCard}: the messages it sends and its props.
 */
export interface ConnectionStatusCardOptions<Msg> {
  readonly onConnect: (key: Redacted.Redacted) => Msg;
  readonly onDisconnect: Msg;
  readonly props: ConnectionStatusCardProps;
}

/**
 * The connection card over the result of the connection status query, which it holds no query of: drawn without a saved
 * key and inert while the status loads, announced as "Loading connection", and live once it loaded or failed. A status
 * that failed before it held a value shows its failure as the card's notice (`connectionCardView`).
 */
export const ConnectionStatusCard = <Msg>(h: Html.H<Msg>, options: ConnectionStatusCardOptions<Msg>) => {
  return LoadingRegion(h, {
    props: {
      isLoading: isStatusLoading(options.props.status),
      label: 'Loading connection',
    },
    view: [
      ConnectionCard(h, {
        onConnect: options.onConnect,
        onDisconnect: options.onDisconnect,
        props: {
          rejection: options.props.rejection,
          view: connectionCardView(options.props),
        },
      }),
    ],
  });
};
