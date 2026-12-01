import type { Html } from '@effect/ui/html';
import type { Cause } from 'effect';

import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { PageFailure } from '#src/shared/ui/page-failure/page-failure.ts';

/**
 * Props of {@link PageFailureCause}: the cause a query failed with, which a failed query result holds as it is.
 */
export interface PageFailureCauseProps {
  readonly cause: Cause.Cause<StreamFailure>;
}

/**
 * Options of {@link PageFailureCause}: its `props`.
 */
export interface PageFailureCauseOptions {
  readonly props: PageFailureCauseProps;
}

/**
 * The {@link PageFailure} of a query that failed with the cause, under the message the cause is told as.
 */
export const PageFailureCause = <Msg>(h: Html.H<Msg>, options: PageFailureCauseOptions) => {
  return PageFailure(h, {
    props: {
      message: causeFailureMessage(options.props.cause),
    },
  });
};
