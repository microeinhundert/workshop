import { ChevronLeftIcon } from '@studio/icons/chevron-left.tsx';
import { IconButton } from '@studio/ui/components/icon-button/icon-button.tsx';
import { type ComponentProgram, onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { modal } from '@studio/ui/lib/modal.ts';
import { Effect } from 'effect';
import type { Handle } from 'remix/component';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.remix.tsx';

import styles from '#src/features/results/ui/image-viewer/image-viewer.module.css';

/**
 * Props of {@link ImageViewer}: the images it shows, the one it shows first, what closing it does, and what it does
 * when it is swiped to another image.
 */
interface ImageViewerProps {
  readonly images: readonly ViewerImage[];
  readonly onClose: ComponentProgram;
  readonly onShow: (index: number) => ComponentProgram;
  readonly start: number;
}

/**
 * The full-screen viewer a grid opens over itself, as a modal dialog: its back button and the Escape key close it.
 * Opening it focuses the dialog itself, not its first control, so no control shows a focus ring until the person moves
 * focus.
 */
export const ImageViewer = (handle: Handle<ImageViewerProps>) => {
  const escape = onEvent<HTMLDialogElement, 'cancel'>(handle, 'cancel', (event) => {
    return Effect.andThen(preventDefault(event), handle.props.onClose);
  });

  const close = onEvent(handle, 'click', () => {
    return handle.props.onClose;
  });

  return () => {
    const { images, onShow, start } = handle.props;

    return (
      <dialog aria-label="Image viewer" autofocus class={styles.viewer} id="viewer" mix={[modal(true), escape]}>
        <ViewerStage
          close={
            <IconButton id="viewer-close" label="Close viewer" mix={close} type="button">
              <ChevronLeftIcon />
            </IconButton>
          }
          images={images}
          onShow={onShow}
          start={start}
        />
      </dialog>
    );
  };
};
