import type { Html } from '@effect/ui/html';
import { LoadingRegion } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Option, type Redacted } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTED_NOTICE, type ConnectionView, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionCard } from '#src/features/connections/ui/connection-card/connection-card.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';

/**
 * The result of the connection status query the card shows.
 */
type StatusResult = AsyncResult.AsyncResult<typeof ConnectionStateSchema.Type, CallFailure>;

/**
 * Props of {@link ConnectionStatusCard}: whether a change is in flight, the page's latest notice, the result of its
 * connection status query, and the server's rejection of the last key it was sent.
 */
export interface ConnectionStatusCardProps {
  readonly busy: boolean;
  readonly notice: Option.Option<PageNotice>;
  readonly rejection: Option.Option<string>;
  readonly status: StatusResult;
}

/**
 * The connection status drawn while it loads: no saved key, the state a new user starts in.
 */
const STAND_IN_STATUS = Placeholder.make(ConnectionStateSchema, {
  connected: false,
});

/**
 * No notice: the status region stays empty.
 */
const NO_NOTICE: PageNotice = {
  failed: false,
  message: '',
};

/**
 * Whether a notice confirms the opposite of the saved state the status query loaded, as a `?notice=removed` address
 * reopened while a key is saved does: a confirmation never contradicts the state the card shows beside it.
 */
const contradictsStatus = (notice: PageNotice, status: StatusResult) => {
  const loaded = Placeholder.of(status, STAND_IN_STATUS);

  if (Placeholder.isPlaceholder(loaded)) {
    return false;
  }

  if (loaded.value.connected) {
    return notice.message === REMOVED_NOTICE;
  }

  return notice.message === CONNECTED_NOTICE;
};

/**
 * The notice the card shows: the page's latest notice unless it contradicts the loaded status, else the failure of a status query that never held a value,
 * else none.
 */
const shownNotice = (props: ConnectionStatusCardProps): PageNotice => {
  if (Option.isSome(props.notice) && !contradictsStatus(props.notice.value, props.status)) {
    return props.notice.value;
  }

  if (AsyncResult.isFailure(props.status) && props.status.pipe(AsyncResult.value, Option.isNone)) {
    return {
      failed: true,
      message: causeFailureMessage(props.status.cause),
    };
  }

  return NO_NOTICE;
};

/**
 * What the card shows: the saved state once loaded and the stand-in until then, the notice, and the forms disabled
 * while a change runs.
 */
const cardView = (props: ConnectionStatusCardProps): ConnectionView => {
  return {
    ...shownNotice(props),
    busy: props.busy,
    connected: Placeholder.of(props.status, STAND_IN_STATUS).value.connected,
  };
};

/**
 * Whether the status query has neither a value nor a failure yet, so the card draws the stand-in, inert. A failure
 * leaves the card live, with its message in the status region.
 */
const isStatusLoading = (status: StatusResult) => {
  if (AsyncResult.isFailure(status)) {
    return false;
  }

  return Placeholder.isPlaceholder(Placeholder.of(status, STAND_IN_STATUS));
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
 * The connection card over the result of the connection status query, which it holds no query of: drawn from the
 * stand-in status and inert while the status loads, announced as "Loading connection", and live once it loaded or
 * failed. A status that failed before it held a value shows its failure as the card's notice.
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
          view: cardView(options.props),
        },
      }),
    ],
  });
};
