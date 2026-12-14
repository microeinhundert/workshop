import type { Html } from '@effect/ui/html';
import { AlertIcon } from '@microeinhundert/studio-icons';
import { ButtonControl, LoadingRegion } from '@microeinhundert/studio-ui';

import { LOADING_MESSAGE } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/results/ui/result-details/result-details.module.css';

/**
 * Options of {@link ResultDetailsFailure}.
 */
export interface ResultDetailsFailureOptions<Msg> {
  /**
   * The press that loads the details again.
   */
  readonly onRetry: Msg;
  /**
   * Why the details could not load, and whether they load again.
   */
  readonly props: {
    readonly isWaiting: boolean;
    readonly message: string;
  };
}

/**
 * Why the details could not load, under an alert icon in a danger-tinted lens, with the button that loads them again.
 * While they load again the failure stays, busy, and a press of the button asks nothing more: every press would restart
 * the fetch in flight.
 */
export const ResultDetailsFailure = <Msg>(h: Html.H<Msg>, options: ResultDetailsFailureOptions<Msg>) => {
  const { onRetry, props } = options;

  return LoadingRegion(h, {
    props: {
      isLoading: false,
      isWaiting: props.isWaiting,
      label: LOADING_MESSAGE,
    },
    view: [
      h.div.class(styles.failure).children(
        h.span.class(styles.alert).children(AlertIcon(h)),
        h.p.class(styles.failureTitle).children('Details unavailable'),
        h.output.class(styles.message).children(props.message),
        ButtonControl(h, {
          onPress: onRetry,
          props: {
            type: 'button',
            variant: 'secondary',
          },
        })
          .attr('id', 'details-retry')
          .children('Try again'),
      ),
    ],
  });
};
