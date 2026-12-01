import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@studio/icons/shared/ui/download.ts';
import { InfoIcon } from '@studio/icons/shared/ui/info.ts';
import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { snapshotDownloadOffer, type SnapshotDownloadVariant } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotDownloadRefusal } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { RELEASES_NOTICE } from '@studio/image-search/shared/model/snapshot-releases-notice.ts';
import { ButtonLink } from '@studio/ui/shared/ui/button/button.ts';
import { Match } from 'effect';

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
 * Options of {@link SnapshotLightboxDownload}: its `props`.
 */
export interface SnapshotLightboxDownloadOptions {
  readonly props: SnapshotLightboxDownloadProps;
}

/**
 * Options of {@link SnapshotLightboxDownloadChoice}: the detail, which variant it offers, the label of its button and the caption of the file.
 */
interface SnapshotLightboxDownloadChoiceOptions {
  readonly props: SnapshotLightboxDownloadProps & {
    readonly caption: string;
    readonly label: string;
    readonly variant: SnapshotDownloadVariant;
  };
}

/**
 * Options of {@link SnapshotLightboxNote}: the words of the note, as its `props`.
 */
interface SnapshotLightboxNoteOptions {
  readonly props: {
    readonly text: string;
  };
}

/**
 * The download request a choice makes: its photograph, the licence mode and the variant.
 */
const requestOf = ({ detail, licenceMode, variant }: SnapshotLightboxDownloadChoiceOptions['props']): SnapshotDownloadRequest => {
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
 * One file the person may choose: its download as the primary action, with what the file is and the attribution
 * manifest that downloads beside it as a quieter link.
 */
const SnapshotLightboxDownloadChoice = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadChoiceOptions) => {
  const choice = options.props;

  return [
    ButtonLink(h, {
      props: {
        href: originalHref(requestOf(choice)),
        isWide: true,
        variant: 'primary',
      },
    })
      .attr('download', '')
      .children(DownloadIcon(h), choice.label),
    h.div.class(styles.manifest).children(
      h.span.class(styles.caption).children(choice.caption),
      h.a
        .attrs({
          download: '',
          href: attributionHref(requestOf(choice)),
        })
        .children('Attribution manifest'),
    ),
  ];
};

/**
 * The choice of the original, with its size and format as the caption.
 */
const SnapshotLightboxDownloadOriginal = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  const { detail } = options.props;

  return SnapshotLightboxDownloadChoice(h, {
    props: {
      ...options.props,
      caption: downloadLabel(detail),
      label: `Download original (${formatLabel(detail.original.mediaType)})`,
      variant: 'original',
    },
  });
};

/**
 * The choice of the smaller preview, which says plainly that it is not the original.
 */
const SnapshotLightboxDownloadPreview = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  return SnapshotLightboxDownloadChoice(h, {
    props: {
      ...options.props,
      caption: 'Smaller preview',
      label: 'Download the smaller preview instead (not the original)',
      variant: 'preview',
    },
  });
};

/**
 * Options of {@link SnapshotLightboxDownloadRefusal}: why the file is not offered, as its `props`.
 */
interface SnapshotLightboxDownloadRefusalOptions {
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
 * What the download offers: the original with its attribution manifest, when the rights and the original allow it;
 * otherwise why not, and a smaller preview only as an explicit, labelled choice when the rights allow the photograph.
 */
const SnapshotLightboxDownloadOffer = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  const { detail, licenceMode } = options.props;

  return Match.valueTags(snapshotDownloadOffer(detail, licenceMode), {
    Original: () => {
      return SnapshotLightboxDownloadOriginal(h, options);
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
        ...SnapshotLightboxDownloadPreview(h, options),
      ];
    },
  });
};

/**
 * The download of the photograph, the primary action of the details: what it offers, and the notice on releases, which
 * always stands beneath it.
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
