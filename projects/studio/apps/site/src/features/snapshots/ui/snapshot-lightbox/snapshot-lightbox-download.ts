import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@microeinhundert/studio-icons/shared/ui/download.ts';
import { InfoIcon } from '@microeinhundert/studio-icons/shared/ui/info.ts';
import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { SnapshotDownloadOffer, snapshotDownloadOffer, type SnapshotDownloadVariant } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotDownloadRefusal } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { RELEASES_NOTICE } from '@microeinhundert/studio-image-search/shared/model/snapshot-releases-notice.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Array, Match } from 'effect';

import { attributionHref, originalHref } from '#src/features/snapshots/client/snapshot-file-links.ts';
import { downloadLabel, formatLabel } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { refusalNote } from '#src/features/snapshots/model/snapshot-download-notes.ts';
import type { SnapshotDownloadRequest } from '#src/shared/model/snapshot-download-request.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxDownload}: the detail and the licence mode its rights are checked against.
 */
export interface SnapshotLightboxDownloadProps {
  readonly detail: SnapshotDetail;
  readonly licenceMode: LicenceMode;
}

/**
 * Options of {@link SnapshotLightboxDownload}.
 */
export interface SnapshotLightboxDownloadOptions {
  /**
   * The props of {@link SnapshotLightboxDownload}.
   */
  readonly props: SnapshotLightboxDownloadProps;
}

/**
 * Props of the parts that draw one file the person may choose: the detail, which variant it offers, the caption of the
 * file and the label of its button.
 */
interface SnapshotLightboxDownloadChoiceProps extends SnapshotLightboxDownloadProps {
  readonly caption: string;
  readonly label: string;
  readonly variant: SnapshotDownloadVariant;
}

/**
 * Options of the parts that draw one file the person may choose.
 */
interface SnapshotLightboxDownloadChoiceOptions {
  /**
   * The props of the file.
   */
  readonly props: SnapshotLightboxDownloadChoiceProps;
}

/**
 * Options of {@link SnapshotLightboxNote}.
 */
interface SnapshotLightboxNoteOptions {
  /**
   * The words of the note.
   */
  readonly props: {
    readonly text: string;
  };
}

/**
 * The download request a choice makes: its photograph, the licence mode and the variant.
 */
const requestOf = ({ detail, licenceMode, variant }: SnapshotLightboxDownloadChoiceProps): SnapshotDownloadRequest => {
  return {
    id: detail.id,
    licenceMode,
    variant,
  };
};

/**
 * A note about what the download does or does not offer, as a quiet row: an info icon beside the words.
 */
const SnapshotLightboxNote = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxNoteOptions) => {
  return h.p
    .attr('role', 'note')
    .class(styles.note)
    .children(h.span.attr('aria-hidden', 'true').class(styles.noteIcon).children(InfoIcon(h)), h.span.children(options.props.text));
};

/**
 * The link that downloads one file the person may choose, as the primary action while it is the original and as a
 * quieter, full-width one while it is the preview.
 */
const SnapshotLightboxDownloadLink = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadChoiceOptions) => {
  const choice = options.props;
  const isOriginal = choice.variant === 'original';

  return ButtonLink(h, {
    props: {
      href: originalHref(requestOf(choice)),
      isWide: !isOriginal,
      variant: isOriginal ? 'primary' : 'secondary',
    },
  })
    .attr('download', '')
    .children(DownloadIcon(h), choice.label);
};

/**
 * What the file is, and the attribution manifest that downloads beside it as a quieter link.
 */
const SnapshotLightboxDownloadManifest = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadChoiceOptions) => {
  const choice = options.props;

  return h.div.class(styles.manifest).children(
    h.span.class(styles.caption).children(choice.caption),
    h.a
      .attrs({
        download: '',
        href: attributionHref(requestOf(choice)),
      })
      .children('Attribution manifest'),
  );
};

/**
 * The choice of the original, with its size and format as the caption and its format on the button.
 */
const originalChoice = (options: SnapshotLightboxDownloadOptions): SnapshotLightboxDownloadChoiceOptions => {
  const { detail } = options.props;

  return {
    props: {
      ...options.props,
      caption: downloadLabel(detail),
      label: `Download ${formatLabel(detail.original.mediaType)}`,
      variant: 'original',
    },
  };
};

/**
 * The choice of the smaller preview, which says plainly that it is not the original.
 */
const previewChoice = (options: SnapshotLightboxDownloadOptions): SnapshotLightboxDownloadChoiceOptions => {
  return {
    props: {
      ...options.props,
      caption: 'Smaller preview',
      label: 'Download the smaller preview instead (not the original)',
      variant: 'preview',
    },
  };
};

/**
 * Options of {@link SnapshotLightboxDownloadRefusal}.
 */
interface SnapshotLightboxDownloadRefusalOptions {
  /**
   * Why the file is not offered.
   */
  readonly props: SnapshotDownloadRefusal;
}

/**
 * The note that says why a file is not offered, as a quiet row.
 */
const SnapshotLightboxDownloadRefusal = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadRefusalOptions) => {
  return SnapshotLightboxNote(h, {
    props: {
      text: refusalNote(options.props),
    },
  });
};

/**
 * The download button of the details' action row: the original's, when the rights and the original allow it; none
 * otherwise, since the preview is a labelled choice below and no action of the row.
 */
export const SnapshotLightboxDownloadAction = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  const { detail, licenceMode } = options.props;

  if (!SnapshotDownloadOffer.guards.Original(snapshotDownloadOffer(detail, licenceMode))) {
    return [];
  }

  return Array.of(SnapshotLightboxDownloadLink(h, originalChoice(options)));
};

/**
 * What the download says beneath its button: the attribution manifest beside the original's caption, when the rights
 * allow it; otherwise why not, and a smaller preview only as an explicit, labelled choice when the rights allow the
 * photograph.
 */
const SnapshotLightboxDownloadOffer = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  const { detail, licenceMode } = options.props;

  return Match.valueTags(snapshotDownloadOffer(detail, licenceMode), {
    Original: () => {
      return [SnapshotLightboxDownloadManifest(h, originalChoice(options))];
    },
    Refused: ({ reason }) => {
      return [
        SnapshotLightboxDownloadRefusal(h, {
          props: reason,
        }),
      ];
    },
    VariantOnly: ({ reason }) => {
      return [
        SnapshotLightboxDownloadRefusal(h, {
          props: reason,
        }),
        SnapshotLightboxDownloadLink(h, previewChoice(options)),
        SnapshotLightboxDownloadManifest(h, previewChoice(options)),
      ];
    },
  });
};

/**
 * What the download says under the action row: what its file is, the attribution manifest and, always, the notice on
 * releases.
 */
export const SnapshotLightboxDownload = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  return h.section.class(styles.download).children(
    ...SnapshotLightboxDownloadOffer(h, options),
    SnapshotLightboxNote(h, {
      props: {
        text: RELEASES_NOTICE,
      },
    }),
  );
};
