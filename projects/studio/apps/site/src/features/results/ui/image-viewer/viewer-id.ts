import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';

/**
 * The id of the image viewer's dialog, which the tile that opened it names as the one to give focus back to
 * (`data-final-focus`).
 */
export const VIEWER_ID = ModalIdSchema.make('viewer');
