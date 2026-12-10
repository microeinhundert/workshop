import { Effect } from 'effect';

/**
 * The attribute of the document element that says the page's client has hydrated: until then a press on a
 * server-rendered control does nothing, so the browser tests wait for it before they interact.
 */
export const HYDRATED_ATTRIBUTE = 'data-hydrated';

/**
 * Marks the document root its caller, the hydrate program, passes in once the app has adopted the server's DOM
 * ({@link HYDRATED_ATTRIBUTE}); it touches no global.
 */
export const markHydrated = (root: Element) => {
  return Effect.sync(() => {
    root.setAttribute(HYDRATED_ATTRIBUTE, 'true');
  });
};
