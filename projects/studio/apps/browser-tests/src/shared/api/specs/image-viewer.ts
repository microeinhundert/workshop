import type { Page } from '@playwright/test';

/**
 * The image viewer of a grid, the modal dialog named "Image viewer", by its role and name. It identifies the viewer
 * only: the Effect UI viewer is a zero-size top-layer `<dialog>` around its full-screen popup, so its visibility is
 * checked on its content ({@link viewerImages}).
 */
export const imageViewer = (page: Page) => {
  return page.getByRole('dialog', {
    name: 'Image viewer',
  });
};

/**
 * The strip of images inside the image viewer, named "Images", which is on screen exactly while the viewer is open.
 */
export const viewerImages = (page: Page) => {
  return imageViewer(page).getByLabel('Images', {
    exact: true,
  });
};
