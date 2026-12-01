import type { Html } from '@effect/ui/html';
import { LoadingText } from '@studio/ui/shared/ui/loading/loading.ts';
import { SheetActions } from '@studio/ui/shared/ui/sheet-actions/sheet-actions.ts';
import { Array } from 'effect';

import styles from '#src/features/results/ui/result-details/result-details.module.css';

/**
 * Options of {@link ResultDetailsPendingActions}: the image's format name, as `props`.
 */
export interface ResultDetailsPendingActionsOptions {
  readonly props: string;
}

/**
 * The actions while the details load: a shimmering pill of each action's size.
 */
export const ResultDetailsPendingActions = <Msg>(h: Html.H<Msg>, options: ResultDetailsPendingActionsOptions) => {
  return SheetActions(h, {
    view: Array.map([`Download ${options.props}`, 'Repeat'], (label) => {
      return LoadingText(h, {
        props: {
          isPlaceholder: true,
        },
      })
        .class(styles.pendingAction)
        .children(label);
    }),
  });
};
