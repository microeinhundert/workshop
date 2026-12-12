import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@microeinhundert/studio-icons';
import { AmbientBackdrop, LoadingImage, LoadingText, PreviewImage } from '@microeinhundert/studio-ui';
import { Array } from 'effect';

import { scopedId } from '#src/features/results/model/details-scope.ts';
import { referenceLabel, type ResultReference } from '#src/features/results/model/result-references.ts';
import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { REFERENCE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';

import styles from '#src/features/results/ui/result-references/result-references.module.css';

/**
 * Props of {@link ResultReferences}: the reference images the generation was submitted with, whether they are
 * stand-ins while the details load, and the scope the section stands in, if any.
 */
export interface ResultReferencesProps {
  readonly isPlaceholder: boolean;
  readonly references: readonly ResultReference[];
  readonly scope: string | undefined;
}

/**
 * Props of {@link ResultReferencesTile}: the reference, whether it is a stand-in while the details load, and the scope
 * the section stands in, if any.
 */
interface ResultReferencesTileProps {
  readonly isPlaceholder: boolean;
  readonly reference: ResultReference;
  readonly scope: string | undefined;
}

/**
 * Options of {@link ResultReferencesTile} and of its parts.
 */
interface ResultReferencesTileOptions {
  /**
   * The props of the tile and of its parts.
   */
  readonly props: ResultReferencesTileProps;
}

/**
 * The icon-only button over a reference tile's corner that downloads the original as it was uploaded.
 */
const ResultReferencesDownload = <Msg>(h: Html.H<Msg>, options: ResultReferencesTileOptions) => {
  const { reference, scope } = options.props;

  return h.a
    .attrs({
      'aria-label': `Download the original ${referenceLabel(reference)} image`,
      download: '',
      href: reference.downloadUrl,
      id: scopedId(scope, `reference-download-${reference.imageNumber}`),
    })
    .class(styles.download)
    .children(DownloadIcon(h));
};

/**
 * The preview of a loaded reference, shown whole over a blurred copy of itself, with the button over its corner that
 * downloads the original. The figure's caption names the picture, so its own alt text is empty: repeating the caption
 * there would have a screen reader read it twice.
 */
const ResultReferencesPreview = <Msg>(h: Html.H<Msg>, options: ResultReferencesTileOptions) => {
  const { reference } = options.props;
  const srcset = previewSourceSet(reference.previewUrl, 'tile');

  return [
    AmbientBackdrop(h, {
      key: `reference-ambient-${reference.tag}`,
      props: {
        sizes: REFERENCE_TILE_SIZES,
        src: reference.previewUrl,
        srcset,
      },
    }),
    PreviewImage(h, {
      key: `reference-${reference.tag}`,
      props: {
        alt: '',
        class: styles.picture,
        fallback: 'labelled',
        sizes: REFERENCE_TILE_SIZES,
        src: reference.previewUrl,
        srcset,
      },
    }),
    ResultReferencesDownload(h, options),
  ];
};

/**
 * The picture of a reference tile: its preview with its download, or a shimmering block of the tile's size while the
 * details load.
 */
const ResultReferencesPicture = <Msg>(h: Html.H<Msg>, options: ResultReferencesTileOptions) => {
  const { isPlaceholder } = options.props;

  if (!isPlaceholder) {
    return ResultReferencesPreview(h, options);
  }

  return [
    LoadingImage(h, {
      props: {
        alt: '',
        isPlaceholder,
        src: '',
      },
    }).class(styles.picture),
  ];
};

/**
 * One reference image as a square tile with its label below, and an icon-only button over its corner that downloads
 * the original as it was uploaded.
 */
const ResultReferencesTile = <Msg>(h: Html.H<Msg>, options: ResultReferencesTileOptions) => {
  const { props } = options;
  const { reference } = props;

  return h.li
    .key(reference.tag)
    .class(styles.item)
    .children(
      h.figure.class(styles.figure).children(
        h.span.class(styles.tile).children(ResultReferencesPicture(h, options)),
        h.figcaption.class(styles.caption).children(
          LoadingText(h, {
            props: {
              isPlaceholder: props.isPlaceholder,
            },
          }).children(referenceLabel(reference)),
        ),
      ),
    );
};

/**
 * Options of {@link ResultReferences}.
 */
export interface ResultReferencesOptions {
  /**
   * The props of the references.
   */
  readonly props: ResultReferencesProps;
}

/**
 * The reference images a generation was submitted with, scene and person first, as a grid under their heading;
 * nothing when it has none.
 */
export const ResultReferences = <Msg>(h: Html.H<Msg>, options: ResultReferencesOptions) => {
  const { props } = options;

  const titleId = scopedId(props.scope, 'references-title');

  if (!Array.isReadonlyArrayNonEmpty(props.references)) {
    return [];
  }

  return [
    h.section
      .attr('aria-labelledby', titleId)
      .class(styles.references)
      .children(
        h.h3.attr('id', titleId).class(styles.heading).children('References'),
        h.ul.class(styles.grid).children(
          Array.map(props.references, (reference) => {
            return ResultReferencesTile(h, {
              props: {
                isPlaceholder: props.isPlaceholder,
                reference,
                scope: props.scope,
              },
            });
          }),
        ),
      ),
  ];
};
