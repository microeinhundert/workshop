import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { SheetActions } from '@microeinhundert/studio-ui/shared/ui/sheet-actions/sheet-actions.ts';

/**
 * Options of {@link SnapshotLightboxActions}.
 */
export interface SnapshotLightboxActionsOptions<Msg, Download extends View.Children<Msg>> {
  /**
   * The message that asks to copy the snapshot's ID.
   */
  readonly onCopy: Msg;
  /**
   * The download button, if the rights allow one.
   */
  readonly view: Download;
}

/**
 * The actions of the details side by side: the download as the primary one, when it is on offer, and Copy ID, which the
 * C key presses too, as the secondary one.
 */
export const SnapshotLightboxActions = <Msg, const Download extends View.Children<Msg>>(h: Html.H<Msg>, options: SnapshotLightboxActionsOptions<Msg, Download>) => {
  return SheetActions(h, {
    primary: options.view,
    secondary: ButtonControl(h, {
      onPress: options.onCopy,
      props: {
        type: 'button',
        variant: 'secondary',
      },
    })
      .attr('aria-keyshortcuts', 'C')
      .children('Copy ID'),
  }).key('actions');
};
