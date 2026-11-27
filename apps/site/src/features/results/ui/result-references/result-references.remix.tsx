import { DownloadIcon } from '@studio/icons/download.tsx';
import { Skeleton } from '@studio/ui/components/skeleton/skeleton.tsx';
import { Array, Struct } from 'effect';
import type { Handle } from 'remix/component';

import { scopedId } from '#src/features/results/model/details-scope.ts';
import { referenceLabel, type ResultReference } from '#src/features/results/model/result-references.ts';
import { REFERENCE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/result-references/result-references.module.css';

/**
 * Props of {@link ResultReferencesTile}: the reference image it shows, and the scope its section stands in, if any.
 */
interface ResultReferencesTileProps {
  readonly reference: ResultReference;
  readonly scope?: string;
}

/**
 * One reference image as a square tile with its label below, and an icon-only button over its corner that downloads
 * the original as it was uploaded.
 */
const ResultReferencesTile = (handle: Handle<ResultReferencesTileProps>) => {
  return () => {
    const { reference, scope } = handle.props;
    const label = referenceLabel(reference);

    return (
      <li class={styles.item}>
        <figure class={styles.figure}>
          <span class={styles.tile}>
            <PreviewImage alt={label} class={styles.picture} fallback="labelled" sizes={REFERENCE_TILE_SIZES} src={reference.previewUrl} view="tile" />
            <a aria-label={`Download the original ${label} image`} class={styles.download} download href={reference.downloadUrl} id={scopedId(scope, `reference-download-${reference.imageNumber}`)}>
              <DownloadIcon />
            </a>
          </span>
          <figcaption class={styles.caption}>{label}</figcaption>
        </figure>
      </li>
    );
  };
};

/**
 * How many reference tiles stand in while the references load: the scene, the person and one further reference, one
 * row of the grid.
 */
const PENDING_TILES = 3;

/**
 * The reference images while they load: their heading over one row of placeholder tiles, each with the line its name
 * will stand on.
 */
export const ResultReferencesPending = () => {
  return () => {
    return (
      <section class={styles.references}>
        <h3 class={styles.heading}>References</h3>
        <ul class={styles.grid}>
          {Array.makeBy(PENDING_TILES, (index) => {
            return (
              <li class={styles.item} key={index}>
                <span class={styles.figure}>
                  <Skeleton form="block" />
                  <Skeleton class={styles.pendingCaption} form="line" width="half" />
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
};

/**
 * Props of {@link ResultReferences}: the reference images the generation was submitted with, and the scope the
 * section stands in, if any.
 */
interface ResultReferencesProps {
  readonly references: readonly ResultReference[];
  readonly scope?: string;
}

/**
 * The reference images a generation was submitted with, scene and person first, as a grid under their heading;
 * nothing when it has none.
 */
export const ResultReferences = (handle: Handle<ResultReferencesProps>) => {
  return () => {
    const { references, scope } = handle.props;
    const titleId = scopedId(scope, 'references-title');

    if (!Array.isReadonlyArrayNonEmpty(references)) {
      return null;
    }

    return (
      <section aria-labelledby={titleId} class={styles.references}>
        <h3 class={styles.heading} id={titleId}>
          References
        </h3>
        <ul class={styles.grid}>
          {Array.map(references, (reference) => {
            return <ResultReferencesTile key={reference.tag} reference={reference} {...Struct.pick(handle.props, ['scope'])} />;
          })}
        </ul>
      </section>
    );
  };
};
