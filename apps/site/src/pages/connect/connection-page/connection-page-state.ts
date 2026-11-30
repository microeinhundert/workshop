import { Option, pipe } from 'effect';

import { connectionNotice } from '#src/features/connections/model/connection-view.ts';
import type { ConnectionPageProps } from '#src/pages/connect/connection-page/connection-page-messages.ts';

/**
 * The rejection the page opens with: the failure the server answered a key posted without JavaScript with, if any.
 */
export const initialRejection = (props: typeof ConnectionPageProps.Type) => {
  return Option.fromUndefinedOr(props.initialRejection);
};

/**
 * The notice the page opens with: the confirmation its `initialNotice` prop names, else none.
 */
export const openingNotice = (props: typeof ConnectionPageProps.Type) => {
  return pipe(
    Option.fromUndefinedOr(props.initialNotice),
    Option.flatMap(connectionNotice),
    Option.map((message) => {
      return {
        failed: false,
        message,
      };
    }),
  );
};
