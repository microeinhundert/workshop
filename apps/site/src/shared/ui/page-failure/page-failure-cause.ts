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
 * Options of {@link PageFailureCause}: the message that asks the page to load again, and its `props`.
 */
export interface PageFailureCauseOptions<Msg> {
  readonly onRetry: Msg;
  readonly props: PageFailureCauseProps;
}

/**
 * The {@link PageFailure} of a query that failed with the cause, under the message the cause is told as.
 */
export const PageFailureCause = <Msg>(h: Html.H<Msg>, options: PageFailureCauseOptions<Msg>) => {
  return PageFailure(h, {
    onRetry: options.onRetry,
    props: {
      message: causeFailureMessage(options.props.cause),
    },
  });
};
