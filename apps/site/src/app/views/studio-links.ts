import { String } from 'effect';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The draft and request ids of the generation a link points to, as the route map names them.
 */
type GenerationParams = Parameters<typeof studioRoutes.files.image.href>[0];

/**
 * The absolute URLs of the Studio pages and files on one public origin, which every view's links are built from.
 */
export interface StudioLinks {
  readonly connection: string;
  readonly download: (generation: GenerationParams) => string;
  readonly gallery: string;
  readonly group: (group: GenerationParams) => string;
  readonly image: (generation: GenerationParams) => string;
  readonly result: (generation: GenerationParams) => string;
}

/**
 * The links of the Studio on a public origin: the connection and gallery pages, a generation's stored image, its
 * download and result page, and a group's page.
 */
export const studioLinks = (origin: string): StudioLinks => {
  /**
   * The absolute URL of a Studio path on the origin.
   */
  const absolute = (path: string) => {
    return String.concat(origin, path);
  };

  return {
    connection: absolute(studioRoutes.pages.connection.href()),
    download: (generation) => {
      return absolute(studioRoutes.files.download.href(generation));
    },
    gallery: absolute(studioRoutes.pages.generations.href()),
    group: (group) => {
      return absolute(studioRoutes.pages.group.href(group));
    },
    image: (generation) => {
      return absolute(studioRoutes.files.image.href(generation));
    },
    result: (generation) => {
      return absolute(studioRoutes.pages.result.href(generation));
    },
  };
};
