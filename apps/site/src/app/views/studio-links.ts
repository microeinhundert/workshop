import { String } from 'effect';

import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The draft and request ids of the generation a link points to, as the route map names them.
 */
type GenerationParams = Parameters<typeof studioRoutes.files.image.href>[0];

/**
 * The draft and request ids of a generation and the number of one of its reference images, as the route map names
 * them.
 */
type ReferenceParams = Parameters<typeof studioRoutes.files.referenceImage.href>[0];

/**
 * The absolute URLs of the Studio pages and files on one public origin, which every view's links are built from.
 */
export interface StudioLinks {
  readonly connection: string;
  readonly download: (generation: GenerationParams) => string;
  readonly group: (group: GenerationParams) => string;
  readonly image: (generation: GenerationParams) => string;
  readonly library: string;
  readonly referenceDownload: (reference: ReferenceParams) => string;
  readonly referenceImage: (reference: ReferenceParams) => string;
  readonly result: (generation: GenerationParams) => string;
}

/**
 * The links of the Studio on a public origin: the connection and library pages, a generation's stored image, its
 * download and result page, the previews and downloads of its reference images, and a group's page.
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
    group: (group) => {
      return absolute(studioRoutes.pages.group.href(group));
    },
    image: (generation) => {
      return absolute(studioRoutes.files.image.href(generation));
    },
    library: absolute(studioRoutes.pages.library.href()),
    referenceDownload: (reference) => {
      return absolute(studioRoutes.files.referenceDownload.href(reference));
    },
    referenceImage: (reference) => {
      return absolute(studioRoutes.files.referenceImage.href(reference));
    },
    result: (generation) => {
      return absolute(studioRoutes.pages.result.href(generation));
    },
  };
};
