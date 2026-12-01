import type { Html } from '@effect/ui/html';
import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { SectionTitle } from '@studio/ui/shared/ui/section-title/section-title.ts';
import { Array, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { SnapshotAssessmentDraft, SnapshotAssessmentStatus, SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { CollectionMark } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import { keyFactsOf } from '#src/features/snapshots/model/snapshot-key-facts.ts';
import { SNAPSHOT_SHORTCUTS } from '#src/features/snapshots/model/snapshot-shortcuts.ts';
import { SnapshotAssessment } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment.ts';
import { SnapshotLightboxActions } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-actions.ts';
import { SnapshotLightboxCollections } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-collections.ts';
import { SnapshotLightboxDownload, type SnapshotLightboxDownloadProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-download.ts';
import { SnapshotLightboxDescription, SnapshotLightboxFacts, SnapshotLightboxLinks } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-facts.ts';
import { SnapshotLightboxHeader } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-header.ts';
import { SnapshotLightboxId } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-id.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Props of {@link SnapshotLightboxPanel}: the gallery's own record of the snapshot shown, if it holds it, the favorite
 * saved under it, its ID, the licence mode the gallery searches under, which a download's rights are checked against,
 * and the snapshot's detail as its query holds it.
 */
export interface SnapshotLightboxPanelProps {
  readonly assessment: SnapshotAssessmentStatus;
  readonly card: Option.Option<Snapshot>;
  readonly collections: readonly CollectionMark[];
  readonly favorite: Option.Option<SnapshotFavorite>;
  readonly id: Option.Option<SnapshotId>;
  readonly licenceMode: LicenceMode;
  readonly result: AsyncResult.AsyncResult<SnapshotDetail, CallFailure>;
}

/**
 * Options of {@link SnapshotLightboxPanel}: the message that asks to copy the snapshot's ID (`onCopy`), the messages the chips
 * that favorite the snapshot (`onToggleFavorite`) and reject it (`onReject`) send, the message a press on a collection sends
 * (`onToggleCollection`), the message that asks to save the rating and notes (`onSaveAssessment`), and its `props`.
 */
export interface SnapshotLightboxPanelOptions<Msg> {
  readonly onCopy: Msg;
  readonly onReject: Msg;
  readonly onSaveAssessment: (draft: SnapshotAssessmentDraft) => Msg;
  readonly onToggleCollection: (collectionId: SnapshotCollectionId) => Msg;
  readonly onToggleFavorite: Msg;
  readonly props: SnapshotLightboxPanelProps;
}

/**
 * Options of {@link SnapshotLightboxPanelDetail}: the message that asks to copy the ID (`onCopy`), and the detail
 * with the ID and the licence mode, as its `props`.
 */
interface SnapshotLightboxPanelDetailOptions<Msg> {
  readonly onCopy: Msg;
  readonly props: SnapshotLightboxDownloadProps & {
    readonly id: Option.Option<SnapshotId>;
  };
}

/**
 * What the loaded detail says above the person's own choices: the title with its badges, the ID, the description, the
 * download as the primary action and the links to where the photograph and its licence are stated.
 */
const SnapshotLightboxPanelDetail = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelDetailOptions<Msg>) => {
  const { detail, id, licenceMode } = options.props;

  return [
    ...SnapshotLightboxHeader(h, {
      props: {
        facts: keyFactsOf(detail),
        subject: detail,
      },
    }),
    ...SnapshotLightboxId(h, {
      onCopy: options.onCopy,
      props: id,
    }),
    ...SnapshotLightboxDescription(h, {
      props: detail,
    }),
    SnapshotLightboxDownload(h, {
      props: {
        detail,
        licenceMode,
      },
    }).key('download'),
    SnapshotLightboxLinks(h, {
      props: detail,
    }).key('links'),
  ];
};

/**
 * What the panel shows above the person's own choices before the detail has loaded: the title and badges the gallery
 * knows, if any, the ID, and that it loads, or why it could not load.
 */
const SnapshotLightboxPanelPending = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  const { card, id, result } = options.props;

  const header = Option.match(card, {
    onNone: Function.constant([]),
    onSome: (snapshot) => {
      return SnapshotLightboxHeader(h, {
        props: {
          facts: [],
          subject: snapshot,
        },
      });
    },
  });

  const copyId = SnapshotLightboxId(h, {
    onCopy: options.onCopy,
    props: id,
  });

  if (AsyncResult.isFailure(result)) {
    return [...header, ...copyId, h.p.attr('role', 'alert').children(causeFailureMessage(result.cause))];
  }

  return [...header, ...copyId, h.p.attr('role', 'status').class(styles.hint).children('Loading details…')];
};

/**
 * The keyboard shortcuts the lightbox listens for, listed with their keys.
 */
const SnapshotLightboxPanelShortcuts = <Msg>(h: Html.H<Msg>) => {
  return h.section.class(styles.facts).children(
    SectionTitle(h).children('Keyboard shortcuts'),
    h.ul.class(styles.shortcuts).children(
      ...Array.map(SNAPSHOT_SHORTCUTS, (shortcut) => {
        return h.li.key(shortcut.keys).children(h.kbd.children(shortcut.keys), ` ${shortcut.action}`);
      }),
    ),
  );
};

/**
 * The person's rating and notes of the snapshot shown, keyed by its id so each snapshot starts from its own favorite.
 */
const SnapshotLightboxPanelAssessment = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  return Option.match(options.props.id, {
    onNone: Function.constant([]),
    onSome: (id) => {
      return [
        SnapshotAssessment(h, {
          key: `${id}-${Option.isSome(options.props.favorite)}`,
          onEmit: {
            RequestedSave: options.onSaveAssessment,
          },
          props: {
            id,
            initialFavorite: options.props.favorite,
            status: options.props.assessment,
          },
        }),
      ];
    },
  });
};

