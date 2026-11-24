import type { Handle } from 'remix/component';

import { generationDeletion } from '#src/features/generations/model/deletion-target.ts';
import { deletionRequest } from '#src/features/generations/ui/deletion-flow.tsx';
import { FavoriteToggle } from '#src/features/generations/ui/favorite-toggle/favorite-toggle.tsx';
import { imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ViewerDetails } from '#src/features/results/ui/viewer-details/viewer-details.tsx';

import styles from '#src/features/results/ui/viewer-actions/viewer-actions.module.css';

/**
 * Props of {@link ViewerActions}: the image the actions apply to.
 */
interface ViewerActionsProps {
  readonly image: ViewerImage;
}

/**
 * The glass action bar under a slide: the favorite star and the details of a finished image, and deleting it.
 */
export const ViewerActions = (handle: Handle<ViewerActionsProps>) => {
  const requestDeletion = deletionRequest(handle, () => {
    return generationDeletion(handle.props.image.favorite);
  });

  return () => {
    const { image } = handle.props;
    const isReady = imageState(image) === 'ready';

    return (
      <div class={styles.actions}>
        {isReady && <FavoriteToggle generation={image.favorite} />}
        {isReady && <ViewerDetails address={image.favorite} />}
        <button aria-label="Delete" class={styles.delete} mix={requestDeletion} type="button">
          <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" viewBox="0 0 24 24">
            <path d="M4.5 7h15M10 3.5h4M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7" />
          </svg>
        </button>
      </div>
    );
  };
};
