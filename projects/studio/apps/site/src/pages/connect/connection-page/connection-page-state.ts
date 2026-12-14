import { Option } from 'effect';

import { connectionOutcome } from '#src/features/connections/model/connection-view.ts';
import type { ConnectionPageProps } from '#src/pages/connect/connection-page/connection-page-messages.ts';

/**
 * The rejection the page opens with: the failure the server answered a key posted without JavaScript with, if any.
 */
export const initialRejection = (props: typeof ConnectionPageProps.Type) => {
  return Option.fromUndefinedOr(props.initialRejection);
};

/**
 * The outcome the page opens with: the one its `initialNotice` prop names, else none.
 */
export const openingNotice = (props: typeof ConnectionPageProps.Type) => {
  return Option.flatMap(Option.fromUndefinedOr(props.initialNotice), connectionOutcome);
};
