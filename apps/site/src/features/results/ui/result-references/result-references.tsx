import { Array } from 'effect';
import type { Handle } from 'remix/component';

import { referenceLabel, type ResultReference } from '#src/features/results/model/result-references.ts';
import { DownloadIcon } from '#src/features/results/ui/download-icon.tsx';
import { REFERENCE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

import styles from '#src/features/results/ui/result-references/result-references.module.css';

/**
 * Props of {@link ResultReferencesTile}: the reference image it shows.
 */
interface ResultReferencesTileProps {
  readonly reference: ResultReference;
}

/**
 * One reference image as a square tile with its label below, and an icon-only button over its corner that downloads
 * the original as it was uploaded.
 */
export const ResultReferencesTile = (handle: Handle<ResultReferencesTileProps>) => {
  return () => {
    const { reference } = handle.props;
    const label = referenceLabel(reference);

    return (
      <li class={styles.item}>
        <figure class={styles.figure}>
          <span class={styles.tile}>
            <PreviewImage alt={label} class={styles.picture} sizes={REFERENCE_TILE_SIZES} src={reference.previewUrl} view="tile" whenUnavailable="labelled" />
            <a aria-label={`Download the original ${label} image`} class={styles.download} download href={reference.downloadUrl} id={`reference-download-${reference.imageNumber}`}>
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
 * Props of {@link ResultReferences}: the reference images the generation was submitted with.
 */
interface ResultReferencesProps {
  readonly references: readonly ResultReference[];
}

/**
 * The reference images a generation was submitted with, scene and person first, as a grid under their heading;
 * nothing when it has none.
 */
export const ResultReferences = (handle: Handle<ResultReferencesProps>) => {
  return () => {
    const { references } = handle.props;

    if (!Array.isReadonlyArrayNonEmpty(references)) {
      return null;
    }

    return (
      <section aria-labelledby="references-title" class={styles.references}>
        <h3 class={styles.heading} id="references-title">
          References
        </h3>
        <ul class={styles.grid}>
          {Array.map(references, (reference) => {
            return <ResultReferencesTile key={reference.tag} reference={reference} />;
          })}
        </ul>
      </section>
    );
  };
};
