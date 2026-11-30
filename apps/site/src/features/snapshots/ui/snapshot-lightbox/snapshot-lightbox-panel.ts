import type { Html } from '@effect/ui/html';
import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { Array, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { SnapshotAssessmentDraft, SnapshotAssessmentStatus, SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { CollectionMark } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import { type DetailSection, detailSections, UNKNOWN } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { sourceLinksOf } from '#src/features/snapshots/model/snapshot-facts.ts';
import { SNAPSHOT_SHORTCUTS } from '#src/features/snapshots/model/snapshot-shortcuts.ts';
import { SnapshotAssessment } from '#src/features/snapshots/ui/snapshot-assessment/snapshot-assessment.ts';
import { SnapshotLightboxCollections } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-collections.ts';
import { SnapshotLightboxDownload, type SnapshotLightboxDownloadProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-download.ts';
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
 * Options of {@link SnapshotLightboxPanel}: the message that asks to copy the snapshot's ID (`onCopy`), the messages the buttons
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
 * Options of {@link SnapshotLightboxPanelId}: the message that asks to copy the ID (`onCopy`), and the ID as its
 * `props`.
 */
interface SnapshotLightboxPanelIdOptions<Msg> {
  readonly onCopy: Msg;
  readonly props: SnapshotLightboxPanelProps['id'];
}

/**
 * Options of {@link SnapshotLightboxPanelDetail}: the message that asks to copy the ID (`onCopy`), and the detail
 * with the ID and the licence mode, as its `props`.
 */
interface SnapshotLightboxPanelDetailShownOptions<Msg> {
  readonly onCopy: Msg;
  readonly props: SnapshotLightboxDownloadProps & {
    readonly id: Option.Option<SnapshotId>;
  };
}

/**
 * Options of {@link SnapshotLightboxPanelLinks}: the detail and the licence mode, as its `props`.
 */
interface SnapshotLightboxPanelLinksOptions {
  readonly props: SnapshotLightboxDownloadProps;
}

/**
 * Options of {@link SnapshotLightboxPanelSection}: the section, as its `props`.
 */
interface SnapshotLightboxPanelSectionOptions {
  readonly props: DetailSection;
}

/**
 * What a link to another site carries: it opens in a new tab and sends no referrer or opener.
 */
const EXTERNAL = {
  rel: 'noopener noreferrer',
  target: '_blank',
};

/**
 * The attributes of a link to another site.
 */
const externalLink = (href: string) => {
  return {
    ...EXTERNAL,
    href,
  };
};

/**
 * The snapshot's ID as selectable text, with the button that copies it and the hint to paste it in ChatGPT as the
 * scene; nothing while the lightbox names no snapshot.
 */
const SnapshotLightboxPanelId = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelIdOptions<Msg>) => {
  return Option.match(options.props, {
    onNone: Function.constant([]),
    onSome: (id) => {
      return [
        h.div.class(styles.snapshotId).children(
          h.code.class(styles.idText).children(id),
          Button(h, {
            onPress: options.onCopy,
            props: {
              variant: 'secondary',
            },
          }).children('Copy ID'),
          h.p.class(styles.idHint).children('Paste this ID in ChatGPT to use it as the scene.'),
        ),
      ];
    },
  });
};

/**
 * One group of facts as a titled definition list: each fact's name beside how it reads.
 */
const SnapshotLightboxPanelSection = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelSectionOptions) => {
  const { rows, title } = options.props;

  return h.section.class(styles.section).children(
    h.h3.class(styles.sectionTitle).children(title),
    h.dl.class(styles.facts).children(
      ...Array.flatMap(rows, (row, index) => {
        return [h.dt.key(`label-${index}`).children(row.label), h.dd.key(`value-${index}`).children(row.value)];
      }),
    ),
  );
};

/**
 * The links of the detail: the photograph's page at its provider and the licence's terms when it names them.
 */
const SnapshotLightboxPanelLinks = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelLinksOptions) => {
  const { detail } = options.props;

  const terms = Option.match(Option.fromUndefinedOr(detail.licence.url), {
    onNone: Function.constant([]),
    onSome: (href) => {
      return [h.a.attrs(externalLink(href)).children('Licence terms')];
    },
  });

  const sources = Array.map(sourceLinksOf(detail), (link) => {
    return h.a.key(link.id).attrs(externalLink(link.href)).children(link.label);
  });

  return h.div.class(styles.links).children(...sources, ...terms);
};

