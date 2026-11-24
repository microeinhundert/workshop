import { type ComponentProgram, onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { modal } from '@studio/ui/lib/modal.ts';
import { Effect } from 'effect';
import type { Handle } from 'remix/component';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerStage } from '#src/features/results/ui/viewer-stage/viewer-stage.tsx';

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
      <dialog aria-label="Image viewer" class={styles.viewer} id="viewer" mix={[modal(true), escape]}>
        <ViewerStage
          close={
            <button aria-label="Close viewer" id="viewer-close" mix={close} type="button">
              <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" viewBox="0 0 24 24">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          }
          images={images}
          onShow={onShow}
          start={start}
        />
      </dialog>
    );
  };
};
