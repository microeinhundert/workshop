import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Option } from 'effect';

/**
 * What the lightbox draws of the photograph: its address and the name it is read by.
 */
export interface LightboxPicture {
  readonly alt: string;
  readonly src: string;
}

/**
 * What the lightbox knows of the photograph it shows: the gallery's own record of it, if the gallery holds it, and its
 * detail once that has loaded.
 */
export interface LightboxPictureSources {
  readonly card: Option.Option<Snapshot>;
  readonly detail: Option.Option<SnapshotDetail>;
}

/**
 * The picture the lightbox draws: the detail's large preview once it has loaded, until then the thumbnail the grid
 * already loaded, none when the gallery does not hold the snapshot either.
 */
export const lightboxPicture = (sources: LightboxPictureSources): Option.Option<LightboxPicture> => {
  const loaded = Option.map(sources.detail, (detail) => {
    return {
      alt: detail.title,
      src: detail.preview.url,
    };
  });

  return Option.orElse(loaded, () => {
    return Option.map(sources.card, (snapshot) => {
      return {
        alt: snapshot.title,
        src: snapshot.thumbnail.url,
      };
    });
  });
};