/**
 * What the panel shows above the person's own choices: the loaded detail's parts, or what stands while the detail loads
 * or once it failed.
 */
const SnapshotLightboxPanelAbove = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  return Option.match(AsyncResult.value(options.props.result), {
    onNone: () => {
      return SnapshotLightboxPanelPending(h, options);
    },
    onSome: (detail) => {
      return SnapshotLightboxPanelDetail(h, {
        onCopy: options.onCopy,
        props: {
          detail,
          id: options.props.id,
          licenceMode: options.props.licenceMode,
        },
      });
    },
  });
};

/**
 * Every fact of the loaded detail beyond its key facts, in titled sections; nothing while it loads.
 */
const SnapshotLightboxPanelFacts = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  return Option.match(AsyncResult.value(options.props.result), {
    onNone: Function.constant([]),
    onSome: (detail) => {
      return SnapshotLightboxFacts(h, {
        props: detail,
      });
    },
  });
};

/**
 * The details panel of the lightbox, a column in the order a person weighs a photograph: the title with its source,
 * licence and file badges, the ID, the download (or why there is none) as the primary action, the verdict chips, the
 * collections, the person's assessment, every other fact (reading unknown where the provider states none) and the
 * keyboard shortcuts. While the detail loads, or once it failed, the title and ID stand with a notice instead.
 */
export const SnapshotLightboxPanel = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  return h.div.class(styles.panel).children(
    ...SnapshotLightboxPanelAbove(h, options),
    SnapshotLightboxActions(h, {
      onReject: options.onReject,
      onToggleFavorite: options.onToggleFavorite,
      props: {
        isFavorite: Option.isSome(options.props.favorite),
      },
    }).key('actions'),
    SnapshotLightboxCollections(h, {
      onToggle: options.onToggleCollection,
      props: {
        canAdd: Option.isSome(options.props.card),
        collections: options.props.collections,
      },
    }).key('collections'),
    ...SnapshotLightboxPanelAssessment(h, options),
    ...SnapshotLightboxPanelFacts(h, options),
    SnapshotLightboxPanelShortcuts(h),
  );
};
