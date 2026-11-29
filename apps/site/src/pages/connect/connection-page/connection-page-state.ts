import { Option, pipe, Predicate } from 'effect';

import { connectionNotice } from '#src/features/connections/model/connection-view.ts';
import type { ConnectionPageProps } from '#src/pages/connect/connection-page/connection-page-messages.ts';

/**
 * The notice the page opens with: the failure the server answered a posted key with, else the confirmation its
 * `notice` search parameter names, else none.
 */
export const initialNotice = (props: typeof ConnectionPageProps.Type) => {
  if (Predicate.isNotUndefined(props.rejection)) {
    return Option.some({
      failed: true,
      message: props.rejection,
    });
  }

  return pipe(
    Option.fromUndefinedOr(props.notice),
    Option.flatMap(connectionNotice),
    Option.map((message) => {
      return {
        failed: false,
        message,
      };
    }),
  );
};
