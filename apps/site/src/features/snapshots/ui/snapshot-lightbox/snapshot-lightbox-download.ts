import type { Html } from '@effect/ui/html';
import { DownloadIcon } from '@studio/icons/shared/ui/download.ts';
import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { snapshotDownloadOffer, type SnapshotDownloadVariant } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { RELEASES_NOTICE } from '@studio/image-search/shared/model/snapshot-releases-notice.ts';
import { ButtonLink } from '@studio/ui/shared/ui/button/button.ts';
import { Match } from 'effect';

import { attributionHref, originalHref } from '#src/features/snapshots/client/snapshot-file-links.ts';
import { formatLabel } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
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
 * Options of {@link SnapshotLightboxDownloadChoice}: the detail, which variant it offers, and the label of its button.
 */
interface SnapshotLightboxDownloadChoiceOptions {
  readonly props: SnapshotLightboxDownloadProps & {
    readonly label: string;
    readonly variant: SnapshotDownloadVariant;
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
 * One file the person may choose: its download button and the attribution manifest that downloads beside it.
 */
const SnapshotLightboxDownloadChoice = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadChoiceOptions) => {
  const choice = options.props;

  return [
    ButtonLink(h, {
      props: {
        href: originalHref(requestOf(choice)),
        variant: 'primary',
      },
    })
      .attr('download', '')
      .children(DownloadIcon(h), choice.label),
    h.a
      .attrs({
        download: '',
        href: attributionHref(requestOf(choice)),
      })
      .children('Attribution manifest'),
  ];
};

/**
 * The download of the photograph: the original with its attribution manifest, when the rights and the original allow it;
 * otherwise why not, and a smaller preview only as an explicit, labelled choice when the rights allow the photograph. The
 * notice on releases always stands beneath it.
 */
export const SnapshotLightboxDownload = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxDownloadOptions) => {
  const { detail, licenceMode } = options.props;

  const choices = Match.valueTags(snapshotDownloadOffer(detail, licenceMode), {
    Original: () => {
      return SnapshotLightboxDownloadChoice(h, {
        props: {
          ...options.props,
          label: `Download original (${formatLabel(detail.original.mediaType)})`,
          variant: 'original',
        },
      });
    },
    Refused: ({ reason }) => {
      return [h.p.attr('role', 'note').children(refusalNote(reason))];
    },
    VariantOnly: ({ reason }) => {
      return [
        h.p.attr('role', 'note').children(refusalNote(reason)),
        ...SnapshotLightboxDownloadChoice(h, {
          props: {
            ...options.props,
            label: 'Download the smaller preview instead (not the original)',
            variant: 'preview',
          },
        }),
      ];
    },
  });

  return h.section.class(styles.section).children(h.h3.class(styles.sectionTitle).children('Download'), h.div.class(styles.links).children(...choices), h.p.class(styles.notice).children(RELEASES_NOTICE));
};
