import { pipe, String, Struct } from 'effect';

import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The draft and request ids of a generation and the number of one of its reference images, as the file route names
 * them.
 */
type ReferenceParams = Extract<
  typeof FileRoute.Type,
  {
    readonly _tag: 'ReferenceImage';
  }
>['params'];

/**
 * The absolute URLs of the Studio pages and files on one public origin, which every view's links are built from, and
 * that origin.
 */
export interface StudioLinks {
  readonly connection: string;
  readonly download: (generation: GenerationRef) => string;
  readonly group: (group: GenerationRef) => string;
  readonly image: (generation: GenerationRef) => string;
  readonly library: string;
  readonly origin: string;
  readonly referenceDownload: (reference: ReferenceParams) => string;
  readonly referenceImage: (reference: ReferenceParams) => string;
  readonly result: (generation: GenerationRef) => string;
}

/**
 * Prints an absolute URL of a Studio path on the origin.
 */
type Absolute = (path: string) => string;

/**
 * The links of the Studio pages on a public origin.
 */
const pageLinks = (absolute: Absolute) => {
  return {
    connection: absolute(StudioRoute.print(StudioRoute.Connection())),
    group: (group: GenerationRef) => {
      return absolute(
        StudioRoute.print(
          StudioRoute.Group({
            params: group,
          }),
        ),
      );
    },
    library: absolute(StudioRoute.print(StudioRoute.Library())),
    result: (generation: GenerationRef) => {
      return absolute(
        StudioRoute.print(
          StudioRoute.Result({
            params: generation,
          }),
        ),
      );
    },
  };
};

/**
 * The links of the files of a generation on a public origin.
 */
const fileLinks = (absolute: Absolute) => {
  return {
    download: (generation: GenerationRef) => {
      return absolute(
        FileRoute.print(
          FileRoute.Download({
            params: generation,
          }),
        ),
      );
    },
    image: (generation: GenerationRef) => {
      return absolute(
        FileRoute.print(
          FileRoute.Image({
            params: generation,
          }),
        ),
      );
    },
  };
};

/**
 * The links of the reference images of a generation on a public origin.
 */
const referenceLinks = (absolute: Absolute) => {
  return {
    referenceDownload: (reference: ReferenceParams) => {
      return absolute(
        FileRoute.print(
          FileRoute.ReferenceDownload({
            params: reference,
          }),
        ),
      );
    },
    referenceImage: (reference: ReferenceParams) => {
      return absolute(
        FileRoute.print(
          FileRoute.ReferenceImage({
            params: reference,
          }),
        ),
      );
    },
  };
};

/**
 * The links of the Studio on a public origin: the connection and library pages, a generation's stored image, its
 * download and result page, the previews and downloads of its reference images, and a group's page.
 */
export const studioLinks = (origin: string): StudioLinks => {
  /**
   * The absolute URL of a Studio path on the origin.
   */
  const absolute: Absolute = (path) => {
    return String.concat(origin, path);
  };

  return pipe(
    pageLinks(absolute),
    Struct.assign(fileLinks(absolute)),
    Struct.assign(referenceLinks(absolute)),
    Struct.assign({
      origin,
    }),
  );
};