/**
 * What the loaded detail says: the title, the ID and the description as plain text, the facts in their sections, the
 * download and the links.
 */
const SnapshotLightboxPanelDetail = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelDetailShownOptions<Msg>) => {
  const { detail, id, licenceMode } = options.props;

  return [
    h.h2.class(styles.title).children(detail.title),
    ...SnapshotLightboxPanelId(h, {
      onCopy: options.onCopy,
      props: id,
    }),
    h.p.class(styles.description).children(Option.getOrElse(Option.fromUndefinedOr(detail.description), Function.constant(`Description ${UNKNOWN}`))),
    ...Array.map(detailSections(detail), (section) => {
      return SnapshotLightboxPanelSection(h, {
        props: section,
      });
    }),
    SnapshotLightboxDownload(h, {
      props: {
        detail,
        licenceMode,
      },
    }),
    SnapshotLightboxPanelLinks(h, {
      props: {
        detail,
        licenceMode,
      },
    }),
  ];
};

/**
 * What the panel shows before the detail has loaded: the title the gallery knows, if any, the ID, and that it loads, or why it
 * could not load.
 */
const SnapshotLightboxPanelPending = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  const { card, id, result } = options.props;

  const title = Option.match(card, {
    onNone: Function.constant([]),
    onSome: (snapshot) => {
      return [h.h2.class(styles.title).children(snapshot.title)];
    },
  });

  const copyId = SnapshotLightboxPanelId(h, {
    onCopy: options.onCopy,
    props: id,
  });

  if (AsyncResult.isFailure(result)) {
    return [...title, ...copyId, h.p.attr('role', 'alert').children(causeFailureMessage(result.cause))];
  }

  return [...title, ...copyId, h.p.attr('role', 'status').children('Loading details…')];
};

/**
 * The keyboard shortcuts the lightbox listens for, listed with their keys.
 */
const SnapshotLightboxPanelShortcuts = <Msg>(h: Html.H<Msg>) => {
  return h.section.class(styles.section).children(
    h.h3.class(styles.sectionTitle).children('Keyboard shortcuts'),
    h.ul.class(styles.shortcuts).children(
      ...Array.map(SNAPSHOT_SHORTCUTS, (shortcut) => {
        return h.li.key(shortcut.keys).children(h.kbd.children(shortcut.keys), ` ${shortcut.action}`);
      }),
    ),
  );
};

/**
 * The buttons that favorite the snapshot, pressed while it is one, and reject it, which the keys F and R press too.
 */
const SnapshotLightboxPanelActions = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  return h.div.class(styles.actions).children(
    h.button
      .attrs({
        'aria-keyshortcuts': 'F',
        'aria-pressed': String(Option.isSome(options.props.favorite)),
        type: 'button',
      })
      .class(styles.action)
      .on('click', options.onToggleFavorite)
      .children('Favorite'),
    h.button
      .attrs({
        'aria-keyshortcuts': 'R',
        type: 'button',
      })
      .class(styles.action)
      .on('click', options.onReject)
      .children('Reject'),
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
 * The details panel of the lightbox: the favorite and reject buttons, the person's assessment, the loaded detail (every
 * fact reading unknown where the provider states none), or the title and ID with a notice while it loads or once it
 * failed, and always the keyboard shortcuts.
 */
export const SnapshotLightboxPanel = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPanelOptions<Msg>) => {
  const shown = Option.match(AsyncResult.value(options.props.result), {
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

  return h.div.class(styles.panel).children(
    SnapshotLightboxPanelActions(h, options),
    SnapshotLightboxCollections(h, {
      onToggle: options.onToggleCollection,
      props: {
        canAdd: Option.isSome(options.props.card),
        collections: options.props.collections,
      },
    }),
    ...SnapshotLightboxPanelAssessment(h, options),
    ...shown,
    SnapshotLightboxPanelShortcuts(h),
  );
};
