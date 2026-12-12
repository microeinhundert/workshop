import type { Html } from '@effect/ui/html';
import { AlertIcon } from '@microeinhundert/studio-icons/shared/ui/alert.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';

import { PageState } from '#src/shared/ui/page-state/page-state.ts';

/**
 * Props of {@link PageFailure}: the message of the failure, shown under the title.
 */
export interface PageFailureProps {
  readonly message: string;
}

/**
 * Options of {@link PageFailure}.
 */
export interface PageFailureOptions<Msg> {
  /**
   * The message that asks the page to load again.
   */
  readonly onRetry: Msg;
  /**
   * The props of {@link PageFailure}.
   */
  readonly props: PageFailureProps;
}

/**
 * The state every page shows when its query failed before it held anything, the {@link PageState} of a failure: an
 * alert icon, the title, the failure's message announced as an alert and "Try again", which sends `onRetry` for the
 * page to refetch its query.
 */
export const PageFailure = <Msg>(h: Html.H<Msg>, options: PageFailureOptions<Msg>) => {
  return PageState(h, {
    action: [
      ButtonControl(h, {
        onPress: options.onRetry,
        props: {
          type: 'button',
          variant: 'secondary',
        },
      }).children('Try again'),
    ],
    icon: [AlertIcon(h)],
    props: {
      isFailure: true,
      text: options.props.message,
      title: 'Something went wrong',
    },
  });
};
