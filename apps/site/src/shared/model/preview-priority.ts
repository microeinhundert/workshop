/**
 * How soon a preview image is wanted: `main` for the one picture a view is about, `visible` for images on screen as
 * the view opens, and `deferred` for images that load as they come near the screen.
 */
export type PreviewPriority = 'deferred' | 'main' | 'visible';
