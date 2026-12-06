import type { Html } from '@effect/ui/html';
import { Function, Option } from 'effect';

import styles from '#src/app/ui/studio-app/studio-app.module.css';

/**
 * Options of {@link StudioAppUndoFailure}.
 */
interface StudioAppUndoFailureOptions {
  /**
   * Why the last undo of a rejection failed, if it did.
   */
  readonly props: Option.Option<string>;
}

/**
 * The notice that says a rejection could not be taken back: the root cannot post to its own toasts, so it says it as an
 * alert of its own, until the next undo works or the page (`pageKeyOf`) changes.
 */
export const StudioAppUndoFailure = <Msg>(h: Html.H<Msg>, options: StudioAppUndoFailureOptions) => {
  return Option.match(options.props, {
    onNone: Function.constant([]),
    onSome: (message) => {
      return [h.p.attr('role', 'alert').class(styles.notice).children(message)];
    },
  });
};
