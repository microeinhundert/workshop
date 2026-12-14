import type { Html } from '@effect/ui/html';
import { LoadingText, SheetActions } from '@microeinhundert/studio-ui';

import { downloadLabel } from '#src/features/results/model/file-labels.ts';
import { REPEAT_COPY } from '#src/features/results/model/repeat-display.ts';

import styles from '#src/features/results/ui/result-details/result-details.module.css';

/**
 * Options of {@link ResultDetailsPendingActions}.
 */
export interface ResultDetailsPendingActionsOptions {
  /**
   * The image's format name.
   */
  readonly props: string;
}

/**
 * Options of {@link ResultDetailsPendingAction}.
 */
interface ResultDetailsPendingActionOptions {
  /**
   * The label of the action it stands in for.
   */
  readonly props: string;
}

/**
 * A shimmering pill of the size of the action it stands in for.
 */
const ResultDetailsPendingAction = <Msg>(h: Html.H<Msg>, options: ResultDetailsPendingActionOptions) => {
  return LoadingText(h, {
    props: {
      isPlaceholder: true,
    },
  })
    .class(styles.pendingAction)
    .children(options.props);
};

/**
 * The actions while the details load: a shimmering pill of each action's size.
 */
export const ResultDetailsPendingActions = <Msg>(h: Html.H<Msg>, options: ResultDetailsPendingActionsOptions) => {
  return SheetActions(h, {
    primary: ResultDetailsPendingAction(h, {
      props: downloadLabel(options.props),
    }),
    secondary: ResultDetailsPendingAction(h, {
      props: REPEAT_COPY.action,
    }),
  });
};
