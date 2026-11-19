/**
 * Source id of the browser module that exports every hydrated component; the renderer resolves it to the
 * deployed, versioned Studio script.
 */
export const STUDIO_CLIENT_SOURCE = 'file:src/app/ui/client-components.ts';

/**
 * The client entry id of a hydrated component exported by the Studio client module.
 */
export const studioClientEntry = (exportName: string) => {
  return `${STUDIO_CLIENT_SOURCE}#${exportName}`;
};
