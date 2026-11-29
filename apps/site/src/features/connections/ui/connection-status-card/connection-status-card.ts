import type { Html } from '@effect/ui/html';
import { LoadingRegion } from '@studio/ui/primitives/loading/loading.ts';
import { Placeholder } from '@studio/ui/primitives/placeholder/placeholder.ts';
import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import type { ConnectionView } from '#src/features/connections/model/connection-view.ts';
import { ConnectionCard } from '#src/features/connections/ui/connection-card/connection-card.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';

/**
 * The result of the connection status query the card shows.
 */
type StatusResult = AsyncResult.AsyncResult<typeof ConnectionStateSchema.Type, CallFailure>;

/**
 * Props of {@link ConnectionStatusCard}: whether a change is in flight, the page's latest notice, the result of its
 * connection status query and how many keys the page was sent, which clears the key form as it grows.
 */
export interface ConnectionStatusCardProps {
  readonly busy: boolean;
  readonly notice: Option.Option<PageNotice>;
  readonly status: StatusResult;
  readonly submittedKeys: number;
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
 * The notice the card shows: the page's latest notice, else the failure of a status query that never held a value,
 * else none.
 */
const shownNotice = (props: ConnectionStatusCardProps): PageNotice => {
  if (Option.isSome(props.notice)) {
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
  readonly onConnect: (submitted: Html.SubmitPayload) => Msg;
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
          submittedKeys: options.props.submittedKeys,
          view: cardView(options.props),
        },
      }),
    ],
  });
};
